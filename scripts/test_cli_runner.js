const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');

const {
  DEFAULT_CLI_COMMAND,
  tokenizeCliCommand,
  resolveCliInvocation,
  buildCliCommand
} = require('../src/server/services/cliRunner');

const root = path.resolve(__dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runUnitTests() {
  assert.equal(DEFAULT_CLI_COMMAND, 'copilot', '預設 CLI 指令應為 copilot');

  // 1. copilot task 模式：自動補齊 --allow-all / --no-ask-user / --trust-folder / --name / -p
  const taskInv = resolveCliInvocation('copilot', '實作任務內容', {
    mode: 'task',
    taskId: 'TASK-286',
    taskTitle: '連結 copilot'
  });
  assert.equal(taskInv.provider, 'copilot');
  assert(path.basename(taskInv.bin) === 'copilot', '執行檔應解析為 copilot');
  assert(taskInv.args.includes('--allow-all'), 'task 模式應自動補齊 --allow-all');
  assert(taskInv.args.includes('--no-ask-user'), 'task 模式應自動補齊 --no-ask-user');
  assert(taskInv.args.includes('--trust-folder'), 'task 模式應自動補齊 --trust-folder');
  const nameIdx = taskInv.args.indexOf('--name');
  assert(nameIdx !== -1 && taskInv.args[nameIdx + 1] === '[TASK-286] 連結 copilot', '應自動帶入任務名稱作為 session --name');
  const promptIdx = taskInv.args.indexOf('-p');
  assert(promptIdx !== -1 && taskInv.args[promptIdx + 1] === '實作任務內容', '應以 -p 傳入完整 prompt');

  // 2. copilot 附加自訂旗標與權限覆寫
  const customFlagInv = resolveCliInvocation('copilot --model gpt-5.3-codex --autopilot --allow-tool=shell(npm:*)', 'hello', {
    mode: 'task',
    taskId: 'TASK-999'
  });
  assert(customFlagInv.args.includes('--model') && customFlagInv.args.includes('gpt-5.3-codex'), '應保留使用者自訂 --model');
  assert(customFlagInv.args.includes('--autopilot'), '應保留使用者自訂 --autopilot');
  assert(!customFlagInv.args.includes('--allow-all'), '已指定 --allow-tool 時不應強制覆寫為 --allow-all');

  // 3. copilot 支援 {prompt} 佔位符與 --resume
  const placeholderInv = resolveCliInvocation('copilot --model claude-sonnet-4.5 -p {prompt}', 'hi $HOME', {
    mode: 'task',
    resumeSessionId: '90dc451f-4bdd-4a19-bc6e-b070911bb0c0'
  });
  assert.equal(placeholderInv.bin.endsWith('copilot'), true);
  assert(placeholderInv.args.includes('hi $HOME'), '{prompt} 佔位符應直接代入原生字串參數而不經 shell 展開');
  assert.equal(placeholderInv.args.filter(a => a === '-p').length, 1, '已提供 -p 時不得重複附加 -p');
  assert(placeholderInv.args.includes('--resume=90dc451f-4bdd-4a19-bc6e-b070911bb0c0'), '傳入 resumeSessionId 時應附加 --resume=<id>');
  assert(!placeholderInv.args.includes('--name'), 'resume 模式下不應附加 --name');

  // 4. copilot commit 模式：使用 --silent --no-ask-user --trust-folder -p，不附加 --allow-all
  const commitInv = resolveCliInvocation('copilot --model gpt-5.3-codex', 'generate commit', { mode: 'commit' });
  assert(commitInv.args.includes('--silent'), 'commit 模式應使用 --silent 避免輸出統計頁尾');
  assert(commitInv.args.includes('--no-ask-user'), 'commit 模式應帶入 --no-ask-user');
  assert(commitInv.args.includes('--trust-folder'), 'commit 模式應帶入 --trust-folder');
  assert(!commitInv.args.includes('--allow-all'), 'commit 模式不應附加 --allow-all');
  assert(!commitInv.args.includes('--name'), 'commit 模式不應附加 --name');
  assert.equal(commitInv.args[commitInv.args.indexOf('-p') + 1], 'generate commit');

  // 5. 既有 CLI (hermes / claude / agy / 引號自訂指令) 向下相容
  const hermesInv = resolveCliInvocation('hermes', 'task prompt');
  assert.equal(hermesInv.provider, 'hermes');
  assert.deepEqual(hermesInv.args, ['--yolo', '-z', 'task prompt']);

  const claudeInv = resolveCliInvocation('claude', 'task prompt');
  assert.equal(claudeInv.provider, 'claude');
  assert.deepEqual(claudeInv.args, ['-p', 'task prompt']);

  const agyInv = resolveCliInvocation('agy', 'task prompt');
  assert.equal(agyInv.provider, 'agy');
  assert.deepEqual(agyInv.args, ['task prompt']);

  const quotedCustom = resolveCliInvocation('"/usr/bin/node" "stub.js" success', 'hello');
  assert.equal(quotedCustom.bin, 'bash');
  assert.equal(quotedCustom.args[0], '-c');

  // 6. buildCliCommand 對 copilot 的字串組裝
  const builtCopilot = buildCliCommand('copilot', 'do "work"');
  assert(builtCopilot.startsWith('copilot --allow-all --no-ask-user --trust-folder -p "do \\"work\\""'), `Unexpected buildCliCommand: ${builtCopilot}`);
  const builtWithTool = buildCliCommand('copilot --yolo', 'run');
  assert(!builtWithTool.includes('--allow-all'), 'buildCliCommand 偵測到 --yolo 時不重複加 --allow-all');
  assert.deepEqual(tokenizeCliCommand('copilot --model "gpt 5"'), ['copilot', '--model', 'gpt 5']);
  assert.equal(tokenizeCliCommand('copilot && echo hi'), null);
}

async function runIntegrationTest() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'task-dashboard-copilot-cli-'));
  const dataDir = path.join(temp, 'data');
  const project = path.join(temp, 'repo');
  const binDir = path.join(temp, 'bin');
  const argsOutFile = path.join(temp, 'captured-args.json');
  const fakeUuid = '90dc451f-4bdd-4a19-bc6e-b070911bb0c0';

  fs.mkdirSync(dataDir);
  fs.mkdirSync(project);
  fs.mkdirSync(binDir);
  execFileSync('git', ['init', '-q', '-b', 'main', project]);
  execFileSync('git', ['-C', project, 'config', 'user.email', 'test@example.com']);
  execFileSync('git', ['-C', project, 'config', 'user.name', 'Test User']);
  fs.writeFileSync(path.join(project, 'README.md'), '# copilot cli test\n');
  fs.mkdirSync(path.join(project, 'scripts'));
  fs.writeFileSync(path.join(project, 'scripts', 'harness_check.sh'), 'echo independent-validation-passed\n');
  execFileSync('git', ['-C', project, 'add', 'README.md', 'scripts/harness_check.sh']);
  execFileSync('git', ['-C', project, 'commit', '-q', '-m', 'chore: init']);

  const copilotStub = path.join(binDir, 'copilot');
  fs.writeFileSync(copilotStub, `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
fs.writeFileSync(${JSON.stringify(argsOutFile)}, JSON.stringify(process.argv.slice(2), null, 2));
const copilotMode = process.env.COPILOT_STUB_MODE || 'pass';
fs.writeFileSync(path.join(process.cwd(), 'copilot-output.txt'), 'generated by copilot stub (' + copilotMode + ')\\n');
if (copilotMode === 'no-evidence') {
  process.stdout.write('Modified file directly without running verification checks.\\n');
} else if (copilotMode === 'failed-evidence') {
  process.stdout.write('Ran npm test\\nTest Suites: 1 failed, 0 passed\\nExit Code: 1\\n');
} else {
  process.stdout.write('Done\\nnpm test PASS (Exit Code: 0)\\n\\nResume     copilot --resume=${fakeUuid}\\n');
}
`, { mode: 0o755 });

  fs.writeFileSync(path.join(dataDir, 'tasks.json'), '[]');
  fs.writeFileSync(path.join(dataDir, 'projects.json'), JSON.stringify([
    { id: 'copilot-proj', name: 'copilot-proj', path: project }
  ]));
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({
    enableCliAgent: true,
    cliCommand: `${copilotStub} --model gpt-5.3-codex`,
    autoTriggerOnInProgress: true,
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
  server.stdout.on('data', chunk => { diagnostics += chunk; });
  server.stderr.on('data', chunk => { diagnostics += chunk; });

  const base = `http://127.0.0.1:${port}`;
  async function waitFor(check, label) {
    for (let i = 0; i < 200; i++) {
      if (server.exitCode !== null) throw new Error(`Server exited early: ${diagnostics}`);
      if (await check()) return;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for ${label}\n${diagnostics}`);
  }

  try {
    await waitFor(async () => {
      try {
        return (await fetch(base + '/api/settings')).ok;
      } catch (err) {
        if (err.cause?.code !== 'ECONNREFUSED') throw err;
        return false;
      }
    }, 'server startup');

    const createRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '驗證 Copilot CLI 開工引擎',
        description: '確認 Copilot CLI 非互動參數與 Session 綁定',
        project: 'copilot-proj',
        status: 'in_progress'
      })
    });
    assert(createRes.ok, `POST /api/tasks failed: ${createRes.status}`);
    const created = await createRes.json();

    await waitFor(async () => {
      const tasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const t = tasks.find(x => x.id === created.id);
      return t && t.status === 'review';
    }, 'copilot cli task promotion to review');

    const capturedArgs = JSON.parse(fs.readFileSync(argsOutFile, 'utf8'));
    assert(capturedArgs.includes('--model') && capturedArgs.includes('gpt-5.3-codex'), '實際啟動應傳遞自訂 --model');
    assert(capturedArgs.includes('--allow-all'), '實際啟動應傳遞 --allow-all');
    assert(capturedArgs.includes('--no-ask-user'), '實際啟動應傳遞 --no-ask-user');
    assert(capturedArgs.includes('--trust-folder'), '實際啟動應傳遞 --trust-folder');
    assert(capturedArgs.includes('-p'), '實際啟動應傳遞 -p');

    const tasksAfter = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
    const doneTask = tasksAfter.find(x => x.id === created.id);
    assert.equal(doneTask.conversationId, fakeUuid, '應從 Copilot CLI 輸出擷取 --resume UUID 並綁定至 conversationId');
    assert(Array.isArray(doneTask.modifiedFiles) && doneTask.modifiedFiles.includes('copilot-output.txt'), '應收集到 Copilot stub 產出的檔案變更');

    // 驗證 Slice 1: 即使 executionPlan 已填妥且 CLI 意外修改檔案，只要 requiresConfirmation === true，絕不推進至 review
    const unconfirmedRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '驗證需確認(grill-me)門禁防搶跑',
        description: '測試 requiresConfirmation: true 時即使有 executionPlan 與檔案異動也不得推入 review',
        project: 'copilot-proj',
        status: 'in_progress',
        requiresConfirmation: true,
        executionPlan: '1. 已有初步計劃但尚未點選確認並執行',
        tags: ['grill-me']
      })
    });
    assert(unconfirmedRes.ok, `POST unconfirmed task failed: ${unconfirmedRes.status}`);
    const unconfirmed = await unconfirmedRes.json();

    await waitFor(async () => {
      const tasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const t = tasks.find(x => x.id === unconfirmed.id);
      return t && t.executionLog && t.executionLog.includes('[Confirmation Gate]');
    }, 'unconfirmed task confirmation gate log');

    const unconfirmedAfter = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8')).find(x => x.id === unconfirmed.id);
    assert.equal(unconfirmedAfter.status, 'in_progress', 'requiresConfirmation=true 未確認前嚴禁因檔案異動推進至 review');
    assert.equal(unconfirmedAfter.requiresConfirmation, true, 'requiresConfirmation 必須維持 true');
    const unconfirmedArgs = JSON.parse(fs.readFileSync(argsOutFile, 'utf8'));
    const unconfirmedPrompt = unconfirmedArgs[unconfirmedArgs.indexOf('-p') + 1] || '';
    assert(!unconfirmedPrompt.includes('3. Review Promotion'), '待確認階段 Prompt 不得出現 Review Promotion 實作推進步驟');
    assert(unconfirmedPrompt.includes('嚴禁將 status 推進至 review'), '待確認階段 Prompt 必須明確禁止推進至 review');
    assert(unconfirmedPrompt.includes('pendingQuestions') && unconfirmedPrompt.includes('grill-me'), '待確認(grill-me)階段 Prompt 必須包含澄清提問指引');

    // CLI 摘要缺少證據且獨立驗證失敗時，不得推進至 review。
    const noEvidenceStub = path.join(binDir, 'copilot-no-evidence');
    fs.writeFileSync(noEvidenceStub, `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
fs.writeFileSync(path.join(process.cwd(), 'unverified-change.txt'), 'unverified edit\\n');
fs.writeFileSync(path.join(process.cwd(), 'scripts', 'harness_check.sh'), 'echo independent-validation-failed; exit 4\\n');
process.stdout.write('Modified file directly without running tests.\\n');
`, { mode: 0o755 });
    const settingsUpdateRes = await fetch(base + '/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enableCliAgent: true, cliCommand: noEvidenceStub, autoTriggerOnInProgress: true })
    });
    assert(settingsUpdateRes.ok, `POST /api/settings failed: ${settingsUpdateRes.status}`);

    const unverifiedRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '驗證 CLI 缺測試證據不得進 Review',
        description: '測試無驗證證據之 CLI 修改遭 GATE-001 攔截',
        project: 'copilot-proj',
        status: 'in_progress'
      })
    });
    assert(unverifiedRes.ok);
    const unverifiedTask = await unverifiedRes.json();

    await waitFor(async () => {
      const tasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const t = tasks.find(x => x.id === unverifiedTask.id);
      return t && t.executionLog && t.executionLog.includes('[Review Gate 攔截]');
    }, 'GATE-001 review gate rejection for unverified CLI run');

    const unverifiedAfter = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8')).find(x => x.id === unverifiedTask.id);
    assert.equal(unverifiedAfter.status, 'in_progress', '獨立驗證失敗之 CLI 修改不得推進至 review');
    assert(unverifiedAfter.executionLog.includes('independent-validation-failed'));
    assert(Array.isArray(unverifiedAfter.modifiedFiles) && unverifiedAfter.modifiedFiles.includes('unverified-change.txt'), '遭攔截時仍須保留 modifiedFiles 供檢視');
    const eventsLog = fs.readFileSync(path.join(dataDir, 'task-events.jsonl'), 'utf8');
    assert(eventsLog.includes('review_gate_rejected') && eventsLog.includes(unverifiedTask.id), '必須記錄 GATE-001 review_gate_rejected 事件');
  } finally {
    try { server.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch (_) {}
  }
}

(async () => {
  await runUnitTests();
  await runIntegrationTest();
  console.log('✅ test_cli_runner.js 全部通過（Copilot CLI 參數適配、Session UUID 擷取與開工引擎端對端測試）');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
