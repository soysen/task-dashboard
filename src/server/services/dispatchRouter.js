/**
 * dispatchRouter.js
 * 統一開工引擎派工路由器：即時盤點運作中 Desktop 哨兵與本機就緒 CLI 模型，
 * 並依任務複雜度、互動門禁與閒置狀態進行動態「活分配」與逾時自動 Failover。
 */

const fs = require('fs');
const path = require('path');
const { determineTaskTier } = require('../feedbackManager');
const { inferModelTier } = require('../agentProviderAdapter');
const {
  DEFAULT_CLI_COMMAND,
  getCliRunsToday,
  tokenizeCliCommand,
  resolveKnownBinary
} = require('./cliRunner');

const GENERIC_ASSIGNEE_ALIASES = new Set(['', 'all', 'universal', 'generic', 'auto']);
const KNOWN_CLI_TOOLS = ['copilot', 'claude', 'agy', 'hermes', 'codex'];
const CLAIM_TTL_MS = 15 * 60 * 1000;
const CLI_PROBE_CACHE_TTL_MS = 10 * 1000;

let cliProbeCache = { key: '', timestamp: 0, entries: [] };
const sentinelFailoverTimers = new Map();

function resolveEffectiveDispatchMode(settings) {
  const raw = settings && typeof settings.dispatchMode === 'string'
    ? settings.dispatchMode.trim().toLowerCase()
    : '';
  if (raw === 'hybrid' || raw === 'cli' || raw === 'desktop_ai') {
    return raw;
  }
  return (settings && settings.enableCliAgent) ? 'cli' : 'desktop_ai';
}

function isPidAlive(pid) {
  const num = Number(pid);
  if (!Number.isFinite(num) || num <= 0) return false;
  try {
    process.kill(num, 0);
    return true;
  } catch (e) {
    return e && e.code === 'EPERM';
  }
}

function isTaskClaimAlive(task) {
  if (!task || !task.claimedBy || !task.claimedAt) return false;
  const pidMatch = String(task.claimedBy).match(/-(\d+)$/);
  if (pidMatch && !isPidAlive(pidMatch[1])) return false;
  const claimAgeMs = Date.now() - new Date(task.claimedAt).getTime();
  return !Number.isNaN(claimAgeMs) && claimAgeMs < CLAIM_TTL_MS;
}

function normalizeProviderFamily(rawAgent) {
  const clean = String(rawAgent || '').trim().toLowerCase();
  if (!clean) return '';
  if (GENERIC_ASSIGNEE_ALIASES.has(clean)) return 'all';
  if (/copilot|vscode/.test(clean)) return 'copilot';
  if (/antigravity|\bagy\b|gemini|neon|argon|flash|hydrogen/.test(clean)) return 'antigravity';
  if (/claude|haiku|sonnet|opus/.test(clean)) return 'claude';
  if (/codex|openai|gpt/.test(clean)) return 'codex';
  if (/hermes/.test(clean)) return 'hermes';
  return clean;
}

function extractModelFlagFromTokens(tokens) {
  if (!Array.isArray(tokens)) return '';
  for (let i = 0; i < tokens.length; i++) {
    const tok = String(tokens[i] || '');
    if (tok.startsWith('--model=')) {
      return tok.slice('--model='.length).trim();
    }
    if ((tok === '--model' || tok === '-m') && i + 1 < tokens.length) {
      return String(tokens[i + 1] || '').trim();
    }
  }
  return '';
}

function isExecutableFile(filePath) {
  if (!filePath) return false;
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform !== 'win32') {
      fs.accessSync(filePath, fs.constants.X_OK);
    }
    return true;
  } catch (e) {
    return false;
  }
}

function findExecutableInPath(toolName, customEnv) {
  const known = resolveKnownBinary(toolName, toolName);
  if (known && known.includes('/') && isExecutableFile(known)) {
    return known;
  }
  const envPath = String((customEnv && customEnv.PATH) || process.env.PATH || '');
  const dirs = envPath.split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, toolName);
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  return '';
}

