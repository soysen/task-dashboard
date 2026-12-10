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

/**
 * 在 Worktree 提交並處理 pre-commit：先補齊 Hook 資產；Hook 自動修正檔案（formatter / lint --fix）
 * 造成失敗時，重新 add 後重試一次；最終失敗回傳含 Hook 輸出的結構化結果。
 */
function commitWithHookRetry(repoPath, worktreePath, commitArgs, env = process.env) {
  const git = (args, opts = {}) => execFileSync('git', ['-C', worktreePath, ...args], {
    encoding: 'utf8', env, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'], ...opts
  });
  syncWorktreeHookAssets(repoPath, worktreePath);
  const outputs = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      git(['commit', ...commitArgs]);
      return { ok: true, attempts: attempt };
    } catch (err) {
      outputs.push([err.stderr, err.stdout, err.message].filter(Boolean).map(String).join('\n').trim());
      let dirtyAfterHook = false;
      try { dirtyAfterHook = git(['diff', '--name-only']).trim().length > 0; } catch (e) {}
      if (attempt === 1 && hasPreCommitHook(worktreePath) && dirtyAfterHook) {
        try { git(['add', '-A']); } catch (e) {}
        continue;
      }
      break;
    }
  }
  return { ok: false, hookBlocked: hasPreCommitHook(worktreePath), output: outputs.join('\n\n--- 重試後 ---\n\n') };
}

module.exports = {
  resolvePromptRoot, readPromptDoc, scanPromptGithubInfo, resolveHooksDir, hasPreCommitHook,
  syncWorktreeHookAssets, commitWithHookRetry
};
