const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');

const { collectGitDiff } = require('../src/server/services/gitService');

const root = path.resolve(__dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function git(dir, args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

async function runUnitTest() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'td-wt-diff-unit-'));
  const repo = path.join(temp, 'repo');
  const wt = path.join(temp, 'repo.worktrees', 'TASK-100');
  fs.mkdirSync(repo, { recursive: true });

  try {
    git(repo, ['init', '-q', '-b', 'main']);
    git(repo, ['config', 'user.email', 'test@example.com']);
    git(repo, ['config', 'user.name', 'Test User']);
    fs.writeFileSync(path.join(repo, 'README.md'), 'init\n');
    git(repo, ['add', 'README.md']);
    git(repo, ['commit', '-q', '-m', 'chore: init']);
    const baseCommit = git(repo, ['rev-parse', 'HEAD']);

    git(repo, ['worktree', 'add', '-q', '-b', 'td/TASK-100', wt, baseCommit]);

    // 1. Committed change inside worktree
    fs.writeFileSync(path.join(wt, 'committed.js'), 'export const a = 1;\n');
    git(wt, ['add', 'committed.js']);
    git(wt, ['commit', '-q', '-m', 'feat: add committed.js']);

    // 2. Uncommitted tracked modification inside worktree
    fs.writeFileSync(path.join(wt, 'README.md'), 'init\nupdated in wt\n');

    // 3. Untracked file inside worktree
    fs.writeFileSync(path.join(wt, 'untracked.txt'), 'new untracked file\n');

    const { files, diff } = await new Promise(resolve => {
      collectGitDiff(wt, process.env, (m, d) => resolve({ files: m, diff: d }), {
        baseCommit,
        baseBranch: 'main'
      });
    });

    assert(files.includes('committed.js'), `應包含 worktree 已提交檔案 committed.js，實際: ${JSON.stringify(files)}`);
    assert(files.includes('README.md'), `應包含 worktree 未提交變更 README.md，實際: ${JSON.stringify(files)}`);
    assert(files.includes('untracked.txt'), `應包含 worktree 未追蹤檔案 untracked.txt，實際: ${JSON.stringify(files)}`);
    assert(diff.includes('committed.js') && diff.includes('export const a = 1;'), 'Diff 必須包含 committed.js 內容');
    assert(diff.includes('updated in wt'), 'Diff 必須包含 README.md 變更內容');
    assert(diff.includes('new untracked file'), 'Diff 必須包含 untracked.txt 內容');
    console.log('  ✅ Unit: collectGitDiff 混合已提交 + 未提交 + 未追蹤變更完整擷取通過');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function runApiIntegrationTest() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'td-wt-diff-api-'));
  const dataDir = path.join(temp, 'data');
  const repo = path.join(temp, 'repo');
  fs.mkdirSync(dataDir);
  fs.mkdirSync(repo);

  git(repo, ['init', '-q', '-b', 'main']);
  git(repo, ['config', 'user.email', 'test@example.com']);
  git(repo, ['config', 'user.name', 'Test User']);
  fs.writeFileSync(path.join(repo, 'app.js'), 'console.log("v1");\n');
  git(repo, ['add', 'app.js']);
  git(repo, ['commit', '-q', '-m', 'chore: init']);

  fs.writeFileSync(path.join(dataDir, 'tasks.json'), '[]');
  fs.writeFileSync(path.join(dataDir, 'projects.json'), JSON.stringify([
    { id: 'wt-proj', name: 'wt-proj', path: repo }
  ]));
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({
    enableCliAgent: false,
    initialized: true
  }));

  const reservation = net.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  await sleep(100);

  const server = spawn(process.execPath, [path.join(root, 'src/server/server.js')], {
    env: { ...process.env, HOME: temp, PORT: String(port), TASK_DASHBOARD_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let diagnostics = '';
  server.stdout.on('data', c => { diagnostics += c; });
  server.stderr.on('data', c => { diagnostics += c; });

  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + '/api/settings')).ok) break;
      } catch (_) {}
      await sleep(100);
    }

    // 1. 建立並啟動 worktree 任務
    const created = await (await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Worktree Diff 擷取驗證',
        project: 'wt-proj',
        status: 'in_progress',
        workspaceMode: 'worktree'
      })
    })).json();

    assert(created.worktreePath && fs.existsSync(created.worktreePath), '應建立隔離 worktreePath');

    // 在 worktree 內提交 1 個檔案 + 修改 app.js + 新增 untracked 檔案
    fs.writeFileSync(path.join(created.worktreePath, 'committed-feature.js'), 'module.exports = 42;\n');
    git(created.worktreePath, ['add', 'committed-feature.js']);
    git(created.worktreePath, ['commit', '-q', '-m', 'feat: committed inside worktree']);
    fs.writeFileSync(path.join(created.worktreePath, 'app.js'), 'console.log("v2");\n');
    fs.writeFileSync(path.join(created.worktreePath, 'extra-new.txt'), 'untracked in wt\n');

    // 2. 進行中時呼叫 GET /api/tasks/:id/diff 與 /git-status 應即時抓到 worktree 變更
    const liveDiffRes = await (await fetch(base + `/api/tasks/${created.id}/diff`)).json();
    assert(liveDiffRes.diff.includes('committed-feature.js'), `in_progress 即時 GET /diff 應含 worktree 已提交變更，實際: ${liveDiffRes.diff}`);
    assert(liveDiffRes.diff.includes('untracked in wt'), 'in_progress 即時 GET /diff 應含未追蹤變更');

    // 3. 推進 review：PUT /api/tasks/:id 回應當下即須包含完整 diff 與 modifiedFiles（無非同步空白競態）
    const putRes = await (await fetch(base + `/api/tasks/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        executionLog: '### Phase 3: npm test PASS (Exit Code: 0)'
      })
    })).json();

    assert(Array.isArray(putRes.modifiedFiles) && putRes.modifiedFiles.includes('committed-feature.js'), `PUT 回應應即時包含 committed-feature.js，實際: ${JSON.stringify(putRes.modifiedFiles)}`);
    assert(putRes.modifiedFiles.includes('app.js') && putRes.modifiedFiles.includes('extra-new.txt'), 'PUT 回應應包含所有 worktree 異動檔案');
    assert(putRes.diff && putRes.diff.includes('module.exports = 42;') && putRes.diff.includes('untracked in wt'), 'PUT 回應當下應直接包含完整 worktree diff');

    // 4. 即使把 worktree 全部 commit 乾淨，/git-status 仍須辨識出相對於 baseCommit 的差異
    git(created.worktreePath, ['add', '-A']);
    git(created.worktreePath, ['commit', '-q', '-m', 'feat: commit remaining changes']);
    const gitStatusRes = await (await fetch(base + `/api/tasks/${created.id}/git-status`)).json();
    assert.equal(gitStatusRes.hasDiff, true, 'Worktree 全部已提交後 /git-status 仍應回報 hasDiff: true');
    assert(gitStatusRes.files.includes('committed-feature.js') && gitStatusRes.files.includes('extra-new.txt'), 'git-status 應列出 worktree 已提交變更清單');

    // 5. POST /generate-commit (force: true, useCli: false) 應擷取 worktree 已提交差異
    const genCommitRes = await (await fetch(base + `/api/tasks/${created.id}/generate-commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: true, useCli: false })
    })).json();
    assert.equal(genCommitRes.success, true, 'generate-commit 應成功');
    assert(
      (genCommitRes.body || '').includes('committed-feature.js') || (genCommitRes.body || '').includes('extra-new.txt'),
      `generate-commit 內文應涵蓋 worktree 已提交異動，實際: ${genCommitRes.body}`
    );

    console.log('  ✅ API: Worktree 即時 GET /diff、PUT review 無競態回傳 diff、/git-status 與 /generate-commit 已提交偵測通過');
  } finally {
    try { server.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch (_) {}
  }
}

(async () => {
  console.log('🧪 執行 Worktree Diff 擷取與同步回歸測試...');
  await runUnitTest();
  await runApiIntegrationTest();
  console.log('✅ test_worktree_diff.js 全部通過！');
})().catch(err => {
  console.error('❌ test_worktree_diff.js 失敗:', err);
  process.exit(1);
});
