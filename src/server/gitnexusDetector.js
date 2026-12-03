/**
 * gitnexusDetector.js
 * 動態偵測受管專案之 GitNexus 索引、.nvm Node 版本環境配方與 Worktree 門禁腳本存在性
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const USER_HOME = process.env.HOME || os.homedir();
const DEFAULT_NVM_VERSIONS_DIR = path.join(USER_HOME, '.nvm', 'versions', 'node');

function compareSemverDesc(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pb[i] || 0) !== (pa[i] || 0)) return (pb[i] || 0) - (pa[i] || 0);
  }
  return 0;
}

function listInstalledNvmVersions(nvmVersionsDir = DEFAULT_NVM_VERSIONS_DIR) {
  if (!nvmVersionsDir || !fs.existsSync(nvmVersionsDir)) return [];
  try {
    return fs.readdirSync(nvmVersionsDir)
      .filter(v => /^v\d+/.test(v) && fs.existsSync(path.join(nvmVersionsDir, v, 'bin', 'node')))
      .sort(compareSemverDesc);
  } catch (e) {
    return [];
  }
}

function formatShellBinDir(nvmVersionsDir, versionName) {
  if (nvmVersionsDir === DEFAULT_NVM_VERSIONS_DIR) {
    return `$HOME/.nvm/versions/node/${versionName}/bin`;
  }
  return path.join(nvmVersionsDir, versionName, 'bin');
}

/**
 * 偵測專案指定之 Node 版本（.nvmrc 優先，次讀 package.json#engines.node），並配對本機 ~/.nvm 已裝同主版號
 * @param {string} projPath - 當前工作區路徑（可為 worktreePath）
 * @param {Object} [options] - { fallbackProjPath?: string, nvmVersionsDir?: string }
 */
function detectProjectNodeEnv(projPath, options = {}) {
  const empty = {
    requiredRaw: '',
    source: '',
    requiredMajor: null,
    matchedVersion: '',
    matchedBinDir: '',
    pathPrefix: '',
    hint: ''
  };

  const dirsToCheck = [projPath, options.fallbackProjPath]
    .filter(Boolean)
    .map(p => path.resolve(p));
  if (dirsToCheck.length === 0) return empty;

  let requiredRaw = '';
  let source = '';

  for (const dir of dirsToCheck) {
    const nvmrcPath = path.join(dir, '.nvmrc');
    if (fs.existsSync(nvmrcPath)) {
      try {
        const line = fs.readFileSync(nvmrcPath, 'utf8')
          .split(/\r?\n/)
          .map(s => s.trim())
          .find(s => s && !s.startsWith('#'));
        if (line) {
          requiredRaw = line;
          source = '.nvmrc';
          break;
        }
      } catch (e) {}
    }
  }

  if (!requiredRaw) {
    for (const dir of dirsToCheck) {
      const pkgPath = path.join(dir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
          const engNode = pkg && pkg.engines && typeof pkg.engines.node === 'string' ? pkg.engines.node.trim() : '';
          if (engNode) {
            requiredRaw = engNode;
            source = 'engines.node';
            break;
          }
        } catch (e) {}
      }
    }
  }

  if (!requiredRaw) return empty;

  // 若為明確鎖定單一主版號（如 "14.20.1"、"v14"、"^14.0.0"、"~16.15"、"18.x"），非開放式 ">=18"
  const isOpenUpperRange = />=\s*\d+/.test(requiredRaw) && !/<\s*\d+/.test(requiredRaw);
  const majorMatch = requiredRaw.match(/v?(\d+)/i);
  if (!majorMatch) return empty;
  const requiredMajor = parseInt(majorMatch[1], 10);
  if (!Number.isFinite(requiredMajor)) return empty;

  const nvmVersionsDir = options.nvmVersionsDir || DEFAULT_NVM_VERSIONS_DIR;
  const installed = listInstalledNvmVersions(nvmVersionsDir);

  let matchedVersion = '';
  if (isOpenUpperRange) {
    matchedVersion = installed.find(v => parseInt(v.slice(1), 10) >= requiredMajor) || '';
  } else {
    matchedVersion = installed.find(v => parseInt(v.slice(1), 10) === requiredMajor) || '';
  }

  if (matchedVersion) {
    const matchedBinDir = path.join(nvmVersionsDir, matchedVersion, 'bin');
    const shellBin = formatShellBinDir(nvmVersionsDir, matchedVersion);
    const pathPrefix = `PATH="${shellBin}:$PATH"`;
    // 開放區間（如 >=18）且執行端主版號已滿足時，不冗餘附加長提示，保留版面給真正鎖版專案（如 Node 14/16）
    const currentMajor = parseInt(String(options.currentNodeVersion || process.version || '').replace(/^v/i, ''), 10) || 0;
    const hint = (isOpenUpperRange && currentMajor >= requiredMajor)
      ? ''
      : `Node 環境配方 (${source}: ${requiredRaw}，無狀態終端執行 npm/test/build 必加前綴，勿依賴 nvm use): ${pathPrefix}`;
    return {
      requiredRaw,
      source,
      requiredMajor,
      matchedVersion,
      matchedBinDir,
      pathPrefix,
      hint
    };
  }

  return {
    requiredRaw,
    source,
    requiredMajor,
    matchedVersion: '',
    matchedBinDir: '',
    pathPrefix: '',
    hint: `⚠️ 專案指定 Node ${requiredMajor} (${source}: ${requiredRaw}) 但 ~/.nvm 未安裝同主版號，遇原生編譯阻塞試 1 次即停損列 unverified`
  };
}

