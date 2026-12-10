const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { resolvePromptRoot, readPromptDoc, scanPromptGithubInfo, hasPreCommitHook, syncWorktreeHookAssets, commitWithHookRetry } = require('../src/server/services/promptWorkspace');
const { scanProjectGithubInfo } = require('../src/server/services/harnessService');

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { stdio: 'ignore' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-wt-'));
const repo = path.join(tmp, 'repo');
const wt = path.join(tmp, 'wt');

try {
  fs.mkdirSync(path.join(repo, '.github', 'skills', 'demo'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'AGENTS.md'), 'tracked-agents');
  fs.writeFileSync(path.join(repo, '.gitignore'), '.github/harness/\n');
  git(repo, 'init', '-q');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init');
  // 未追蹤/被忽略的檔案只存在於主倉庫
  fs.mkdirSync(path.join(repo, '.github', 'harness'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.github', 'harness', 'local.md'), 'ignored-harness');
  fs.writeFileSync(path.join(repo, '.github', 'skills', 'demo', 'SKILL.md'), '---\nname: demo\ndescription: d\n---\n');
  const hooks = path.join(repo, '.git', 'hooks');
  fs.mkdirSync(hooks, { recursive: true });
  fs.writeFileSync(path.join(hooks, 'pre-commit'), '#!/bin/sh\n');
  git(repo, 'worktree', 'add', '-q', '-b', 'wt-branch', wt);

  assert(fs.statSync(path.join(wt, '.git')).isFile(), 'worktree .git 應為檔案');
  assert.strictEqual(resolvePromptRoot(repo, wt), wt);
  assert.strictEqual(resolvePromptRoot(repo, path.join(tmp, 'missing')), repo);

  assert.strictEqual(readPromptDoc(wt, repo, 'AGENTS.md'), 'tracked-agents');
  assert.strictEqual(readPromptDoc(wt, repo, '.github/harness/local.md'), 'ignored-harness', '應回退主倉庫讀取');
  assert.strictEqual(readPromptDoc(wt, repo, 'nope.md'), '');

  const info = scanPromptGithubInfo(scanProjectGithubInfo, wt, repo);
  assert(info.docs.includes('.github/harness/local.md'), 'docs 應合併主倉庫檔案');
  assert(info.skills.some(s => s.path.endsWith('demo')), 'skills 應合併主倉庫檔案');

  assert.strictEqual(hasPreCommitHook(wt), true, 'worktree 應經 git 解析到共用 hooks');
  console.log('  ✅ Prompt 於 git worktree 下的讀取、回退與 hook 偵測驗證通過');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// husky 式 hook：.husky/_ 被 ignore，新 worktree 缺檔時 pre-commit 必失敗；同步後應可提交；formatter 改檔時應自動重試
const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-wt-'));
try {
  const r = path.join(tmp2, 'repo');
  const w = path.join(tmp2, 'wt');
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@t'];
  fs.mkdirSync(path.join(r, '.husky'), { recursive: true });
  fs.writeFileSync(path.join(r, '.gitignore'), '.husky/_/\n');
  fs.writeFileSync(path.join(r, '.husky', 'pre-commit'),
    '#!/bin/sh\n. "$(dirname -- "$0")/_/husky.sh"\nif [ -f fmt.txt ] && ! grep -q "!\$" fmt.txt; then echo "!" >> fmt.txt; exit 1; fi\n', { mode: 0o755 });
  fs.writeFileSync(path.join(r, 'fmt.txt'), 'x!\n');
  git(r, 'init', '-q');
  git(r, 'config', 'core.hooksPath', '.husky');
  git(r, ...id, 'add', '.');
  git(r, ...id, 'commit', '-qn', '-m', 'init');
  fs.mkdirSync(path.join(r, '.husky', '_'));
  fs.writeFileSync(path.join(r, '.husky', '_', 'husky.sh'), ':\n');
  git(r, 'worktree', 'add', '-q', '-b', 'b2', w);

  const bare = commitWithHookRetry(r, w, ['-m', 'bare', '--allow-empty'], { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' });
  assert.strictEqual(bare.ok, true, '同步 .husky/_ 後 pre-commit 應通過');
  assert(fs.existsSync(path.join(w, '.husky', '_', 'husky.sh')), '應複製 hook 資產');
  assert.strictEqual(execFileSync('git', ['-C', w, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '', '複製資產不得弄髒 worktree');
  assert.deepStrictEqual(syncWorktreeHookAssets(r, w), [], '已存在時不重複同步');

  fs.writeFileSync(path.join(w, 'fmt.txt'), 'changed\n');
  git(w, 'add', '-A');
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const fmt = commitWithHookRetry(r, w, ['-m', 'fmt'], env);
  assert.strictEqual(fmt.ok, true, 'Hook 自動修正檔案後應重試成功');
  assert.strictEqual(fmt.attempts, 2);
  console.log('  ✅ Worktree pre-commit 資產同步與 Hook 自動修正重試驗證通過');
} finally {
  fs.rmSync(tmp2, { recursive: true, force: true });
}
