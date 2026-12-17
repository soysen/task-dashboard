/**
 * promptWorkspace.js
 * 組裝 CLI Agent Prompt 時的工作區解析：Worktree 內 .git 為檔案、.github 內容可能未追蹤，
 * 因此讀取以 Worktree 優先並回退主倉庫，Hook 路徑改由 git 解析。
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function resolvePromptRoot(projPath, worktreePath) {
  return (worktreePath && fs.existsSync(worktreePath)) ? worktreePath : projPath;
}

function readPromptDoc(rootDir, fallbackDir, relPath, maxChars = 1000) {
  for (const base of [rootDir, fallbackDir]) {
    if (!base) continue;
    try {
      return fs.readFileSync(path.join(base, relPath), 'utf8').slice(0, maxChars);
    } catch (e) {}
  }
  return '';
}

/**
 * 以 Worktree 為準掃描；若 Worktree 缺少未追蹤之 skills/docs，回退主倉庫掃描結果
 */
function scanPromptGithubInfo(scanFn, rootDir, fallbackDir) {
  const info = scanFn(rootDir);
  if (!fallbackDir || fallbackDir === rootDir) return info;
  const fallback = scanFn(fallbackDir);
  const mergeBy = (a, b, key) => {
    const seen = new Set(a.map(key));
    return a.concat(b.filter(x => !seen.has(key(x))));
  };
  return {
    ...info,
    skills: mergeBy(info.skills || [], fallback.skills || [], s => s.path),
    docs: mergeBy(info.docs || [], fallback.docs || [], d => d),
    harness: (info.harness && info.harness.hasHarness) ? info.harness : (fallback.harness || info.harness)
  };
}

