/**
 * cliRunner.js
 * 封裝 CLI Agent 行程啟動、Pulse Quota 配額熔斷與進程樹安全清理
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

function getCliRunsFilePath() {
  const dataDir = process.env.TASK_DASHBOARD_DATA_DIR || path.join(process.env.HOME || os.homedir(), 'Library/Application Support/TaskDashboard');
  return path.join(dataDir, 'cli-runs.json');
}

function loadPersistedQuota() {
  const today = new Date().toISOString().slice(0, 10);
  const filePath = getCliRunsFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (data && data.date === today && typeof data.count === 'number') {
        return data;
      }
    }
  } catch (e) {}
  return { date: today, count: 0 };
}

function savePersistedQuota(quota) {
  const filePath = getCliRunsFilePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(quota, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving cli-runs.json:', e);
  }
}

let cliRunsToday = loadPersistedQuota();

function recordCliRun() {
  const today = new Date().toISOString().slice(0, 10);
  if (cliRunsToday.date !== today) {
    cliRunsToday = { date: today, count: 0 };
  }
  cliRunsToday.count++;
  savePersistedQuota(cliRunsToday);
  return cliRunsToday.count;
}

function getCliRunsToday() {
  const today = new Date().toISOString().slice(0, 10);
  // 重新從磁碟讀取以確保跨進程或重啟後資料同步
  const disk = loadPersistedQuota();
  if (disk.date === today) {
    cliRunsToday = disk;
  } else if (cliRunsToday.date !== today) {
    cliRunsToday = { date: today, count: 0 };
  }
  return cliRunsToday.count;
}

/**
 * 級聯清理子進程樹 (Process Group Kill)，避免背景殘留孤兒進程
 * @param {ChildProcess} child
 * @param {string} signal
 */