function resolveConfiguredCommandAvailability(rawCmd, customEnv) {
  const trimmed = String(rawCmd || DEFAULT_CLI_COMMAND).trim();
  const tokens = tokenizeCliCommand(trimmed);
  const startsQuoted = /^["']/.test(trimmed);

  if (!tokens || tokens.length === 0 || startsQuoted) {
    const provider = normalizeProviderFamily(trimmed) || 'custom';
    return {
      command: trimmed,
      bin: 'bash',
      provider: provider === 'all' ? 'custom' : provider,
      model: '',
      installed: true,
      isCustomCommand: true
    };
  }

  const rawBin = tokens[0];
  const baseName = path.basename(rawBin).toLowerCase();
  const model = extractModelFlagFromTokens(tokens);
  let resolvedPath = '';

  if (rawBin.includes('/')) {
    resolvedPath = isExecutableFile(rawBin) ? rawBin : '';
  } else {
    resolvedPath = findExecutableInPath(baseName, customEnv);
  }

  const provider = normalizeProviderFamily(baseName);
  return {
    command: trimmed,
    bin: resolvedPath || rawBin,
    provider: (provider && provider !== 'all') ? provider : baseName,
    model,
    installed: Boolean(resolvedPath),
    isCustomCommand: !KNOWN_CLI_TOOLS.includes(baseName)
  };
}

/**
 * 探測本機實際可執行的 CLI Agent 二進位檔（含短期快取避免高頻阻塞）
 */
function probeInstalledCliBinaries(settings = {}, customEnv = process.env) {
  const configuredCmd = String((settings && settings.cliCommand) || DEFAULT_CLI_COMMAND).trim();
  const pathKey = String((customEnv && customEnv.PATH) || process.env.PATH || '');
  const cacheKey = `${configuredCmd}::${pathKey}`;
  const now = Date.now();

  if (cliProbeCache.key === cacheKey && (now - cliProbeCache.timestamp) < CLI_PROBE_CACHE_TTL_MS) {
    return cliProbeCache.entries.map(item => ({ ...item }));
  }

  const entries = [];
  const primary = resolveConfiguredCommandAvailability(configuredCmd, customEnv);
  entries.push({
    ...primary,
    isConfiguredDefault: true
  });

  const primaryProvider = primary.provider;
  const primaryHasExtraFlags = /\s/.test(configuredCmd);

  for (const tool of KNOWN_CLI_TOOLS) {
    if (tool === primaryProvider && !primaryHasExtraFlags) continue;
    const foundPath = findExecutableInPath(tool, customEnv);
    if (!foundPath) continue;
    if (entries.some(e => e.command === tool || (e.provider === tool && !e.model))) continue;
    entries.push({
      command: tool,
      bin: foundPath,
      provider: normalizeProviderFamily(tool) || tool,
      model: '',
      installed: true,
      isConfiguredDefault: false,
      isCustomCommand: false
    });
  }

  cliProbeCache = { key: cacheKey, timestamp: now, entries };
  return entries.map(item => ({ ...item }));
}

function invalidateCliProbeCache() {
  cliProbeCache = { key: '', timestamp: 0, entries: [] };
}

function formatSentinelDisplayLabel(info) {
  const rawAgent = String((info && info.targetAgent) || 'all').trim();
  const providerLabel = rawAgent === 'all' ? '通用哨兵' : rawAgent;
  const model = String((info && info.model) || '').trim();
  const customLabel = String((info && info.label) || '').trim();
  if (customLabel) return customLabel;
  return model ? `${providerLabel} · ${model}` : providerLabel;
}

function formatCliDisplayLabel(entry) {
  const base = entry.provider || 'cli';
  if (entry.model) return `CLI · ${base} (${entry.model})`;
  if (entry.command && entry.command !== base && !entry.command.includes('/')) {
    return `CLI · ${entry.command}`;
  }
  return `CLI · ${base}`;
}

/**
 * 即時盤點所有運作中 Desktop 哨兵（Idle/Busy）與本機可用 CLI 模型
 */
function discoverLiveWorkers({ dataDir, settings = {}, tasks = [], activeCliProcesses = new Map(), customEnv = process.env } = {}) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const idleSentinels = [];
  const busyDesktopAgents = [];
  const seenClaimerIds = new Set();

  // 1. 掃描線上 sentinel-*.lock 並驗證 PID 存活
  if (dataDir && fs.existsSync(dataDir)) {
    try {
      const files = fs.readdirSync(dataDir).filter(f => /^sentinel-.*\.lock$/.test(f));
      for (const file of files) {
        const fullPath = path.join(dataDir, file);
        try {
          const info = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
          const pid = Number(info && info.pid);
          if (!pid || !isPidAlive(pid)) {
            try { fs.unlinkSync(fullPath); } catch (_) {}
            continue;
          }

          const claimerId = String(info.claimerId || file.replace(/^sentinel-|\.lock$/g, '')).trim();
          const claimedTask = safeTasks.find(t =>
            t &&
            t.status === 'in_progress' &&
            isTaskClaimAlive(t) &&
            (t.claimedBy === claimerId || t.claimedBy === `sentinel:${claimerId}`)
          );
          const provider = normalizeProviderFamily(info.targetAgent || 'all');
          const status = claimedTask ? 'busy' : 'idle';
          const entry = {
            id: `sentinel:${claimerId}`,
            channel: 'desktop_ai',
            provider,
            targetAgent: info.targetAgent || 'all',
            model: String(info.model || '').trim(),
            label: formatSentinelDisplayLabel(info),
            tiers: Array.isArray(info.tiers) ? info.tiers : [],
            pid,
            claimerId,
            startedAt: info.startedAt || '',
            status,
            busyTaskId: claimedTask ? claimedTask.id : null
          };
          seenClaimerIds.add(claimerId);
          if (status === 'busy') {
            busyDesktopAgents.push(entry);
          } else {
            idleSentinels.push(entry);
          }
        } catch (e) {}
      }
    } catch (e) {}
  }

  // 2. 掃描已在進行中且被 Desktop Agent 認領中的任務（哨兵喚醒後已退出 lock，僅剩 claimedBy 租約）
  for (const t of safeTasks) {
    if (!t || t.status !== 'in_progress' || !isTaskClaimAlive(t)) continue;
    const claimedBy = String(t.claimedBy || '').trim();
    if (!claimedBy || claimedBy.startsWith('cli:')) continue;
    if (seenClaimerIds.has(claimedBy)) continue;
    seenClaimerIds.add(claimedBy);

    const rawAgentHint = claimedBy.split(':')[0] || t.assignedAgent || t.assignee || 'desktop_ai';
    const provider = normalizeProviderFamily(rawAgentHint);
    const routeModel = String((t.dispatchRoute && t.dispatchRoute.model) || '').trim();
    busyDesktopAgents.push({
      id: `sentinel:${claimedBy}`,
      channel: 'desktop_ai',
      provider: provider === 'all' ? 'desktop_ai' : provider,
      targetAgent: rawAgentHint,
      model: routeModel,
      label: routeModel ? `${rawAgentHint} · ${routeModel}` : `${rawAgentHint} (執行中)`,
      tiers: [],
      pid: null,
      claimerId: claimedBy,
      startedAt: t.claimedAt || '',
      status: 'busy',
      busyTaskId: t.id
    });
  }

  // 3. 盤點本機可用 CLI 執行器與每日配額狀態
  const dailyCap = Number(settings && settings.dailyCliRunCap) > 0 ? Number(settings.dailyCliRunCap) : 30;
  const runsToday = getCliRunsToday();
  const quotaRemaining = Math.max(0, dailyCap - runsToday);
  const probed = probeInstalledCliBinaries(settings, customEnv);

  const readyCliWorkers = [];
  for (const entry of probed) {
    if (!entry.installed && !entry.isConfiguredDefault) continue;
    let activeCount = 0;
    if (activeCliProcesses && typeof activeCliProcesses.values === 'function') {
      for (const procInfo of activeCliProcesses.values()) {
        if (!procInfo) continue;
        const procCmd = String(procInfo.cliCommand || '').trim();
        const procProvider = String(procInfo.provider || '').trim().toLowerCase();
        if ((procCmd && procCmd === entry.command) || (procProvider && procProvider === entry.provider)) {
          activeCount++;
        }
      }
    }
    const available = entry.installed && quotaRemaining > 0;
    const status = !entry.installed
      ? 'not_installed'
      : (quotaRemaining <= 0 ? 'quota_exhausted' : (activeCount > 0 ? 'running' : 'idle'));

    readyCliWorkers.push({
      id: entry.isConfiguredDefault ? 'cli:default' : `cli:${entry.provider}`,
      channel: 'cli',
      provider: entry.provider,
      command: entry.command,
      bin: entry.bin,
      model: entry.model,
      label: formatCliDisplayLabel(entry),
      isConfiguredDefault: Boolean(entry.isConfiguredDefault),
      installed: Boolean(entry.installed),
      available,
      activeCount,
      quotaRemaining,
      dailyCap,
      status
    });
  }

  const dispatchMode = resolveEffectiveDispatchMode(settings);
  const workers = [...idleSentinels, ...busyDesktopAgents, ...readyCliWorkers];
  return {
    dispatchMode,
    summary: {
      dispatchMode,
      idleSentinelsCount: idleSentinels.length,
      busyDesktopCount: busyDesktopAgents.length,
      readyCliCount: readyCliWorkers.filter(w => w.available).length,
      activeCliRuns: activeCliProcesses && typeof activeCliProcesses.size === 'number' ? activeCliProcesses.size : 0,
      quotaRemaining,
      dailyCap
    },
    workers,
    idleSentinels,
    busyDesktopAgents,
    readyCliWorkers
  };
}

