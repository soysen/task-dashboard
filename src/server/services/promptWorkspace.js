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

module.exports = { resolvePromptRoot, readPromptDoc, scanPromptGithubInfo, resolveHooksDir, hasPreCommitHook };