function killProcessTree(child, signal = 'SIGTERM') {
  if (!child || !child.pid) return;
  try {
    if (process.platform !== 'win32') {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch (e) {
    try { child.kill(signal); } catch (e2) {}
  }
}

/**
 * 清理 Map 中所有進行中的 CLI 行程
 * @param {Map} activeCliProcesses
 */
function cleanupAllCliProcesses(activeCliProcesses) {
  if (!activeCliProcesses || typeof activeCliProcesses.entries !== 'function') return;
  for (const [taskId, procInfo] of activeCliProcesses.entries()) {
    if (procInfo && procInfo.child) {
      killProcessTree(procInfo.child, 'SIGTERM');
    }
  }
}

const DEFAULT_CLI_COMMAND = 'copilot';

function tokenizeCliCommand(rawCmd) {
  const input = String(rawCmd || '').trim();
  if (!input) return [];
  // 若包含 shell 控制運算子或變數展開，交由 bash -c 處理
  if (/[|;&<>`$]/.test(input)) return null;

  const tokens = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        current += input[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else if (ch === '\\' && i + 1 < input.length) {
      current += input[++i];
    } else {
      current += ch;
    }
  }
  if (quote) return null;
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function resolveKnownBinary(toolName, explicitToken = '') {
  const userHome = process.env.HOME || os.homedir();
  if (explicitToken && explicitToken.includes('/')) {
    return explicitToken;
  }
  const candidatesByTool = {
    copilot: [
      '/opt/homebrew/bin/copilot',
      '/usr/local/bin/copilot',
      path.join(userHome, '.local/bin/copilot'),
      path.join(userHome, '.npm-global/bin/copilot'),
      'copilot'
    ],
    hermes: [
      path.join(userHome, '.local/bin/hermes'),
      '/opt/homebrew/bin/hermes',
      '/usr/local/bin/hermes',
      'hermes'
    ]
  };
  const candidates = candidatesByTool[toolName] || [toolName];
  for (const c of candidates) {
    if (c.includes('/') && fs.existsSync(c)) return c;
  }
  return explicitToken || toolName;
}

function hasAnyFlag(args, flags) {
  return args.some(arg => flags.some(f => arg === f || arg.startsWith(f + '=')));
}

/**
 * 解析 CLI 執行檔與參數陣列，支援 copilot、hermes、claude、agy 與自訂 {prompt} 命令
 * @param {string} rawCmd
 * @param {string} promptText
 * @param {Object} [options]
 * @returns {{ bin: string, args: string[], provider: string }}
 */
function resolveCliInvocation(rawCmd, promptText, options = {}) {
  const trimmed = (rawCmd || DEFAULT_CLI_COMMAND).trim();
  const mode = options.mode === 'commit' ? 'commit' : 'task';
  const tokens = tokenizeCliCommand(trimmed);

  // 若含 shell 運算子或開頭為引號包裹可執行檔（例如測試替身 `"node" "stub.js" mode`），走 bash -c
  const startsQuoted = /^["']/.test(trimmed);
  if (!tokens || tokens.length === 0 || startsQuoted) {
    return {
      bin: 'bash',
      args: ['-c', buildCliCommand(trimmed, promptText)],
      provider: 'custom'
    };
  }

  const rawBin = tokens[0];
  const baseName = path.basename(rawBin).toLowerCase();
  const extraArgs = tokens.slice(1);

  if (baseName === 'copilot') {
    const bin = resolveKnownBinary('copilot', rawBin);
    let hasPromptPlaceholder = false;
    const args = extraArgs.map(tok => {
      if (/\{prompt\}/i.test(tok)) {
        hasPromptPlaceholder = true;
        return tok.replace(/\{prompt\}/gi, promptText);
      }
      return tok;
    });

    if (mode === 'commit') {
      if (!hasAnyFlag(args, ['-s', '--silent'])) args.push('--silent');
      if (!hasAnyFlag(args, ['--no-ask-user'])) args.push('--no-ask-user');
      if (!hasAnyFlag(args, ['--trust-folder'])) args.push('--trust-folder');
    } else {
      if (!hasAnyFlag(args, ['--allow-all', '--yolo', '--allow-all-tools', '--allow-tool', '--assisted-approval'])) {
        args.push('--allow-all');
      }
      if (!hasAnyFlag(args, ['--no-ask-user'])) args.push('--no-ask-user');
      if (!hasAnyFlag(args, ['--trust-folder'])) args.push('--trust-folder');
      if (options.resumeSessionId && !hasAnyFlag(args, ['-r', '--resume', '--continue', '--session-id'])) {
        args.push(`--resume=${options.resumeSessionId}`);
      } else if (options.taskId && !hasAnyFlag(args, ['-n', '--name', '-r', '--resume', '--continue'])) {
        const cleanTitle = String(options.taskTitle || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 48);
        const sessionLabel = cleanTitle ? `[${options.taskId}] ${cleanTitle}` : `[${options.taskId}]`;
        args.push('--name', sessionLabel);
      }
    }

    if (!hasPromptPlaceholder && !hasAnyFlag(args, ['-p', '--prompt'])) {
      args.push('-p', promptText);
    }
    return { bin, args, provider: 'copilot' };
  }

  if (extraArgs.length === 0) {
    if (baseName === 'hermes') {
      return {
        bin: resolveKnownBinary('hermes', rawBin),
        args: ['--yolo', '-z', promptText],
        provider: 'hermes'
      };
    }
    if (baseName === 'claude') {
      return { bin: rawBin, args: ['-p', promptText], provider: 'claude' };
    }
    if (baseName === 'agy') {
      return { bin: rawBin, args: [promptText], provider: 'agy' };
    }
  }

  return {
    bin: 'bash',
    args: ['-c', buildCliCommand(trimmed, promptText)],
    provider: baseName || 'custom'
  };
}

/**
 * 解析組裝包含 {prompt} 模板的自訂 CLI 命令
 * @param {string} rawCmd
 * @param {string} promptText
 * @returns {string}
 */
function buildCliCommand(rawCmd, promptText) {
  const trimmed = (rawCmd || DEFAULT_CLI_COMMAND).trim();
  const escapedPrompt = promptText.replace(/"/g, '\\"');

  if (trimmed.includes('{prompt}') || trimmed.includes('{PROMPT}')) {
    return trimmed.replace(/{prompt}/gi, '"' + escapedPrompt + '"');
  }

  if (/^(?:[^\s"']+\/)?copilot(\s|$)/.test(trimmed)) {
    const parts = [trimmed];
    if (!/(?:^|\s)(--allow-all|--yolo|--allow-all-tools|--allow-tool|--assisted-approval)(?:\s|=|$)/.test(trimmed)) {
      parts.push('--allow-all');
    }
    if (!/(?:^|\s)--no-ask-user(?:\s|$)/.test(trimmed)) {
      parts.push('--no-ask-user');
    }
    if (!/(?:^|\s)--trust-folder(?:\s|$)/.test(trimmed)) {
      parts.push('--trust-folder');
    }
    if (!/(?:^|\s)(-p|--prompt)(?:\s|=|$)/.test(trimmed)) {
      parts.push(`-p "${escapedPrompt}"`);
    }
    return parts.join(' ');
  }

  // --yolo MUST come before -z (argparse: -z expects one argument; reversed order causes parse error)
  if (/^hermes(\s|$)/.test(trimmed) && !trimmed.includes('-z') && !trimmed.includes('-q') && !trimmed.includes('chat')) {
    return trimmed + ' --yolo -z "' + escapedPrompt + '"';
  }
  if (/^claude(\s|$)/.test(trimmed) && !trimmed.includes('-p')) {
    return trimmed + ' -p "' + escapedPrompt + '"';
  }

  return trimmed + ' "' + escapedPrompt + '"';
}

module.exports = {
  DEFAULT_CLI_COMMAND,
  recordCliRun,
  getCliRunsToday,
  killProcessTree,
  cleanupAllCliProcesses,
  tokenizeCliCommand,
  resolveKnownBinary,
  resolveCliInvocation,
  buildCliCommand
};