function resolveHooksDir(dir) {
  try {
    const out = execFileSync('git', ['-C', dir, 'rev-parse', '--git-path', 'hooks'], {
      encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    return out ? path.resolve(dir, out) : null;
  } catch (e) {
    return null;
  }
}

function hasPreCommitHook(dir) {
  const hooksDir = resolveHooksDir(dir);
  return Boolean(hooksDir && fs.existsSync(path.join(hooksDir, 'pre-commit')));
}

/**
 * Worktree 不含主倉庫被 .gitignore 的 Hook 執行期資產（如 husky 產生的 .husky/_/husky.sh），
 * 導致 pre-commit 因 source 不到檔案而必然失敗。以「複製」（非 symlink，避免被 git add -A 當成新檔）同步，
 * 且僅在 core.hooksPath 為 Worktree 內相對路徑時處理。
 */
function syncWorktreeHookAssets(repoPath, worktreePath) {
  const synced = [];
  if (!repoPath || !worktreePath || path.resolve(repoPath) === path.resolve(worktreePath)) return synced;
  let hooksPath = '';
  try {
    hooksPath = execFileSync('git', ['-C', repoPath, 'config', '--get', 'core.hooksPath'], {
      encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch (e) {
    return synced;
  }
  if (!hooksPath || path.isAbsolute(hooksPath) || hooksPath.split(/[\\/]/).includes('..')) return synced;
  const srcAssets = path.join(repoPath, hooksPath, '_');
  const destAssets = path.join(worktreePath, hooksPath, '_');
  try {
    if (fs.statSync(srcAssets).isDirectory() && !fs.existsSync(destAssets) && fs.existsSync(path.join(worktreePath, hooksPath))) {
      fs.cpSync(srcAssets, destAssets, { recursive: true, dereference: true });
      synced.push(path.join(hooksPath, '_'));
    }
  } catch (e) {}
  return synced;
}

function isTransientCommitHarnessPath(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!norm) return false;
  if (norm === '.github/worklog' || norm.startsWith('.github/worklog/')) return true;
  if (norm === 'agent-status.md' || norm.endsWith('/agent-status.md')) return true;
  if (norm.startsWith('.github/harness/plan/')) {
    return path.posix.basename(norm).endsWith('-build-plan.md');
  }
  return false;
}

/**
 * 避免 git add -A 將未追蹤的執行期工作紀錄（agent-status.md / *-build-plan.md）誤納入提交。
 * 僅撤回本次新增 (status === 'A') 的暫存檔；已受版本控制的檔案保留原有異動。
 */
function unstageTransientHarnessFiles(workDir, env = process.env) {
  const unstaged = [];
  if (!workDir || !fs.existsSync(workDir)) return unstaged;
  try {
    const raw = execFileSync('git', ['-C', workDir, 'diff', '--cached', '--name-status'], {
      encoding: 'utf8', env, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
    });
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split('\t');
      const status = (parts[0] || '').trim();
      const relPath = (parts[parts.length - 1] || '').trim();
      if (status.startsWith('A') && isTransientCommitHarnessPath(relPath)) {
        try {
          execFileSync('git', ['-C', workDir, 'rm', '-q', '--cached', '--', relPath], {
            env, timeout: 5000, stdio: 'ignore'
          });
          unstaged.push(relPath);
        } catch (e) {
          try {
            execFileSync('git', ['-C', workDir, 'reset', '-q', '--', relPath], {
              env, timeout: 5000, stdio: 'ignore'
            });
            unstaged.push(relPath);
          } catch (_) {}
        }
      }
    }
  } catch (e) {}
  return unstaged;
}

/**
 * 建構不綁定 task-id 且非互動的 Git Commit 環境變數，確保 pre-commit 僅驗證實際 staged 異動。
 */
function buildDecoupledCommitEnv(env = process.env) {
  const nextEnv = {
    ...(env || process.env),
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    HARNESS_PRE_COMMIT_STAGED_ONLY: '1'
  };
  delete nextEnv.TASK_ID;
  return nextEnv;
}

/**
 * 若工作區的 .github/worklog/agent-status.md 未納入本次 staged 異動，
 * 於執行 git commit 期間暫時移出該執行期檔案並於 finally 還原，防止舊式 pre-commit 誤讀殘留 task-id 狀態阻斷提交。
 */
function withUnstagedWorklogIsolated(workDir, env, fn) {
  const statusAbsPath = path.join(workDir, '.github', 'worklog', 'agent-status.md');
  let snapshot = null;
  try {
    if (fs.existsSync(statusAbsPath)) {
      const stagedRaw = execFileSync('git', ['-C', workDir, 'diff', '--cached', '--name-only'], {
        encoding: 'utf8', env, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
      });
      const stagedSet = new Set(stagedRaw.split(/\r?\n/).map(s => s.trim().replace(/\\/g, '/')).filter(Boolean));
      if (!stagedSet.has('.github/worklog/agent-status.md')) {
        const stat = fs.statSync(statusAbsPath);
        snapshot = {
          content: fs.readFileSync(statusAbsPath),
          mode: stat.mode,
          atime: stat.atime,
          mtime: stat.mtime
        };
        fs.unlinkSync(statusAbsPath);
      }
    }
  } catch (e) {
    snapshot = null;
  }

  try {
    return fn();
  } finally {
    if (snapshot) {
      try {
        fs.mkdirSync(path.dirname(statusAbsPath), { recursive: true });
        fs.writeFileSync(statusAbsPath, snapshot.content, { mode: snapshot.mode });
        fs.utimesSync(statusAbsPath, snapshot.atime, snapshot.mtime);
      } catch (e) {}
    }
  }
}

/**
 * 在 Worktree 或主工作區提交並處理 pre-commit：先補齊 Hook 資產、移除未追蹤暫存 worklog、隔離未 staged 的 agent-status.md；
 * Hook 自動修正檔案（formatter / lint --fix）造成失敗時，重新 add 並再剔除暫存 worklog 後重試一次；最終失敗回傳含 Hook 輸出的結構化結果。
 */
function commitWithHookRetry(repoPath, worktreePath, commitArgs, env = process.env) {
  const commitEnv = buildDecoupledCommitEnv(env);
  const git = (args, opts = {}) => execFileSync('git', ['-C', worktreePath, ...args], {
    encoding: 'utf8', env: commitEnv, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'], ...opts
  });
  syncWorktreeHookAssets(repoPath, worktreePath);
  unstageTransientHarnessFiles(worktreePath, commitEnv);
  const outputs = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      withUnstagedWorklogIsolated(worktreePath, commitEnv, () => {
        git(['commit', ...commitArgs]);
      });
      return { ok: true, attempts: attempt };
    } catch (err) {
      outputs.push([err.stderr, err.stdout, err.message].filter(Boolean).map(String).join('\n').trim());
      let dirtyAfterHook = false;
      try { dirtyAfterHook = git(['diff', '--name-only']).trim().length > 0; } catch (e) {}
      if (attempt === 1 && hasPreCommitHook(worktreePath) && dirtyAfterHook) {
        try {
          git(['add', '-A']);
          unstageTransientHarnessFiles(worktreePath, commitEnv);
        } catch (e) {}
        continue;
      }
      break;
    }
  }
  return { ok: false, hookBlocked: hasPreCommitHook(worktreePath), output: outputs.join('\n\n--- 重試後 ---\n\n') };
}

module.exports = {
  resolvePromptRoot, readPromptDoc, scanPromptGithubInfo, resolveHooksDir, hasPreCommitHook,
  syncWorktreeHookAssets, unstageTransientHarnessFiles, commitWithHookRetry
};
