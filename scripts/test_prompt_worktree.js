const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { resolvePromptRoot, readPromptDoc, scanPromptGithubInfo, hasPreCommitHook } = require('../src/server/services/promptWorkspace');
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