function matchesSentinelProvider(worker, requestedFamily) {
  if (!requestedFamily || requestedFamily === 'all') return true;
  if (!worker || !worker.provider || worker.provider === 'all') return true;
  return worker.provider === requestedFamily;
}

function matchesSentinelTier(worker, taskTier) {
  if (!worker || !Array.isArray(worker.tiers) || worker.tiers.length === 0) return true;
  return worker.tiers.includes(taskTier);
}

function scoreLiveWorkerCandidate(worker, taskTier, needsInteractive, requestedFamily, matchingIdleSentinelsCount) {
  const modelTier = inferModelTier(worker.model || worker.provider || '');
  const exactProviderBonus = (requestedFamily && requestedFamily !== 'all' && worker.provider === requestedFamily) ? 25 : 0;

  if (worker.channel === 'desktop_ai') {
    let score = 120 + exactProviderBonus;
    if (needsInteractive) score += 35;
    if (taskTier === 'heavy') {
      if (modelTier === 'flagship' || modelTier === 'orchestrator') score += 25;
      else if (modelTier === 'workhorse') score += 10;
      else if (modelTier === 'fast') score -= 5;
    } else if (taskTier === 'micro') {
      if (modelTier === 'fast') score += 20;
      else if (modelTier === 'workhorse') score += 12;
    } else {
      score += 15;
    }
    return score;
  }

  // CLI 候選評分：若無匹配閒置哨兵時自動升權補位，輕量/標準 + Worktree 亦適合平行消化
  let score = 85 + exactProviderBonus;
  if (matchingIdleSentinelsCount === 0) score += 30;
  if (!needsInteractive && (taskTier === 'micro' || taskTier === 'standard')) score += 10;
  if (needsInteractive) score -= 25;
  if (taskTier === 'heavy' && modelTier === 'flagship') score += 10;
  if (worker.isConfiguredDefault) score += 5;
  score -= (Number(worker.activeCount || 0) * 8);
  const quotaRatio = worker.dailyCap > 0 ? (worker.quotaRemaining / worker.dailyCap) : 1;
  score += Math.round(quotaRatio * 10);
  return score;
}

