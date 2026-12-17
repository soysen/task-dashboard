import { settings, setSettings } from "./state.js";
import { escapeHtml } from "./utils.js";

let currentHybridSubTab = "cli";

export function getEffectiveDispatchMode(targetSettings = settings) {
  const s = targetSettings || {};
  if (s.dispatchMode === "hybrid" || s.dispatchMode === "cli" || s.dispatchMode === "desktop_ai") {
    return s.dispatchMode;
  }
  return s.enableCliAgent ? "cli" : "desktop_ai";
}

function normalizeFamilyForUi(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (!clean) return "";
  if (clean === "auto" || clean === "all" || clean === "universal" || clean === "generic") return "all";
  if (/copilot|vscode/.test(clean)) return "copilot";
  if (/antigravity|\bagy\b|gemini|neon|argon|flash|hydrogen/.test(clean)) return "antigravity";
  if (/claude|haiku|sonnet|opus/.test(clean)) return "claude";
  if (/codex|openai|gpt/.test(clean)) return "codex";
  if (/hermes/.test(clean)) return "hermes";
  return clean;
}

export function getHybridSubTab() {
  return currentHybridSubTab;
}

export function switchHybridConfigSubTab(tabName) {
  currentHybridSubTab = tabName === "desktop_ai" ? "desktop_ai" : "cli";
  const btnCli = document.getElementById("btnHybridSubCli");
  const btnDesktop = document.getElementById("btnHybridSubDesktop");
  const panelCli = document.getElementById("panelCliMode");
  const panelDesktop = document.getElementById("panelDesktopAiMode");

  if (btnCli && btnDesktop) {
    if (currentHybridSubTab === "cli") {
      btnCli.className = "flex-1 py-1 px-2 rounded-md text-[11px] font-bold bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs transition";
      btnDesktop.className = "flex-1 py-1 px-2 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition";
    } else {
      btnDesktop.className = "flex-1 py-1 px-2 rounded-md text-[11px] font-bold bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs transition";
      btnCli.className = "flex-1 py-1 px-2 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition";
    }
  }
  if (panelCli && panelDesktop && getEffectiveDispatchMode() === "hybrid") {
    panelCli.classList.toggle("hidden", currentHybridSubTab !== "cli");
    panelDesktop.classList.toggle("hidden", currentHybridSubTab !== "desktop_ai");
  }
}

export function renderLiveWorkersPanel() {
  const container = document.getElementById("engineLiveWorkersPanel");
  if (!container) return;

  const live = (settings && settings.liveAgents) ? settings.liveAgents : null;
  const idleSentinels = live && Array.isArray(live.idleSentinels)
    ? live.idleSentinels
    : (Array.isArray(settings && settings.activeSentinels)
      ? settings.activeSentinels.map(s => ({
        id: `sentinel:${s.claimerId || s.targetAgent || "all"}`,
        label: s.label || (s.model ? `${s.targetAgent || "通用"} · ${s.model}` : (s.targetAgent || "通用哨兵")),
        pid: s.pid,
        status: "idle"
      }))
      : []);
  const busySentinels = live && Array.isArray(live.busyDesktopAgents) ? live.busyDesktopAgents : [];
  const readyClis = live && Array.isArray(live.readyCliWorkers)
    ? live.readyCliWorkers.filter(w => w.available)
    : [];

  const totalOnline = idleSentinels.length + busySentinels.length + readyClis.length;
  const chips = [];

  idleSentinels.forEach(w => {
    const pidTag = w.pid ? ` · PID ${w.pid}` : "";
    chips.push(
      `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">` +
      `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>` +
      `${escapeHtml(w.label || w.targetAgent || "哨兵")} (待命${escapeHtml(pidTag)})</span>`
    );
  });

  busySentinels.forEach(w => {
    const busyTag = w.busyTaskId ? `: ${w.busyTaskId}` : "";
    chips.push(
      `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">` +
      `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>` +
      `${escapeHtml(w.label || "Desktop")} (忙碌${escapeHtml(busyTag)})</span>`
    );
  });

  readyClis.forEach(w => {
    const runTag = w.activeCount > 0 ? `執行 ${w.activeCount} 件` : `剩餘 ${w.quotaRemaining}/${w.dailyCap}`;
    chips.push(
      `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">` +
      `<span class="w-1.5 h-1.5 rounded-full ${w.activeCount > 0 ? "bg-sky-500" : "bg-indigo-500"}"></span>` +
      `${escapeHtml(w.label || w.command)} (${escapeHtml(runTag)})</span>`
    );
  });

  container.innerHTML = `
    <div class="flex items-center justify-between mb-1.5">
      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">運作中模型即時盤點 (${totalOnline})</span>
      <button type="button" onclick="refreshLiveAgents()" class="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">重新偵測</button>
    </div>
    ${chips.length > 0
      ? `<div class="flex flex-wrap gap-1">${chips.join("")}</div>`
      : `<div class="text-[10px] text-amber-700 dark:text-amber-300">目前未偵測到線上哨兵或可用 CLI，請先啟動哨兵或確認 CLI 已安裝。</div>`
    }
  `;
}

