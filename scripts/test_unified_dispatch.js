#!/usr/bin/env node
/**
 * test_unified_dispatch.js
 * 驗證統一開工引擎（Desktop AI 哨兵 + 本機 CLI 雙軌協同）、即時運作中模型盤點與活分配 Failover
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const vm = require('node:vm');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runUnitTests() {
  const root = path.resolve(__dirname, '..');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-unified-unit-'));
  const prevDataDir = process.env.TASK_DASHBOARD_DATA_DIR;
  process.env.TASK_DASHBOARD_DATA_DIR = tempDir;

  try {
    const dispatchRouter = require(path.join(root, 'src/server/services/dispatchRouter'));
    const gate = require(path.join(root, 'scripts/watch-task-gate'));

    // 1. resolveEffectiveDispatchMode
    assert.equal(dispatchRouter.resolveEffectiveDispatchMode({ enableCliAgent: false }), 'desktop_ai');
    assert.equal(dispatchRouter.resolveEffectiveDispatchMode({ enableCliAgent: true }), 'cli');
    assert.equal(dispatchRouter.resolveEffectiveDispatchMode({ dispatchMode: 'hybrid', enableCliAgent: true }), 'hybrid');

    // 2. watch-task-gate isSentinelAgentMatch with Auto, cli:*, sentinel:*
    assert.equal(gate.isSentinelAgentMatch('Auto', 'antigravity'), true, 'Auto 應允許任何哨兵匹配');
    assert.equal(gate.isSentinelAgentMatch('cli:default', 'antigravity'), false, 'cli:default 不可由哨兵認領');
    assert.equal(gate.isSentinelAgentMatch('CLI', 'copilot'), false, 'CLI 不可由哨兵認領');
    assert.equal(
      gate.isSentinelAgentMatch('sentinel:antigravity:gemini-4-carbon:lease-1', 'antigravity', 'gemini-4-carbon', 'antigravity:gemini-4-carbon:lease-1'),
      true,
      '精準 sentinel:<claimerId> 應只匹配對應哨兵'
    );
    assert.equal(
      gate.isSentinelAgentMatch('sentinel:claude:sonnet:lease-9', 'antigravity', 'gemini-4-carbon', 'antigravity:gemini-4-carbon:lease-1'),
      false,
      '不同平台與 claimerId 的 sentinel: 目標不應匹配'
    );

    // 3. findActionableTask 驗證 dispatchRoute 優先窗與 cli: 鎖定防搶單
    fs.writeFileSync(path.join(tempDir, 'projects.json'), JSON.stringify([{ id: 'p1', name: 'p1', path: tempDir }]));
    fs.writeFileSync(path.join(tempDir, 'settings.json'), JSON.stringify({ dispatchMode: 'hybrid', enableCliAgent: true }));

    const nowIso = new Date().toISOString();
    fs.writeFileSync(path.join(tempDir, 'tasks.json'), JSON.stringify([
      {
        id: 'TASK-CLI-CLAIMED',
        title: 'CLI running',
        project: 'p1',
        status: 'in_progress',
        assignee: 'Auto',
        claimedBy: `cli:copilot-${process.pid}`,
        claimedAt: nowIso
      },
      {
        id: 'TASK-OTHER-SENTINEL',
        title: 'Routed to another sentinel',
        project: 'p1',
        status: 'in_progress',
        assignee: 'Auto',
        dispatchRoute: {
          channel: 'desktop_ai',
          targetClaimerId: 'other-sentinel:lease-xyz',
          routedAt: nowIso
        }
      }
    ]));
    assert.equal(gate.findActionableTask(), null, '已被 CLI 認領或尚在目標哨兵 12 秒專屬窗口之任務不得被搶單');

    fs.writeFileSync(path.join(tempDir, 'tasks.json'), JSON.stringify([
      {
        id: 'TASK-AUTO-OK',
        title: 'Auto task ready',
        project: 'p1',
        status: 'in_progress',
        assignee: 'Auto'
      }
    ]));
    const picked = gate.findActionableTask();
    assert(picked && picked.id === 'TASK-AUTO-OK', 'Auto 任務應可被線上哨兵認領');

    // 4. decideTaskDispatch 活分配評分與離線回退
    const mockRegistry = {
      idleSentinels: [
        {
          id: 'sentinel:agy-fast',
          channel: 'desktop_ai',
          provider: 'antigravity',
          targetAgent: 'antigravity',
          model: 'gemini-4-carbon',
          label: 'antigravity · gemini-4-carbon',
          tiers: [],
          pid: process.pid,
          claimerId: 'agy-fast',
          status: 'idle'
        }
      ],
      busyDesktopAgents: [],
      readyCliWorkers: [
        {
          id: 'cli:default',
          channel: 'cli',
          provider: 'copilot',
          command: 'copilot',
          model: '',
          label: 'CLI · copilot',
          isConfiguredDefault: true,
          installed: true,
          available: true,
          activeCount: 0,
          quotaRemaining: 28,
          dailyCap: 30,
          status: 'idle'
        }
      ]
    };

    const decisionAuto = dispatchRouter.decideTaskDispatch(
      { id: 'T-1', title: 'UI polish', description: 'short', status: 'in_progress', assignee: 'Auto' },
      { settings: { dispatchMode: 'hybrid', enableCliAgent: true }, liveRegistry: mockRegistry }
    );
    assert.equal(decisionAuto.action, 'sentinel', 'Hybrid + Auto 有待命哨兵時應優先指派待命哨兵');
    assert.equal(decisionAuto.worker.id, 'sentinel:agy-fast');

    const decisionOfflineFamily = dispatchRouter.decideTaskDispatch(
      { id: 'T-2', title: 'Backend tweak', description: 'short', status: 'in_progress', assignee: 'Claude' },
      { settings: { dispatchMode: 'hybrid', enableCliAgent: true }, liveRegistry: mockRegistry }
    );
    assert.notEqual(decisionOfflineFamily.action, 'none', '目標家族離線時 Hybrid 應自動補位至現有線上模型');
    assert.equal(decisionOfflineFamily.fallbackFromOfflineTarget, 'Claude');

    // 明確指定 Antigravity 時：無空閒 Antigravity 哨兵或處於 CLI 模式亦不得被 CLI 搶單接手
    const noSentinelRegistry = { idleSentinels: [], busyDesktopAgents: [], readyCliWorkers: mockRegistry.readyCliWorkers };
    const decisionExplicitAgyOffline = dispatchRouter.decideTaskDispatch(
      { id: 'T-3', title: 'Antigravity only', description: 'short', status: 'in_progress', assignee: 'Antigravity', assignedAgent: 'Antigravity' },
      { settings: { dispatchMode: 'hybrid', enableCliAgent: true }, liveRegistry: noSentinelRegistry }
    );
    assert.equal(decisionExplicitAgyOffline.action, 'none', '明確指定 Antigravity 時即使哨兵離線也不得改派 CLI');

    const decisionExplicitAgyOnline = dispatchRouter.decideTaskDispatch(
      { id: 'T-4', title: 'Antigravity online', description: 'short', status: 'in_progress', assignee: 'Antigravity', assignedAgent: 'Antigravity' },
      { settings: { dispatchMode: 'hybrid', enableCliAgent: true }, liveRegistry: mockRegistry }
    );
    assert.equal(decisionExplicitAgyOnline.action, 'sentinel');
    assert.equal(decisionExplicitAgyOnline.failoverMs, 0, '明確指定 Antigravity 時不得設定轉派 CLI 之 Failover 計時器');

    const decisionCliModeExplicitAgy = dispatchRouter.decideTaskDispatch(
      { id: 'T-5', title: 'Antigravity in CLI mode', description: 'short', status: 'in_progress', assignee: 'Antigravity', assignedAgent: 'Antigravity' },
      { settings: { dispatchMode: 'cli', enableCliAgent: true }, liveRegistry: noSentinelRegistry }
    );
    assert.equal(decisionCliModeExplicitAgy.action, 'none', '純 CLI 模式下明確指定 Antigravity 亦不得被 CLI 強行接手');

    console.log('  ✅ 單元測試：dispatchRouter 評分、Auto/cli:/sentinel: 過濾與防搶單通過');
  } finally {
    if (prevDataDir === undefined) delete process.env.TASK_DASHBOARD_DATA_DIR;
    else process.env.TASK_DASHBOARD_DATA_DIR = prevDataDir;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function runIntegrationTests() {
  const root = path.resolve(__dirname, '..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'td-unified-e2e-'));
  const dataDir = path.join(temp, 'data');
  const projectDir = path.join(temp, 'project');
  const binDir = path.join(temp, 'bin');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });

  // 初始化 Git Repo
  execFileSync('git', ['init', '-b', 'main'], { cwd: projectDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: projectDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: projectDir, stdio: 'ignore' });
  fs.writeFileSync(path.join(projectDir, 'README.md'), 'init\n');
  fs.mkdirSync(path.join(projectDir, 'scripts'));
  fs.writeFileSync(path.join(projectDir, 'scripts', 'harness_check.sh'), 'echo independent-validation-passed\n');
  execFileSync('git', ['add', '.'], { cwd: projectDir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'chore: init'], { cwd: projectDir, stdio: 'ignore' });

  const cliMarkerFile = path.join(temp, 'cli-invocations.jsonl');
  const copilotStub = path.join(binDir, 'copilot');
  fs.writeFileSync(copilotStub, `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
fs.appendFileSync(${JSON.stringify(cliMarkerFile)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd(), ts: Date.now() }) + '\\n');
fs.writeFileSync(path.join(process.cwd(), 'unified-cli-output.txt'), 'generated by cli stub\\n');
process.stdout.write('Done\\nnpm test PASS (Exit Code: 0)\\n');
`, { mode: 0o755 });

  const claudeStub = path.join(binDir, 'claude');
  fs.writeFileSync(claudeStub, `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
fs.appendFileSync(${JSON.stringify(cliMarkerFile)}, JSON.stringify({ tool: 'claude', argv: process.argv.slice(2) }) + '\\n');
fs.writeFileSync(path.join(process.cwd(), 'claude-cli-output.txt'), 'generated by claude stub\\n');
process.stdout.write('Done\\nnpm test PASS (Exit Code: 0)\\n');
`, { mode: 0o755 });

  fs.writeFileSync(path.join(dataDir, 'projects.json'), JSON.stringify([
    { id: 'unified-proj', name: 'unified-proj', path: projectDir }
  ]));
  fs.writeFileSync(path.join(dataDir, 'tasks.json'), JSON.stringify([
    {
      id: 'TASK-BUSY-DESKTOP',
      title: 'Busy desktop task',
      project: 'unified-proj',
      status: 'in_progress',
      assignee: 'Claude',
      claimedBy: `claude:lease-busy-${process.pid}`,
      claimedAt: new Date().toISOString(),
      dispatchRoute: { channel: 'desktop_ai', model: 'claude-sonnet-4.6' }
    }
  ]));
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({
    dispatchMode: 'hybrid',
    enableCliAgent: true,
    cliCommand: `${copilotStub} --model gpt-5.3-codex`,
    autoTriggerOnInProgress: true,
    sentinelFailoverSeconds: 20,
    initialized: true
  }));

  // 啟動一個長期存活但不會認領 tasks.json 的 dummy 進程作為模擬線上哨兵 PID
  const dummySentinelProc = spawn(process.execPath, ['-e', 'setInterval(() => {}, 5000)'], {
    stdio: 'ignore'
  });
  const sentinelLockPath = path.join(dataDir, 'sentinel-antigravity-gemini-4-carbon.lock');
  fs.writeFileSync(sentinelLockPath, JSON.stringify({
    pid: dummySentinelProc.pid,
    startedAt: new Date().toISOString(),
    targetAgent: 'antigravity',
    model: 'gemini-4-carbon',
    label: 'Antigravity · Gemini 4',
    tiers: [],
    claimerId: 'antigravity:gemini-4-carbon:lease-live1'
  }, null, 2));

  const reservation = net.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  await sleep(100);

  const server = spawn(process.execPath, [path.join(root, 'src/server/server.js')], {
    env: {
      ...process.env,
      HOME: temp,
      PATH: `${binDir}:${process.env.PATH || ''}`,
      PORT: String(port),
      TASK_DASHBOARD_DATA_DIR: dataDir
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let diagnostics = '';
  server.stdout.on('data', chunk => { diagnostics += chunk; });
  server.stderr.on('data', chunk => { diagnostics += chunk; });

  const base = `http://127.0.0.1:${port}`;
  async function waitFor(check, label, maxLoops = 150) {
    for (let i = 0; i < maxLoops; i++) {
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

    // Test 1: GET /api/agents/live 盤點運作中模型
    const liveRes = await fetch(base + '/api/agents/live');
    assert.equal(liveRes.status, 200);
    const live = await liveRes.json();
    assert.equal(live.dispatchMode, 'hybrid');
    assert.equal(live.idleSentinels.length, 1, '應偵測到 1 位線上待命哨兵');
    assert.equal(live.idleSentinels[0].model, 'gemini-4-carbon');
    assert.equal(live.busyDesktopAgents.length, 1, '應偵測到 1 位忙碌中 Desktop Agent');
    assert.equal(live.busyDesktopAgents[0].busyTaskId, 'TASK-BUSY-DESKTOP');
    assert(live.readyCliWorkers.some(w => w.provider === 'copilot' && w.available), '應偵測到本機就緒 copilot CLI');
    assert(live.readyCliWorkers.some(w => w.provider === 'claude' && w.available), '應偵測到本機就緒 claude CLI');

    // Test 2: Hybrid + Auto + 有閒置哨兵 -> 優先路由給哨兵，不觸發 CLI
    const autoTaskRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Hybrid route to idle sentinel',
        description: 'Should wait for sentinel without spawning CLI',
        project: 'unified-proj',
        status: 'in_progress',
        assignee: 'Auto'
      })
    });
    assert.equal(autoTaskRes.status, 201);
    const autoTask = await autoTaskRes.json();
    assert.equal(autoTask.dispatchRoute?.channel, 'desktop_ai', '有待命哨兵時應優先派給 desktop_ai');
    assert.equal(autoTask.dispatchRoute?.targetClaimerId, 'antigravity:gemini-4-carbon:lease-live1');
    await sleep(400);
    assert.equal(fs.existsSync(cliMarkerFile), false, '路由給待命哨兵時不得重複啟動 CLI');

    // 先將該卡退回 todo 以釋放哨兵窗口進行後續測試
    await fetch(`${base}/api/tasks/${encodeURIComponent(autoTask.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'todo' })
    });

    // Test 2b: Hybrid 模式明確指定 Antigravity 且無其他 CLI 搶單時，即使逾時也不得由 CLI 接手
    const cliLinesBeforeAgy = fs.existsSync(cliMarkerFile) ? fs.readFileSync(cliMarkerFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    await fetch(base + '/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dispatchMode: 'hybrid', sentinelFailoverSeconds: 1 })
    });
    const agyTaskRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Explicit Antigravity task must not failover to CLI',
        description: 'Must wait for Antigravity sentinel only',
        project: 'unified-proj',
        status: 'in_progress',
        assignee: 'Antigravity',
        assignedAgent: 'Antigravity',
        workspaceMode: 'in_place'
      })
    });
    assert.equal(agyTaskRes.status, 201);
    const agyTask = await agyTaskRes.json();
    assert.equal(agyTask.dispatchRoute?.channel, 'desktop_ai');
    await sleep(1400);
    const cliLinesAfterAgy = fs.existsSync(cliMarkerFile) ? fs.readFileSync(cliMarkerFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    assert.equal(cliLinesAfterAgy, cliLinesBeforeAgy, '明確指定 Antigravity 之任務不得於 Failover 逾時後改派 CLI');
    await fetch(`${base}/api/tasks/${encodeURIComponent(agyTask.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'todo' })
    });

    // Test 3: 明確指定 cli:claude -> 立即使用 claudeStub 執行且寫入 cli: 租約與保留 assignedAgent
    const explicitCliRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Hybrid explicit CLI claude execution',
        description: 'Run claude cli worker directly',
        project: 'unified-proj',
        status: 'in_progress',
        assignee: 'cli:claude',
        workspaceMode: 'in_place'
      })
    });
    assert.equal(explicitCliRes.status, 201);
    const explicitCliTask = await explicitCliRes.json();

    await waitFor(async () => {
      const tasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const t = tasks.find(x => x.id === explicitCliTask.id);
      return t && t.status === 'review';
    }, 'explicit cli:claude task promotion to review');

    const tasksAfterCli = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
    const doneCliTask = tasksAfterCli.find(x => x.id === explicitCliTask.id);
    assert.equal(doneCliTask.assignedAgent, 'cli:claude', '必須保留原始指派目標 assignedAgent');
    assert.equal(doneCliTask.dispatchRoute?.channel, 'cli');
    assert(String(doneCliTask.claimedBy || '').startsWith('cli:'), 'CLI 啟動後必須持有 cli:* 租約鎖防止哨兵搶單');
    assert(doneCliTask.modifiedFiles.includes('claude-cli-output.txt'), '應由 claudeStub 產出檔案');

    // Test 4: 哨兵逾時未認領自動 Failover 至本機 CLI
    const updateFailoverRes = await fetch(base + '/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dispatchMode: 'hybrid', sentinelFailoverSeconds: 1 })
    });
    assert.equal(updateFailoverRes.status, 200);

    const failoverTaskRes = await fetch(base + '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Hybrid failover from unresponsive sentinel to CLI',
        description: 'Dummy sentinel never claims, so CLI should take over after 1s',
        project: 'unified-proj',
        status: 'in_progress',
        assignee: 'Auto',
        workspaceMode: 'in_place'
      })
    });
    assert.equal(failoverTaskRes.status, 201);
    const failoverTask = await failoverTaskRes.json();
    assert.equal(failoverTask.dispatchRoute?.channel, 'desktop_ai', '初始應先嘗試路由給線上哨兵');

    await waitFor(async () => {
      const tasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const t = tasks.find(x => x.id === failoverTask.id);
      return t && t.status === 'review';
    }, 'failover task auto-promotion to review via CLI', 120);

    const tasksAfterFailover = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
    const completedFailover = tasksAfterFailover.find(x => x.id === failoverTask.id);
    assert(completedFailover.executionLog.includes('[Live Failover]'), '日誌應記錄哨兵逾時自動轉派軌跡');
    assert.equal(completedFailover.dispatchRoute?.channel, 'cli', 'Failover 後 dispatchRoute 應切換為 cli');
    assert(completedFailover.modifiedFiles.includes('unified-cli-output.txt'), '應由 copilotStub 完成實作並推進 review');

    console.log('  ✅ 端對端測試：即時模型盤點、雙軌優先路由、防搶單租約鎖與逾時自動 Failover 通過');
  } finally {
    try { dummySentinelProc.kill('SIGKILL'); } catch (_) {}
    try { server.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch (_) {}
  }
}

async function runFrontendTests() {
  const root = path.resolve(__dirname, '..');
  const appJs = fs.readFileSync(path.join(root, 'src/public/modules/app.js'), 'utf8');
  const dispatchJs = fs.readFileSync(path.join(root, 'src/public/modules/dispatchEngine.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(root, 'src/public/index.html'), 'utf8');

  assert(indexHtml.includes('id="tabBtnHybrid"'), 'index.html 必須包含雙軌協同分頁按鈕');
  assert(indexHtml.includes('id="engineLiveWorkersPanel"'), 'index.html 必須包含即時模型盤點面板');
  assert(indexHtml.includes('id="settingSentinelModel"'), 'index.html 必須包含哨兵模型輸入框');
  assert(indexHtml.includes('id="formAssigneeLiveHint"'), 'index.html 必須包含指派即時狀態提示');

  // 驗證 renderCliAgentBadge 在 hybrid / cli / desktop_ai 三模式下之徽章文案
  const fnStart = appJs.indexOf('function renderCliAgentBadge()');
  assert(fnStart !== -1, 'app.js 必須存在 renderCliAgentBadge');
  let depth = 0;
  let fnEnd = -1;
  for (let i = appJs.indexOf('{', fnStart); i < appJs.length; i++) {
    if (appJs[i] === '{') depth++;
    else if (appJs[i] === '}') {
      depth--;
      if (depth === 0) { fnEnd = i + 1; break; }
    }
  }
  const badgeCode = appJs.slice(fnStart, fnEnd);
  const modeTextEl = { innerText: '' };
  const offlineEl = { classList: { toggle: () => {} } };
  const btnEl = { title: '' };
  const ctx = vm.createContext({
    settings: { dispatchMode: 'hybrid', enableCliAgent: true, cliCommand: 'copilot', activeSentinels: [] },
    apiFailStreak: 0,
    document: {
      getElementById: id => id === 'headerEngineModeText' ? modeTextEl : (id === 'headerEngineOfflineBadge' ? offlineEl : btnEl)
    }
  });
  vm.runInContext(badgeCode, ctx);
  ctx.renderCliAgentBadge();
  assert.equal(modeTextEl.innerText, '雙軌協同');

  ctx.settings.activeSentinels = [{ targetAgent: 'antigravity', pid: 12345 }];
  ctx.renderCliAgentBadge();
  assert.equal(modeTextEl.innerText, '雙軌 · 1 哨兵 + CLI');

  ctx.settings.dispatchMode = 'cli';
  ctx.renderCliAgentBadge();
  assert.equal(modeTextEl.innerText, 'CLI');

  // 驗證 dispatchEngine.js renderLiveAssigneeSelect 動態選單輸出
  const strippedDispatch = dispatchJs
    .replace(/import\s+\{[^}]+\}\s+from\s+["'][^"']+["'];\s*/g, '')
    .replace(/export\s+(async\s+)?function\s+/g, '$1function ');
  const selectEl = { innerHTML: '', value: '' };
  const hintEl = { className: '', textContent: '', innerHTML: '' };
  let lucideCreateCount = 0;
  const engineCtx = vm.createContext({
    settings: {
      dispatchMode: 'hybrid',
      enableCliAgent: true,
      cliCommand: 'copilot',
      liveAgents: {
        idleSentinels: [{ id: 'sentinel:agy1', provider: 'antigravity', label: 'antigravity · gemini-4-carbon', pid: 4321, status: 'idle' }],
        busyDesktopAgents: [{ id: 'sentinel:agy2', provider: 'claude', label: 'claude · sonnet', busyTaskId: 'TASK-999', status: 'busy' }],
        readyCliWorkers: [{ id: 'cli:default', provider: 'copilot', command: 'copilot', label: 'CLI · copilot', isConfiguredDefault: true, available: true, quotaRemaining: 29, dailyCap: 30 }]
      }
    },
    setSettings: val => { engineCtx.settings = val; },
    escapeHtml: s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    window: {
      lucide: {
        createIcons: () => { lucideCreateCount++; }
      }
    },
    document: {
      getElementById: id => id === 'formAssignee' ? selectEl : (id === 'formAssigneeLiveHint' ? hintEl : null)
    }
  });
  vm.runInContext(strippedDispatch, engineCtx);
  engineCtx.renderLiveAssigneeSelect('Auto');
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert(selectEl.innerHTML.includes('value="Auto"'), '動態下拉選單必須包含 Auto 自動活分配');
  assert(selectEl.innerHTML.includes('value="sentinel:agy1"'), '動態下拉選單必須包含線上運作中哨兵');
  assert(selectEl.innerHTML.includes('value="cli:default"'), '動態下拉選單必須包含本機就緒 CLI');
  assert(!emojiRegex.test(selectEl.innerHTML), '執行 Agent 下拉選單選項與分組標題不得包含 emoji');
  assert(hintEl.textContent.includes('雙軌活分配已就緒'), '提示文字應反映目前運作中哨兵與 CLI 數量');
  assert(!emojiRegex.test(hintEl.innerHTML), '執行 Agent 即時狀態提示不得包含 emoji');
  assert(hintEl.innerHTML.includes('data-lucide="zap"'), 'Auto 雙軌提示應使用既有 Lucide zap 圖示');
  assert(lucideCreateCount >= 1, '更新即時狀態提示後應觸發 window.lucide.createIcons()');

  selectEl.value = 'cli:default';
  engineCtx.updateAssigneeLiveHint();
  assert(hintEl.innerHTML.includes('data-lucide="terminal"'), 'CLI 選項提示應使用既有 Lucide terminal 圖示');
  assert(!emojiRegex.test(hintEl.innerHTML), 'CLI 選項提示不得包含 emoji');

  selectEl.value = 'sentinel:agy2';
  engineCtx.updateAssigneeLiveHint();
  assert(hintEl.innerHTML.includes('data-lucide="alert-circle"'), '忙碌中哨兵提示應使用既有 Lucide alert-circle 圖示');
  assert(!emojiRegex.test(hintEl.innerHTML), '忙碌中哨兵提示不得包含 emoji');

  selectEl.value = 'Codex';
  engineCtx.updateAssigneeLiveHint();
  assert(hintEl.innerHTML.includes('data-lucide="alert-triangle"'), '無線上實例提示應使用既有 Lucide alert-triangle 圖示');
  assert(!emojiRegex.test(hintEl.innerHTML), '無線上實例提示不得包含 emoji');

  // 驗證舊指派 fallback 選項亦不含 emoji
  engineCtx.renderLiveAssigneeSelect('LegacyAgent');
  assert(!emojiRegex.test(selectEl.innerHTML), '舊指派與離線 fallback 選項不得包含 emoji');

  console.log('  ✅ 前端模組測試：雙軌模式徽章、即時模型選單與提示文字驗證通過');
}

(async () => {
  console.log('🧪 執行統一開工引擎與即時活分配測試...');
  await runUnitTests();
  await runIntegrationTests();
  await runFrontendTests();
  console.log('🎉 test_unified_dispatch.js 全部通過！');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