/**
 * 依據當前模式與即時運作中模型清單決定任務派工目標
 */
function decideTaskDispatch(task, { settings = {}, liveRegistry, activeCliProcesses = null, forceManualTrigger = false, excludeClaimerIds = [] } = {}) {
  if (!task || task.status !== 'in_progress') {
    return { action: 'none', reason: 'not_in_progress' };
  }
  if (task.status === 'needs_human' || task.needsHuman === true || (Number(task.fixRoundCount || 0) >= 2 && task.resetCircuitBreaker !== true)) {
    return { action: 'none', reason: 'circuit_broken' };
  }
  if (task.awaitingInput === true || (Array.isArray(task.pendingQuestions) && task.pendingQuestions.length > 0)) {
    return { action: 'none', reason: 'awaiting_clarification' };
  }
  if (!forceManualTrigger) {
    if (isTaskClaimAlive(task) || (activeCliProcesses && activeCliProcesses.has(task.id))) {
      return { action: 'none', reason: 'already_claimed' };
    }
  }

  const registry = liveRegistry || discoverLiveWorkers({ settings, activeCliProcesses: activeCliProcesses || new Map() });
  const mode = resolveEffectiveDispatchMode(settings);
  if (!forceManualTrigger && mode !== 'cli' && task.requiresConfirmation === true && task.executionPlan && String(task.executionPlan).trim().length > 0) {
    return { action: 'none', reason: 'pending_user_confirmation' };
  }
  const rawAssignee = String(task.assignedAgent || task.assignee || '').trim();
  const cleanAssignee = rawAssignee.toLowerCase();
  const taskTier = determineTaskTier(task);
  const needsInteractive = Boolean(task.requiresConfirmation || task.riskDoor === 'one-way');
  const excludeSet = new Set(Array.isArray(excludeClaimerIds) ? excludeClaimerIds : []);
  const idleSentinels = (registry.idleSentinels || []).filter(w => !excludeSet.has(w.claimerId));
  const busyDesktopAgents = registry.busyDesktopAgents || [];
  const readyCliWorkers = (registry.readyCliWorkers || []).filter(w => w.available);
  const isExplicitSentinel = cleanAssignee.startsWith('sentinel:');
  const requestedFamily = isExplicitSentinel
    ? normalizeProviderFamily(rawAssignee.slice('sentinel:'.length).trim().split(':')[0])
    : normalizeProviderFamily(cleanAssignee);
  const isGenericAssignee = !requestedFamily || requestedFamily === 'all';
  const isExplicitCli = cleanAssignee === 'cli' || cleanAssignee.startsWith('cli:');
  const isExplicitAntigravity = !isGenericAssignee && !isExplicitCli && requestedFamily === 'antigravity';
  const isRequestedFamilyBusy = !isGenericAssignee && busyDesktopAgents.some(w => matchesSentinelProvider(w, requestedFamily));

  const buildDefaultCliWorker = () => {
    const primary = readyCliWorkers.find(w => w.isConfiguredDefault) || readyCliWorkers[0];
    if (primary) return primary;
    const rawCmd = String((settings && settings.cliCommand) || DEFAULT_CLI_COMMAND).trim();
    return {
      id: 'cli:default',
      channel: 'cli',
      provider: normalizeProviderFamily(rawCmd) || 'custom',
      command: rawCmd,
      model: '',
      label: `CLI · ${rawCmd}`,
      isConfiguredDefault: true,
      available: true
    };
  };

  if (forceManualTrigger) {
    let chosenCli = null;
    if (cleanAssignee.startsWith('cli:')) {
      chosenCli = readyCliWorkers.find(w => w.id.toLowerCase() === cleanAssignee || `cli:${w.provider}` === cleanAssignee);
    } else if (!GENERIC_ASSIGNEE_ALIASES.has(cleanAssignee) && !cleanAssignee.startsWith('sentinel:')) {
      const fam = normalizeProviderFamily(cleanAssignee);
      chosenCli = readyCliWorkers.find(w => w.provider === fam);
    }
    return {
      action: 'cli',
      worker: chosenCli || buildDefaultCliWorker(),
      failoverMs: 0,
      reason: 'manual_trigger'
    };
  }

  if (mode === 'desktop_ai') {
    const fam = isExplicitSentinel ? '' : normalizeProviderFamily(cleanAssignee);
    const matching = idleSentinels.filter(w => matchesSentinelProvider(w, fam) && matchesSentinelTier(w, taskTier));
    if (matching.length === 0) {
      return { action: 'none', reason: 'no_idle_sentinel' };
    }
    const scored = matching
      .map(w => ({ worker: w, score: scoreLiveWorkerCandidate(w, taskTier, needsInteractive, fam, matching.length) }))
      .sort((a, b) => b.score - a.score);
    return {
      action: 'sentinel',
      worker: scored[0].worker,
      score: scored[0].score,
      failoverMs: 0,
      reason: 'desktop_only'
    };
  }

  if (mode === 'cli') {
    if (settings && settings.autoTriggerOnInProgress === false) {
      return { action: 'none', reason: 'auto_trigger_disabled' };
    }
    // 明確指定 Antigravity 或特定 Desktop 哨兵實例時，禁止由 CLI 強行接手
    if (isExplicitSentinel || isExplicitAntigravity) {
      return { action: 'none', reason: 'explicit_desktop_target_excluded_from_cli' };
    }
    let chosenCli = null;
    if (cleanAssignee.startsWith('cli:')) {
      chosenCli = readyCliWorkers.find(w => w.id.toLowerCase() === cleanAssignee || `cli:${w.provider}` === cleanAssignee);
    } else if (!isGenericAssignee && !isExplicitCli) {
      chosenCli = readyCliWorkers.find(w => w.provider === requestedFamily);
      if (!chosenCli) {
        return { action: 'none', reason: 'explicit_desktop_target_excluded_from_cli' };
      }
    }
    return {
      action: 'cli',
      worker: chosenCli || buildDefaultCliWorker(),
      failoverMs: 0,
      reason: 'cli_mode'
    };
  }

  // Hybrid 雙軌協同模式
  const failoverSeconds = Number(settings && settings.sentinelFailoverSeconds);
  const failoverMs = (Number.isFinite(failoverSeconds) && failoverSeconds > 0 ? failoverSeconds : 15) * 1000;
  const allowAutoCli = !settings || settings.autoTriggerOnInProgress !== false;
  const cliPool = allowAutoCli ? readyCliWorkers : [];

  // 明確指定 CLI 執行器
  if (isExplicitCli) {
    const targetCli = cleanAssignee === 'cli:default' || cleanAssignee === 'cli'
      ? (cliPool.find(w => w.isConfiguredDefault) || cliPool[0])
      : cliPool.find(w => w.id.toLowerCase() === cleanAssignee || `cli:${w.provider}` === cleanAssignee);
    if (targetCli) {
      return { action: 'cli', worker: targetCli, failoverMs: 0, reason: 'explicit_cli' };
    }
    if (idleSentinels.length > 0) {
      return {
        action: 'sentinel',
        worker: idleSentinels[0],
        failoverMs,
        fallbackFromOfflineTarget: rawAssignee,
        reason: 'cli_unavailable_fallback_sentinel'
      };
    }
    return { action: 'none', reason: 'explicit_cli_unavailable' };
  }

  // 明確指定單一線上哨兵實例
  if (isExplicitSentinel) {
    const targetRef = rawAssignee.slice('sentinel:'.length).trim();
    const refFamily = normalizeProviderFamily(targetRef.split(':')[0]);
    const effectiveFailoverMs = refFamily === 'antigravity' ? 0 : failoverMs;
    const exactSentinel = idleSentinels.find(w => w.claimerId === targetRef || w.id === rawAssignee);
    if (exactSentinel) {
      return { action: 'sentinel', worker: exactSentinel, failoverMs: effectiveFailoverMs, reason: 'explicit_sentinel' };
    }
    const isExactSentinelBusy = busyDesktopAgents.some(w => w.claimerId === targetRef || w.id === rawAssignee);
    if (isExactSentinelBusy || refFamily === 'antigravity') {
      const sameFamilySentinel = idleSentinels.find(w => matchesSentinelProvider(w, refFamily) && matchesSentinelTier(w, taskTier));
      if (sameFamilySentinel) {
        return {
          action: 'sentinel',
          worker: sameFamilySentinel,
          failoverMs: effectiveFailoverMs,
          fallbackFromOfflineTarget: rawAssignee,
          reason: 'sentinel_fallback_same_family'
        };
      }
      return { action: 'none', reason: isExactSentinelBusy ? 'explicit_target_busy_wait' : 'explicit_antigravity_waiting_sentinel' };
    }
    const sameFamilySentinel = idleSentinels.find(w => matchesSentinelProvider(w, refFamily) && matchesSentinelTier(w, taskTier));
    if (sameFamilySentinel) {
      return {
        action: 'sentinel',
        worker: sameFamilySentinel,
        failoverMs,
        fallbackFromOfflineTarget: rawAssignee,
        reason: 'sentinel_fallback_same_family'
      };
    }
    const sameFamilyCli = cliPool.find(w => w.provider === refFamily);
    if (sameFamilyCli) {
      return {
        action: 'cli',
        worker: sameFamilyCli,
        failoverMs: 0,
        fallbackFromOfflineTarget: rawAssignee,
        reason: 'sentinel_offline_fallback_same_family_cli'
      };
    }
    if (idleSentinels.length > 0) {
      return {
        action: 'sentinel',
        worker: idleSentinels[0],
        failoverMs,
        fallbackFromOfflineTarget: rawAssignee,
        reason: 'sentinel_offline_fallback_any_sentinel'
      };
    }
    return { action: 'none', reason: 'explicit_sentinel_waiting' };
  }

  // Auto / All / 平台家族：從運作中模型動態評分活分配
  let filteredSentinels = idleSentinels.filter(w => matchesSentinelProvider(w, requestedFamily) && matchesSentinelTier(w, taskTier));
  let filteredClis = isGenericAssignee ? cliPool : cliPool.filter(w => w.provider === requestedFamily);
  let fallbackFromOfflineTarget = null;

  if (!isGenericAssignee && filteredSentinels.length === 0 && filteredClis.length === 0) {
    // 明確指定 Antigravity（或該家族 Desktop Agent 正忙碌中）時，僅等待所屬哨兵，不得改派跨家族 CLI
    if (isExplicitAntigravity || isRequestedFamilyBusy) {
      return {
        action: 'none',
        reason: isRequestedFamilyBusy ? 'explicit_target_busy_wait' : 'explicit_antigravity_waiting_sentinel'
      };
    }
    filteredSentinels = idleSentinels.filter(w => matchesSentinelTier(w, taskTier));
    filteredClis = filteredSentinels.length > 0 ? [] : cliPool;
    fallbackFromOfflineTarget = rawAssignee;
  }

  const pooled = [...filteredSentinels, ...filteredClis];
  if (pooled.length === 0) {
    return { action: 'none', reason: 'no_live_workers' };
  }

  const scored = pooled
    .map(w => ({
      worker: w,
      score: scoreLiveWorkerCandidate(w, taskTier, needsInteractive, requestedFamily, filteredSentinels.length)
    }))
    .sort((a, b) => b.score - a.score);

  const winner = scored[0];
  const winnerFailoverMs = (winner.worker.channel === 'desktop_ai' && !isExplicitAntigravity) ? failoverMs : 0;
  return {
    action: winner.worker.channel === 'cli' ? 'cli' : 'sentinel',
    worker: winner.worker,
    score: winner.score,
    failoverMs: winnerFailoverMs,
    fallbackFromOfflineTarget,
    reason: fallbackFromOfflineTarget ? 'hybrid_offline_family_fallback' : 'hybrid_scored'
  };
}