export function renderLiveAssigneeSelect(preferredValue = "") {
  const selectEl = document.getElementById("formAssignee");
  if (!selectEl) return;

  const live = (settings && settings.liveAgents) ? settings.liveAgents : null;
  const idleSentinels = live && Array.isArray(live.idleSentinels) ? live.idleSentinels : [];
  const busySentinels = live && Array.isArray(live.busyDesktopAgents) ? live.busyDesktopAgents : [];
  const readyClis = live && Array.isArray(live.readyCliWorkers)
    ? live.readyCliWorkers.filter(w => w.available)
    : [];

  const allSentinels = [...idleSentinels, ...busySentinels];
  const allLiveFamilies = new Set([
    ...allSentinels.map(w => w.provider).filter(Boolean),
    ...readyClis.map(w => w.provider).filter(Boolean)
  ]);

  const optionsHtml = [];
  optionsHtml.push(`<option value="Auto">自動活分配 (依線上閒置與任務複雜度動態派發)</option>`);

  if (allSentinels.length > 0) {
    const sentinelOpts = allSentinels.map(w => {
      const stateText = w.status === "busy" ? `忙碌中: ${w.busyTaskId || ""}` : `待命中${w.pid ? ` · PID ${w.pid}` : ""}`;
      return `<option value="${escapeHtml(w.id)}">${escapeHtml(w.label || w.targetAgent)} (${escapeHtml(stateText)})</option>`;
    }).join("");
    optionsHtml.push(`<optgroup label="運作中 Desktop 哨兵 (${allSentinels.length})">${sentinelOpts}</optgroup>`);
  }

  if (readyClis.length > 0) {
    const cliOpts = readyClis.map(w => {
      const tag = w.isConfiguredDefault ? "預設 · " : "";
      return `<option value="${escapeHtml(w.id)}">${escapeHtml(w.label || w.command)} (${tag}剩餘 ${w.quotaRemaining}/${w.dailyCap})</option>`;
    }).join("");
    optionsHtml.push(`<optgroup label="本機就緒 CLI 模型 (${readyClis.length})">${cliOpts}</optgroup>`);
  }

  const families = [
    { value: "Antigravity", label: "Antigravity" },
    { value: "Claude", label: "Claude" },
    { value: "Codex", label: "Codex" },
    { value: "Copilot", label: "Copilot" },
    { value: "All", label: "All (通用跨平台認領)" }
  ];

  const familyOpts = families.map(f => {
    if (f.value === "All") {
      return `<option value="${f.value}">${f.label}</option>`;
    }
    const famKey = normalizeFamilyForUi(f.value);
    const hasOnline = allSentinels.some(w => w.provider === "all" || w.provider === famKey) || allLiveFamilies.has(famKey);
    const statusSuffix = live ? (hasOnline ? " (在線)" : " (目前無在線實例)") : "";
    return `<option value="${f.value}">${f.label}${statusSuffix}</option>`;
  }).join("");
  optionsHtml.push(`<optgroup label="平台家族指派">${familyOpts}</optgroup>`);

  const targetVal = String(preferredValue || "").trim() || (getEffectiveDispatchMode() === "hybrid" ? "Auto" : (settings && settings.enableCliAgent ? "cli:default" : "Antigravity"));
  const knownValues = new Set([
    "Auto",
    ...allSentinels.map(w => w.id),
    ...readyClis.map(w => w.id),
    ...families.map(f => f.value)
  ]);

  if (targetVal && !knownValues.has(targetVal)) {
    const legacyLabel = targetVal === "CLI"
      ? `CLI (${(settings && settings.cliCommand) || "copilot"})`
      : `${targetVal} (目前離線 / 舊指派)`;
    optionsHtml.push(`<option value="${escapeHtml(targetVal)}">${escapeHtml(legacyLabel)}</option>`);
  }

  selectEl.innerHTML = optionsHtml.join("");
  selectEl.value = targetVal;
  if (selectEl.value !== targetVal) {
    selectEl.value = "Auto";
  }
  updateAssigneeLiveHint();
}