/**
 * 檢查當前工作區（特別是舊分支切出的 Worktree）package.json 是否實際存在指定的 npm script
 * 避免 Agent 為湊齊主分支才有的 harness 指令而跨分支搬運 .github/ 或竄改 package.json
 * @param {string} workspacePath
 * @param {string} configuredCmd
 */
function inspectWorkspaceHarness(workspacePath, configuredCmd) {
  const defaultCmd = configuredCmd || 'npm test';
  if (!workspacePath || !fs.existsSync(workspacePath)) {
    return { exists: true, missingScript: '', effectiveCmd: defaultCmd, warning: '' };
  }

  const m = String(defaultCmd).trim().match(/^npm\s+run(?:-script)?\s+([A-Za-z0-9_:.-]+)(?:\s|$)/);
  if (!m) {
    return { exists: true, missingScript: '', effectiveCmd: defaultCmd, warning: '' };
  }

  const scriptName = m[1];
  const pkgPath = path.join(path.resolve(workspacePath), 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { exists: true, missingScript: '', effectiveCmd: defaultCmd, warning: '' };
  }

  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const scripts = (pkg && typeof pkg.scripts === 'object' && pkg.scripts) ? pkg.scripts : {};
    if (!Object.prototype.hasOwnProperty.call(scripts, scriptName)) {
      const fallbackCmd = Object.prototype.hasOwnProperty.call(scripts, 'test') ? 'CI=true npm test' : 'git diff --check';
      return {
        exists: false,
        missingScript: scriptName,
        effectiveCmd: fallbackCmd,
        warning: `當前工作區 package.json 尚無 ${scriptName}，改跑 ${fallbackCmd} 並將缺項列 unverified（嚴禁跨分支搬運 .github/ 或改 package.json 湊門禁）`
      };
    }
  } catch (e) {}

  return { exists: true, missingScript: '', effectiveCmd: defaultCmd, warning: '' };
}

/**
 * 為 GitNexus CLI 挑選本機 Node 20+（優先含全域 gitnexus 執行檔之版本，加速執行並避開 Node 14/16 相容錯誤）
 */
function resolveGitNexusEnvPrefix(options = {}) {
  const nvmVersionsDir = options.nvmVersionsDir || DEFAULT_NVM_VERSIONS_DIR;
  const installed = listInstalledNvmVersions(nvmVersionsDir);
  const modernVersions = installed.filter(v => parseInt(v.slice(1), 10) >= 20);
  if (modernVersions.length === 0) return '';

  const withGlobalBin = modernVersions.find(v =>
    fs.existsSync(path.join(nvmVersionsDir, v, 'bin', 'gitnexus'))
  );
  const chosen = withGlobalBin || modernVersions[0];
  const shellBin = formatShellBinDir(nvmVersionsDir, chosen);
  return `PATH="${shellBin}:$PATH"`;
}

/**
 * 偵測目標專案的 GitNexus 狀態與執行命令形式（支援 Worktree 回退讀取主倉庫 .gitnexus）
 * @param {string} projPath
 * @param {Object} [options] - { fallbackRepoPath?: string, nvmVersionsDir?: string }
 */
