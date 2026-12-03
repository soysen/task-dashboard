#!/usr/bin/env node
// 零依賴：校驗 build-plan Handoff Contract 並以 PUT 回寫 executionPlan（維持 in_progress 待確認）。
// 用法: node scripts/submit_plan.js <taskId> <planMdPath> [--rearm] [--agent=copilot] [--tier=a,b] [--replace]
//   --rearm  PUT 成功後以前台 stdio:'inherit' 接管執行單次 watch-task-gate.js（不使用 detached，避免孤兒哨兵搶鎖吃掉 stdout）
//   未帶 --rearm 時印出帶動態 Node PATH 的重掛指令後 exit(0)
// 環境變數: TASK_DASHBOARD_API_URL (預設 http://localhost:3030)、TASK_DASHBOARD_GATE_SCRIPT
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawnSync } = require('child_process');

const REQUIRED_FIELDS = [
  'Baseline', 'Impact', 'Edit Targets', 'Read Allowlist',
  'Do-Not-Read', 'Constraints', 'Escalation', 'Slices', 'Return Format'
];
const NODE_PATH_PREFIX = 'PATH="$(ls -d "$HOME"/.nvm/versions/node/v*/bin 2>/dev/null | sort -V | tail -n 1):$PATH"';

function parseArgs(argv) {
  const positional = [];
  const passthrough = [];
  let rearm = false;
  argv.forEach(arg => {
    if (arg === '--rearm') rearm = true;
    else if (/^--(agent|tier|tiers)=/.test(arg) || arg === '--replace') passthrough.push(arg);
    else if (!arg.startsWith('--')) positional.push(arg);
  });
  return { taskId: positional[0], planPath: positional[1], rearm, passthrough };
}

function validatePlan(content) {
  return REQUIRED_FIELDS.filter(field => {
    const re = new RegExp(`^#{1,6}\\s*${field.replace(/[-\s]/g, '[-\\s]')}\\b`, 'im');
    return !re.test(content);
  });
}

function putJson(apiUrl, pathname, payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, apiUrl);
    const body = JSON.stringify(payload);
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

function resolveGateScript() {
  if (process.env.TASK_DASHBOARD_GATE_SCRIPT) return process.env.TASK_DASHBOARD_GATE_SCRIPT;
  const dataDir = process.env.TASK_DASHBOARD_DATA_DIR || path.join(os.homedir(), 'Library/Application Support/TaskDashboard');
  return path.join(dataDir, 'watch-task-gate.js');
}

async function main() {
  const { taskId, planPath, rearm, passthrough } = parseArgs(process.argv.slice(2));
  if (!taskId || !planPath) {
    console.error('用法: node scripts/submit_plan.js <taskId> <planMdPath> [--rearm] [--agent=copilot] [--tier=a,b] [--replace]');
    return 2;
  }
  if (!fs.existsSync(planPath)) {
    console.error(`找不到 build-plan: ${planPath}`);
    return 2;
  }
  const content = fs.readFileSync(planPath, 'utf8');
  const missing = validatePlan(content);
  if (missing.length > 0) {
    console.error(`build-plan 缺少 Handoff Contract 欄位: ${missing.join(', ')}`);
    return 2;
  }

  const apiUrl = process.env.TASK_DASHBOARD_API_URL || 'http://localhost:3030';
  let res;
  try {
    res = await putJson(apiUrl, `/api/tasks/${encodeURIComponent(taskId)}`, { status: 'in_progress', executionPlan: content });
  } catch (e) {
    console.error(`PUT 失敗: ${e.message}`);
    return 1;
  }
  if (res.status < 200 || res.status >= 300) {
    console.error(`PUT 回應 ${res.status}: ${res.body.slice(0, 300)}`);
    return 1;
  }
  console.log(`✅ ${taskId} executionPlan 已回寫（維持 in_progress 待確認）`);

  const gateScript = resolveGateScript();
  if (rearm) {
    const child = spawnSync(process.execPath, [gateScript, ...passthrough], { stdio: 'inherit' });
    return child.status === null ? 1 : child.status;
  }
  console.log(`請重掛哨兵（背景執行）:\n${NODE_PATH_PREFIX} node "${gateScript}" ${passthrough.join(' ')}`.trimEnd());
  return 0;
}

if (require.main === module) {
  main().then(code => process.exit(code));
}

module.exports = { parseArgs, validatePlan, REQUIRED_FIELDS };