const ASSIGNEE_HINT_TONE_CLASSES = {
  emerald: "mt-1.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-emerald-700 dark:text-emerald-300",
  indigo: "mt-1.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-indigo-700 dark:text-indigo-300",
  amber: "mt-1.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-amber-700 dark:text-amber-300"
};

/**
 * Updates the live assignee hint element with a native Lucide icon and plain text.
 * Keeps `textContent` populated before `innerHTML` so lightweight DOM mocks can read it.
 */
function setAssigneeLiveHint(hintEl, { tone, icon, text }) {
  hintEl.className = ASSIGNEE_HINT_TONE_CLASSES[tone] || ASSIGNEE_HINT_TONE_CLASSES.emerald;
  hintEl.textContent = text;
  hintEl.innerHTML = `<i data-lucide="${escapeHtml(icon)}" class="w-3 h-3 mt-0.5 flex-shrink-0"></i><span>${escapeHtml(text)}</span>`;
  if (typeof window !== "undefined" && window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

export function updateAssigneeLiveHint() {
  const selectEl = document.getElementById("formAssignee");
  const hintEl = document.getElementById("formAssigneeLiveHint");
  if (!selectEl || !hintEl) return;

  const val = String(selectEl.value || "").trim();
  const mode = getEffectiveDispatchMode();
  const live = (settings && settings.liveAgents) ? settings.liveAgents : null;
  const idleSentinels = live && Array.isArray(live.idleSentinels) ? live.idleSentinels : [];
  const busySentinels = live && Array.isArray(live.busyDesktopAgents) ? live.busyDesktopAgents : [];
  const readyClis = live && Array.isArray(live.readyCliWorkers)
    ? live.readyCliWorkers.filter(w => w.available)
    : [];

  if (val === "Auto" || val === "All") {
    if (mode === "hybrid") {
      setAssigneeLiveHint(hintEl, {
        tone: "emerald",
        icon: "zap",
        text: `雙軌活分配已就緒：目前有 ${idleSentinels.length} 位待命哨兵、${readyClis.length} 個可用 CLI，拖入進行中將依複雜度與閒置狀態自動分派。`
      });
    } else if (mode === "cli") {
      setAssigneeLiveHint(hintEl, {
        tone: "emerald",
        icon: "terminal",
        text: `目前為純 CLI 模式：移入進行中將由 ${settings?.cliCommand || "copilot"} 執行。`
      });
    } else {
      setAssigneeLiveHint(hintEl, {
        tone: "emerald",
        icon: "bot",
        text: `目前為純哨兵模式：由線上的 ${idleSentinels.length} 位待命哨兵認領（建議切至「雙軌協同」以啟用 CLI 自動補位）。`
      });
    }
    return;
  }

  if (val.startsWith("sentinel:")) {
    const target = [...idleSentinels, ...busySentinels].find(w => w.id === val);
    if (!target) {
      setAssigneeLiveHint(hintEl, {
        tone: "amber",
        icon: "alert-triangle",
        text: mode === "hybrid"
          ? "指定哨兵目前已離線，若立即開工將由雙軌活分配自動改派其他線上模型補位。"
          : "指定哨兵目前已離線，請重新啟動哨兵視窗或改選其他運作中模型。"
      });
    } else if (target.status === "busy") {
      setAssigneeLiveHint(hintEl, {
        tone: "amber",
        icon: "alert-circle",
        text: mode === "hybrid"
          ? `此哨兵正執行 ${target.busyTaskId || "其他任務"}；若 15 秒內未認領將自動 Failover 改派空閒模型。`
          : `此哨兵正執行 ${target.busyTaskId || "其他任務"}，將排隊等待完成。`
      });
    } else {
      setAssigneeLiveHint(hintEl, {
        tone: "emerald",
        icon: "check-circle-2",
        text: `指定線上哨兵待命中（${target.label}），移入進行中可秒接（雙軌模式下逾 15 秒未認領自動轉派）。`
      });
    }
    return;
  }

  if (val === "CLI" || val.startsWith("cli:")) {
    const cli = readyClis.find(w => w.id === val) || readyClis[0];
    if (cli) {
      setAssigneeLiveHint(hintEl, {
        tone: "indigo",
        icon: "terminal",
        text: `將立即透過 ${cli.command}（支援 Worktree 平行隔離，今日剩餘 ${cli.quotaRemaining}/${cli.dailyCap} 次）背景執行。`
      });
    } else {
      setAssigneeLiveHint(hintEl, {
        tone: "amber",
        icon: "alert-triangle",
        text: "找不到可用的 CLI 指令或今日配額已滿。"
      });
    }
    return;
  }

  const fam = normalizeFamilyForUi(val);
  const matchingOnline =
    idleSentinels.filter(w => w.provider === "all" || w.provider === fam).length +
    readyClis.filter(w => w.provider === fam).length;

  if (matchingOnline > 0) {
    setAssigneeLiveHint(hintEl, {
      tone: "emerald",
      icon: "check-circle-2",
      text: `目前有 ${matchingOnline} 個「${val}」家族實例運作中。`
    });
  } else {
    const isAntigravity = fam === "antigravity";
    setAssigneeLiveHint(hintEl, {
      tone: "amber",
      icon: "alert-triangle",
      text: isAntigravity
        ? "「Antigravity」目前無閒置哨兵；移入進行中將等待 Antigravity 哨兵認領，不會改派 CLI。"
        : (mode === "hybrid"
          ? `「${val}」目前無線上實例，移入進行中將由雙軌活分配自動補位至其他線上哨兵模型。`
          : `「${val}」目前無線上實例；建議改選「自動活分配」或切換至「雙軌協同」模式。`)
    });
  }
}

export function handleAssigneeChange() {
  updateAssigneeLiveHint();
}

export async function refreshLiveAgents(options = {}) {
  try {
    const res = await fetch("/api/agents/live");
    if (!res.ok) return null;
    const liveAgents = await res.json();
    setSettings({ ...(settings || {}), liveAgents });
    renderLiveWorkersPanel();
    if (options.updateAssigneeSelect !== false) {
      const preferred = options.preferredAssignee !== undefined
        ? options.preferredAssignee
        : (document.getElementById("formAssignee")?.value || "");
      renderLiveAssigneeSelect(preferred);
    }
    return liveAgents;
  } catch (e) {
    return null;
  }
}

if (typeof window !== "undefined") {
  window.getEffectiveDispatchMode = getEffectiveDispatchMode;
  window.switchHybridConfigSubTab = switchHybridConfigSubTab;
  window.renderLiveWorkersPanel = renderLiveWorkersPanel;
  window.renderLiveAssigneeSelect = renderLiveAssigneeSelect;
  window.updateAssigneeLiveHint = updateAssigneeLiveHint;
  window.handleAssigneeChange = handleAssigneeChange;
  window.refreshLiveAgents = refreshLiveAgents;
}