function cancelTaskFailover(taskId) {
  const existing = sentinelFailoverTimers.get(taskId);
  if (existing) {
    clearTimeout(existing);
    sentinelFailoverTimers.delete(taskId);
  }
}

function scheduleSentinelFailover(taskId, timeoutMs, onTimeoutCallback) {
  cancelTaskFailover(taskId);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || typeof onTimeoutCallback !== 'function') return null;
  const timer = setTimeout(() => {
    sentinelFailoverTimers.delete(taskId);
    try {
      onTimeoutCallback();
    } catch (err) {
      console.error(`[Live Failover] 任務 ${taskId} 轉派回呼異常:`, err);
    }
  }, timeoutMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  sentinelFailoverTimers.set(taskId, timer);
  return timer;
}

function clearAllFailoverTimers() {
  for (const timer of sentinelFailoverTimers.values()) {
    clearTimeout(timer);
  }
  sentinelFailoverTimers.clear();
}

module.exports = {
  resolveEffectiveDispatchMode,
  isPidAlive,
  isTaskClaimAlive,
  normalizeProviderFamily,
  probeInstalledCliBinaries,
  invalidateCliProbeCache,
  discoverLiveWorkers,
  decideTaskDispatch,
  scheduleSentinelFailover,
  cancelTaskFailover,
  clearAllFailoverTimers
};
