// submit_plan.js 隔離測試：假 HTTP Server + 假 gate 腳本，不讀寫真實 tasks.json
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const SCRIPT = path.join(__dirname, 'submit_plan.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'td-submit-plan-'));
const VALID_PLAN = ['Baseline', 'Impact', 'Edit Targets', 'Read Allowlist', 'Do-Not-Read', 'Constraints', 'Escalation', 'Slices', 'Return Format']
  .map(h => `## ${h}\n- x`).join('\n');

function run(args, env) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => resolve({ code, out }));
  });
}

(async () => {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, body: JSON.parse(body || '{}') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{}');
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const apiUrl = `http://127.0.0.1:${server.address().port}`;
  const planFile = path.join(tmp, 'task-1-build-plan.md');
  const gateStub = path.join(tmp, 'gate-stub.js');
  fs.writeFileSync(gateStub, 'console.log("GATE_STUB " + process.argv.slice(2).join(" "));');
  const env = { TASK_DASHBOARD_API_URL: apiUrl, TASK_DASHBOARD_GATE_SCRIPT: gateStub };

  try {
    // 缺欄位：拒絕且不發送請求
    fs.writeFileSync(planFile, '## Baseline\n- x');
    let r = await run(['TASK-1', planFile], env);
    assert.equal(r.code, 2);
    assert(r.out.includes('缺少 Handoff Contract 欄位'));
    assert.equal(requests.length, 0);

    // 完整計劃、無 --rearm：只送 { status, executionPlan }，並印出帶動態 PATH 的重掛指令
    fs.writeFileSync(planFile, VALID_PLAN);
    r = await run(['TASK-1', planFile, '--agent=copilot'], env);
    assert.equal(r.code, 0, r.out);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, 'PUT');
    assert.equal(requests[0].url, '/api/tasks/TASK-1');
    assert.deepEqual(Object.keys(requests[0].body).sort(), ['executionPlan', 'status']);
    assert.equal(requests[0].body.status, 'in_progress');
    assert.equal(requests[0].body.executionPlan, VALID_PLAN);
    assert(r.out.includes('sort -V') && r.out.includes('--agent=copilot') && !r.out.includes('GATE_STUB'));

    // --rearm：PUT 後前台執行 gate 並透傳參數與 exit code
    r = await run(['TASK-1', planFile, '--rearm', '--agent=copilot', '--tier=heavy', '--replace'], env);
    assert.equal(r.code, 0, r.out);
    assert.equal(requests.length, 2);
    assert(r.out.includes('GATE_STUB --agent=copilot --tier=heavy --replace'));

    console.log('🎉 submit_plan.js 隔離測試通過（缺欄位拒絕、PUT payload、--rearm 前台接管與參數透傳）');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
