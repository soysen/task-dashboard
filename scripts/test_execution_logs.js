const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { runReviewVerification } = require('../src/server/services/reviewVerification');
const {
  formatStructuredExecutionLog,
  validateExecutionLog,
  calculateRiskDoor,
  autoAssembleExecutionReport
} = require('../src/server/feedbackManager');

const root = path.resolve(__dirname, '..');
const longOutput = 'BEGIN-DETAIL\n' + '執行細節 <script>alert("test")</script>\t✓\n'.repeat(5000) + 'END-DETAIL\n';
const stderrOutput = 'STDERR-DETAIL\nsecond error line\n';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function runFixture() {
  const fs = require('node:fs');
  const mode = process.argv[2];
  const prompt = process.argv[3];
  if (!prompt.includes('工作目錄、退出碼與實際 stdout/stderr')) {
    process.stderr.write('Missing execution evidence instructions\n');
    process.exitCode = 7;
    return;
  }
  if (mode === 'empty' || mode === 'log-write-error') return;
  if (mode === 'gate') {
    fs.writeFileSync('gate-result.txt', 'fixture change\n');
    process.stdout.write('已經依照需求完成修改，bash scripts/harness_check.sh 通過，但工具輸出未包含在摘要中。\n');
    return;
  }
  if (mode === 'gate-cli-failed') {
    fs.writeFileSync('gate-result.txt', 'fixture change\n');
    process.stdout.write('驗證過程顯示先前測試失敗。\nExit Code: 1\n');
    return;
  }
  if (mode === 'changes') fs.writeFileSync('result.txt', 'fixture change\n');
  const output = 'BEGIN-DETAIL\n' + '執行細節 <script>alert("test")</script>\t✓\n'.repeat(5000) + 'END-DETAIL\n';
  process.stdout.write((mode === 'early-error' ? 'HTTP 429\n' : '') + output, () => {
    process.stderr.write('STDERR-DETAIL\nsecond error line\n', () => {
      if (mode === 'failure') process.exitCode = 3;
    });
  });
}

