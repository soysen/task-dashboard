const fs = require('fs');
const { spawn } = require('child_process');
const { killProcessTree } = require('./cliRunner');

function runReviewVerification({ command, cwd, env, logFile, timeoutMs, onStart }, callback) {
  if (!command) {
    callback({ ok: false, reason: '找不到此工作區的專案驗證指令。' });
    return;
  }

  let fd;
  let offset;
  try {
    offset = fs.statSync(logFile).size;
    fd = fs.openSync(logFile, 'a');
    fs.writeSync(fd, `\n[Review Verification]\n工作目錄: ${cwd}\n驗證指令: ${command}\n--- stdout / stderr ---\n`);
  } catch (err) {
    if (fd !== undefined) fs.closeSync(fd);
    callback({ ok: false, reason: `無法寫入驗證日誌: ${err.message}` });
    return;
  }

  let child;
  try {
    child = spawn('/bin/sh', ['-c', command], {
      cwd, env, detached: process.platform !== 'win32',
      stdio: ['ignore', fd, fd]
    });
  } catch (err) {
    fs.closeSync(fd);
    callback({ ok: false, reason: `無法啟動專案驗證: ${err.message}` });
    return;
  }
  fs.closeSync(fd);
  onStart(child);

  let spawnError = null;
  let timedOut = false;
  let forceKillTimer;
  child.on('error', err => { spawnError = err; });
  const timer = setTimeout(() => {
    timedOut = true;
    killProcessTree(child, 'SIGTERM');
    forceKillTimer = setTimeout(() => killProcessTree(child, 'SIGKILL'), 3000);
  }, timeoutMs);

  child.on('close', (code, signal) => {
    clearTimeout(timer);
    clearTimeout(forceKillTimer);
    if (timedOut) killProcessTree(child, 'SIGKILL');
    let evidence;
    try {
      fs.appendFileSync(logFile, `\nExit Code: ${code}, Signal: ${signal || 'none'}\n--- 驗證輸出結束 ---\n`);
      const readFd = fs.openSync(logFile, 'r');
      try {
        const size = fs.fstatSync(readFd).size - offset;
        const output = Buffer.alloc(size);
        let bytesRead = 0;
        while (bytesRead < size) {
          const count = fs.readSync(readFd, output, bytesRead, size - bytesRead, offset + bytesRead);
          if (count === 0) throw new Error('驗證日誌讀取不完整');
          bytesRead += count;
        }
        evidence = output.toString('utf8');
      } finally {
        fs.closeSync(readFd);
      }
    } catch (err) {
      callback({ ok: false, reason: `無法保存完整驗證日誌: ${err.message}` });
      return;
    }
    const reason = spawnError ? `無法啟動專案驗證: ${spawnError.message}`
      : timedOut ? '專案驗證逾時'
      : code !== 0 ? `專案驗證失敗 (Exit code: ${code}, Signal: ${signal || 'none'})`
      : '';
    callback({ ok: !reason, reason, evidence });
  });
}

module.exports = { runReviewVerification };