function detectProjectGitNexus(projPath, options = {}) {
  const empty = {
    hasGitNexus: false,
    hasWrapper: false,
    repoName: '',
    commandPrefix: '',
    envPrefix: '',
    repoFlag: '',
    indexedCommit: '',
    headCommit: '',
    isStale: false,
    usingFallbackRepo: false
  };

  const candidates = [];
  if (projPath && fs.existsSync(projPath)) {
    candidates.push({ dir: path.resolve(projPath), isFallback: false });
  }
  if (options.fallbackRepoPath && fs.existsSync(options.fallbackRepoPath)) {
    const fb = path.resolve(options.fallbackRepoPath);
    if (!candidates.some(c => c.dir === fb)) {
      candidates.push({ dir: fb, isFallback: true });
    }
  }
  if (candidates.length === 0) return empty;

  let matched = null;
  for (const cand of candidates) {
    const gnDir = path.join(cand.dir, '.gitnexus');
    const runCjs = path.join(gnDir, 'run.cjs');
    const metaFile = path.join(gnDir, 'meta.json');
    const lbugFile = path.join(gnDir, 'lbug');
    const hasWrapper = fs.existsSync(runCjs);
    const hasGitNexus = hasWrapper || fs.existsSync(metaFile) || fs.existsSync(lbugFile);
    if (hasGitNexus) {
      matched = { ...cand, gnDir, runCjs, metaFile, hasWrapper };
      break;
    }
  }
  if (!matched) return empty;

  const repoName = path.basename(matched.dir);
  const commandPrefix = matched.hasWrapper
    ? (matched.isFallback ? `node "${matched.runCjs}"` : 'node .gitnexus/run.cjs')
    : 'npx gitnexus';
  const repoFlag = matched.hasWrapper
    ? (matched.isFallback ? `--repo "${matched.dir}"` : '--repo .')
    : `-r ${repoName}`;
  const envPrefix = resolveGitNexusEnvPrefix(options);

  let indexedCommit = '';
  if (fs.existsSync(matched.metaFile)) {
    try {
      const meta = JSON.parse(fs.readFileSync(matched.metaFile, 'utf8'));
      if (meta && typeof meta.lastCommit === 'string') {
        indexedCommit = meta.lastCommit.trim();
      }
    } catch (e) {}
  }

  let headCommit = '';
  try {
    headCommit = execFileSync('git', ['-C', matched.dir, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch (e) {}

  const isStale = Boolean(headCommit && (!indexedCommit || indexedCommit !== headCommit));

  return {
    hasGitNexus: true,
    hasWrapper: matched.hasWrapper,
    repoName,
    commandPrefix,
    envPrefix,
    repoFlag,
    indexedCommit,
    headCommit,
    isStale,
    usingFallbackRepo: matched.isFallback
  };
}

/**
 * 依據偵測結果產出單行 GitNexus 優先分析指引（無索引時回傳空字串，不含 Subagent 字樣）
 * @param {string} projPath
 * @param {Object} [options] - { fallbackRepoPath?: string, nvmVersionsDir?: string }
 * @returns {string}
 */
function formatGitNexusGuidance(projPath, options = {}) {
  const info = detectProjectGitNexus(projPath, options);
  if (!info.hasGitNexus) return '';

  const fullPrefix = info.envPrefix ? `${info.envPrefix} ${info.commandPrefix}` : info.commandPrefix;
  const staleStep = info.isStale
    ? `索引落後 HEAD，請先執行 ${fullPrefix} analyze --index-only${info.usingFallbackRepo ? ` ${info.repoFlag}` : ''} 更新索引；`
    : '';

  return `• 【專案 Code Graph (先圖譜後讀檔)】: ${staleStep}讀取業務檔案前，請先執行 ${fullPrefix} query "<關鍵字>" ${info.repoFlag} 或 ${fullPrefix} impact <symbol> --direction upstream ${info.repoFlag} 鎖定呼叫鏈與受影響檔案，再切片 read_file。`;
}

module.exports = {
  detectProjectNodeEnv,
  inspectWorkspaceHarness,
  resolveGitNexusEnvPrefix,
  detectProjectGitNexus,
  formatGitNexusGuidance
};