async function main() {
  assert(Buffer.byteLength(longOutput) > 100 * 1024);
  const formatted = formatStructuredExecutionLog(longOutput + stderrOutput);
  assert(formatted.includes(longOutput + stderrOutput), 'Formatter must preserve every output character');
  assert(!formatted.includes('已檢閱架構規範文檔'), 'No fabricated pre-flight completion');
  assert(!formatted.includes('完成最小範圍'), 'No fabricated implementation completion');
  assert(formatted.includes('未提供驗證命令與結果'));
  assert.equal(formatStructuredExecutionLog(formatted), formatted, 'Formatting must be idempotent');
  assert(formatStructuredExecutionLog('\n  raw output \t\n\n').endsWith('\n  raw output \t\n\n'), 'Preserve leading/trailing whitespace');
  assert(formatStructuredExecutionLog('').includes('未提供前置檢閱細節'));
  assert(formatStructuredExecutionLog('raw', { phase1: 'read AGENTS.md', phase2: 'changed file', phase3: 'node test: exit 0' }).includes('node test: exit 0'));

  // Task 1.1: Slice Judge 二元驗收門禁單元斷言
  assert.equal(validateExecutionLog('').valid, false, 'Empty log must fail');
  assert.equal(validateExecutionLog('已完成修改').valid, false, 'Superficial single line log must fail');
  assert.equal(validateExecutionLog('修正完畢！').valid, false, 'Superficial short log must fail');
  assert.equal(validateExecutionLog('短字串未滿三十字元長度限制').valid, false, 'Sub-30 character log must fail');
  assert.equal(validateExecutionLog('這是一段超過三十個字的說明，但是裡面完全沒有任何測試結果與驗證指令證據').valid, false, 'Log without test evidence must fail');
  assert.equal(validateExecutionLog('這是一段超過三十個字的修復說明，已執行 npm test 通過，PASS 測試套件零回歸。').valid, true, 'Log with valid test evidence must pass');
  assert.equal(validateExecutionLog('### Phase 1: Pre-flight\n### Phase 2: Impl\n### Phase 3: Exit Code: 0').valid, true, 'Standard 3-phase log must pass');
  const html = fs.readFileSync(path.join(root, 'src/public/index.html'), 'utf8');
  const modules = fs.readdirSync(path.join(root, 'src/public/modules')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(root, 'src/public/modules', f), 'utf8')).join('\n');
  const uiContent = html + '\n' + modules;
  assert(uiContent.includes('logVisual.innerText = task.executionLog;'), 'Output remains text, not HTML');
  assert(uiContent.includes('驗證命令、工作目錄、退出碼與完整可用 stdout/stderr'), 'Desktop feedback prompt requires evidence');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'task-dashboard-logs-'));
  const dataDir = path.join(temp, 'data');
  const project = path.join(temp, 'project');
  const gitProject = path.join(temp, 'git-project');
  const gateProject = path.join(temp, 'gate-project');
  const failedGateProject = path.join(temp, 'failed-gate-project');
  const missingGateProject = path.join(temp, 'missing-gate-project');
  const slowGateProject = path.join(temp, 'slow-gate-project');
  fs.mkdirSync(dataDir);
  fs.mkdirSync(project);
  fs.mkdirSync(gitProject);
  fs.mkdirSync(gateProject);
  fs.mkdirSync(failedGateProject);
  fs.mkdirSync(missingGateProject);
  fs.mkdirSync(slowGateProject);
  execFileSync('git', ['init', '-q', gitProject]);
  execFileSync('git', ['init', '-q', gateProject]);
  execFileSync('git', ['init', '-q', failedGateProject]);
  execFileSync('git', ['init', '-q', missingGateProject]);
  execFileSync('git', ['init', '-q', slowGateProject]);
  for (const dir of [project, gitProject, gateProject, failedGateProject, slowGateProject]) {
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.writeFileSync(path.join(dir, 'scripts', 'harness_check.sh'),
      dir === failedGateProject ? 'echo VERIFY-FAILED; exit 7\n'
        : dir === slowGateProject ? 'sleep 1; echo verified > verifier-output.txt; echo VERIFY-PASSED\n' : 'echo VERIFY-PASSED\n');
  }
  const timeoutLog = path.join(temp, 'timeout.log');
  fs.writeFileSync(timeoutLog, '');
  const timeoutResult = await new Promise(resolve => runReviewVerification({
    command: 'sleep 5', cwd: project, env: process.env, logFile: timeoutLog,
    timeoutMs: 100, onStart: () => {}
  }, resolve));
  assert.equal(timeoutResult.ok, false);
  assert(timeoutResult.reason.includes('逾時'));
  const stub = path.join(temp, 'fixture.js');
  fs.writeFileSync(stub, `(${runFixture.toString()})();\n`);
  fs.writeFileSync(path.join(dataDir, 'tasks.json'), '[]');
  fs.writeFileSync(path.join(dataDir, 'projects.json'), JSON.stringify([
    { id: 'logs', name: 'logs', path: project },
    { id: 'changes', name: 'changes', path: gitProject },
    { id: 'gate', name: 'gate', path: gateProject },
    { id: 'failed-gate', name: 'failed-gate', path: failedGateProject },
    { id: 'missing-gate', name: 'missing-gate', path: missingGateProject },
    { id: 'slow-gate', name: 'slow-gate', path: slowGateProject }
  ]));
  const settingsFile = path.join(dataDir, 'settings.json');
  const setMode = mode => fs.writeFileSync(settingsFile, JSON.stringify({
    enableCliAgent: true,
    cliCommand: `"${process.execPath}" "${stub}" ${mode}`,
    autoTriggerOnInProgress: true
  }));
  setMode('success');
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
  const serverClosed = once(server, 'close');
  const base = `http://127.0.0.1:${port}`;
  let eventRequest;
  const taskErrors = [];
  async function request(route, method = 'GET', body) {
    const response = await fetch(base + route, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    assert(response.ok, `${method} ${route}: ${response.status} ${await response.clone().text()}`);
    return response;
  }
  async function waitFor(check, label) {
    for (let i = 0; i < 300; i++) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${diagnostics}`);
      if (await check()) return;
      await sleep(100);
    }
    throw new Error(`Timed out: ${label}\n${diagnostics}`);
  }
  try {
    await waitFor(async () => {
      // A refused connection is expected only while this isolated server starts.
      try {
        return (await fetch(base + '/api/settings')).ok;
      } catch (err) {
        if (err.cause?.code !== 'ECONNREFUSED') throw err;
        return false;
      }
    }, 'server startup');
    await new Promise((resolve, reject) => {
      eventRequest = http.get(base + '/api/events', response => {
        let buffer = '';
        response.setEncoding('utf8');
        response.on('data', chunk => {
          buffer += chunk;
          let end;
          while ((end = buffer.indexOf('\n\n')) !== -1) {
            const event = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            if (event.startsWith('event: task-error\n')) {
              taskErrors.push(JSON.parse(event.slice(event.indexOf('\ndata: ') + 7)));
            }
          }
        });
        resolve();
      });
      eventRequest.on('error', reject);
    });
    for (const mode of ['success', 'changes', 'plan', 'failure', 'early-error', 'empty', 'log-write-error']) {
      setMode(mode);
      const created = await (await request('/api/tasks', 'POST', {
        title: `log regression ${mode}`,
        project: mode === 'changes' ? 'changes' : 'logs',
        status: 'todo',
        executionLog: 'HISTORY-ONLY-ONCE\n',
        requiresConfirmation: mode === 'plan'
      })).json();
      const diskLog = path.join(dataDir, 'logs', `${created.id}.log`);
      fs.mkdirSync(path.dirname(diskLog), { recursive: true });
      if (mode === 'log-write-error') fs.mkdirSync(diskLog);
      else fs.writeFileSync(diskLog, 'PREVIOUS-DISK-RUN\n');
      await request(`/api/tasks/${created.id}`, 'PATCH', {
        status: 'in_progress',
        ...(mode === 'early-error' || mode === 'log-write-error' ? { _retryCount: 2 } : {})
      });
      const readTask = () => JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8')).find(t => t.id === created.id);
      await waitFor(() => {
        const task = readTask();
        if (mode === 'plan') return task.executionPlan?.includes('END-DETAIL');
        return task.status === (['failure', 'early-error', 'log-write-error'].includes(mode) ? 'todo' : 'review');
      }, mode);
      const task = readTask();
      assert.equal(task.executionLog.split('HISTORY-ONLY-ONCE').length - 1, 1);
      assert(!task.executionLog.includes('PREVIOUS-DISK-RUN'), 'Old disk runs must not be re-appended');
      if (mode === 'log-write-error') {
        assert(task.executionLog.includes('[CLI Log Error]'));
        assert(task.executionLog.includes('完整日誌保存失敗'));
        assert(!task.executionLog.includes('本輪未產生 stdout/stderr'), 'Unavailable output is not empty output');
      } else if (mode === 'empty') {
        assert(task.executionLog.includes('本輪未產生 stdout/stderr'));
      } else {
        const runs = mode === 'failure' ? 3 : 1;
        assert.equal(task.executionLog.split(longOutput).length - 1, runs, `${mode}: entire stdout on every run`);
        assert.equal(task.executionLog.split(stderrOutput).length - 1, runs, `${mode}: entire stderr on every run`);
        const physicalLog = await (await request(`/api/tasks/${created.id}/log`)).text();
        assert(physicalLog.includes(longOutput), 'Physical log matches full saved output');
      }
      if (mode === 'plan') {
        assert.equal(task.status, 'in_progress');
        assert.equal(task.requiresConfirmation, true);
        assert(task.executionPlan.includes(longOutput.trim()), 'Plan output must not use a tail');
        assert(task.executionLog.includes('Exit code: 0'));
      } else if (mode === 'failure') {
        assert(task.executionLog.includes('Exit code: 3'));
        assert(task.executionLog.includes('重試 (2/2)'));
        await waitFor(() => taskErrors.filter(event => event.taskId === created.id).length === 3, 'failure SSE events');
        const errors = taskErrors.filter(event => event.taskId === created.id);
        assert.deepEqual(errors.map(event => event.outcome), ['retrying', 'retrying', 'stopped']);
        assert.deepEqual(errors.slice(0, 2).map(event => [event.retryCount, event.maxRetries]), [[1, 2], [2, 2]]);
      } else if (mode === 'early-error') {
        assert(task.executionLog.includes('HTTP 429'), 'Early errors remain visible beyond live buffer cap');
      } else {
        assert(task.executionLog.includes('Exit code: 0'));
        assert(!task.executionLog.includes('代碼檢核/測試無誤'), 'Exit 0 alone does not prove checks passed');
      }
      if (['success', 'changes', 'empty'].includes(mode)) {
        assert(task.executionLog.includes('VERIFY-PASSED'), 'Persist independently captured verification output');
        assert(task.executionLog.includes('驗證指令: bash scripts/harness_check.sh'));
      }
      if (mode === 'changes') assert(task.modifiedFiles.includes('result.txt'));
      const apiTasks = await (await request('/api/tasks')).json();
      assert.equal(apiTasks.find(t => t.id === created.id).executionLog, task.executionLog, 'API preserves saved log');
      console.log(`PASS execution logs: ${mode}`);
    }

    setMode('gate');
    const verifiedTask = await (await request('/api/tasks', 'POST', {
      title: 'CLI review gate notification', project: 'gate', status: 'todo'
    })).json();
    await request(`/api/tasks/${verifiedTask.id}`, 'PATCH', { status: 'in_progress' });
    const readStoredTask = id => JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8')).find(t => t.id === id);
    await waitFor(() => readStoredTask(verifiedTask.id).status === 'review', 'independent verification succeeds');
    assert(readStoredTask(verifiedTask.id).executionLog.includes('VERIFY-PASSED'));
    assert(!taskErrors.some(event => event.taskId === verifiedTask.id));

    setMode('gate-cli-failed');
    const failedEvidenceTask = await (await request('/api/tasks', 'POST', {
      title: 'CLI reported failed verification', project: 'gate', status: 'todo'
    })).json();
    await request(`/api/tasks/${failedEvidenceTask.id}`, 'PATCH', { status: 'in_progress' });
    await waitFor(() => taskErrors.some(event => event.taskId === failedEvidenceTask.id), 'CLI failure evidence gate');
    assert.equal(readStoredTask(failedEvidenceTask.id).status, 'in_progress');
    assert(taskErrors.find(event => event.taskId === failedEvidenceTask.id).error.includes('測試或驗證失敗'));
    setMode('gate');

    for (const [projectId, reason] of [['failed-gate', 'Exit code: 7'], ['missing-gate', '找不到此工作區']]) {
      const blockedTask = await (await request('/api/tasks', 'POST', {
        title: 'CLI review validation failure', project: projectId, status: 'todo'
      })).json();
      await request(`/api/tasks/${blockedTask.id}`, 'PATCH', { status: 'in_progress' });
      await waitFor(() => taskErrors.some(event => event.taskId === blockedTask.id), `${projectId} gate SSE event`);
      const blockedEvent = taskErrors.find(event => event.taskId === blockedTask.id);
      assert.equal(blockedEvent.outcome, 'review_gate_rejected');
      assert(blockedEvent.error.includes(reason));
      const blockedState = readStoredTask(blockedTask.id);
      assert.equal(blockedState.status, 'in_progress');
      assert(blockedState.executionLog.includes(blockedEvent.error));
      if (projectId === 'failed-gate') assert(blockedState.executionLog.includes('VERIFY-FAILED'));
      const allTasks = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      allTasks.find(t => t.id === blockedTask.id).updatedAt = '2020-01-01T00:00:00.000Z';
      fs.writeFileSync(path.join(dataDir, 'tasks.json'), JSON.stringify(allTasks));
      fs.appendFileSync(path.join(dataDir, 'logs', `${blockedTask.id}.log`), '\nCLI Agent 執行完畢\n');
      await request('/api/inspect');
      await sleep(250);
      assert.equal(readStoredTask(blockedTask.id).status, 'in_progress', 'Reconciliation must not bypass a rejected review gate');
    }

    const slowTask = await (await request('/api/tasks', 'POST', {
      title: 'CLI review verification in progress', project: 'slow-gate', status: 'todo'
    })).json();
    await request(`/api/tasks/${slowTask.id}`, 'PATCH', { status: 'in_progress' });
    await waitFor(async () => {
      const current = (await (await request('/api/tasks')).json()).find(t => t.id === slowTask.id);
      return String(current.liveStatus?.currentAction || '').includes('正在驗證:');
    }, 'verification process starts');
    await request('/api/inspect');
    await sleep(150);
    assert.equal(readStoredTask(slowTask.id).status, 'in_progress');
    await waitFor(() => readStoredTask(slowTask.id).status === 'review', 'slow verification completes');
    assert(readStoredTask(slowTask.id).modifiedFiles.includes('verifier-output.txt'), 'Diff must include verifier changes');

    const cancelledTask = await (await request('/api/tasks', 'POST', {
      title: 'CLI review verification cancelled', project: 'slow-gate', status: 'todo'
    })).json();
    await request(`/api/tasks/${cancelledTask.id}`, 'PATCH', { status: 'in_progress' });
    await waitFor(async () => {
      const current = (await (await request('/api/tasks')).json()).find(t => t.id === cancelledTask.id);
      return String(current.liveStatus?.currentAction || '').includes('正在驗證:');
    }, 'cancelled verification starts');
    await request(`/api/tasks/${cancelledTask.id}`, 'PATCH', { status: 'todo' });
    await sleep(1300);
    assert.equal(readStoredTask(cancelledTask.id).status, 'todo', 'Verification must not overwrite a newer task status');

    // Task 1.1 & 1.3: 測試 PUT /api/tasks/:id 之二元審查門禁與 task-events.jsonl
    const gateTaskRes = await request('/api/tasks', 'POST', {
      title: '二元審查門禁測試任務',
      project: 'logs',
      status: 'in_progress'
    });
    const gateTask = await gateTaskRes.json();

    // 1. 嘗試以敷衍日誌推進至 review (非手動強制) -> 預期被 400 攔截
    const superficialRes = await fetch(base + `/api/tasks/${gateTask.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'review', executionLog: '已完成修改' })
    });
    assert.equal(superficialRes.status, 400, 'Superficial review transition must be rejected with 400');
    const rejData = await superficialRes.json();
    assert(rejData.error.includes('Review gate failed'), 'Error message must specify Review gate failed');

    // 2. 傳入合規日誌推進至 review -> 預期 200 通過
    const validRes = await fetch(base + `/api/tasks/${gateTask.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        executionLog: '### Phase 1: Pre-Flight 分析目標\n### Phase 2: Impl 修正\n### Phase 3: 驗證指令 npm test 通過，Exit Code: 0'
      })
    });
    assert.equal(validRes.status, 200, 'Valid review transition must succeed');

    // 3. 檢驗 task-events.jsonl Append-only 是否正確紀錄
    const eventsFile = path.join(dataDir, 'task-events.jsonl');
    assert(fs.existsSync(eventsFile), 'task-events.jsonl must exist');
    const eventsContent = fs.readFileSync(eventsFile, 'utf8');
    assert(eventsContent.includes(gateTask.id), 'Events log must record events for gateTask');
    assert(eventsContent.includes('status_transition'), 'Events log must record status transitions');
    console.log('PASS Slice 1: Backend Slice Judge Gate & Append-only Event Log');

    // Task 2.1: calculateRiskDoor 判定測試
    const criticalRisk = calculateRiskDoor(['src/server/server.js'], '+ line\n- line');
    assert.equal(criticalRisk.riskDoor, 'one-way', 'Modifying server.js must trigger one-way door');
    assert(criticalRisk.riskReasons.some(r => r.includes('server.js')));

    const deleteRisk = calculateRiskDoor(['D oldFile.js'], 'deleted file mode 100644');
    assert.equal(deleteRisk.riskDoor, 'one-way', 'File deletion must trigger one-way door');

    const largeDiff = '+ test\n'.repeat(350);
    const largeDiffRisk = calculateRiskDoor(['src/public/app.js'], largeDiff);
    assert.equal(largeDiffRisk.riskDoor, 'one-way', 'Diff > 300 lines must trigger one-way door');

    const safeRisk = calculateRiskDoor(['src/public/style.css'], '+ .btn { color: red; }');
    assert.equal(safeRisk.riskDoor, 'two-way', 'Minor UI change must be two-way door');

    // Task 2.2: 確定性報告自動組裝 (Code over LLM)
    const assembled = autoAssembleExecutionReport(
      { title: '優化測試', modifiedFiles: ['src/test.js'] },
      {
        rootCause: '原先缺少單元測試覆蓋',
        resolution: '補充斷言並修復邊界條件',
        testCommand: 'node test.js',
        exitCode: 0,
        rawLog: 'PASS all test cases'
      }
    );
    assert(assembled.includes('## 1. 任務目標與根因分析'));
    assert(assembled.includes('原先缺少單元測試覆蓋'));
    assert(assembled.includes('## 2. 解決方案與核心異動'));
    assert(assembled.includes('## 4. 品質驗證與交付證明'));
    assert(assembled.includes('PASS all test cases'));

    // API 呼叫：透過簡短因果參數推進至 review，由後端自動組裝報告並通過門禁
    const autoTaskRes = await request('/api/tasks', 'POST', {
      title: '自動報告組裝測試任務',
      project: 'logs',
      status: 'in_progress',
      modifiedFiles: ['src/test.js']
    });
    const autoTask = await autoTaskRes.json();
    const autoReviewRes = await fetch(base + `/api/tasks/${autoTask.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        autoAssembleReport: true,
        rootCause: 'API 缺乏結構化報告組裝',
        resolution: '後端以確定性程式碼自動組裝報告骨架',
        testCommand: 'npm test',
        exitCode: 0
      })
    });
    assert.equal(autoReviewRes.status, 200, 'Auto-assembled review transition must succeed');
    const autoUpdated = await autoReviewRes.json();
    assert(autoUpdated.executionLog.includes('## 1. 任務目標與根因分析'));
    assert(autoUpdated.executionLog.includes('## 4. 品質驗證與交付證明'));
    console.log('PASS Slice 2: One-Way/Two-Way Door & Deterministic Report Assembly');

    // TD-H2: 結構化 Payload 交付、keyChanges 優先、exitCode 非 0 被擋、舊字串格式相容
    console.log('Testing TD-H2: Structured payload delivery & review gates...');

    // 1. TD-H2 Case 1: 結構化 payload 交付自動組裝報告
    const h2Task1Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 結構化 payload 測試任務',
      project: 'logs',
      status: 'in_progress'
    });
    const h2Task1 = await h2Task1Res.json();
    const h2DeliverRes1 = await fetch(base + `/api/tasks/${h2Task1.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        objective: '驗證結構化 payload 交付',
        rootCause: '消除手寫 4 章節報告的負擔',
        resolution: '後端自動組裝報告骨架',
        keyChanges: [
          { path: 'src/server/server.js', description: '支援結構化 payload 門禁' },
          { path: 'src/server/feedbackManager.js', description: '優化 keyChanges 優先順序' }
        ],
        feedbackAddressed: '無前次意見',
        testCommand: 'npm test',
        exitCode: 0,
        testSummary: '27 passed'
      })
    });
    assert.equal(h2DeliverRes1.status, 200, 'TD-H2 payload review promotion must return 200');
    const h2Task1Updated = await h2DeliverRes1.json();
    assert(h2Task1Updated.executionLog.includes('## 1. 任務目標與根因分析'));
    assert(h2Task1Updated.executionLog.includes('支援結構化 payload 門禁'));
    assert(h2Task1Updated.executionLog.includes('27 passed'));
    assert(!h2Task1Updated.executionLog.includes('依據需求進行防禦實作與介面窄化'), '假防禦文案必須徹底移除');
    console.log('  ✅ TD-H2 Case 1: 結構化 payload 自動組裝且無假文案驗證通過');

    // 2. TD-H2 Case 2: keyChanges 優先於 modifiedFiles
    const h2Task2Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 keyChanges 優先級測試',
      project: 'logs',
      status: 'in_progress',
      modifiedFiles: ['fallback/file.js']
    });
    const h2Task2 = await h2Task2Res.json();
    const h2DeliverRes2 = await fetch(base + `/api/tasks/${h2Task2.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        objective: '驗證 keyChanges 優先權',
        rootCause: '避免 fallback 覆蓋精確自定義異動',
        resolution: '優先讀取 payload.keyChanges',
        keyChanges: [{ path: 'priority/file.js', description: '高優先級說明' }],
        testCommand: 'npm test',
        exitCode: 0
      })
    });
    assert.equal(h2DeliverRes2.status, 200);
    const h2Task2Updated = await h2DeliverRes2.json();
    assert(h2Task2Updated.executionLog.includes('`priority/file.js`: 高優先級說明'));
    assert(!h2Task2Updated.executionLog.includes('fallback/file.js'), 'keyChanges 存在時不應回退至 modifiedFiles');
    console.log('  ✅ TD-H2 Case 2: keyChanges 優先於 modifiedFiles 驗證通過');

    // 3. TD-H2 Case 3: exitCode 非 0 時禁止推進 review (回 400)
    const h2Task3Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 exitCode 非 0 阻擋測試',
      project: 'logs',
      status: 'in_progress'
    });
    const h2Task3 = await h2Task3Res.json();
    const h2DeliverRes3 = await fetch(base + `/api/tasks/${h2Task3.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        objective: '測試失敗攔截',
        rootCause: '單元測試報錯',
        resolution: '未修復完成',
        testCommand: 'npm test',
        exitCode: 1,
        testSummary: '1 failed'
      })
    });
    assert.equal(h2DeliverRes3.status, 400, 'Non-zero exitCode must be rejected with HTTP 400');
    const h2Task3Err = await h2DeliverRes3.json();
    assert(h2Task3Err.error.includes('exitCode'), 'Error must mention exitCode rejection');
    console.log('  ✅ TD-H2 Case 3: exitCode 非 0 推進 review 被 400 攔截驗證通過');

    // 4. TD-H2 Case 4: 舊字串格式 executionLog 向下相容
    const h2Task4Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 舊字串格式相容測試',
      project: 'logs',
      status: 'in_progress'
    });
    const h2Task4 = await h2Task4Res.json();
    const legacyLog = '### Phase 1: Pre-Flight 舊版日誌\n### Phase 2: Impl 舊版實作\n### Phase 3: 驗證指令 npm test 通過，Exit Code: 0 (PASS)';
    const h2DeliverRes4 = await fetch(base + `/api/tasks/${h2Task4.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        executionLog: legacyLog
      })
    });
    assert.equal(h2DeliverRes4.status, 200, 'Legacy executionLog string format must be accepted');
    const h2Task4Updated = await h2DeliverRes4.json();
    assert.equal(h2Task4Updated.executionLog, legacyLog, 'Legacy log string must be preserved verbatim');
    console.log('  ✅ TD-H2 Case 4: 舊字串格式 executionLog 向下相容驗證通過');

    // 5. TD-H2 Case 5 (TASK-181): 別名欄位 (summary, impactAnalysis, verifyResult) 智慧映射
    const h2Task5Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 別名欄位智慧映射測試',
      project: 'logs',
      status: 'in_progress'
    });
    const h2Task5 = await h2Task5Res.json();
    const h2DeliverRes5 = await fetch(base + `/api/tasks/${h2Task5.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        impactAnalysis: '修正別名欄位遺失問題',
        summary: '自動提取 summary 與 impactAnalysis 填入章節',
        verifyResult: '全數單元測試綠燈 (Exit Code: 0)',
        exitCode: 0
      })
    });
    assert.equal(h2DeliverRes5.status, 200);
    const h2Task5Updated = await h2DeliverRes5.json();
    assert(h2Task5Updated.executionLog.includes('修正別名欄位遺失問題'), '必須包含 impactAnalysis 內容');
    assert(h2Task5Updated.executionLog.includes('自動提取 summary 與 impactAnalysis'), '必須包含 summary 內容');
    assert(!h2Task5Updated.executionLog.includes('未提供前置檢閱細節'), '絕不可包含 dummy 假文案');
    console.log('  ✅ TD-H2 Case 5: 別名欄位智慧映射與報告自動組裝驗證通過');

    // 6. TD-H2 Case 6 (TASK-181): Markdown ### 1. / ### 2. / ### 3. 智慧段落提取
    const h2Task6Res = await request('/api/tasks', 'POST', {
      title: 'TD-H2 Markdown 段落智慧提取測試',
      project: 'logs',
      status: 'in_progress'
    });
    const h2Task6 = await h2Task6Res.json();
    const rawMarkdownSections = `### 1. 目標根因分析\n- 深入排查 Phase 1~3 遺失細節之斷層\n### 2. 實作說明\n- 升級 feedbackManager 智慧解析函式\n### 3. 驗證證據\n- npm test 通過 (exit code 0)`;
    const h2DeliverRes6 = await fetch(base + `/api/tasks/${h2Task6.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'review',
        executionLog: rawMarkdownSections
      })
    });
    assert.equal(h2DeliverRes6.status, 200);
    const h2Task6Updated = await h2DeliverRes6.json();
    assert(h2Task6Updated.executionLog.includes('深入排查 Phase 1~3 遺失細節之斷層'), 'Phase 1 必須包含真實根因');
    assert(h2Task6Updated.executionLog.includes('升級 feedbackManager 智慧解析函式'), 'Phase 2 必須包含真實實作');
    assert(h2Task6Updated.executionLog.includes('npm test 通過'), 'Phase 3 必須包含真實驗證');
    assert(!h2Task6Updated.executionLog.includes('未提供前置檢閱細節'), '絕對不可出現未提供假字眼');
    console.log('  ✅ TD-H2 Case 6: Markdown 段落智慧提取 Phase 1~3 驗證通過');

    // TD-S3: Handoff 隱含決策欄位顯性化 & 單卡 2 輪失敗熔斷 (needs_human)
    console.log('Testing TD-S3: Handoff Disclosures & Max 2 Fix Rounds Circuit Breaker...');
    const handoffReport = autoAssembleExecutionReport(
      { title: 'Handoff 揭露測試' },
      {
        objective: '測試 Handoff 欄位渲染',
        rootCause: 'Proxy 預設超時未顯性揭露',
        resolution: '加入 timeout 參數並記錄假設',
        assumptions: ['假設本地測試伺服器支援 30 秒長連線'],
        deviations: ['未修改原生 main.m 僅調整 server.js'],
        unverified: ['真實推播網路斷線重連未實機測試'],
        testCommand: 'npm test',
        exitCode: 0
      }
    );
    assert(handoffReport.includes('Handoff 隱含決策與邊界揭露'), '執行報告必須呈現 Handoff Disclosures 區塊');
    assert(handoffReport.includes('假設 (Assumptions)'), '必須呈現 Assumptions');
    assert(handoffReport.includes('偏離簡報處 (Deviations)'), '必須呈現 Deviations');
    assert(handoffReport.includes('無法驗證項 (Unverified)'), '必須呈現 Unverified');
    assert(handoffReport.includes('假設本地測試伺服器支援 30 秒長連線'), '必須包含實際假設文字');

    // 建立任務測試 2 輪退回熔斷
    const cbTask = await (await request('/api/tasks', 'POST', {
      title: 'TD-S3 2輪熔斷測試任務',
      project: 'logs',
      status: 'in_progress'
    })).json();

    // 第 1 次送審 -> 第 1 次退回 (fixRoundCount = 1, 維持 in_progress)
    await request(`/api/tasks/${cbTask.id}`, 'PUT', {
      status: 'review',
      objective: '第 1 輪實作',
      rootCause: '測試第 1 輪',
      resolution: '補齊程式',
      assumptions: ['假設第 1 輪相容舊介面'],
      testCommand: 'npm test',
      exitCode: 0
    });
    const reject1 = await (await request(`/api/tasks/${cbTask.id}`, 'PUT', {
      status: 'in_progress',
      feedback: '第 1 輪退回：邊界條件不足'
    })).json();
    assert.equal(reject1.fixRoundCount, 1, '第 1 輪退回 fixRoundCount 應為 1');
    assert.equal(reject1.status, 'in_progress', '第 1 輪退回仍可繼續 in_progress 修復');

    // 第 2 次送審 -> 第 2 次退回 (fixRoundCount = 2, 自動鎖定 needs_human)
    await request(`/api/tasks/${cbTask.id}`, 'PUT', {
      status: 'review',
      objective: '第 2 輪修復',
      rootCause: '測試第 2 輪',
      resolution: '再次修復',
      testCommand: 'npm test',
      exitCode: 0
    });
    const reject2 = await (await request(`/api/tasks/${cbTask.id}`, 'PUT', {
      status: 'in_progress',
      feedback: '第 2 輪退回：仍未修復根因'
    })).json();
    assert.equal(reject2.fixRoundCount, 2, '第 2 輪退回 fixRoundCount 應為 2');
    assert.equal(reject2.status, 'needs_human', '達 2 輪退回必須自動鎖定 status: needs_human');
    assert.equal(reject2.needsHuman, true, '達 2 輪退回必須標記 needsHuman: true');

    // 確認 task-events.jsonl 已記錄 fix_round_circuit_break
    const cbEvents = fs.readFileSync(eventsFile, 'utf8');
    assert(cbEvents.includes('fix_round_circuit_break'), 'task-events.jsonl 必須記錄 fix_round_circuit_break');

    // 確認 server 啟動時已自動同步 watch-task-gate.js、agentProviderAdapter.js 與 gitnexusDetector.js 至資料目錄
    ['watch-task-gate.js', 'agentProviderAdapter.js', 'gitnexusDetector.js'].forEach(syncFile => {
      assert(fs.existsSync(path.join(dataDir, syncFile)), `server 啟動必須同步 ${syncFile} 至 Application Support 資料目錄`);
    });

    // 驗證 Agent 顯式回報 needsHuman: true（但漏改或維持 status: in_progress）時，自動收斂至 needs_human 並解除假執行狀態
    const copilotStopTask = await (await request('/api/tasks', 'POST', {
      title: 'Copilot 停損收斂測試',
      description: '驗證 needsHuman=true 不滯留 in_progress',
      status: 'in_progress',
      project: 'demo',
      assignee: 'Copilot',
      workspaceMode: 'in_place',
      claimedBy: 'copilot:lease-test-stop'
    })).json();
    const stoppedRes = await (await request(`/api/tasks/${copilotStopTask.id}`, 'PUT', {
      status: 'in_progress',
      needsHuman: true,
      unverified: ['node-sass 4.14.1 不支援 arm64']
    })).json();
    assert.equal(stoppedRes.status, 'needs_human', '回報 needsHuman: true 且傳入 in_progress 時必須自動收斂為 status: needs_human');
    assert.equal(stoppedRes.needsHuman, true, 'needsHuman 旗標應維持 true');
    assert.equal(stoppedRes.claimedBy, null, '收斂至 needs_human 時必須清空 claimedBy 租約');

    // 驗證「請 AI 再修改」(review -> in_progress) 即使帶入舊 task.claimedBy / claimedAt，後端仍必須釋放租約並讓 Copilot 哨兵立即喚醒
    const copilotReworkTask = await (await request('/api/tasks', 'POST', {
      title: 'Copilot 請AI再修改退回喚醒測試',
      description: '驗證退回重做必須清除前輪認領鎖定',
      status: 'in_progress',
      project: 'demo',
      assignee: 'Copilot',
      assignedAgent: 'Copilot',
      workspaceMode: 'in_place',
      claimedBy: 'copilot:lease-round-1',
      claimedAt: new Date().toISOString()
    })).json();
    const copilotReviewed = await (await request(`/api/tasks/${copilotReworkTask.id}`, 'PUT', {
      status: 'review',
      objective: '第一輪實作完成',
      rootCause: 'test',
      resolution: 'done',
      keyChanges: [{ path: 'src/a.js', description: 'update' }],
      testCommand: 'npm test',
      exitCode: 0,
      testSummary: 'passed'
    })).json();
    assert.equal(copilotReviewed.status, 'review');
    const copilotRejected = await (await request(`/api/tasks/${copilotReworkTask.id}`, 'PUT', {
      ...copilotReviewed,
      status: 'in_progress',
      feedback: '請補上邊界防呆測試'
    })).json();
    assert.equal(copilotRejected.status, 'in_progress', '第 1 輪退回必須切回 in_progress');
    assert.equal(copilotRejected.fixRoundCount, 1, '第 1 輪退回 fixRoundCount 應為 1');
    assert.equal(copilotRejected.claimedBy, null, '退回重做時必須清除前輪 claimedBy，否則 Copilot 哨兵會誤判鎖定中而無法喚醒');
    assert.equal(copilotRejected.claimedAt, null, '退回重做時必須清除前輪 claimedAt');
    assert.equal(copilotRejected.feedback, '請補上邊界防呆測試', '退回重做必須保留最新 feedback');

    // 確認哨兵 watch-task-gate.js 不會再喚醒此 needs_human 任務
    const prevGateDir = process.env.TASK_DASHBOARD_DATA_DIR;
    process.env.TASK_DASHBOARD_DATA_DIR = dataDir;
    try {
      const { findActionableTask, isTaskCircuitBroken } = require('./watch-task-gate');
      assert.equal(isTaskCircuitBroken(reject2), true, 'isTaskCircuitBroken 必須判定熔斷任務為 true');
      assert.equal(isTaskCircuitBroken(stoppedRes), true, 'isTaskCircuitBroken 必須判定停損任務為 true');
      const allTasksNow = JSON.parse(fs.readFileSync(path.join(dataDir, 'tasks.json'), 'utf8'));
      const nonCbTasks = allTasksNow.filter(t => t.id === cbTask.id || t.id === copilotStopTask.id);
      fs.writeFileSync(path.join(dataDir, 'tasks.json'), JSON.stringify(nonCbTasks, null, 2));
      assert.equal(findActionableTask(), null, '哨兵絕對不可喚醒 needs_human 熔斷或停損任務');
    } finally {
      process.env.TASK_DASHBOARD_DATA_DIR = prevGateDir;
    }
    console.log('  ✅ TD-S3 Handoff 顯性揭露與 2 輪退回自動熔斷 needs_human 驗證通過');
  } finally {
    if (eventRequest) eventRequest.destroy();
    server.kill('SIGTERM');
    await serverClosed;
    fs.rmSync(temp, { recursive: true, force: true });
  }
  console.log('PASS execution evidence formatting, complete CLI output, retries, confirmation and API persistence');
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
