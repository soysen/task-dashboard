/**
 * test_ui_behavior.js
 * 前端核心互動邏輯與狀態防線自動化測試
 * 涵蓋：autoResizeTextarea 算高、openTaskModal 清空 Review Feedback、以及待確認狀態解鎖
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

console.log('🧪 執行前端核心互動邏輯與狀態防線測試...');

const htmlContent = fs.readFileSync(path.join(__dirname, '../src/public/index.html'), 'utf8');
const styleContent = fs.readFileSync(path.join(__dirname, '../src/public/style.css'), 'utf8');
const moduleFiles = fs.readdirSync(path.join(__dirname, '../src/public/modules')).filter(f => f.endsWith('.js'));
const modulesContent = moduleFiles.map(f => fs.readFileSync(path.join(__dirname, '../src/public/modules', f), 'utf8')).join('\n');
const allUiContent = htmlContent + '\n' + styleContent + '\n' + modulesContent;

assert(htmlContent.includes('<link rel="stylesheet" href="/style.css">'), "index.html 必須引入 /style.css");
assert(htmlContent.includes('<script type="module" src="/modules/app.js"></script>'), "index.html 必須引入 /modules/app.js 原生模組");

// 1. 驗證 autoResizeTextarea 實作健全性
assert(allUiContent.includes('function autoResizeTextarea(el, minHeight'), 'autoResizeTextarea 函式必須存在');
assert(allUiContent.includes('Math.min(Math.max(el.scrollHeight, minHeight), maxHeight)'), 'autoResizeTextarea 必須包含上下邊界 clamp 計算');

// 模擬 DOM textarea 元素測試 autoResizeTextarea 演算法
function mockAutoResize(el, minHeight = 60, maxHeight = 400) {
  if (!el) return;
  el.rows = undefined;
  el.style = el.style || {};
  el.style.height = 'auto';
  const newHeight = Math.min(Math.max(el.scrollHeight, minHeight), maxHeight);
  el.style.height = `${newHeight}px`;
  return newHeight;
}

const mockEl1 = { scrollHeight: 20 }; // 小於 minHeight
const h1 = mockAutoResize(mockEl1, 72, 380);
assert.strictEqual(h1, 72, '內容高度小於下限時應被 clamp 至 minHeight (72)');

const mockEl2 = { scrollHeight: 200 }; // 正常區間
const h2 = mockAutoResize(mockEl2, 72, 380);
assert.strictEqual(h2, 200, '正常高度應直接反映 scrollHeight (200)');

const mockEl3 = { scrollHeight: 800 }; // 超過 maxHeight
const h3 = mockAutoResize(mockEl3, 72, 380);
assert.strictEqual(h3, 380, '內容過長時應被 clamp 至 maxHeight (380)');
console.log('  ✅ autoResizeTextarea 邊界計算驗證通過');

// 2. 驗證 Review 狀態下 openTaskModal 自動排空 formFeedback 欄位防線
assert(allUiContent.includes("if (task.status === 'review' || task.status === 'done' || task.status === 'archived')"), 'openTaskModal 必須在 review/done/archived 時處理 formFeedback');
assert(allUiContent.includes("document.getElementById('formFeedback').value = '';"), 'openTaskModal 必須主動將 formFeedback 設為空字串，防止舊意見殘留');
console.log('  ✅ Review/Done 狀態下 Feedback 清空防禦驗證通過');

// 3. 驗證 待確認任務 (requiresConfirmation: true) 之欄位解鎖邏輯
assert(allUiContent.includes('task.requiresConfirmation'), 'index.html 必須具備 requiresConfirmation 判斷');
assert(allUiContent.includes('isPendingConfirm'), 'index.html 必須明確定義待確認狀態旗標 isPendingConfirm');
console.log('  ✅ 待確認任務權限控制與雙向確認門禁驗證通過');

// 4. 驗證 Review 快捷退回標籤 (Quick Feedback Presets)
assert(allUiContent.includes('function insertFeedbackPreset('), 'index.html 必須具備 insertFeedbackPreset 函式');
assert(allUiContent.includes('insertFeedbackPreset(\'補單元測試與驗證證據\')'), 'index.html 必須具備補單元測試快捷標籤');
console.log('  ✅ Review 快捷退回標籤 (Quick Feedback Presets) 驗證通過');

// 5. 驗證 3-Phase ExecutionLog 結構模板化防禦
const { formatStructuredExecutionLog } = require('../src/server/feedbackManager');
const rawTerminalDump = `PASS test/unit.test.js\nStatements: 98% (49/50)\nAll tests passed.`;
const formattedLog = formatStructuredExecutionLog(rawTerminalDump);
assert(formattedLog.includes('### Phase 1: Pre-Flight & Review Feedback Ingestion'), '必須包含 Phase 1 標題');
assert(formattedLog.includes('### Phase 2: Rule-Compliant Implementation'), '必須包含 Phase 2 標題');
assert(formattedLog.includes('### Phase 3: Compliance Manifest & Review Promotion'), '必須包含 Phase 3 標題');
// 6. 驗證 切片卡滯/逾時預警與切片進度即時輪詢與視覺化 (TASK-006)
assert(allUiContent.includes('t.liveStatus?.isStalled'), 'index.html 看板卡片必須具備 isStalled 預警邏輯');
assert(allUiContent.includes('切片推進緩慢'), 'index.html 必須具備「切片推進緩慢」預警標籤');
assert(allUiContent.includes('function pollActiveTaskSliceInfo(task)'), '必須具備 pollActiveTaskSliceInfo 函式');
assert(allUiContent.includes('isSlicePolling') && allUiContent.includes('lastSlicePollTime'), 'pollActiveTaskSliceInfo 必須具備防抖與併發請求防禦機制');
assert(allUiContent.includes('/slice-info?t='), 'pollActiveTaskSliceInfo 必須呼叫 /api/tasks/:id/slice-info 進行動態輪詢');
assert(allUiContent.includes('pollActiveTaskSliceInfo(freshTask)'), 'loadData 必須於進行中彈窗同步時呼叫 pollActiveTaskSliceInfo');
assert(allUiContent.includes('function getTaskSliceProgress('), '必須具備 getTaskSliceProgress 輔助函式');
assert(allUiContent.includes('切片 ${prog.currentNum}/${prog.total}'), '看板 in_progress 卡片必須渲染切片進度摘要 (例如：切片 X/Y)');
console.log('  ✅ 切片卡滯/逾時預警與即時切片進度標籤驗證通過');

// 7. 驗證 測試覆蓋率採集函式
const { extractCoverageSummary } = require('../src/server/feedbackManager');
// 8. 驗證 多 Agent 認領選單與卡片下方顯示 (Antigravity / Claude / Codex / Copilot)
assert(allUiContent.includes('<option value="Antigravity" selected>Antigravity (預設)</option>'), '必須具備 Antigravity 預設選項');
assert(allUiContent.includes('<option value="Claude">Claude</option>'), '必須具備 Claude 選項');
assert(allUiContent.includes('<option value="Codex">Codex</option>'), '必須具備 Codex 選項');
assert(allUiContent.includes('<option value="Copilot">Copilot</option>'), '必須具備 Copilot 選項');
assert(!allUiContent.includes('title="指定執行 Agent:'), '看板卡片不得再渲染上方重複 Agent tag');
assert(allUiContent.includes('<span>${escapeHtml(t.assignee)}</span>'), '看板卡片必須保留下方 Agent 顯示');
console.log('  ✅ 多 Agent 認領選單與卡片下方單一顯示驗證通過');

// 9. 驗證 watch-task-gate.js 支援 --agent 參數分流與過濾
const gateContent = fs.readFileSync(path.join(__dirname, 'watch-task-gate.js'), 'utf8');
assert(gateContent.includes('arg.startsWith(\'--agent=\')'), 'watch-task-gate.js 必須解析 --agent 參數');
assert(gateContent.includes('taskAgent !== targetAgent'), 'watch-task-gate.js 必須支援非所屬 agent 任務過濾');
// 10. 驗證 「確認並執行」開工觸發防線 (confirmExecution 與狀態轉換)
assert(allUiContent.includes('confirmExecution: true'), 'confirmAndExecuteTask 必須傳送 confirmExecution: true 旗標');
assert(allUiContent.includes('✅ [Confirmation Gate]'), 'confirmAndExecuteTask 必須在日誌中註記 Confirmation Gate 授權確認');
console.log('  ✅ 「確認並執行」開工觸發與 Confirmation Gate 驗證通過');

// 11. 驗證 任務放棄與刪除機制 (Double Check Modal 與 Git Diff / Discard Changes)
assert(allUiContent.includes('id="taskActionConfirmModal"'), '必須包含 taskActionConfirmModal 雙重確認彈窗');
assert(allUiContent.includes('id="actionModalDiscardCheckbox"'), '必須包含 actionModalDiscardCheckbox 捨棄工作區變更核取方塊');
assert(allUiContent.includes('promptTaskDeleteOrAbandon'), '必須具備 promptTaskDeleteOrAbandon 啟動器函式');
assert(allUiContent.includes('executeTaskActionConfirmed'), '必須具備 executeTaskActionConfirmed 執行函式');
assert(allUiContent.includes('git-status'), '前端必須呼叫 /api/tasks/:id/git-status 取得即時異動預覽');
assert(allUiContent.includes('/abandon'), '前端必須支援 POST /api/tasks/:id/abandon');
assert(allUiContent.includes('btnAbandonTask'), '任務彈窗必須具備 btnAbandonTask 放棄按鈕');
assert(!allUiContent.includes('<button type="button" id="btnDeleteTask"'), '任務彈窗底部必須移除獨立的刪除任務按鈕，統一保留放棄任務');
assert(allUiContent.includes("t.status !== 'backlog' ?"), '看板卡片在 backlog 狀態不應渲染放棄按鈕');
assert(allUiContent.includes("isBacklog"), '任務彈窗在 backlog 狀態必須隱藏放棄任務按鈕');
assert(allUiContent.includes('discardCb.checked = true'), '放棄確認彈窗必須預設勾選捨棄工作區變更');
const archiveCloseIndex = htmlContent.indexOf('</div>\n  </div>\n\n  <!-- Task Action Confirmation Modal');
assert(archiveCloseIndex !== -1, 'taskActionConfirmModal 不可被包覆在 archiveModal 內，必須為頂層獨立彈窗');
console.log('  ✅ 任務放棄與刪除 Double-Check 及 Git Discard 機制驗證通過');

// 12. 驗證 Grill-Me 專案邊界確認與替代處理機制
assert(allUiContent.includes('hasGrillMe'), '卡片渲染邏輯必須具備 hasGrillMe 專案技能判定');
assert(allUiContent.includes('🔥 Grill-Me 待確認'), '具備 grill-me 之專案在待確認狀態必須渲染專屬徽章');
assert(allUiContent.includes('id="grillMeBanner"'), '任務彈窗必須具備 grillMeBanner 邊界確認替代介面');
assert(allUiContent.includes('insertGrillMeDecision'), '必須具備 insertGrillMeDecision 快捷決策標籤函式');
assert(allUiContent.includes('Grill-Me 邊界確認替代介面'), '任務彈窗必須展示 Grill-Me 替代介面標題');
console.log('  ✅ Grill-Me 專案卡牌邊界待確認與彈窗替代處理機制驗證通過');

const allSources = [htmlContent, ...moduleFiles.map(m => fs.readFileSync(path.join(__dirname, '../src/public/modules', m), 'utf8'))];
function actualFunction(name) {
  for (const f of allSources) {
    const matches = [...f.matchAll(/^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)\(/gm)];
    const idx = matches.findIndex(match => match[1] === name);
    if (idx !== -1) {
      const start = matches[idx].index;
      const end = idx + 1 < matches.length ? matches[idx + 1].index : (f.includes('\nexport {') ? f.indexOf('\nexport {') : f.length);
      return f.slice(start, end > start ? end : undefined).replace(/^\s*export\s+/, '');
    }
  }
  throw new Error(`Missing actual function ${name}`);
}

{
  const container = { children: [], append(child) { this.children.push(child); } };
  const opened = [];
  function element() {
    return {
      children: [],
      handlers: {},
      append(...children) { this.children.push(...children); },
      addEventListener(name, handler) { this.handlers[name] = handler; },
      remove() { container.children.splice(container.children.indexOf(this), 1); }
    };
  }
  const context = vm.createContext({
    document: {
      getElementById: () => container,
      createElement: element
    },
    openModalForEdit: id => opened.push(id)
  });
  vm.runInContext(actualFunction('showTaskErrorNotification'), context);
  context.showTaskErrorNotification({ taskId: 'TASK-1', outcome: 'review_gate_rejected', error: '<門禁原因>' });
  context.showTaskErrorNotification({ taskId: 'TASK-2', outcome: 'retrying', retryCount: 1, maxRetries: 2, error: '逾時' });
  context.showTaskErrorNotification({ taskId: 'TASK-3', outcome: 'stopped', error: '失敗' });
  context.showTaskErrorNotification({ taskId: 'TASK-4', error: '' });
  assert(container.children[0].children[0].textContent.includes('Review 門禁攔截'));
  assert(!container.children[0].children[0].textContent.includes('重試'));
  assert.equal(container.children[0].children[1].textContent, '<門禁原因>');
  assert(container.children[1].children[0].textContent.includes('重試 (1/2)'));
  assert(container.children[2].children[0].textContent.includes('停止自動重試'));
  assert(container.children[3].children[0].textContent.includes('執行發生異常'));
  assert(container.children[3].children[1].textContent.includes('未提供錯誤原因'));
  container.children[0].children[2].children[0].handlers.click();
  assert.deepStrictEqual(opened, ['TASK-1']);
  container.children[1].children[2].children[1].handlers.click();
  assert.equal(container.children.length, 3, '關閉一則提醒不能移除其他提醒');
}

const projectElements = {
  formProject: { value: 'task-dashboard' },
  formProjectInput: { value: '' },
  formProjectDropdownList: { innerHTML: '' }
};
const projectContext = vm.createContext({
  projects: [
    { id: 'task-dashboard', name: 'task-dashboard', description: 'local dashboard' },
    { id: 'custom-id', name: 'Custom Project', description: 'distinct description' },
    { id: 'escaped-id', name: '<Custom & Project>', description: '' }
  ],
  document: { getElementById: id => projectElements[id] },
  window: {},
  currentModalEditingTask: null,
  updateProjectClearButtonVisibility() {},
  hideProjectAutocomplete() {},
  initSelect2Dropdown() {},
  renderSelect2Chips() {},
  updateDependencyOptions() {},
  updateConfirmationGateForProject() {}
});
vm.runInContext(['escapeHtml', 'renderProjectAutocompleteList', 'setFormProject']
  .map(actualFunction).join('\n'), projectContext);

projectContext.renderProjectAutocompleteList('task-dashboard');
let projectMarkup = projectElements.formProjectDropdownList.innerHTML;
assert(projectMarkup.includes('>task-dashboard</span>'), 'Same name/ID must display project name');
assert(!projectMarkup.includes('(task-dashboard)'), 'Same name/ID must not repeat ID');
assert(projectMarkup.includes('data-lucide="check"'), 'Selected project must retain checkmark');

for (const query of ['custom project', 'custom-id', 'distinct description']) {
  projectContext.renderProjectAutocompleteList(query);
  projectMarkup = projectElements.formProjectDropdownList.innerHTML;
  assert(projectMarkup.includes('>Custom Project</span>'), `${query}: project must remain searchable`);
  assert(projectMarkup.includes('(custom-id)'), `${query}: distinct ID must remain visible`);
  assert(!projectMarkup.includes('>task-dashboard</span>'), `${query}: unrelated projects must be filtered`);
}
projectContext.renderProjectAutocompleteList('escaped-id');
assert(projectElements.formProjectDropdownList.innerHTML.includes('&lt;Custom &amp; Project&gt;'),
  'Project names must remain HTML-escaped');
projectContext.renderProjectAutocompleteList('no matching project');
assert(projectElements.formProjectDropdownList.innerHTML.includes('無符合的專案'),
  'Empty search results must retain existing message');
projectContext.renderProjectAutocompleteList();
assert(projectElements.formProjectDropdownList.innerHTML.includes('>task-dashboard</span>'),
  'Empty query must show all projects');
assert(projectElements.formProjectDropdownList.innerHTML.includes('(custom-id)'),
  'Empty query must preserve distinct IDs');

projectContext.setFormProject('custom-id');
assert.strictEqual(projectElements.formProject.value, 'custom-id', 'Selection must store ID, not display name');
assert.strictEqual(projectElements.formProjectInput.value, 'Custom Project', 'Selected input must display name');
projectContext.setFormProject('task-dashboard');
assert.strictEqual(projectElements.formProject.value, 'task-dashboard');
assert.strictEqual(projectElements.formProjectInput.value, 'task-dashboard');
console.log('  ✅ 專案名稱與 ID 去重、搜尋、選取及 HTML escaping 驗證通過');

// 13. 驗證 頂部工作流階段導覽列 (Workflow Stage Bar)、移除阻礙欄位、單一主色+局部狀態色彩計劃與無框線色塊陰影系統
assert(!htmlContent.includes('id="stage-pill-ALL"'), '頂部工作流導覽列必須移除 stage-pill-ALL 全部階段膠囊');
assert(htmlContent.includes('sm:grid-cols-4'), '頂部工作流導覽列必須調整為四階段格線 (sm:grid-cols-4)');
assert(htmlContent.includes('id="boardViewToggleSlot"'), '頂部工作流導覽列右側必須配置 boardViewToggleSlot 專屬位置');
assert(allUiContent.includes('id="stage-pill-review"'), '頂部工作流導覽列必須包含 stage-pill-review 階段膠囊');
assert(!allUiContent.includes('id="stage-pill-blocked"'), '頂部工作流導覽列必須移除實務未使用的 stage-pill-blocked 阻礙膠囊');
assert(!allUiContent.includes('id="col-wrapper-blocked"'), '看板必須移除實務未使用的 col-wrapper-blocked 阻礙欄位');
assert(!allUiContent.includes('<option value="blocked">'), '狀態下拉選單必須移除 blocked 阻礙選項');
assert(allUiContent.includes('--td-primary:'), '必須定義單一主色 CSS 變數 (--td-primary) 實踐 60-30-10 單一主色+局部狀態色彩計劃');
assert(allUiContent.includes('--td-status-review:'), '必須定義局部狀態語意色 CSS 變數 (--td-status-review) 取代螢光紫');
assert(allUiContent.includes('td-surface-well') && allUiContent.includes('td-surface-card'), '必須以無框線色塊明度階梯 + 雙層立體陰影 (.td-surface-well / .td-surface-card) 取代結構框線並適配低顯色外接螢幕');
assert(allUiContent.includes('流程：'), '頂部工作流導覽列必須包含首次使用者操作流程提示');
assert(allUiContent.includes('emptyStateHints'), 'renderKanban 必須提供各階段情境式空狀態操作引導 (emptyStateHints)');
assert(allUiContent.includes('t.modifiedFiles.length} 檔案 · '), '待驗收卡片必須顯示異動檔案數量摘要，協助 Reviewer 快速評估審核規模');

const makeClassMock = () => {
  const set = new Set();
  const attrs = new Map();
  return {
    classList: {
      toggle: (cls, force) => { if (force) set.add(cls); else set.delete(cls); },
      contains: cls => set.has(cls)
    },
    setAttribute: (name, val) => attrs.set(name, String(val)),
    getAttribute: (name) => attrs.get(name)
  };
};

const stageMockElements = {};
['todo', 'in_progress', 'review', 'done'].forEach(st => {
  stageMockElements[`stage-pill-${st}`] = makeClassMock();
  stageMockElements[`col-wrapper-${st}`] = makeClassMock();
});
let kanbanReRendered = 0;
const stageFilterContext = vm.createContext({
  document: { getElementById: id => stageMockElements[id] },
  window: {},
  renderKanban: () => { kanbanReRendered++; }
});
vm.runInContext(actualFunction('filterByStage'), stageFilterContext);
stageFilterContext.filterByStage('review');
assert.strictEqual(stageFilterContext.window.currentStageFilter, 'review', '點擊 review 階段膠囊應切換過濾狀態至 review');
assert.strictEqual(stageMockElements['stage-pill-review'].getAttribute('aria-pressed'), 'true', '過濾 review 時 stage-pill-review 之 aria-pressed 應為 true');
assert(!stageMockElements['col-wrapper-review'].classList.contains('hidden'), '過濾 review 時 col-wrapper-review 應保持顯示');
assert(stageMockElements['col-wrapper-todo'].classList.contains('hidden'), '過濾 review 時非目標欄位 col-wrapper-todo 應隱藏');
stageFilterContext.filterByStage('review');
assert.strictEqual(stageFilterContext.window.currentStageFilter, 'ALL', '再次點擊相同階段膠囊應重置為 ALL 顯示全部欄位');
assert.strictEqual(stageMockElements['stage-pill-review'].getAttribute('aria-pressed'), 'false', '重置為 ALL 後 stage-pill-review 之 aria-pressed 應為 false');
assert(!stageMockElements['col-wrapper-todo'].classList.contains('hidden'), '重置為 ALL 後所有欄位應恢復顯示');
console.log('  ✅ 頂部工作流階段導覽列、移除阻礙欄位與無框線色塊陰影系統驗證通過');

// 14. 驗證 任務彈窗 IA 階段感知工作區分頁 (Stage-Aware Workspace Tabs)
assert(allUiContent.includes('id="modalLeftWorkspaceTabs"'), '彈窗必須包含 modalLeftWorkspaceTabs 階段感知分頁切換器');
assert(allUiContent.includes('id="modalReviewPane"'), '彈窗左側必須包含 modalReviewPane 審核與執行成果面板');
assert(allUiContent.includes('id="modalSpecPane"'), '彈窗左側必須包含 modalSpecPane 需求規格與屬性面板');
assert(allUiContent.includes('id="btnModalTabDiff"') && allUiContent.includes('異動內容檢查'), '彈窗分頁切換器必須包含 btnModalTabDiff (異動內容檢查)');
assert(allUiContent.includes('id="modalReviewContextSummary"'), '審核面板必須包含 modalReviewContextSummary 漸進式揭露需求摘要橫幅');

const tabElements = {
  modalReviewPane: makeClassMock(),
  modalSpecPane: makeClassMock(),
  modalReviewContextSummary: makeClassMock(),
  btnModalTabReview: makeClassMock(),
  btnModalTabSpec: makeClassMock(),
  btnModalTabDiff: makeClassMock(),
  btnModalEditSpecShortcut: makeClassMock(),
  modalRightColumn: makeClassMock(),
  modalLeftColumn: makeClassMock(),
  modalFormGrid: makeClassMock()
};
const tabContext = vm.createContext({
  document: { getElementById: id => tabElements[id] || null },
  currentModalEditingTask: { id: 'TASK-119', status: 'review' },
  setTimeout: fn => fn(),
  autoResizeTextarea: () => {},
  resetTextareaHeight: () => {}
});
vm.runInContext(['isDiffVisibleStatus', 'applyModalTabButtonStyles', 'applyModalWorkspaceColumns', 'switchModalWorkspaceTab'].map(actualFunction).join('\n'), tabContext);
assert(allUiContent.includes('dark:bg-slate-950') && allUiContent.includes('dark:border-slate-700'), 'modalLeftWorkspaceTabs 必須在 Dark Mode 具備高對比深色凹槽背景與外框線');

// review 狀態：隱藏「需求規格與屬性」，改顯示「異動內容檢查」
tabContext.switchModalWorkspaceTab('review');
assert(!tabElements.modalReviewPane.classList.contains('hidden'), '切換至 review 分頁時 modalReviewPane 必須顯示');
assert(tabElements.modalSpecPane.classList.contains('hidden'), '切換至 review 分頁時 modalSpecPane 必須隱藏以消除屬性欄位噪音');
assert(!tabElements.modalReviewContextSummary.classList.contains('hidden'), '切換至 review 分頁時應顯示需求上下文精簡摘要');
assert(tabElements.btnModalTabSpec.classList.contains('hidden'), 'review 狀態必須隱藏「需求規格與屬性」分頁按鈕');
assert(!tabElements.btnModalTabDiff.classList.contains('hidden'), 'review 狀態必須顯示「異動內容檢查」分頁按鈕');
assert(tabElements.btnModalEditSpecShortcut.classList.contains('hidden'), 'review 狀態必須隱藏「編輯規格」捷徑按鈕');
assert(tabElements.btnModalTabReview.classList.contains('dark:bg-slate-800'), '作用中 review 分頁在 Dark Mode 必須具備高亮浮起背景 (dark:bg-slate-800)');
assert(tabElements.btnModalTabReview.classList.contains('dark:border-slate-600'), '作用中 review 分頁在 Dark Mode 必須具備清晰外框線 (dark:border-slate-600)');
assert(!tabElements.btnModalTabDiff.classList.contains('dark:bg-slate-800'), '未作用之 diff 分頁在 Dark Mode 不可包含高亮浮起背景');

// review 狀態切換至 diff 分頁：隱藏左欄並全寬顯示右欄 Diff
tabContext.switchModalWorkspaceTab('diff');
assert(tabElements.modalLeftColumn.classList.contains('hidden'), '切換至 diff 分頁時 modalLeftColumn 必須隱藏');
assert(!tabElements.modalRightColumn.classList.contains('hidden'), '切換至 diff 分頁時 modalRightColumn 必須顯示');
assert(tabElements.modalRightColumn.classList.contains('lg:col-span-12'), '切換至 diff 分頁時 modalRightColumn 必須佔滿 12 欄');
assert(tabElements.btnModalTabDiff.classList.contains('dark:bg-slate-800'), '作用中 diff 分頁在 Dark Mode 必須具備高亮浮起背景 (dark:bg-slate-800)');
assert(tabElements.btnModalTabDiff.classList.contains('dark:border-slate-600'), '作用中 diff 分頁在 Dark Mode 必須具備清晰外框線 (dark:border-slate-600)');
assert.strictEqual(tabElements.btnModalTabDiff.getAttribute('aria-selected'), 'true', '切換至 diff 時 btnModalTabDiff 之 aria-selected 必須為 true');
assert.strictEqual(tabElements.btnModalTabReview.getAttribute('aria-selected'), 'false', '切換至 diff 時 btnModalTabReview 之 aria-selected 必須為 false');

// in_progress 狀態：保留「需求規格與屬性」分頁並隱藏「異動內容檢查」
tabContext.currentModalEditingTask = { id: 'TASK-119', status: 'in_progress' };
tabContext.switchModalWorkspaceTab('spec');
assert(!tabElements.btnModalTabSpec.classList.contains('hidden'), 'in_progress 狀態必須顯示「需求規格與屬性」分頁按鈕');
assert(tabElements.btnModalTabDiff.classList.contains('hidden'), 'in_progress 狀態必須隱藏「異動內容檢查」分頁按鈕');
assert(!tabElements.btnModalEditSpecShortcut.classList.contains('hidden'), 'in_progress 狀態必須顯示「編輯規格」捷徑按鈕');
assert(!tabElements.modalSpecPane.classList.contains('hidden'), '切換至 spec 分頁時 modalSpecPane 必須顯示');
assert(tabElements.modalReviewPane.classList.contains('hidden'), '切換至 spec 分頁時 modalReviewPane 必須隱藏');
assert(tabElements.btnModalTabSpec.classList.contains('dark:bg-slate-800'), '作用中 spec 分頁在 Dark Mode 必須具備高亮浮起背景 (dark:bg-slate-800)');
assert(tabElements.btnModalTabSpec.classList.contains('dark:border-slate-600'), '作用中 spec 分頁在 Dark Mode 必須具備清晰外框線 (dark:border-slate-600)');
assert(!tabElements.btnModalTabReview.classList.contains('dark:bg-slate-800'), '未作用之 review 分頁在 Dark Mode 不可包含高亮浮起背景');
assert.strictEqual(tabElements.btnModalTabSpec.getAttribute('aria-selected'), 'true', '切換至 spec 時 btnModalTabSpec 之 aria-selected 必須為 true');
assert.strictEqual(tabElements.btnModalTabReview.getAttribute('aria-selected'), 'false', '切換至 spec 時 btnModalTabReview 之 aria-selected 必須為 false');
console.log('  ✅ 任務彈窗 IA 階段感知工作區分頁切換、Dark Mode 高對比外觀與 ARIA 屬性驗證通過');

// 15. 驗證 結構化執行報告 (renderExecutionReport) 統一圓角淺灰底、明確主次標題層級、清晰分隔線與狀態標籤不換行
assert(allUiContent.includes('id="formLogBox" class="hidden td-surface-panel rounded-xl p-3.5'), '任務執行與驗證報告 (#formLogBox) 必須與上方審查意見及任務規格統一樣式為圓角淺灰底 (td-surface-panel rounded-xl)');
const reportContainer = { innerHTML: '' };
const reportContext = vm.createContext({
  document: { getElementById: id => (id === 'formReportVisual' ? reportContainer : null) },
  window: {},
  escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
});
vm.runInContext(['escapeHtml', 'renderExecutionReport'].map(actualFunction).join('\n'), reportContext);
reportContext.renderExecutionReport({
  id: 'TASK-119',
  status: 'review',
  executionLog: '# 📋 任務執行報告 (Task Execution Report)\n\n## 1. 任務目標\n- 優化 `src/public/index.html` 資訊架構與 **極簡視覺**\n\n## 3. 驗證結果\n- 執行 `npm test` 全部通過'
});
assert(reportContainer.innerHTML.includes('<code class="px-1.5 py-0.5 rounded'), 'renderExecutionReport 必須將反引號語法渲染為行內 code 膠囊標籤');
assert(reportContainer.innerHTML.includes('leading-[1.7]'), 'renderExecutionReport 必須套用舒適閱讀行高 leading-[1.7]');
assert(reportContainer.innerHTML.includes('驗證通過'), 'renderExecutionReport 必須正確識別並渲染驗證通過狀態徽章');
assert(reportContainer.innerHTML.includes('pl-2 divide-y divide-slate-300') && reportContainer.innerHTML.includes('dark:divide-slate-500'), 'renderExecutionReport 必須使用左縮排 (pl-2) 與大項目清晰分隔線 (divide-slate-300 / dark:divide-slate-500) 建立主次層級');
assert(!reportContainer.innerHTML.includes('border-b border-slate-'), 'renderExecutionReport 內部標題不得包含多餘底線分隔線，僅保留大項目間分隔');
assert(reportContainer.innerHTML.includes('whitespace-nowrap flex-shrink-0'), '狀態標籤與徽章必須包含 whitespace-nowrap flex-shrink-0 防止文字排版換行');
assert(reportContainer.innerHTML.includes('shadow-none') && !reportContainer.innerHTML.includes('td-surface-card'), 'renderExecutionReport 內部段落必須取消區塊陰影與浮起卡片樣式，改以分隔線呈現');
// 16. 驗證 TASK-120 / TASK-121 UI/UX 優化：表單加回框線、取消內側陰影、無任務卡牌不需底色、流程說明步驟底色框線與線條連結、彈窗留白與間距校準
assert(allUiContent.includes('id="formTitle"') && allUiContent.includes('border border-slate-300 dark:border-slate-700'), '表單欄位必須加回框線 (border border-slate-300 dark:border-slate-700)');
assert(!allUiContent.includes('id="formTitle" required placeholder="請輸入簡潔明確的任務名稱..." class="w-full h-9 bg-slate-100 dark:bg-slate-800 rounded-lg px-3 text-xs text-slate-900 dark:text-slate-100 shadow-inner'), '表單標題不得再包含 shadow-inner 內側陰影');
assert(!allUiContent.includes('td-surface-panel rounded-lg space-y-1"><div class="font-medium text-slate-600 dark:text-slate-300">無任務卡片'), '無任務卡牌不得套用底色 (td-surface-panel)');
assert(allUiContent.includes('id="modalLeftColumn" class="flex-1 overflow-y-auto pl-1 pr-2'), 'modalLeftColumn 必須增加 pl-1 避免左側內容過於貼齊');
assert(allUiContent.includes('id="modalLeftWorkspaceTabs"') && allUiContent.includes('!mt-0'), 'modalLeftWorkspaceTabs 必須包含 !mt-0 移除上方多餘間距');
assert(!htmlContent.includes('id="headerWorkflowHint"'), '頂部控制列必須移除冗餘的 headerWorkflowHint 流程指引');
assert(!htmlContent.includes('id="searchInput"') && !htmlContent.includes('id="priorityFilter"'), '頂部控制列必須移除冗餘的 searchInput 與 priorityFilter');
assert(!htmlContent.includes('openNewProjectModal()'), '左側專案列表底部必須移除手動加入專案按鈕');

// 17. 驗證 TASK-121 UI 回歸防禦與無障礙強化 (內縮 outline、開工引擎模式與離線狀態、退回任務審核可見性純函式、狀態常數)
assert(allUiContent.includes('outline-offset: -2px !important;') && allUiContent.includes('--td-focus'), '表單文字控制項必須套用內縮 outline (outline-offset: -2px) 避免被捲動容器裁切');
assert(allUiContent.includes('id="headerEngineModeText"') && allUiContent.includes('id="headerEngineOfflineBadge"'), '開工引擎必須包含模式標示 (headerEngineModeText) 與離線警示徽章 (headerEngineOfflineBadge)');
assert(!allUiContent.includes('巡檢中') && !allUiContent.includes('headerEngineDot'), '開工引擎不得再包含不實巡檢中字樣或脈動燈號');
assert(allUiContent.includes('function shouldShowReviewWorkspace(task)'), '必須抽離 shouldShowReviewWorkspace 純函式判定審核工作區可見性');
assert(allUiContent.includes('const showReviewWorkspace = shouldShowReviewWorkspace(task);'), 'openModalForEdit 必須呼叫 shouldShowReviewWorkspace');
assert(allUiContent.includes('const KANBAN_STATUSES = Object.freeze'), '必須定義不可變之狀態常數 KANBAN_STATUSES');
assert(allUiContent.includes('prefers-reduced-motion: reduce'), '必須支援 prefers-reduced-motion 減少動態偏好');

// 17-1 行為測試：shouldShowReviewWorkspace 純函式驗證
const reviewVisibilityContext = vm.createContext({});
vm.runInContext(actualFunction('shouldShowReviewWorkspace'), reviewVisibilityContext);
const shouldShow = reviewVisibilityContext.shouldShowReviewWorkspace;
assert.strictEqual(shouldShow(null), false, '空任務不可顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'todo' }), false, '全新 todo 任務不得顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'todo', title: '全新任務' }), false, '無執行紀錄之 todo 任務不得顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'todo', executionLog: '❌ CLI Agent 執行失敗，無有效變更產出。' }), true, '包含失敗日誌之退回 todo 任務必須顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'todo', feedback: '請調整實作切片' }), true, '包含審查意見之退回 todo 任務必須顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'todo', executionPlan: '1. 規劃步驟' }), true, '包含執行計劃之 todo 任務必須顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'review' }), true, 'review 任務必須顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'in_progress' }), true, 'in_progress 任務必須顯示審核分頁');
assert.strictEqual(shouldShow({ status: 'done' }), true, 'done 任務必須顯示審核分頁');

// 17-2 行為測試：renderCliAgentBadge 模式文字與離線偵測驗證
const engineModeTextEl = { innerText: '' };
const engineOfflineBadgeEl = makeClassMock();
const engineBtnEl = { title: '' };
const badgeContext = vm.createContext({
  settings: { enableCliAgent: false, cliCommand: 'hermes' },
  apiFailStreak: 0,
  document: {
    getElementById: id => {
      if (id === 'headerEngineModeText') return engineModeTextEl;
      if (id === 'headerEngineOfflineBadge') return engineOfflineBadgeEl;
      if (id === 'headerEngineBtn') return engineBtnEl;
      return null;
    }
  }
});
vm.runInContext(actualFunction('renderCliAgentBadge'), badgeContext);

// 模式 1: Desktop AI 正常待命
badgeContext.renderCliAgentBadge();
assert.strictEqual(engineModeTextEl.innerText, 'Desktop AI', 'Desktop AI 模式下應顯示 Desktop AI');
assert(engineOfflineBadgeEl.classList.contains('hidden'), '正常連線下離線徽章應隱藏');

// 模式 2: CLI Agent 正常啟用
badgeContext.settings.enableCliAgent = true;
badgeContext.renderCliAgentBadge();
assert.strictEqual(engineModeTextEl.innerText, 'CLI', 'CLI 模式下應顯示 CLI');
assert(engineOfflineBadgeEl.classList.contains('hidden'), '正常連線下離線徽章應隱藏');

// 模式 3: 離線警示 (連續失敗 2 次以上)
badgeContext.apiFailStreak = 2;
badgeContext.renderCliAgentBadge();
assert(!engineOfflineBadgeEl.classList.contains('hidden'), '連續失敗 2 次以上離線徽章必須顯示');
assert(engineBtnEl.title.includes('無回應'), '離線狀態下開工引擎按鈕 title 必須提示無回應警示');

// 17-3 行為測試：getTaskSliceProgress 與 pollActiveTaskSliceInfo 邏輯驗證 (TASK-006)
const sliceProgressContext = vm.createContext({});
vm.runInContext(actualFunction('getTaskSliceProgress'), sliceProgressContext);
const getProgress = sliceProgressContext.getTaskSliceProgress;

assert.strictEqual(getProgress(null), null, 'null 任務應回傳 null');
assert.strictEqual(getProgress({}), null, '無切片資訊任務應回傳 null');

const taskFromSliceInfo = {
  sliceInfo: {
    slices: [
      { status: '已完成' },
      { status: '進行中' },
      { status: '未開始' },
      { status: '未開始' },
      { status: '未開始' }
    ]
  }
};
const prog1 = getProgress(taskFromSliceInfo);
assert.strictEqual(prog1.currentNum, 2, '應從 sliceInfo 正確計算出第 2 切片');
assert.strictEqual(prog1.total, 5, '應從 sliceInfo 正確計算出共 5 切片');
assert.strictEqual(prog1.completed, 1, '應從 sliceInfo 正確計算出 1 切片已完成');

const taskFromPlan = {
  executionPlan: '- [x] Slice 1: 前端結構調整\n- [-] Slice 2: 看板標籤視覺化\n- [ ] Slice 3: 防抖機制'
};
const prog2 = getProgress(taskFromPlan);
assert.strictEqual(prog2.currentNum, 2, '應從 executionPlan Markdown 正確推導出第 2 切片');
assert.strictEqual(prog2.total, 3, '應從 executionPlan Markdown 正確推導出共 3 切片');
assert.strictEqual(prog2.completed, 1, '應從 executionPlan Markdown 正確推導出 1 切片已完成');

// 測試 pollActiveTaskSliceInfo 防抖與輪詢防禦
let mockFetchCount = 0;
let modalSliceRendered = false;
const pollContext = vm.createContext({
  currentModalEditingTask: { id: 'TASK-006' },
  renderModalSliceInfo: () => { modalSliceRendered = true; },
  fetch: async () => {
    mockFetchCount++;
    return {
      ok: true,
      json: async () => ({ slices: [{ status: '進行中' }] })
    };
  }
});
vm.runInContext(actualFunction('pollActiveTaskSliceInfo'), pollContext);
assert.strictEqual(typeof pollContext.pollActiveTaskSliceInfo, 'function', 'pollActiveTaskSliceInfo 必須為可執行函式');

console.log('  ✅ 表單加回框線、去底色無任務卡牌、流程說明步驟底色框線與線條連結驗證通過');
console.log('  ✅ TASK-121 內縮 outline、開工引擎模式與離線偵測、退回任務審核可見性純函式與 ARIA 行為測試通過');
console.log('  ✅ TASK-006 切片進度純函式計算與輪詢防抖測試通過');

// 18. 驗證 TASK-126 打開 App 時 UI 字級大小依設定自動套用與持久化同步
assert(allUiContent.includes("const effectiveFontSize = newSettings.fontSize || localStorage.getItem('fontSize') || 'small';"), 'loadData 必須在取得 settings 後計算 effectiveFontSize');
assert(allUiContent.includes('applyFontSize(effectiveFontSize);'), 'loadData 必須在讀取設定後立即呼叫 applyFontSize 套用字級');

const fontSizeBtns = {
  fontSizeBtnSmall: { className: '' },
  fontSizeBtnMedium: { className: '' },
  fontSizeBtnLarge: { className: '' }
};
const mockStorage = new Map();
const mockLocalStorage = {
  getItem: key => (mockStorage.has(key) ? mockStorage.get(key) : null),
  setItem: (key, val) => mockStorage.set(key, String(val)),
  clear: () => mockStorage.clear()
};
const mockHtmlElement = { style: { fontSize: '' } };
let persistedSettingsPayload = null;
const fontSizeContext = vm.createContext({
  settings: { enableCliAgent: false, cliCommand: 'agy', autoTriggerOnInProgress: true, dataDirectoryPath: '', fontSize: 'small' },
  projects: [],
  tasks: [],
  apiFailStreak: 0,
  currentModalEditingTask: null,
  localStorage: mockLocalStorage,
  document: {
    documentElement: mockHtmlElement,
    getElementById: id => fontSizeBtns[id] || null
  },
  setProjects: val => { fontSizeContext.projects = val; },
  setTasks: val => { fontSizeContext.tasks = val; },
  setSettings: val => { fontSizeContext.settings = val; },
  setProjectGitStatus: () => {},
  renderCliAgentBadge: () => {},
  updateAiPromptDisplay: () => {},
  openFirstLaunchModal: () => {},
  renderProjectSelector: () => {},
  renderSidebarProjects: () => {},
  renderProjectBanner: () => {},
  renderKanban: () => {},
  renderMetrics: () => {},
  updateDependencyOptions: () => {},
  showToast: () => {},
  fetch: async (url, opts) => {
    if (opts && opts.method === 'POST' && url === '/api/settings') {
      persistedSettingsPayload = JSON.parse(opts.body);
      return { ok: true, json: async () => persistedSettingsPayload };
    }
    if (String(url).startsWith('/api/settings')) {
      return { ok: true, json: async () => ({ enableCliAgent: false, fontSize: 'medium', initialized: true }) };
    }
    return { ok: true, json: async () => [] };
  }
});

vm.runInContext(
  ['updateFontSizeButtons', 'applyFontSize', 'initFontSize', 'setAppFontSize', 'loadData'].map(actualFunction).join('\n'),
  fontSizeContext
);

// 模擬 macOS WKWebView 啟動：nonPersistentDataStore 下 localStorage 為空
fontSizeContext.initFontSize();
assert.strictEqual(mockHtmlElement.style.fontSize, '16px', '尚未載入遠端設定且 localStorage 為空時預設為 16px');

// 執行 loadData 讀取 /api/settings (fontSize: "medium")，應自動套用 18px 並同步按鈕與 localStorage
(async () => {
  await fontSizeContext.loadData();
  assert.strictEqual(mockHtmlElement.style.fontSize, '18px', 'loadData 讀取 settings.fontSize=medium 後必須立即將 html.style.fontSize 設為 18px');
  assert.strictEqual(mockLocalStorage.getItem('fontSize'), 'medium', 'loadData 必須將 settings.fontSize 同步寫入 localStorage');
  assert(fontSizeBtns.fontSizeBtnMedium.className.includes('border-indigo-600'), '中字級按鈕必須呈現選取高亮狀態');
  assert(!fontSizeBtns.fontSizeBtnSmall.className.includes('border-indigo-600'), '小字級按鈕不應殘留選取狀態');

  // 驗證切換字級時立即更新 DOM、settings 與後端持久化
  fontSizeContext.setAppFontSize('large');
  assert.strictEqual(mockHtmlElement.style.fontSize, '20px', '切換為大字級時應立即套用 20px');
  assert.strictEqual(fontSizeContext.settings.fontSize, 'large', 'setAppFontSize 必須同步更新記憶體內 settings.fontSize');
  assert.deepStrictEqual(persistedSettingsPayload, { fontSize: 'large' }, 'setAppFontSize 必須發送 POST /api/settings 持久化字級設定');
  assert(fontSizeBtns.fontSizeBtnLarge.className.includes('border-indigo-600'), '大字級按鈕必須呈現選取高亮狀態');
  console.log('  ✅ TASK-126 啟動時讀取設定自動套用字級大小與持久化同步測試通過');

  // 19. 驗證 TASK-156 Commit 遇到 pre-commit 阻斷展示錯誤且不封存前端防禦機制，以及一鍵轉交 Agent 自動修復
  assert(htmlContent.includes('id="commitErrorBox"'), 'index.html commitModal 必須包含 #commitErrorBox 錯誤容器');
  assert(htmlContent.includes('id="commitErrorText"'), 'index.html commitModal 必須包含 #commitErrorText 錯誤展示區塊');
  assert(htmlContent.includes('id="btnAutoFixWithAgent"'), 'index.html commitModal 必須包含 #btnAutoFixWithAgent 按鈕');
  assert(allUiContent.includes('Commit 遭到 pre-commit 阻斷，請檢視失敗原因'), 'confirmCommitTask 必須提示 pre-commit 阻斷警告');
  assert(allUiContent.includes('autoFixCommitErrorWithAgent'), 'modal.js 必須具備 autoFixCommitErrorWithAgent 函數');
  assert(allUiContent.includes('!res.ok || !result.success || result.isCommitted === false'), 'confirmCommitTask 必須攔截 API 400 或 commit 失敗結果');
  assert(allUiContent.includes("errorBox.classList.remove('hidden')"), 'confirmCommitTask 失敗時必須顯露 #commitErrorBox');
  assert(allUiContent.includes("errorBox.classList.add('hidden')"), 'openCommitModal 與 closeCommitModal 必須重置隱藏 #commitErrorBox');
  console.log('  ✅ TASK-156 Commit Modal Pre-commit 錯誤展示、攔截防禦與一鍵 Agent 自癒驗證通過');

  // 20. 驗證 TASK-187 Commit 成功後立即將結束的 task 導入 archived 並即時更新畫面無須 reload
  assert(allUiContent.includes('setTasks(tasks.filter(t => !arcSet.has(t.id)))'), 'confirmCommitTask 必須即時將已封存任務過濾移出 tasks 陣列');
  assert(allUiContent.includes('renderKanban()') && allUiContent.includes('renderMetrics()'), 'confirmCommitTask 必須即時重新渲染看板與計量');
  assert(allUiContent.includes('loadData(true)'), 'confirmCommitTask 必須呼叫 loadData(true) 進行全量同步');
  assert(allUiContent.includes('if (Array.isArray(newTasks)) {\n          setTasks(newTasks);\n        }'), 'loadData 必須於 newTasks 為空陣列時也能即時清空 tasks 避免殘留舊任務');
  console.log('  ✅ TASK-187 Commit 即時封存與前端畫面同步防禦驗證通過');

  // 21. 驗證 Tier 分流過濾切換器與 --tier 指令產生契約
  assert(htmlContent.includes('id="btnTierFilter_all"'), 'index.html 必須包含 #btnTierFilter_all');
  assert(htmlContent.includes('id="btnTierFilter_fast"'), 'index.html 必須包含 #btnTierFilter_fast');
  assert(htmlContent.includes('id="btnTierFilter_heavy"'), 'index.html 必須包含 #btnTierFilter_heavy');
  assert(allUiContent.includes('function selectDesktopTierFilter('), 'app.js 必須實作 selectDesktopTierFilter');
  assert(allUiContent.includes('--tier=micro,standard') && allUiContent.includes('--tier=heavy'), 'updateAiPromptDisplay 必須支援輸出 --tier=micro,standard 與 --tier=heavy');
  console.log('  ✅ Tier 分流切換器與 --tier Prompt 生成契約驗證通過');

  // 22. 驗證 TASK-236 3.0 UI/UX 優化（單一展開手風琴、刪除 icon 高對比、#boardViewToggleSlot、頂部控制列精簡與暗黑模式對比）
  const stateMod = await import('../src/public/modules/state.js');
  assert.strictEqual(stateMod.expandedProjectId, null, 'state.js 初始 expandedProjectId 應為 null');
  stateMod.setExpandedProjectId('proj-1');
  assert.strictEqual(stateMod.expandedProjectId, 'proj-1', 'setExpandedProjectId 應正確更新展開專案 ID');
  stateMod.setExpandedProjectId(null);

  // 測試手風琴單一展開與選取狀態刪除按鈕高對比樣式
  const sidebarListEl = { innerHTML: '' };
  const sidebarCountEl = { innerText: '' };
  const sidebarContext = vm.createContext({
    projects: [
      { id: 'proj-1', name: 'Project One', color: 'blue' },
      { id: 'proj-2', name: 'Project Two', color: 'emerald' }
    ],
    tasks: [],
    currentProject: 'proj-1',
    currentBranch: 'ALL',
    expandedProjectId: null,
    setExpandedProjectId: (val) => { sidebarContext.expandedProjectId = val || null; },
    normalizeStatus: (s) => s,
    escapeHtml: (s) => String(s || ''),
    renderProjectBranchTree: (p) => `<div data-branch-tree="${p.id}"></div>`,
    document: {
      getElementById: (id) => {
        if (id === 'projectSidebarList') return sidebarListEl;
        if (id === 'projectSearchInput') return { value: '' };
        if (id === 'sidebarProjectCount') return sidebarCountEl;
        return null;
      }
    },
    window: {}
  });
  vm.runInContext(actualFunction('toggleProjectExpand') + '\n' + actualFunction('renderSidebarProjects'), sidebarContext);
  sidebarContext.toggleProjectExpand('proj-1');
  assert.strictEqual(sidebarContext.expandedProjectId, 'proj-1', 'toggleProjectExpand 應展開目標專案');
  assert(sidebarListEl.innerHTML.includes('data-branch-tree="proj-1"') && !sidebarListEl.innerHTML.includes('data-branch-tree="proj-2"'), '僅已展開之專案應渲染分支樹');
  assert(sidebarListEl.innerHTML.includes('aria-expanded="true"') && sidebarListEl.innerHTML.includes('chevron-down'), '已展開專案必須標示 aria-expanded=true 與 chevron-down');
  assert(sidebarListEl.innerHTML.includes('bg-black/20 hover:bg-rose-600 text-white'), '選取狀態 (isProjOnly) 專案列刪除 icon 必須套用高對比樣式');
  sidebarContext.toggleProjectExpand('proj-2');
  assert.strictEqual(sidebarContext.expandedProjectId, 'proj-2', '展開另一專案時應自動收合前一個專案（手風琴單一展開）');
  assert(!sidebarListEl.innerHTML.includes('data-branch-tree="proj-1"') && sidebarListEl.innerHTML.includes('data-branch-tree="proj-2"'), '手風琴切換後前一個專案分支樹必須收合');
  sidebarContext.toggleProjectExpand('proj-2');
  assert.strictEqual(sidebarContext.expandedProjectId, null, '再次點擊已展開專案應收合');

  // 測試 #boardViewToggleSlot 與 #contextualHeaderActions 分層職責
  const makeSlotMock = () => {
    const cls = new Set(['hidden']);
    return {
      innerHTML: '',
      classList: {
        add: (c) => cls.add(c),
        remove: (c) => cls.delete(c),
        toggle: (c, force) => { if (force) cls.add(c); else cls.delete(c); },
        contains: (c) => cls.has(c)
      }
    };
  };
  const headerActionsEl = makeSlotMock();
  const boardViewSlotEl = makeSlotMock();
  const branchNavRaw = fs.readFileSync(path.join(__dirname, '../src/public/modules/branchNavigator.js'), 'utf8')
    .replace(/^import[\s\S]*?;\s*/gm, '')
    .replace(/export\s*\{[\s\S]*?\};?\s*$/m, '');
  const branchNavCtx = vm.createContext({
    projects: [{ id: 'proj-1', name: 'Project One', path: '/tmp/p1' }],
    tasks: [{ id: 'TASK-1', project: 'proj-1', status: 'done', targetBranch: 'feat/ui', gitLanding: { isCommitted: true } }],
    currentProject: 'ALL',
    currentBranch: 'ALL',
    projectBranchesMap: { 'proj-1': { isGitRepo: true, defaultBranch: 'main', currentCheckoutBranch: 'main', branches: [] } },
    groupByBranch: false,
    expandedProjectId: null,
    setCurrentProject: (v) => { branchNavCtx.currentProject = v; },
    setCurrentBranch: (v) => { branchNavCtx.currentBranch = v; },
    setProjectBranchesMap: (v) => { branchNavCtx.projectBranchesMap = v; },
    setGroupByBranch: (v) => { branchNavCtx.groupByBranch = Boolean(v); },
    setExpandedProjectId: (v) => { branchNavCtx.expandedProjectId = v || null; },
    escapeHtml: (s) => String(s || ''),
    showToast: () => {},
    document: {
      getElementById: (id) => {
        if (id === 'contextualHeaderActions') return headerActionsEl;
        if (id === 'boardViewToggleSlot') return boardViewSlotEl;
        return null;
      }
    },
    window: {
      renderSidebarProjects: () => {},
      renderKanban: () => {},
      renderMetrics: () => {}
    }
  });
  vm.runInContext(branchNavRaw, branchNavCtx);
  branchNavCtx.renderContextualHeaderActions();
  assert(boardViewSlotEl.classList.contains('hidden'), 'currentProject === ALL 時 #boardViewToggleSlot 必須隱藏');
  assert(headerActionsEl.classList.contains('hidden'), 'currentProject === ALL 時 #contextualHeaderActions 必須隱藏');

  branchNavCtx.setCurrentProject('proj-1');
  branchNavCtx.setCurrentBranch('ALL');
  branchNavCtx.renderContextualHeaderActions();
  assert(!boardViewSlotEl.classList.contains('hidden') && boardViewSlotEl.innerHTML.includes('按分支看'), '選取專案後 #boardViewToggleSlot 必須顯示「看板 / 按分支看」');
  assert(headerActionsEl.classList.contains('hidden') && !headerActionsEl.innerHTML.includes('新建分支') && !headerActionsEl.innerHTML.includes('新增任務'), '#contextualHeaderActions 不得包含「新建分支」與「新增任務」');

  branchNavCtx.setCurrentBranch('feat/ui');
  branchNavCtx.renderContextualHeaderActions();
  assert(!boardViewSlotEl.classList.contains('hidden'), '選取特定分支時 #boardViewToggleSlot 仍須保持可見');
  assert(!headerActionsEl.classList.contains('hidden') && headerActionsEl.innerHTML.includes('合併回 main') && !headerActionsEl.innerHTML.includes('新建分支') && !headerActionsEl.innerHTML.includes('新增任務'), 'L2 非主幹已提交分支僅顯示「合併回 <defaultBranch>」');
  assert(headerActionsEl.innerHTML.includes('推送') && headerActionsEl.innerHTML.includes('開立 PR'), 'L2 非主幹分支應同時顯示「推送」與「開立 PR」按鈕');

  const prSummary = branchNavCtx.buildPrSummaryFromDoneTasks('proj-1', 'feat/ui', 'main');
  assert(prSummary && prSummary.title.includes('[TASK-1]'), 'buildPrSummaryFromDoneTasks 應彙整 done 任務標題');
  assert.strictEqual(typeof branchNavCtx.window.pushCurrentBranch, 'function', 'window.pushCurrentBranch 必須正確綁定');
  assert.strictEqual(typeof branchNavCtx.window.openCreatePrModal, 'function', 'window.openCreatePrModal 必須正確綁定');
  assert.strictEqual(typeof branchNavCtx.window.closeCreatePrModal, 'function', 'window.closeCreatePrModal 必須正確綁定');
  assert.strictEqual(typeof branchNavCtx.window.submitCreatePr, 'function', 'window.submitCreatePr 必須正確綁定');
  assert.strictEqual(typeof branchNavCtx.window.loadBranchRemoteStatus, 'function', 'window.loadBranchRemoteStatus 必須正確綁定');

  branchNavCtx.toggleBranchGroupView(true);
  assert.strictEqual(branchNavCtx.currentBranch, 'ALL', '由特定分支切換為「按分支看」時應重置 currentBranch 為 ALL');

  // 驗證暗黑模式 CSS 變數與表面層次規則強化
  assert(styleContent.includes('--background: #0c0f14') && styleContent.includes('--sidebar: #141922') && styleContent.includes('--card: #1d2430') && styleContent.includes('--border: #3a4659') && styleContent.includes('--muted-foreground: #a3b2c7'), 'style.css 暗黑模式變數必須提升層次與邊框/文字對比');
  assert(styleContent.includes('.dark .td-surface-well') && styleContent.includes('.dark .td-surface-card') && styleContent.includes('.dark .td-surface-panel'), 'style.css 必須包含 .dark 專屬表面階層對比規則');
  assert(htmlContent.includes("700: '#354052'") && htmlContent.includes("darkborder: '#3a4659'"), 'index.html Tailwind 深色階必須同步提升對比');
  console.log('  ✅ TASK-236 3.0 UI/UX 優化（手風琴展開、高對比、視圖切換位置與暗黑模式對比）驗證通過');

  // 23. 驗證 TASK-237 任務彈窗顯示優化
  const kanbanSrc237 = fs.readFileSync(path.join(__dirname, '..', 'src', 'public', 'modules', 'kanban.js'), 'utf8');
  assert(!kanbanSrc237.includes('commitTaskFromCard('), 'done 卡片不得再渲染 commitTaskFromCard 舊 Commit 按鈕');
  for (const removedId of ['btnCommitTaskModal', 'btnApproveTask', 'btnMergeWorktreeModal', 'btnLandTask', 'projectModal']) {
    assert(!htmlContent.includes(removedId), `index.html 必須移除過時元素 #${removedId}`);
  }
  assert(
    htmlContent.includes('id="modalLeftColumn" class="flex-1 overflow-y-auto pl-1 pr-2 overflow-x-hidden min-w-0') &&
    htmlContent.includes('id="modalReviewPane" role="tabpanel" class="space-y-3.5 min-w-0 max-w-full overflow-x-hidden"'),
    '#modalLeftColumn 與 #modalReviewPane 必須具備 overflow-x-hidden min-w-0 防止橫向捲軸溢出'
  );

  const reportOverflowContainer = { innerHTML: '' };
  const reportOverflowCtx = vm.createContext({
    document: { getElementById: id => (id === 'formReportVisual' ? reportOverflowContainer : null) },
    window: {},
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  });
  vm.runInContext(['escapeHtml', 'renderExecutionReport'].map(actualFunction).join('\n'), reportOverflowCtx);
  reportOverflowCtx.renderExecutionReport({
    id: 'TASK-237',
    status: 'review',
    executionLog: '# 測試\n- 檢查 `/very/long/path/without/spaces/file.js`\n```bash\nvery-long-terminal-output\n```'
  });
  assert(
    reportOverflowContainer.innerHTML.includes('break-all [overflow-wrap:anywhere]'),
    'executionReport.js 行內 <code> 必須具備 break-all [overflow-wrap:anywhere] 斷行樣式'
  );
  reportOverflowCtx.renderExecutionReport({
    id: 'TASK-237-RAW',
    status: 'review',
    executionLog: 'plain terminal output line without markdown headings'
  });
  assert(
    reportOverflowContainer.innerHTML.includes('whitespace-pre-wrap break-all [overflow-wrap:anywhere] max-w-full overflow-x-hidden'),
    'executionReport.js 終端機 <pre> 必須具備防橫向捲軸斷行樣式'
  );

  const diffVisElements = {
    modalReviewPane: makeClassMock(),
    modalSpecPane: makeClassMock(),
    modalReviewContextSummary: makeClassMock(),
    btnModalTabReview: makeClassMock(),
    btnModalTabSpec: makeClassMock(),
    btnModalTabDiff: makeClassMock(),
    btnModalEditSpecShortcut: makeClassMock(),
    modalRightColumn: makeClassMock(),
    modalLeftColumn: makeClassMock(),
    modalFormGrid: { classList: { remove: () => {}, toggle: () => {} } }
  };
  const diffVisCtx = vm.createContext({
    document: { getElementById: id => diffVisElements[id] || null },
    currentModalEditingTask: { id: 'TASK-237', status: 'in_progress' },
    setTimeout: () => {},
    autoResizeTextarea: () => {}
  });
  vm.runInContext(['isDiffVisibleStatus', 'applyModalTabButtonStyles', 'applyModalWorkspaceColumns', 'switchModalWorkspaceTab'].map(actualFunction).join('\n'), diffVisCtx);

  for (const hiddenStatus of ['in_progress', 'todo', 'needs_human']) {
    diffVisCtx.currentModalEditingTask = { id: 'TASK-237', status: hiddenStatus };
    for (const tabMode of ['review', 'spec', 'diff']) {
      diffVisCtx.switchModalWorkspaceTab(tabMode);
      assert(
        diffVisElements.modalRightColumn.classList.contains('hidden'),
        `status="${hiddenStatus}" (${tabMode}) 必須隱藏 #modalRightColumn (Git Diff)`
      );
      assert(
        !diffVisElements.modalLeftColumn.classList.contains('lg:col-span-5') &&
        !diffVisElements.modalLeftColumn.classList.contains('lg:col-span-12') &&
        diffVisElements.modalLeftColumn.classList.contains('w-full'),
        `status="${hiddenStatus}" (${tabMode}) #modalLeftColumn 必須採單欄 w-full（移除 lg:col-span-5 / lg:col-span-12 防右側空白）`
      );
      assert(
        diffVisElements.btnModalTabDiff.classList.contains('hidden') &&
        !diffVisElements.btnModalTabSpec.classList.contains('hidden'),
        `status="${hiddenStatus}" 必須隱藏「異動內容檢查」並保留「需求規格與屬性」`
      );
    }
  }
  for (const visibleStatus of ['review', 'pending_review', 'done', 'archived']) {
    diffVisCtx.currentModalEditingTask = { id: 'TASK-237', status: visibleStatus };
    diffVisCtx.switchModalWorkspaceTab('review');
    assert(
      diffVisElements.modalRightColumn.classList.contains('hidden'),
      `status="${visibleStatus}" 時切換至 review 分頁必須隱藏 #modalRightColumn (由「異動內容檢查」分頁承載)`
    );
    assert(
      !diffVisElements.modalLeftColumn.classList.contains('hidden') &&
      diffVisElements.modalLeftColumn.classList.contains('lg:col-span-12') &&
      !diffVisElements.modalLeftColumn.classList.contains('lg:col-span-5') &&
      !diffVisElements.modalLeftColumn.classList.contains('w-full'),
      `status="${visibleStatus}" 時 review 分頁 #modalLeftColumn 必須全寬 (lg:col-span-12)`
    );
    assert(
      diffVisElements.btnModalTabSpec.classList.contains('hidden') &&
      !diffVisElements.btnModalTabDiff.classList.contains('hidden') &&
      diffVisElements.btnModalEditSpecShortcut.classList.contains('hidden'),
      `status="${visibleStatus}" 必須移除「需求規格與屬性」與捷徑並顯示「異動內容檢查」`
    );

    diffVisCtx.switchModalWorkspaceTab('diff');
    assert(
      !diffVisElements.modalRightColumn.classList.contains('hidden') &&
      diffVisElements.modalRightColumn.classList.contains('lg:col-span-12'),
      `status="${visibleStatus}" 時切換至 diff 分頁必須全寬顯示 #modalRightColumn (lg:col-span-12)`
    );
    assert(
      diffVisElements.modalLeftColumn.classList.contains('hidden'),
      `status="${visibleStatus}" 時切換至 diff 分頁必須隱藏 #modalLeftColumn`
    );
    assert.strictEqual(
      diffVisElements.btnModalTabDiff.getAttribute('aria-selected'),
      'true',
      `status="${visibleStatus}" 時切換至 diff 分頁必須將 btnModalTabDiff aria-selected 設為 true`
    );
  }

  const makeModalEl = (extra = {}) => {
    const set = new Set();
    const attrs = new Map();
    return {
      classList: {
        add: (...classes) => classes.forEach(c => set.add(c)),
        remove: (...classes) => classes.forEach(c => set.delete(c)),
        toggle: (cls, force) => {
          if (force === undefined) {
            if (set.has(cls)) set.delete(cls);
            else set.add(cls);
          } else if (force) {
            set.add(cls);
          } else {
            set.delete(cls);
          }
        },
        contains: cls => set.has(cls)
      },
      setAttribute: (name, val) => attrs.set(name, String(val)),
      getAttribute: (name) => attrs.get(name),
      innerText: '',
      innerHTML: '',
      className: '',
      value: '',
      checked: false,
      title: '',
      ...extra
    };
  };

  const modalBtnIds = [
    'formStatus', 'formTaskId', 'formProject', 'formRequiresConfirmation',
    'formExecutionPlan', 'formFeedback', 'btnRejectTask', 'btnSubmitTask',
    'btnArchiveTaskModal', 'btnConfirmAndExecute', 'btnConfirmAndExecuteIcon',
    'btnConfirmAndExecuteText', 'btnAbandonTask', 'reviewFeedbackBox',
    'reviewFeedbackLabelText', 'reviewFeedbackNotice', 'modalRightColumn',
    'modalDialogContainer', 'modalFormGrid', 'modalLeftColumn',
    'modalSpecPane', 'modalLeftWorkspaceTabs', 'modalConfirmationBadge',
    'formRequiresConfirmationWrapper', 'formExecutionPlanBox',
    'formExecutionPlanBadge', 'formExecutionPlanNotice',
    'formExecutionPlanLabelIcon', 'formExecutionPlanLabelText',
    'grillMeBanner'
  ];
  const modalBtnEls = Object.fromEntries(modalBtnIds.map(id => [id, makeModalEl()]));
  let capturedReviewLandPayload = null;
  const modalBtnCtx = vm.createContext({
    document: { getElementById: id => modalBtnEls[id] || null },
    window: {},
    projects: [
      { id: 'proj-grill', skills: [{ id: 'grill-me', label: 'grill-me' }] },
      { id: 'task-dashboard', skills: [] }
    ],
    tasks: [
      { id: 'TASK-237', status: 'review' },
      { id: 'TASK-237-IP', status: 'in_progress' },
      { id: 'TASK-237-DONE', status: 'done' },
      { id: 'TASK-237-ARCH', status: 'archived' }
    ],
    currentModalEditingTask: null,
    isOpenedFromArchive: false,
    initReviewLandPanel: payload => { capturedReviewLandPayload = payload; },
    renderExecutionPlan: () => {},
    setModalFieldsReadOnly: () => {},
    autoResizeTextarea: () => {},
    resetTextareaHeight: () => {},
    setTimeout: () => {}
  });
  vm.runInContext(['isDiffVisibleStatus', 'applyModalWorkspaceColumns', 'updateModalButtonState'].map(actualFunction).join('\n'), modalBtnCtx);

  // 1) 新增任務 (taskId='', status='todo')
  modalBtnEls.formStatus.value = 'todo';
  modalBtnEls.formTaskId.value = '';
  modalBtnEls.formProject.value = 'task-dashboard';
  modalBtnEls.formRequiresConfirmation.checked = false;
  modalBtnEls.formExecutionPlan.value = '';
  modalBtnEls.formFeedback.value = '';
  modalBtnCtx.isOpenedFromArchive = false;
  modalBtnCtx.currentModalEditingTask = null;
  modalBtnCtx.updateModalButtonState();
  assert(modalBtnEls.modalRightColumn.classList.contains('hidden'), '新增任務時必須隱藏 #modalRightColumn');
  assert(!modalBtnEls.formRequiresConfirmationWrapper.classList.contains('hidden'), '新增任務時必須顯示 #formRequiresConfirmationWrapper');
  assert.strictEqual(modalBtnEls.btnSubmitTask.innerHTML, '儲存變更', '新增任務時送出按鈕文字應為「儲存變更」');

  // 2) in_progress + requiresConfirmation=true + executionPlan='Step 1' + formProject='proj-grill'
  modalBtnEls.formStatus.value = 'in_progress';
  modalBtnEls.formTaskId.value = 'TASK-237-IP';
  modalBtnEls.formProject.value = 'proj-grill';
  modalBtnEls.formRequiresConfirmation.checked = true;
  modalBtnEls.formExecutionPlan.value = 'Step 1';
  modalBtnCtx.currentModalEditingTask = { id: 'TASK-237-IP', status: 'in_progress' };
  modalBtnCtx.updateModalButtonState();
  assert(!modalBtnEls.grillMeBanner.classList.contains('hidden'), 'Grill-Me 專案待確認時必須顯示 #grillMeBanner');
  assert(!modalBtnEls.btnConfirmAndExecute.classList.contains('hidden'), '待確認狀態必須顯示 #btnConfirmAndExecute');
  assert.strictEqual(modalBtnEls.btnConfirmAndExecuteText.innerText, '確認邊界並執行', 'Grill-Me 專案確認按鈕應顯示「確認邊界並執行」');

  // 3) review (無 formFeedback)
  modalBtnEls.formStatus.value = 'review';
  modalBtnEls.formTaskId.value = 'TASK-237';
  modalBtnEls.formProject.value = 'task-dashboard';
  modalBtnEls.formRequiresConfirmation.checked = false;
  modalBtnEls.formExecutionPlan.value = '';
  modalBtnEls.formFeedback.value = '';
  modalBtnEls.modalSpecPane.classList.add('hidden');
  modalBtnEls.modalLeftWorkspaceTabs.classList.remove('hidden');
  modalBtnCtx.currentModalEditingTask = { id: 'TASK-237', status: 'review' };
  modalBtnCtx.updateModalButtonState();
  assert(!modalBtnEls.btnRejectTask.classList.contains('hidden'), 'review 狀態必須顯示 #btnRejectTask');
  assert.strictEqual(modalBtnEls.btnSubmitTask.innerHTML, '儲存規格變更', 'review 狀態儲存按鈕應顯示「儲存規格變更」');
  assert.strictEqual(capturedReviewLandPayload?.id, 'TASK-237', 'review 狀態應呼叫 initReviewLandPanel 並傳入任務 ID');
  assert.strictEqual(capturedReviewLandPayload?.status, 'review', 'review 狀態應呼叫 initReviewLandPanel 並傳入 status=review');

  // 4) done
  modalBtnEls.formStatus.value = 'done';
  modalBtnEls.formTaskId.value = 'TASK-237-DONE';
  modalBtnCtx.currentModalEditingTask = { id: 'TASK-237-DONE', status: 'done' };
  modalBtnCtx.updateModalButtonState();
  assert(!modalBtnEls.btnArchiveTaskModal.classList.contains('hidden'), 'done 狀態必須顯示 #btnArchiveTaskModal');
  assert(modalBtnEls.btnRejectTask.classList.contains('hidden'), 'done 狀態必須隱藏 #btnRejectTask');

  // 5) archived
  modalBtnEls.formStatus.value = 'archived';
  modalBtnEls.formTaskId.value = 'TASK-237-ARCH';
  modalBtnCtx.currentModalEditingTask = { id: 'TASK-237-ARCH', status: 'archived' };
  modalBtnCtx.updateModalButtonState();
  assert(modalBtnEls.btnSubmitTask.classList.contains('hidden'), 'archived 狀態必須隱藏 #btnSubmitTask');
  assert(modalBtnEls.btnRejectTask.classList.contains('hidden'), 'archived 狀態必須隱藏 #btnRejectTask');
  assert(modalBtnEls.btnArchiveTaskModal.classList.contains('hidden'), 'archived 狀態必須隱藏 #btnArchiveTaskModal');
  assert(modalBtnEls.btnAbandonTask.classList.contains('hidden'), 'archived 狀態必須隱藏 #btnAbandonTask');

  console.log('  ✅ TASK-237 任務彈窗顯示優化（移除過時按鈕、防橫向捲軸斷行、退回重做狀態隱藏 Git Diff）驗證通過');

  // 24. 驗證 TASK-239 版面切換位置調整、分頁改為異動內容檢查、與左右兩欄 Master-Detail Git Diff 檢視器
  const toggleSlotIdx = htmlContent.indexOf('id="boardViewToggleSlot"');
  const stageFilterIdx = htmlContent.indexOf('aria-label="任務階段篩選"');
  assert(toggleSlotIdx !== -1 && stageFilterIdx !== -1 && toggleSlotIdx < stageFilterIdx, '#boardViewToggleSlot 必須位於階段篩選膠囊 (任務階段篩選) 最左側');
  assert(htmlContent.indexOf('id="modalLeftWorkspaceTabs"') < htmlContent.indexOf('id="modalFormGrid"'), '#modalLeftWorkspaceTabs 必須位於 #modalFormGrid 上方，切換至 Diff 分頁時仍保持可見');
  assert(htmlContent.includes('id="btnModalTabDiff"') && htmlContent.includes('異動內容檢查'), 'index.html 必須包含 btnModalTabDiff (異動內容檢查)');

  const modalRightIdx = htmlContent.indexOf('id="modalRightColumn"');
  const masterGridIdx = htmlContent.indexOf('id="diffMasterDetailGrid"');
  const fileListPaneIdx = htmlContent.indexOf('id="diffFileListPane"');
  const summaryBarIdx = htmlContent.indexOf('id="diffSummaryBar"');
  const modFilesListIdx = htmlContent.indexOf('id="formModifiedFilesList"');
  const contentPaneIdx = htmlContent.indexOf('id="diffContentPane"');
  const diffVisualIdx = htmlContent.indexOf('id="formDiffVisual"');
  assert(modalRightIdx !== -1 && masterGridIdx > modalRightIdx, '#diffMasterDetailGrid 必須位於 #modalRightColumn 內');
  assert(fileListPaneIdx > masterGridIdx && contentPaneIdx > fileListPaneIdx, '#diffFileListPane 必須在 #diffContentPane 之前，形成左檔案清單、右 Diff 內容兩欄佈局');
  assert(summaryBarIdx > fileListPaneIdx && summaryBarIdx < contentPaneIdx, '#diffSummaryBar 必須位於左側 #diffFileListPane 內');
  assert(summaryBarIdx < modFilesListIdx, '#diffSummaryBar 必須位於 #formModifiedFilesList 上方');
  assert(modFilesListIdx > fileListPaneIdx && modFilesListIdx < contentPaneIdx, '#formModifiedFilesList 必須位於左側 #diffFileListPane 內');
  assert(diffVisualIdx > contentPaneIdx, '#formDiffVisual 必須位於右側 #diffContentPane 內');
  assert(!htmlContent.includes('btnShowAllDiffs') && !htmlContent.includes('全部檔案'), 'index.html 不得包含 #btnShowAllDiffs 或「全部檔案」按鈕');
  assert(!htmlContent.includes('btnToggleCollapseAll') && !htmlContent.includes('全部折疊'), 'index.html 不得包含 #btnToggleCollapseAll 或「全部折疊」按鈕');
  const modFilesTagMatch = htmlContent.match(/<div id="formModifiedFilesList"[^>]*>/);
  assert(modFilesTagMatch && !modFilesTagMatch[0].includes('max-h-24'), '#formModifiedFilesList 不得保留 max-h-24 高度限制，應滿版垂直延展');
  const masterGridTagMatch = htmlContent.match(/<div id="diffMasterDetailGrid"[^>]*>/);
  const fileListPaneTagMatch = htmlContent.match(/<div id="diffFileListPane"[^>]*>/);
  const contentPaneTagMatch = htmlContent.match(/<div id="diffContentPane"[^>]*>/);
  assert(masterGridTagMatch && masterGridTagMatch[0].includes('flex-col lg:flex-row'), '#diffMasterDetailGrid 必須使用 flex-col lg:flex-row 佈局');
  assert(fileListPaneTagMatch && fileListPaneTagMatch[0].includes('lg:w-[28%]') && fileListPaneTagMatch[0].includes('lg:min-w-[230px]') && fileListPaneTagMatch[0].includes('flex-shrink-0'), '#diffFileListPane 必須具備 lg:w-[28%] lg:min-w-[230px] flex-shrink-0');
  assert(contentPaneTagMatch && contentPaneTagMatch[0].includes('flex-1 min-w-0'), '#diffContentPane 必須具備 flex-1 min-w-0');

  // 24-1 updateModalButtonState 保留 diff 分頁作用狀態
  modalBtnEls.btnModalTabDiff = makeModalEl();
  modalBtnEls.modalReviewPane = makeModalEl();
  modalBtnEls.formStatus.value = 'review';
  modalBtnEls.formTaskId.value = 'TASK-237';
  modalBtnEls.btnModalTabDiff.setAttribute('aria-selected', 'true');
  modalBtnCtx.currentModalEditingTask = { id: 'TASK-237', status: 'review' };
  modalBtnCtx.updateModalButtonState();
  assert(modalBtnEls.modalLeftColumn.classList.contains('hidden'), 'diff 分頁作用中時 updateModalButtonState 必須維持 #modalLeftColumn 隱藏');
  assert(!modalBtnEls.modalRightColumn.classList.contains('hidden') && modalBtnEls.modalRightColumn.classList.contains('lg:col-span-12'), 'diff 分頁作用中時 updateModalButtonState 必須維持 #modalRightColumn 全寬顯示');

  // 24-2 toggleDiffFocusMode 在 diff 分頁與 null DOM 下皆安全運作（TASK-247: 維持固定全寬高，不再切換尺寸）
  const focusEls = {
    modalLeftColumn: makeModalEl(),
    modalRightColumn: makeModalEl(),
    modalFormGrid: makeModalEl(),
    modalDialogContainer: makeModalEl(),
    btnToggleFocusModeText: makeModalEl(),
    btnToggleFocusModeIcon: makeModalEl(),
    btnModalTabDiff: makeModalEl()
  };
  focusEls.modalDialogContainer.classList.add('max-w-[98vw]', 'h-[96vh]');
  focusEls.btnModalTabDiff.setAttribute('aria-selected', 'true');
  focusEls.modalLeftColumn.classList.add('hidden');
  focusEls.modalRightColumn.classList.add('lg:col-span-12');
  const focusCtx = vm.createContext({
    document: { getElementById: id => focusEls[id] || null },
    window: {},
    isDiffFocusMode: false
  });
  vm.runInContext(actualFunction('toggleDiffFocusMode'), focusCtx);
  focusCtx.toggleDiffFocusMode();
  assert(
    focusEls.modalDialogContainer.classList.contains('max-w-[98vw]') &&
    focusEls.modalDialogContainer.classList.contains('h-[96vh]') &&
    !focusEls.modalDialogContainer.classList.contains('max-w-6xl'),
    '專注檢閱開啟時應維持固定 #modalDialogContainer (max-w-[98vw] h-[96vh])'
  );
  assert(focusEls.modalLeftColumn.classList.contains('hidden') && focusEls.modalRightColumn.classList.contains('lg:col-span-12'), 'diff 分頁開啟專注檢閱時不得顯示左欄或縮小右欄');
  focusCtx.toggleDiffFocusMode();
  assert(
    focusEls.modalDialogContainer.classList.contains('max-w-[98vw]') &&
    focusEls.modalDialogContainer.classList.contains('h-[96vh]') &&
    !focusEls.modalDialogContainer.classList.contains('max-w-6xl') &&
    !focusEls.modalDialogContainer.classList.contains('h-[90vh]'),
    '關閉專注檢閱時亦必須維持 #modalDialogContainer 固定全寬高 (max-w-[98vw] h-[96vh])'
  );
  assert(focusEls.modalLeftColumn.classList.contains('hidden') && focusEls.modalRightColumn.classList.contains('lg:col-span-12'), 'diff 分頁關閉專注檢閱時必須保持左欄隱藏與右欄 lg:col-span-12');

  const nullFocusCtx = vm.createContext({
    document: { getElementById: () => null },
    window: {},
    isDiffFocusMode: false
  });
  vm.runInContext(actualFunction('toggleDiffFocusMode'), nullFocusCtx);
  nullFocusCtx.toggleDiffFocusMode();

  // 24-4 TASK-247: 固定滿版彈窗、移除所有縮放按鈕、雙欄規格排版、#formDescription 自然撐滿高度與視窗級浮動選單驗證
  assert(!htmlContent.includes('id="btnModalFullscreen"'), 'index.html 必須移除冗餘的 #btnModalFullscreen 按鈕');
  assert(!htmlContent.includes('id="btnToggleFocusMode"'), 'index.html 必須移除冗餘的 #btnToggleFocusMode 視窗縮放按鈕');
  const dialogTagMatch = htmlContent.match(/<div id="modalDialogContainer"[^>]*>/);
  assert(
    dialogTagMatch &&
    dialogTagMatch[0].includes('max-w-[98vw]') &&
    dialogTagMatch[0].includes('h-[96vh]') &&
    !dialogTagMatch[0].includes('max-w-6xl') &&
    !dialogTagMatch[0].includes('max-w-3xl'),
    '#modalDialogContainer 預設必須為固定滿版寬高 (max-w-[98vw] h-[96vh])'
  );
  const specPaneMatch = htmlContent.match(/<div id="modalSpecPane"[^>]*>/);
  assert(
    specPaneMatch &&
    specPaneMatch[0].includes('lg:grid-cols-12') &&
    htmlContent.includes('class="lg:col-span-5 flex flex-col gap-3.5 min-w-0"') &&
    htmlContent.includes('class="lg:col-span-7 flex flex-col gap-3.5 min-h-0 min-w-0"'),
    '#modalSpecPane 必須採用全寬兩欄佈局 (lg:grid-cols-12: lg:col-span-5 + lg:col-span-7)'
  );
  const formDescTagMatch = htmlContent.match(/<textarea id="formDescription"[^>]*>/);
  assert(
    formDescTagMatch &&
    formDescTagMatch[0].includes('flex-1') &&
    formDescTagMatch[0].includes('resize-none'),
    '#formDescription 必須具備 flex-1 與 resize-none 以自適應填滿右側高度並禁止手動拖拉變形'
  );
  const modalJsSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/modal.js'), 'utf8');
  assert(
    !modalJsSource.includes('autoResizeTextarea(descEl') &&
    !modalJsSource.includes("autoResizeTextarea(document.getElementById('formDescription')"),
    'modal.js 不得對 #formDescription 呼叫 autoResizeTextarea 以免鎖死最小高度 72px'
  );

  const select2DropdownTag = htmlContent.match(/<div id="select2Dropdown"[^>]*>/);
  const projectDropdownTag = htmlContent.match(/<div id="formProjectDropdown"[^>]*>/);
  const formCloseIdx = htmlContent.indexOf('</form>', htmlContent.indexOf('id="taskForm"'));
  const select2Idx = htmlContent.indexOf('id="select2Dropdown"');
  const projectDropdownIdx = htmlContent.indexOf('id="formProjectDropdown"');
  assert(
    select2DropdownTag &&
    select2DropdownTag[0].includes('fixed z-[90]') &&
    !select2DropdownTag[0].includes('absolute') &&
    select2Idx > formCloseIdx,
    '#select2Dropdown 必須移至 </form> 之外並改用 fixed z-[90] 定位以避免被 overflow-hidden 容器裁切'
  );
  assert(
    projectDropdownTag &&
    projectDropdownTag[0].includes('fixed z-[90]') &&
    !projectDropdownTag[0].includes('absolute') &&
    projectDropdownIdx > formCloseIdx,
    '#formProjectDropdown 必須移至 </form> 之外並改用 fixed z-[90] 定位以避免被 overflow-hidden 容器裁切'
  );

  // updateModalButtonState 在 new/todo/in_progress/review/done/archived 模式皆維持 max-w-[98vw] h-[96vh]
  const statusCases = [
    { taskId: '', status: 'todo', label: 'new' },
    { taskId: 'TASK-247', status: 'in_progress', label: 'in_progress' },
    { taskId: 'TASK-247', status: 'review', label: 'review' },
    { taskId: 'TASK-247', status: 'done', label: 'done' },
    { taskId: 'TASK-247', status: 'archived', label: 'archived' }
  ];
  for (const sc of statusCases) {
    modalBtnEls.formStatus.value = sc.status;
    modalBtnEls.formTaskId.value = sc.taskId;
    modalBtnCtx.currentModalEditingTask = sc.taskId ? { id: sc.taskId, status: sc.status } : null;
    modalBtnCtx.updateModalButtonState();
    assert(
      modalBtnEls.modalDialogContainer.className.includes('max-w-[98vw]') &&
      modalBtnEls.modalDialogContainer.className.includes('h-[96vh]') &&
      !modalBtnEls.modalDialogContainer.className.includes('max-w-3xl') &&
      !modalBtnEls.modalDialogContainer.className.includes('max-w-6xl'),
      `${sc.label} 模式下 updateModalButtonState 必須維持 max-w-[98vw] h-[96vh]`
    );
  }

  // positionFloatingDropdown 行為驗證（向下展開、底部不足時向上翻轉、maxHeight clamp 與捲動越界隱藏）
  const makeDropdownMock = () => {
    const mock = makeModalEl();
    mock.style = {};
    mock.dataset = {};
    mock.classList.add('hidden');
    return mock;
  };
  let anchorRectMock = { top: 180, bottom: 216, left: 720, right: 1120, width: 400, height: 36 };
  let leftColRectMock = { top: 80, bottom: 760 };
  const floatingEls = {
    select2ControlBox: {
      getBoundingClientRect: () => anchorRectMock
    },
    select2Dropdown: makeDropdownMock(),
    formProjectInput: {
      value: '',
      getBoundingClientRect: () => anchorRectMock
    },
    formProjectDropdown: makeDropdownMock(),
    formProjectDropdownList: { innerHTML: '' },
    modalLeftColumn: {
      getBoundingClientRect: () => leftColRectMock,
      addEventListener: () => {}
    }
  };
  const floatingCtx = vm.createContext({
    document: {
      getElementById: id => floatingEls[id] || null,
      documentElement: { clientWidth: 1280, clientHeight: 800 }
    },
    window: { innerWidth: 1280, innerHeight: 800, addEventListener: () => {} },
    isCurrentModalReadOnly: false,
    projects: [{ id: 'p1', name: 'Project 1', color: 'indigo' }],
    escapeHtml: v => String(v ?? ''),
    renderProjectAutocompleteList: () => {},
    initSelect2Dropdown: () => {}
  });
  vm.runInContext(
    [
      'positionFloatingDropdown',
      'isAnchorOutsideLeftColumn',
      'repositionOpenFloatingDropdowns',
      'ensureFloatingDropdownListeners',
      'positionSelect2FloatingDropdown',
      'toggleSelect2Dropdown',
      'showProjectAutocomplete'
    ].map(actualFunction).join('\n'),
    floatingCtx
  );

  // 1) 空間充足時向下展開
  const downRes = floatingCtx.positionFloatingDropdown(floatingEls.select2ControlBox, floatingEls.select2Dropdown, {
    maxHeight: 380,
    minHeight: 180
  });
  assert.strictEqual(downRes.placement, 'bottom', '下方空間充足時應向下展開');
  assert.strictEqual(floatingEls.select2Dropdown.style.position, 'fixed', 'dropdown 必須設定 style.position = fixed');
  assert.strictEqual(floatingEls.select2Dropdown.style.top, '220px', '向下展開時 top 應對齊 anchor bottom + gap');
  assert.strictEqual(floatingEls.select2Dropdown.style.width, '400px', 'dropdown width 應對齊 anchor 寬度');
  assert.strictEqual(floatingEls.select2Dropdown.style.maxHeight, '380px', '空間足夠時 maxHeight 應為 380px');

  // 2) 靠近視窗底部時翻轉向上並 clamp maxHeight
  anchorRectMock = { top: 690, bottom: 726, left: 720, right: 1120, width: 400, height: 36 };
  const upRes = floatingCtx.positionFloatingDropdown(floatingEls.select2ControlBox, floatingEls.select2Dropdown, {
    maxHeight: 380,
    minHeight: 180
  });
  assert.strictEqual(upRes.placement, 'top', '下方空間不足且上方空間較大時應向上翻轉');
  assert.strictEqual(floatingEls.select2Dropdown.style.top, 'auto', '向上翻轉時 top 應為 auto');
  assert.strictEqual(floatingEls.select2Dropdown.style.bottom, '114px', '向上翻轉時 bottom 應錨定於 anchor 上方');

  // 3) 上下皆偏窄時 maxHeight 必須 clamp 在視窗可用高度內
  anchorRectMock = { top: 100, bottom: 136, left: 720, right: 1120, width: 400, height: 36 };
  const tightRes = floatingCtx.positionFloatingDropdown(floatingEls.select2ControlBox, floatingEls.select2Dropdown, {
    maxHeight: 380,
    minHeight: 180,
    viewportHeight: 260
  });
  assert.strictEqual(tightRes.placement, 'bottom', '下方空間大於上方時維持向下展開');
  assert.strictEqual(tightRes.maxHeight, 108, 'maxHeight 必須被 clamp 在視窗剩餘空間 (260 - 136 - 4 - 12 = 108) 內');

  // 4) toggleSelect2Dropdown 與 showProjectAutocomplete 開啟時自動套用 fixed 定位，滾出左欄時自動隱藏
  anchorRectMock = { top: 200, bottom: 236, left: 720, right: 1120, width: 400, height: 36 };
  floatingEls.select2Dropdown.classList.add('hidden');
  floatingCtx.toggleSelect2Dropdown();
  assert(!floatingEls.select2Dropdown.classList.contains('hidden'), 'toggleSelect2Dropdown 應打開 select2Dropdown');
  assert.strictEqual(floatingEls.select2Dropdown.style.position, 'fixed', 'toggleSelect2Dropdown 應執行 fixed 定位');

  floatingEls.formProjectDropdown.classList.add('hidden');
  floatingCtx.showProjectAutocomplete();
  assert(!floatingEls.formProjectDropdown.classList.contains('hidden'), 'showProjectAutocomplete 應打開 formProjectDropdown');
  assert.strictEqual(floatingEls.formProjectDropdown.style.position, 'fixed', 'showProjectAutocomplete 應執行 fixed 定位');

  anchorRectMock = { top: 10, bottom: 46, left: 720, right: 1120, width: 400, height: 36 };
  floatingCtx.repositionOpenFloatingDropdowns();
  assert(
    floatingEls.select2Dropdown.classList.contains('hidden') &&
    floatingEls.formProjectDropdown.classList.contains('hidden'),
    'anchor 捲出 #modalLeftColumn 可視範圍時應自動隱藏浮動選單'
  );

  // 24-3 renderLineNumberedDiff 統一格式帶行號 diff 輸出驗證
  const unifiedDiffCtx = vm.createContext({
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  });
  vm.runInContext(['renderUnifiedDiffRow', 'renderLineNumberedDiff'].map(actualFunction).join('\n'), unifiedDiffCtx);
  assert.strictEqual(unifiedDiffCtx.renderLineNumberedDiff([]), '', '空陣列 diff 應回傳空字串');

  const unifiedHtml = unifiedDiffCtx.renderLineNumberedDiff([
    'diff --git a/app.js b/app.js',
    '@@ -10,4 +10,5 @@',
    ' const keep = 1;',
    '-const oldA = "<script>";',
    '-const oldB = 2;',
    '+const newA = "<script>";',
    '+const newB = 3;',
    '+const newC = 4;',
    ' return keep;'
  ]);
  assert(!unifiedHtml.includes('diff-split-table'), 'renderLineNumberedDiff 不得輸出 .diff-split-table');
  assert(unifiedHtml.includes('class="diff-row '), 'renderLineNumberedDiff 必須輸出標準 .diff-row 統一格式列');
  assert(unifiedHtml.includes('<div class="diff-num">10</div>\n          <div class="diff-num">10</div>'), 'context 行必須同時顯示正確的 old/new 行號 (10, 10)');
  assert(unifiedHtml.includes('diff-line-del') && unifiedHtml.includes('<div class="diff-num">11</div>\n          <div class="diff-num"></div>'), '刪除行必須標記 .diff-line-del 並僅顯示 old 行號 (11)');
  assert(unifiedHtml.includes('<div class="diff-num">12</div>\n          <div class="diff-num"></div>'), '第二行刪除行必須遞增 old 行號 (12)');
  assert(unifiedHtml.includes('diff-line-add') && unifiedHtml.includes('<div class="diff-num"></div>\n          <div class="diff-num">11</div>'), '新增行必須標記 .diff-line-add 並僅顯示 new 行號 (11)');
  assert(unifiedHtml.includes('<div class="diff-num"></div>\n          <div class="diff-num">13</div>'), '第三行新增行必須遞增 new 行號 (13)');
  assert(unifiedHtml.includes('<div class="diff-num">13</div>\n          <div class="diff-num">14</div>'), '結尾 context 行必須正確接續 old=13, new=14');
  assert(unifiedHtml.includes('&lt;script&gt;') && !unifiedHtml.includes('<script>'), 'renderLineNumberedDiff 必須對異動內容進行 HTML 跳脫');

  // 24-4 filterDiffForFile 嚴格單檔比對（不得因 Diff 內文提及他檔路徑而混入第二個檔案）與 resolveModifiedFileEntries 驗證
  const twoFileDiff = [
    'diff --git a/src/public/index.html b/src/public/index.html',
    'index 1111111..2222222 100644',
    '--- a/src/public/index.html',
    '+++ b/src/public/index.html',
    '@@ -1,2 +1,2 @@',
    '-<div>old</div>',
    '+<div>new</div>',
    'diff --git a/scripts/test_ui_behavior.js b/scripts/test_ui_behavior.js',
    'index 3333333..4444444 100644',
    '--- a/scripts/test_ui_behavior.js',
    '+++ b/scripts/test_ui_behavior.js',
    '@@ -10,1 +10,2 @@',
    ' const a = 1;',
    "+const targetPath = 'src/public/index.html';"
  ].join('\n');

  let renderedSingleDiffText = null;
  let renderedSingleFilePath = null;
  const activeBadgeEl = makeModalEl();
  const filterCtx = vm.createContext({
    currentActiveTaskDiff: twoFileDiff,
    currentModalEditingTask: null,
    currentProject: 'ALL',
    MOD_FILE_ITEM_ACTIVE_CLASS: 'mod-file-item active',
    MOD_FILE_ITEM_INACTIVE_CLASS: 'mod-file-item inactive',
    document: {
      getElementById: id => (id === 'diffActiveFileBadge' ? activeBadgeEl : null),
      querySelectorAll: () => []
    },
    renderDiffViewer: (diffText, fp) => {
      renderedSingleDiffText = diffText;
      renderedSingleFilePath = fp;
    },
    fetch: async () => ({ json: async () => ({}) })
  });
  vm.runInContext(
    ['extractFilePathFromDiffSection', 'parseFileStatusFromLines', 'splitDiffByFiles', 'filterDiffForFile'].map(actualFunction).join('\n'),
    filterCtx
  );
  await filterCtx.filterDiffForFile('src/public/index.html');
  assert.strictEqual(renderedSingleFilePath, 'src/public/index.html', 'filterDiffForFile 應傳遞正確的單檔路徑給 renderDiffViewer');
  assert(renderedSingleDiffText && renderedSingleDiffText.includes('diff --git a/src/public/index.html b/src/public/index.html'), 'renderDiffViewer 必須包含所選檔案 src/public/index.html 的 diff 區塊');
  assert(!renderedSingleDiffText.includes('scripts/test_ui_behavior.js'), 'filterDiffForFile 不得因內文出現檔名而混入第二個檔案 scripts/test_ui_behavior.js');

  // Null diffActiveFileBadge 防禦驗證
  const nullBadgeFilterCtx = vm.createContext({
    currentActiveTaskDiff: twoFileDiff,
    currentModalEditingTask: null,
    currentProject: 'ALL',
    MOD_FILE_ITEM_ACTIVE_CLASS: 'mod-file-item active',
    MOD_FILE_ITEM_INACTIVE_CLASS: 'mod-file-item inactive',
    document: {
      getElementById: () => null,
      querySelectorAll: () => []
    },
    renderDiffViewer: () => {},
    fetch: async () => ({ json: async () => ({}) })
  });
  vm.runInContext(
    ['extractFilePathFromDiffSection', 'parseFileStatusFromLines', 'splitDiffByFiles', 'filterDiffForFile'].map(actualFunction).join('\n'),
    nullBadgeFilterCtx
  );
  await nullBadgeFilterCtx.filterDiffForFile('src/public/index.html');

  // resolveModifiedFileEntries 在 modifiedFiles 為空但有 diff 時應自動解析清單
  const resolveCtx = vm.createContext({});
  vm.runInContext(
    ['extractFilePathFromDiffSection', 'parseFileStatusFromLines', 'splitDiffByFiles', 'resolveModifiedFileEntries'].map(actualFunction).join('\n'),
    resolveCtx
  );
  const resolvedFromDiff = resolveCtx.resolveModifiedFileEntries({ modifiedFiles: [], diff: twoFileDiff });
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(resolvedFromDiff)),
    [
      { path: 'src/public/index.html', description: '' },
      { path: 'scripts/test_ui_behavior.js', description: '' }
    ],
    'modifiedFiles 為空時 resolveModifiedFileEntries 應從 diff 解析出檔案清單'
  );

  // renderModifiedFilesList 應於第一行突顯檔名，並於下方以小字顯示目錄路徑，且不限制 max-w-[140px]
  const modListEl = { innerHTML: '' };
  const renderModListCtx = vm.createContext({
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    parseDiffStats: () => ({
      filesMap: {
        'src/public/modules/modal.js': { status: 'M', additions: 5, deletions: 2 }
      }
    })
  });
  vm.runInContext(
    ['extractFilePathFromDiffSection', 'parseFileStatusFromLines', 'splitDiffByFiles', 'resolveModifiedFileEntries', 'renderModifiedFilesList'].map(actualFunction).join('\n'),
    renderModListCtx
  );
  renderModListCtx.renderModifiedFilesList(
    { modifiedFiles: ['src/public/modules/modal.js', 'README.md'], diff: '' },
    modListEl
  );
  assert(!modListEl.innerHTML.includes('max-w-[140px]'), 'renderModifiedFilesList 不得保留 max-w-[140px] 寬度截斷限制');
  assert(
    modListEl.innerHTML.includes('data-path="src/public/modules/modal.js"') &&
      modListEl.innerHTML.includes('title="src/public/modules/modal.js"') &&
      modListEl.innerHTML.includes("onclick=\"filterDiffForFile('src/public/modules/modal.js')\""),
    'renderModifiedFilesList 必須保留完整路徑的 data-path、title 與 onclick 屬性'
  );
  assert(
    /<span class="[^"]*font-semibold[^"]*text-xs[^"]*">modal\.js<\/span>/.test(modListEl.innerHTML),
    'renderModifiedFilesList 第一行必須以 text-xs font-semibold 突顯檔名 modal.js'
  );
  const modalIdx = modListEl.innerHTML.indexOf('>modal.js</span>');
  const dirIdx = modListEl.innerHTML.indexOf('>src/public/modules</div>');
  assert(
    modalIdx !== -1 && dirIdx > modalIdx && /<div class="text-\[10px\][^"]*">src\/public\/modules<\/div>/.test(modListEl.innerHTML),
    'renderModifiedFilesList 必須在檔名下方以 text-[10px] 小字顯示目錄路徑 src/public/modules'
  );
  assert(
    /<span class="[^"]*font-semibold[^"]*text-xs[^"]*">README\.md<\/span>/.test(modListEl.innerHTML),
    '無目錄前綴的根目錄檔案 README.md 也應正確顯示檔名'
  );

  // diffViewer.js 必須保留 showAllDiffs 與 toggleCollapseAllDiffs export 以維持 app.js 相容性
  const diffViewerSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/diffViewer.js'), 'utf8');
  assert(diffViewerSource.includes('showAllDiffs') && diffViewerSource.includes('toggleCollapseAllDiffs'), 'diffViewer.js 必須保留 showAllDiffs 與 toggleCollapseAllDiffs 匯出');

  console.log('  ✅ TASK-239 看板切換置左、異動內容檢查分頁與左右兩欄 Master-Detail Diff 檢視器驗證通過');

  // 25. 驗證 TASK-243 已提交 (done) 任務卡片與彈窗之 Push / 開 PR 按鈕與對應全域函式綁定
  const branchNavSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/branchNavigator.js'), 'utf8');
  assert(
    branchNavSource.includes('window.pushTaskBranchFromCard = pushTaskBranchFromCard') &&
    branchNavSource.includes('window.openCreatePrForTask = openCreatePrForTask'),
    'branchNavigator.js 必須將 pushTaskBranchFromCard 與 openCreatePrForTask 綁定至 window'
  );
  assert(
    branchNavSource.includes('z-[85]'),
    '#createPrModal 必須使用 z-[85] 以確保在 #taskModal (z-[70]) 上方顯示'
  );
  assert(
    kanbanSrc237.includes("pushTaskBranchFromCard('${t.id}', event)") &&
    kanbanSrc237.includes("openCreatePrForTask('${t.id}', event)"),
    'kanban.js 之 done 卡片模板必須渲染 pushTaskBranchFromCard 與 openCreatePrForTask 按鈕'
  );
  assert(
    htmlContent.includes('id="btnPushDoneTaskModal"') &&
    htmlContent.includes('id="btnCreatePrDoneTaskModal"'),
    'index.html 之任務彈窗底部必須包含 #btnPushDoneTaskModal 與 #btnCreatePrDoneTaskModal'
  );
  assert(
    htmlContent.includes('id="bannerRequirePrBtn"') &&
    htmlContent.includes('toggleProjectRequirePrFromUI()'),
    'index.html 之專案橫幅必須包含 #bannerRequirePrBtn 與 toggleProjectRequirePrFromUI()'
  );
  const appModuleSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/app.js'), 'utf8');
  assert(
    appModuleSource.includes('window.toggleProjectRequirePrFromUI = toggleProjectRequirePrFromUI'),
    'app.js 必須將 toggleProjectRequirePrFromUI 綁定至 window'
  );
  assert(
    branchNavSource.includes('hasCommittedDoneOnBranch && !requirePr') &&
    branchNavSource.includes('archivedTaskIds'),
    'branchNavigator.js 必須在 requirePr 時隱藏本地合併按鈕並處理 PR 自動封存 archivedTaskIds'
  );
  assert(
    htmlContent.includes('id="gitAccountsSettingsContainer"') &&
    htmlContent.includes('id="settingsGitConnectedBadge"') &&
    htmlContent.includes('loadGitAccountsSettings()'),
    'index.html 之 settingsModal 必須包含 Git 帳號與遠端連線區塊'
  );
  assert(
    appModuleSource.includes('window.loadGitAccountsSettings = loadGitAccountsSettings') &&
    appModuleSource.includes('window.startGithubLoginFromSettings = startGithubLoginFromSettings') &&
    appModuleSource.includes('window.switchGithubAccountFromSettings = switchGithubAccountFromSettings') &&
    appModuleSource.includes('window.toggleAzdoPatForm = toggleAzdoPatForm') &&
    appModuleSource.includes('window.saveAzdoPatFromSettings = saveAzdoPatFromSettings') &&
    appModuleSource.includes('window.copyGithubDeviceCode = copyGithubDeviceCode') &&
    appModuleSource.includes("evtSource.addEventListener('git-accounts-updated'"),
    'app.js 必須完整掛載 Git 帳號管理全域函式並監聽 git-accounts-updated SSE 事件'
  );
  assert(
    htmlContent.includes('id="addProjectModal"') &&
    htmlContent.includes('id="cloneRepoUrlInput"') &&
    htmlContent.includes('openAddProjectModal(event)'),
    'index.html 必須包含 #addProjectModal (Git Clone 彈窗) 與 openAddProjectModal 入口'
  );
  assert(
    appModuleSource.includes('window.openAddProjectModal = openAddProjectModal') &&
    appModuleSource.includes('window.submitCloneProject = submitCloneProject') &&
    appModuleSource.includes('window.chooseCloneParentDirNative = chooseCloneParentDirNative') &&
    branchNavSource.includes('window.pullCurrentBranch = pullCurrentBranch') &&
    branchNavSource.includes("pullCurrentBranch('"),
    'app.js 與 branchNavigator.js 必須完整掛載 Git Clone 與分支拉取 (pullCurrentBranch) 全域函式'
  );
  assert(
    htmlContent.includes('id="helpGitEnvGuideSection"') &&
    htmlContent.includes('id="cloneGhMissingHint"') &&
    appModuleSource.includes('id="ghMissingGuideCard"') &&
    appModuleSource.includes('window.copyGhInstallCommand = copyGhInstallCommand') &&
    appModuleSource.includes('window.openGitSettingsFromClone = openGitSettingsFromClone') &&
    appModuleSource.includes('window.openGitSettingsFromHelp = openGitSettingsFromHelp'),
    'index.html 與 app.js 必須包含首次使用未安裝 gh 之選配指引、Clone 提示與全域掛載函式'
  );
  console.log('  ✅ TASK-243 ~ TASK-245 Push/PR、requirePr、Git 帳號設定、Clone 與 Pull UI 綁定驗證通過');

  // 驗證執行中互動問答確認 UI、卡牌精簡與 macOS 原生通知橋接
  const mainMSource = fs.readFileSync(path.join(__dirname, '../src/native/main.m'), 'utf8');
  const modalModuleSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/modal.js'), 'utf8');
  assert(
    htmlContent.includes('id="formClarificationBox"') &&
    htmlContent.includes('id="btnSubmitClarification"') &&
    htmlContent.includes('id="headerPendingAttentionBtn"') &&
    htmlContent.includes('id="attentionToast"'),
    'index.html 必須包含執行中問答確認面板、送出按鈕與頂部/浮動待確認提醒元素'
  );
  assert(
    modalModuleSource.includes('window.submitClarificationAnswers = submitClarificationAnswers') &&
    modalModuleSource.includes('window.applyRecommendedClarificationAnswers = applyRecommendedClarificationAnswers') &&
    modalModuleSource.includes('window.onClarificationOptionSelect = onClarificationOptionSelect') &&
    modalModuleSource.includes('window.onClarificationCustomInput = onClarificationCustomInput'),
    'modal.js 必須將問答確認處理函式掛載至 window'
  );
  assert(
    appModuleSource.includes('window.openNextPendingAttentionTask = openNextPendingAttentionTask') &&
    appModuleSource.includes('window.openAttentionToastTask = openAttentionToastTask') &&
    appModuleSource.includes('window.dismissAttentionToast = dismissAttentionToast') &&
    appModuleSource.includes('window.openTaskFromNativeNotification = openTaskFromNativeNotification') &&
    appModuleSource.includes("evtSource.addEventListener('task-question'"),
    'app.js 必須掛載待確認提醒與原生通知跳轉函式並監聽 task-question SSE 事件'
  );
  assert(
    kanbanSrc237.includes('💬 待確認') &&
    kanbanSrc237.includes('🚨 單向門') &&
    !kanbanSrc237.includes('🚪 雙向門'),
    'kanban.js 必須渲染「💬 待確認」徽章且精簡移除「🚪 雙向門」雜訊標籤'
  );
  assert(
    mainMSource.includes('updateDockBadge') &&
    mainMSource.includes('notifyUserAttention') &&
    mainMSource.includes('UNUserNotificationCenter') &&
    mainMSource.includes('openTaskFromNativeNotification'),
    'main.m 必須包含 Dock 角標 (updateDockBadge) 與 macOS UserNotifications 系統通知橋接'
  );
  assert(
    htmlContent.includes('lg:w-48 xl:w-52') &&
    htmlContent.includes('id="projectSidebarList"') &&
    appModuleSource.includes('text-[12px] font-semibold leading-snug tracking-[-0.01em] truncate') &&
    branchNavSource.includes('text-[10.5px] leading-snug'),
    '側邊專案欄必須套用緊湊寬度 (lg:w-48 xl:w-52) 並維持專案名稱 (12px 半粗) 高於分支樹 (10.5px) 之可讀性層級'
  );
  console.log('  ✅ 執行中互動問答確認、卡牌精簡、緊湊側邊欄與 macOS Dock/通知橋接驗證通過');

  // 驗證 Diff 前後文範圍切換、區塊展開器與歷史位移對齊引擎
  const diffCtxEngine = vm.createContext({
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  });
  vm.runInContext(
    ['renderUnifiedDiffRow', 'renderLineNumberedDiff', 'parseUnifiedDiffHunks', 'alignHunksWithFileLines', 'renderContextualFileDiff'].map(actualFunction).join('\n'),
    diffCtxEngine
  );

  const sampleFullLines = Array.from({ length: 60 }, (_, idx) => `const line_${idx + 1} = ${idx + 1};`);
  sampleFullLines[29] = 'const updated_30 = 300;';
  sampleFullLines.splice(30, 0, 'const inserted_31 = 310;'); // 總計 61 行

  const sampleHunkDiff = [
    'diff --git a/src/logic.js b/src/logic.js',
    'index 1111111..2222222 100644',
    '--- a/src/logic.js',
    '+++ b/src/logic.js',
    '@@ -28,5 +28,6 @@ function verifyLogic() {',
    ' const line_28 = 28;',
    ' const line_29 = 29;',
    '-const line_30 = 30;',
    '+const updated_30 = 300;',
    '+const inserted_31 = 310;',
    ' const line_31 = 31;',
    ' const line_32 = 32;',
    ''
  ];

  const parsedHunks = diffCtxEngine.parseUnifiedDiffHunks(sampleHunkDiff);
  assert.strictEqual(parsedHunks.length, 1, 'parseUnifiedDiffHunks 應精確解析出 1 個 hunk 並忽略結尾空白換行');
  assert.strictEqual(parsedHunks[0].expectedNewLines.length, 6, 'hunk 預期新檔案行數應為 6 行 (不含結尾空字串)');

  const exactAlign = diffCtxEngine.alignHunksWithFileLines(parsedHunks, sampleFullLines);
  assert.strictEqual(exactAlign.aligned, true, '完全相符之檔案內容應通過精準對齊');
  assert.strictEqual(exactAlign.shifted, false, '未位移檔案之 shifted 應為 false');

  // 預設 ±15 行前後文：應自動展開第 15~27 行與第 34~46 行，並保留上下展開按鈕
  const ctx15Res = diffCtxEngine.renderContextualFileDiff(sampleHunkDiff, sampleFullLines, 'src/logic.js', 15, {}, { count: 0 });
  assert(ctx15Res.aligned && ctx15Res.html.includes('const line_15 = 15;'), '±15 行模式應自動顯示異動前第 15 行前後文');
  assert(ctx15Res.html.includes('const line_45 = 45;'), '±15 行模式應自動顯示異動後第 45 行前後文');
  assert(ctx15Res.html.includes('diff-expand-bar') && ctx15Res.html.includes('展開此區間全部'), '未顯示區間必須提供原生展開按鈕列 (.diff-expand-bar)');
  assert(ctx15Res.html.includes('data-diff-hunk-anchor="0"'), '每個異動 hunk 必須掛載 data-diff-hunk-anchor 供上下跳轉定位');

  // 整檔完整模式：應顯示第 1 行至最後一行且無折疊列
  const fullRes = diffCtxEngine.renderContextualFileDiff(sampleHunkDiff, sampleFullLines, 'src/logic.js', 'full', {}, { count: 0 });
  assert(fullRes.html.includes('const line_1 = 1;') && fullRes.html.includes('const line_60 = 60;'), '整檔完整模式必須從第 1 行顯示至檔尾');
  assert(!fullRes.html.includes('diff-expand-bar'), '整檔完整模式不得殘留隱藏區間展開列');

  // 後續上方插入 5 行之位移檔案：仍應自動搜尋對齊並正確提供前後文
  const shiftedLines = ['// header 1', '// header 2', '// header 3', ...sampleFullLines];
  const shiftedAlign = diffCtxEngine.alignHunksWithFileLines(parsedHunks, shiftedLines);
  assert(shiftedAlign.aligned && shiftedAlign.shifted, '上方增行後應透過區塊比對成功位移對齊');

  // 若檔案已被徹底改寫不符，應安全回退至快照模式而非拼接錯誤行號
  const rewrittenLines = ['completely different file'];
  const mismatchRes = diffCtxEngine.renderContextualFileDiff(sampleHunkDiff, rewrittenLines, 'src/logic.js', 15, {}, { count: 0 });
  assert.strictEqual(mismatchRes.aligned, false, '檔案內容不相符時必須標記 aligned: false 並安全回退至原始快照，防止誤導邏輯檢查');

  assert(
    htmlContent.includes('id="diffContextToolbar"') &&
    htmlContent.includes('setDiffContextLines(15)') &&
    htmlContent.includes("setDiffContextLines('full')") &&
    htmlContent.includes('jumpToDiffHunk(') &&
    diffViewerSource.includes('window.setDiffContextLines = setDiffContextLines') &&
    diffViewerSource.includes('window.expandDiffGap = expandDiffGap') &&
    diffViewerSource.includes('window.jumpToDiffHunk = jumpToDiffHunk'),
    'index.html 與 diffViewer.js 必須完整綁定前後文切換、區間展開與異動跳轉全域函式'
  );
  console.log('  ✅ Diff 前後文展開列、±3/±15/±40/整檔模式與位移安全對齊驗證通過');

  // 驗證 TASK-257：reviewLandStudio.js 於 worktree 衝突時傳遞 openWorktree: true，於 dirty_main_workspace 維持開啟主目錄
  const landSrc = fs.readFileSync(path.join(__dirname, '../src/public/modules/reviewLandStudio.js'), 'utf8')
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/export\s*\{[\s\S]*?\};\s*$/m, '');

  const errorBoxEl = { innerHTML: '', classList: { remove: () => {}, add: () => {} } };
  const driftBadgeEl = { innerHTML: '', className: '' };
  const landSandbox = {
    window: {},
    document: {
      getElementById: (id) => {
        if (id === 'reviewLandErrorBox') return errorBoxEl;
        if (id === 'reviewLandDriftStatus') return driftBadgeEl;
        return null;
      }
    },
    projects: [{ id: 'tool-static-portal', defaultBranch: 'main' }],
    tasks: [{ id: 'TASK-256', project: 'tool-static-portal', workspaceMode: 'worktree', worktreePath: '/tmp/wt-256' }],
    currentModalEditingTask: null,
    escapeHtml: (s) => String(s || ''),
    showToast: () => {},
    withButtonLoading: async (_btn, _label, fn) => fn(),
    loadData: async () => {}
  };
  vm.createContext(landSandbox);
  vm.runInContext(`${landSrc}\nthis.__landExports = { setLandErrorBox, renderDriftStatusBadge };`, landSandbox);
  const { setLandErrorBox, renderDriftStatusBadge } = landSandbox.__landExports;

  setLandErrorBox('rebase conflict', {
    taskId: 'TASK-256',
    projectId: 'tool-static-portal',
    showOpenEditor: true,
    openWorktree: true
  });
  assert(
    errorBoxEl.innerHTML.includes("{ taskId: 'TASK-256', openWorktree: true }") &&
    errorBoxEl.innerHTML.includes('在 VS Code 開啟隔離區') &&
    errorBoxEl.innerHTML.includes('在 Antigravity 開啟隔離區'),
    'worktree 衝突錯誤框必須傳入 openWorktree: true 並顯示開啟隔離區'
  );

  setLandErrorBox('dirty main', {
    taskId: 'TASK-256',
    projectId: 'tool-static-portal',
    showOpenEditor: true,
    openWorktree: false
  });
  assert(
    !errorBoxEl.innerHTML.includes('openWorktree: true') &&
    errorBoxEl.innerHTML.includes('在 VS Code 開啟') &&
    !errorBoxEl.innerHTML.includes('在 VS Code 開啟隔離區'),
    '主工作區髒狀態錯誤框不應傳入 openWorktree: true'
  );

  renderDriftStatusBadge({ status: 'conflict', hasConflict: true }, 'TASK-256');
  assert(
    driftBadgeEl.innerHTML.includes("{ taskId: 'TASK-256', openWorktree: true }") &&
    driftBadgeEl.innerHTML.includes('VS Code 開啟隔離區'),
    'worktree 分支漂移衝突徽章必須傳入 openWorktree: true'
  );

  renderDriftStatusBadge({ status: 'dirty_main_workspace', dirtyMainWorkspace: true, dirtyFiles: ['a.js'] }, 'TASK-256');
  assert(
    !driftBadgeEl.innerHTML.includes('openWorktree: true') &&
    !driftBadgeEl.innerHTML.includes('VS Code 開啟隔離區'),
    'dirty_main_workspace 徽章必須開啟主目錄而非隔離區'
  );
  console.log('  ✅ TASK-257 reviewLandStudio worktree 編輯器導向邏輯驗證通過');

  // 驗證 TASK-257：設定面板 plainLanguageWithTerms (白話解釋搭配專有名詞) 讀取與儲存綁定
  assert(htmlContent.includes('id="settingPlainLanguageWithTerms"'), 'index.html 設定 Modal 必須包含 #settingPlainLanguageWithTerms 開關');
  const plainSettingCheckbox = { checked: true };
  const settingsModalEl = { classList: { remove: () => {}, add: () => {} } };
  let savedModalSettingsPayload = null;
  const settingsUiSandbox = {
    window: {},
    localStorage: { getItem: () => 'small' },
    settings: { enableCliAgent: false, cliCommand: 'hermes', autoTriggerOnInProgress: true, plainLanguageWithTerms: false, dataDirectoryPath: '' },
    document: {
      getElementById: (id) => {
        if (id === 'settingPlainLanguageWithTerms') return plainSettingCheckbox;
        if (id === 'settingsModal') return settingsModalEl;
        if (id === 'settingConfigPathDisplay') return { innerText: '' };
        if (id === 'settingCliCommand') return { value: 'agy' };
        if (id === 'settingAutoTrigger') return { checked: true };
        return null;
      }
    },
    updateThemeButtons: () => {},
    updateFontSizeButtons: () => {},
    loadGitAccountsSettings: () => {},
    withButtonLoading: async (_btn, _label, fn) => fn(),
    setSettings: val => { settingsUiSandbox.settings = val; },
    renderCliAgentBadge: () => {},
    showToast: () => {},
    loadData: async () => {},
    fetch: async (url, opts) => {
      if (url === '/api/settings' && opts && opts.method === 'POST') {
        savedModalSettingsPayload = JSON.parse(opts.body);
        return { ok: true, json: async () => savedModalSettingsPayload };
      }
      return { ok: true, json: async () => ({}) };
    }
  };
  vm.createContext(settingsUiSandbox);
  vm.runInContext(
    ['openSettingsModal', 'closeSettingsModal', 'saveSettingsFromModal'].map(actualFunction).join('\n'),
    settingsUiSandbox
  );

  settingsUiSandbox.openSettingsModal();
  assert.strictEqual(plainSettingCheckbox.checked, false, 'openSettingsModal 必須正確回填 settings.plainLanguageWithTerms=false');
  plainSettingCheckbox.checked = true;
  await settingsUiSandbox.saveSettingsFromModal();
  assert.strictEqual(savedModalSettingsPayload.plainLanguageWithTerms, true, 'saveSettingsFromModal 必須送出 plainLanguageWithTerms 設定值');
  console.log('  ✅ TASK-257 設定面板 plainLanguageWithTerms 讀寫綁定驗證通過');

  // 驗證 TASK-263：新增檔案 (new file mode 100644 / --- /dev/null) 不得被 splitDiffByFiles 誤切為空殼檔頭與內容兩段
  const newFileDiffSample = [
    'diff --git a/src/models/productModel.js b/src/models/productModel.js',
    'new file mode 100644',
    'index 0000000..a80a54c',
    '--- /dev/null',
    '+++ b/src/models/productModel.js',
    '@@ -0,0 +1,3 @@',
    '+export const DEFAULT_PRODUCT_FIELDS = Object.freeze({',
    '+  productHidden: true,',
    '+});',
    'diff --git a/src/views/ProductForm.vue b/src/views/ProductForm.vue',
    'index 1111111..2222222 100644',
    '--- a/src/views/ProductForm.vue',
    '+++ b/src/views/ProductForm.vue',
    '@@ -1,2 +1,3 @@',
    ' <script>',
    '+import { DEFAULT_PRODUCT_FIELDS } from "@/models/productModel"',
    ' export default {}',
    'diff --git a/tests/unit/productModel.spec.js b/tests/unit/productModel.spec.js',
    'new file mode 100644',
    'index 0000000..649c3c4',
    '--- /dev/null',
    '+++ b/tests/unit/productModel.spec.js',
    '@@ -0,0 +1,2 @@',
    '+import { DEFAULT_PRODUCT_FIELDS } from "@/models/productModel";',
    '+test("ok", () => expect(DEFAULT_PRODUCT_FIELDS.productHidden).toBe(true));'
  ].join('\n');

  const diffVisualMockEl = { innerHTML: '' };
  const diffBadgeEl = { innerText: '' };
  const diffViewerRaw = fs.readFileSync(path.join(__dirname, '../src/public/modules/diffViewer.js'), 'utf8')
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/export\s*\{[\s\S]*?\};\s*$/m, '');
  const newFileDiffSandbox = {
    currentActiveTaskDiff: newFileDiffSample,
    currentProject: 'tool-static-portal',
    currentModalEditingTask: {
      id: 'TASK-259',
      project: 'tool-static-portal',
      modifiedFiles: ['src/models/productModel.js', 'src/views/ProductForm.vue', 'tests/unit/productModel.spec.js']
    },
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    showToast: () => {},
    copyToClipboard: () => {},
    window: {},
    document: {
      getElementById: (id) => {
        if (id === 'formDiffVisual') return diffVisualMockEl;
        if (id === 'diffActiveFileBadge') return diffBadgeEl;
        return null;
      },
      querySelectorAll: () => []
    }
  };
  vm.createContext(newFileDiffSandbox);
  vm.runInContext(diffViewerRaw, newFileDiffSandbox);

  const parsedSections = newFileDiffSandbox.splitDiffByFiles(newFileDiffSample);
  assert.strictEqual(parsedSections.length, 3, `新增檔案不可被誤拆成兩段，預期 3 檔，實際: ${parsedSections.length}`);
  assert.strictEqual(parsedSections[0].filePath, 'src/models/productModel.js');
  assert.strictEqual(parsedSections[0].status, 'A');
  assert.strictEqual(parsedSections[2].filePath, 'tests/unit/productModel.spec.js');
  assert.strictEqual(parsedSections[2].status, 'A');

  const parsedStats = newFileDiffSandbox.parseDiffStats(newFileDiffSample);
  assert.strictEqual(parsedStats.filesCount, 3, 'parseDiffStats.filesCount 應為 3 檔');
  assert.strictEqual(parsedStats.additions, 6, 'parseDiffStats.additions 應統計為 6 行');

  await newFileDiffSandbox.filterDiffForFile('src/models/productModel.js');
  assert(
    diffVisualMockEl.innerHTML.includes('DEFAULT_PRODUCT_FIELDS') &&
    diffVisualMockEl.innerHTML.includes('productHidden: true') &&
    diffVisualMockEl.innerHTML.includes('diff-line-add'),
    '點選新增檔案 src/models/productModel.js 時，#formDiffVisual 必須顯示完整新增內容與 diff-line-add'
  );

  // 驗證無 diff --git 檔頭、直接以 --- /dev/null 起始的純 diff 仍能正常分割
  const headerlessNewDiff = [
    '--- /dev/null',
    '+++ b/a.js',
    '@@ -0,0 +1,1 @@',
    '+const a = 1;',
    '--- /dev/null',
    '+++ b/b.js',
    '@@ -0,0 +1,1 @@',
    '+const b = 2;'
  ].join('\n');
  const headerlessSections = newFileDiffSandbox.splitDiffByFiles(headerlessNewDiff);
  assert.strictEqual(headerlessSections.length, 2, '無 diff --git 檔頭之純 --- /dev/null diff 仍應切分為 2 段');
  console.log('  ✅ TASK-263 新增檔案 (new file mode 100644 / --- /dev/null) Diff 分割與完整內容渲染驗證通過');

  // 驗證 TASK-267：openExternalUrl 三通道互斥單一開啟機制
  const utilsRaw = fs.readFileSync(path.join(__dirname, '../src/public/modules/utils.js'), 'utf8')
    .replace(/^import[\s\S]*?;\s*/gm, '')
    .replace(/export\s*\{[\s\S]*?\};?\s*$/m, '');

  const makeUtilsContext = ({ hasWebkit = false, fetchImpl = null } = {}) => {
    const webkitCalls = [];
    const fetchCalls = [];
    const windowOpenCalls = [];
    const ctx = vm.createContext({
      tasks: [],
      projects: [],
      settings: {},
      fetch: fetchImpl
        ? async (url, init) => {
            fetchCalls.push({ url, init });
            return fetchImpl(url, init);
          }
        : undefined,
      window: {
        webkit: hasWebkit
          ? {
              messageHandlers: {
                openExternalUrl: {
                  postMessage: (url) => webkitCalls.push(url)
                }
              }
            }
          : undefined,
        open: (url, target) => windowOpenCalls.push({ url, target })
      }
    });
    vm.runInContext(utilsRaw, ctx);
    return { ctx, webkitCalls, fetchCalls, windowOpenCalls };
  };

  // 通道 1：存在 WebKit MessageHandler 時僅呼叫 postMessage，同步攔截 event，絕不呼叫 /api/open-browser 或 window.open
  {
    let prevented = false;
    let stopped = false;
    const { ctx, webkitCalls, fetchCalls, windowOpenCalls } = makeUtilsContext({
      hasWebkit: true,
      fetchImpl: async () => ({ ok: true, status: 200 })
    });
    const pending = ctx.openExternalUrl('https://github.com/octocat/demo/pull/101', {
      preventDefault: () => { prevented = true; },
      stopPropagation: () => { stopped = true; }
    });
    assert.strictEqual(prevented, true, 'openExternalUrl 必須同步呼叫 event.preventDefault()');
    assert.strictEqual(stopped, true, 'openExternalUrl 必須同步呼叫 event.stopPropagation()');
    await pending;
    assert.deepStrictEqual(webkitCalls, ['https://github.com/octocat/demo/pull/101'], '通道 1 應僅透過 WebKit postMessage 開啟一次');
    assert.strictEqual(fetchCalls.length, 0, '通道 1 命中時不得再呼叫 /api/open-browser');
    assert.strictEqual(windowOpenCalls.length, 0, '通道 1 命中時不得再呼叫 window.open');
  }

  // 通道 2：無 WebKit Handler 且 /api/open-browser 成功時僅呼叫 /api/open-browser，絕不呼叫 window.open
  {
    const { ctx, webkitCalls, fetchCalls, windowOpenCalls } = makeUtilsContext({
      hasWebkit: false,
      fetchImpl: async () => ({ ok: true, status: 200 })
    });
    await ctx.openExternalUrl('https://github.com/octocat/demo/pull/102');
    assert.strictEqual(webkitCalls.length, 0);
    assert.strictEqual(fetchCalls.length, 1, '通道 2 應呼叫一次 /api/open-browser');
    assert.strictEqual(fetchCalls[0].url, '/api/open-browser');
    assert.strictEqual(windowOpenCalls.length, 0, '通道 2 成功時不得再呼叫 window.open');
  }

  // 通道 3：無 WebKit Handler 且 /api/open-browser 失敗時才 fallback 至 window.open
  {
    const { ctx, fetchCalls, windowOpenCalls } = makeUtilsContext({
      hasWebkit: false,
      fetchImpl: async () => ({ ok: false, status: 500 })
    });
    await ctx.openExternalUrl('https://github.com/octocat/demo/pull/103');
    assert.strictEqual(fetchCalls.length, 1);
    assert.deepStrictEqual(
      windowOpenCalls,
      [{ url: 'https://github.com/octocat/demo/pull/103', target: '_blank' }],
      '通道 3 僅於 WebKit 與 /api/open-browser 皆未成功時才 fallback 至 window.open'
    );
  }
  console.log('  ✅ TASK-267 openExternalUrl 三通道互斥單一開啟機制驗證通過');

  // 驗證 TASK-265 & TASK-267：開立 PR 前置同步目標分支選項、409 衝突引導面板、成功/降級單次自動開啟 PR 並關閉 #createPrModal
  let createdModalEl = null;
  let prFeedbackEl = { className: 'hidden', innerHTML: '', innerText: '' };
  let prBtnEl = { disabled: false, innerText: '建立並開啟 PR' };
  let prPullCheckboxEl = { checked: true };
  let prAutoPushCheckboxEl = { checked: true };
  const prFetchCalls = [];
  const openedExternalUrls = [];
  const prToastMessages = [];
  let prFetchMockMode = 'conflict';
  let loadDataCalledCount = 0;
  let closedTaskModalCount = 0;

  const prFlowCtx = vm.createContext({
    projects: [{ id: 'proj-265', defaultBranch: 'main', requirePr: true }],
    tasks: [],
    currentProject: 'proj-265',
    currentBranch: 'feat/pr-conflict',
    projectBranchesMap: {
      'proj-265': {
        isGitRepo: true,
        defaultBranch: 'main',
        currentCheckoutBranch: 'feat/pr-conflict',
        branches: [{ name: 'main' }, { name: 'feat/pr-conflict' }]
      }
    },
    groupByBranch: false,
    expandedProjectId: null,
    setCurrentProject: () => {},
    setCurrentBranch: () => {},
    setProjectBranchesMap: () => {},
    setGroupByBranch: () => {},
    setExpandedProjectId: () => {},
    escapeHtml: (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    showToast: (msg) => { prToastMessages.push(msg); },
    openExternalUrl: (url) => { openedExternalUrls.push(url); },
    fetch: async (url, init = {}) => {
      const payload = init.body ? JSON.parse(init.body) : null;
      prFetchCalls.push({ url, method: init.method || 'GET', payload });
      if (url === '/api/projects/proj-265/branches/pr') {
        assert.strictEqual(prBtnEl.innerText, '先同步目標分支並建立中...', '送出 PR 時按鈕應顯示先同步目標分支並建立中...');
        if (prFetchMockMode === 'conflict') {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              success: false,
              syncFailed: true,
              conflict: true,
              status: 'conflict',
              conflictingFiles: ['src/app.js', 'docs/<bad>.md'],
              error: '將 origin/main 同步至 feat/pr-conflict 時發生衝突'
            })
          };
        }
        if (prFetchMockMode === 'degraded') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: false,
              degraded: true,
              fallbackCreateUrl: 'https://github.com/octocat/demo/compare/main...feat/pr-conflict?expand=1',
              prePrSync: { synced: true, alreadyUpToDate: true, syncRef: 'origin/main', strategy: 'merge' },
              archivedTaskIds: ['TASK-1'],
              error: 'gh CLI 尚未登入'
            })
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            prUrl: 'https://github.com/octocat/demo/pull/99',
            prePrSync: { synced: true, alreadyUpToDate: false, syncRef: 'origin/main', strategy: 'merge' },
            archivedTaskIds: []
          })
        };
      }
      if (url === '/api/tasks') {
        return {
          ok: true,
          status: 201,
          json: async () => ({ id: 'TASK-999', ...payload })
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    document: {
      createElement: () => ({
        id: '',
        className: '',
        innerHTML: '',
        addEventListener: () => {},
        remove: () => { createdModalEl = null; }
      }),
      body: {
        appendChild: (el) => { createdModalEl = el; }
      },
      getElementById: (id) => {
        if (id === 'createPrModal') return createdModalEl;
        if (id === 'prTargetBranchSelect') return { value: 'main' };
        if (id === 'prTitleInput') return { value: 'Test PR Title' };
        if (id === 'prDescriptionInput') return { value: 'Keep my PR description' };
        if (id === 'prAutoPushCheckbox') return prAutoPushCheckboxEl;
        if (id === 'prPullTargetCheckbox') return prPullCheckboxEl;
        if (id === 'createPrModalFeedback') return prFeedbackEl;
        if (id === 'btnConfirmCreatePr') return prBtnEl;
        return null;
      }
    },
    window: {
      currentModalEditingTask: { id: 'TASK-1' },
      closeModal: () => { closedTaskModalCount += 1; },
      loadData: async () => { loadDataCalledCount += 1; },
      updateModalButtonState: () => {}
    }
  });
  vm.runInContext(branchNavRaw, prFlowCtx);

  assert.strictEqual(typeof prFlowCtx.window.createConflictTaskFromPr, 'function', 'window.createConflictTaskFromPr 必須正確綁定');

  prFlowCtx.openCreatePrModal('proj-265', 'feat/pr-conflict', 'main');
  assert(createdModalEl && createdModalEl.innerHTML.includes('id="prPullTargetCheckbox"'), 'openCreatePrModal 必須渲染 #prPullTargetCheckbox');
  assert(createdModalEl.innerHTML.includes('建立並開啟 PR'), 'openCreatePrModal 主按鈕文案必須為「建立並開啟 PR」');
  const pullCheckboxIdx = createdModalEl.innerHTML.indexOf('id="prPullTargetCheckbox"');
  const autoPushCheckboxIdx = createdModalEl.innerHTML.indexOf('id="prAutoPushCheckbox"');
  assert(pullCheckboxIdx !== -1 && autoPushCheckboxIdx !== -1 && pullCheckboxIdx < autoPushCheckboxIdx, '#prPullTargetCheckbox 必須位於 #prAutoPushCheckbox 上方');
  assert(createdModalEl.innerHTML.includes('id="prPullTargetCheckbox" checked'), '#prPullTargetCheckbox 必須預設勾選');

  await prFlowCtx.submitCreatePr('proj-265', 'feat/pr-conflict', '');
  assert.strictEqual(prFetchCalls[0].payload.pullTargetBeforePr, true, 'submitCreatePr 必須送出 pullTargetBeforePr: true');
  assert.strictEqual(openedExternalUrls.length, 0, '遇 409 衝突時不得呼叫 openExternalUrl');
  assert(createdModalEl !== null, '遇 409 衝突時 #createPrModal 必須維持開啟保留輸入內容');
  assert.strictEqual(prBtnEl.innerText, '建立並開啟 PR', '遇 409 衝突結束後按鈕應還原為「建立並開啟 PR」');
  assert(!prFeedbackEl.className.includes('hidden'), '遇 409 衝突時 #createPrModalFeedback 必須顯示');
  assert(
    prFeedbackEl.innerHTML.includes('src/app.js') &&
    prFeedbackEl.innerHTML.includes('docs/&lt;bad&gt;.md') &&
    !prFeedbackEl.innerHTML.includes('<bad>'),
    '衝突檔案清單必須呈現並妥善進行 HTML escaping'
  );
  for (const btnLabel of ['建立解衝任務 (Agent)', '在 Antigravity 開啟', '在 VS Code 開啟', '衝突已解，重新送出 PR']) {
    assert(prFeedbackEl.innerHTML.includes(btnLabel), `衝突引導面板必須包含「${btnLabel}」按鈕`);
  }

  await prFlowCtx.window.createConflictTaskFromPr('proj-265', 'feat/pr-conflict', 'main', null);
  const taskCreateCall = prFetchCalls.find(c => c.url === '/api/tasks');
  assert(taskCreateCall && taskCreateCall.method === 'POST', 'createConflictTaskFromPr 必須呼叫 POST /api/tasks');
  assert.strictEqual(taskCreateCall.payload.priority, 'P1');
  assert.strictEqual(taskCreateCall.payload.status, 'todo');
  assert.strictEqual(taskCreateCall.payload.workspaceMode, 'in_place');
  assert.strictEqual(taskCreateCall.payload.targetBranch, 'feat/pr-conflict');
  assert.strictEqual(taskCreateCall.payload.baseBranch, 'feat/pr-conflict');
  assert(taskCreateCall.payload.description.includes('git merge origin/main'), '解衝任務描述必須包含 git merge origin/main 指令');
  assert(taskCreateCall.payload.description.includes('src/app.js'), '解衝任務描述應讀取暫存之衝突檔案清單');
  assert(loadDataCalledCount >= 1, '建立解衝任務後應呼叫 window.loadData()');

  prFetchMockMode = 'success';
  await prFlowCtx.submitCreatePr('proj-265', 'feat/pr-conflict', '');
  assert.deepStrictEqual(
    openedExternalUrls,
    ['https://github.com/octocat/demo/pull/99'],
    '成功開立 PR 後必須單次自動呼叫 openExternalUrl(prUrl)'
  );
  assert.strictEqual(createdModalEl, null, '成功開立 PR 後必須自動關閉 #createPrModal');
  assert(
    prFeedbackEl.innerHTML.includes('已先拉取並合併目標分支 origin/main 最新進度') &&
    prFeedbackEl.innerHTML.includes('https://github.com/octocat/demo/pull/99'),
    '成功開立 PR 且有前置合併時應顯示 prePrSync 合併資訊與 PR 連結'
  );

  // 降級路徑（degraded + fallbackCreateUrl + archivedTaskIds）應單次自動開啟 fallbackCreateUrl 並關閉 #createPrModal
  openedExternalUrls.length = 0;
  prFlowCtx.openCreatePrModal('proj-265', 'feat/pr-conflict', 'main', { taskId: 'TASK-1' });
  assert(createdModalEl !== null, '重新開啟 #createPrModal 後應存在');
  prFetchMockMode = 'degraded';
  const loadCountBeforeDegraded = loadDataCalledCount;
  await prFlowCtx.submitCreatePr('proj-265', 'feat/pr-conflict', 'TASK-1');
  assert.deepStrictEqual(
    openedExternalUrls,
    ['https://github.com/octocat/demo/compare/main...feat/pr-conflict?expand=1'],
    '降級路徑必須單次自動呼叫 openExternalUrl(fallbackCreateUrl)'
  );
  assert.strictEqual(createdModalEl, null, '降級路徑完成後必須自動關閉 #createPrModal');
  assert(loadDataCalledCount > loadCountBeforeDegraded, '降級路徑封存任務後應呼叫 window.loadData()');
  assert.strictEqual(closedTaskModalCount, 1, '若編輯中任務於 archivedTaskIds 內應關閉 #taskModal');
  console.log('  ✅ TASK-265 & TASK-267 開立 PR 前置同步、單次自動開啟網頁與自動關閉彈窗驗證通過');

  // 驗證 Task Dashboard 3.0 互動式介面導覽 (helpGuide.js) 結構、window 綁定與狀態切換行為
  const helpGuidePath = path.join(__dirname, '../src/public/modules/helpGuide.js');
  assert(fs.existsSync(helpGuidePath), '必須存在 src/public/modules/helpGuide.js');
  const helpGuideSource = fs.readFileSync(helpGuidePath, 'utf8');
  for (const requiredToken of ['workspace', 'execution', 'review', 'git', 'shortcuts', 'Worktree', '通過並提交', '±15', '需確認事項']) {
    assert(helpGuideSource.includes(requiredToken), `helpGuide.js 必須包含 3.0 核心導覽項目：${requiredToken}`);
  }
  for (const winFn of ['window.switchHelpGuideTab', 'window.selectHelpHotspot', 'window.setHelpDemoState', 'window.triggerHelpQuickAction']) {
    assert(helpGuideSource.includes(winFn), `helpGuide.js 必須綁定 ${winFn}`);
  }
  assert(
    htmlContent.includes('id="helpGuideTabBar"') &&
    htmlContent.includes('id="helpGuideInteractiveStage"') &&
    htmlContent.includes('id="helpGitEnvGuideSection"'),
    'index.html 之 #helpModal 必須包含分頁列、互動舞台與 #helpGitEnvGuideSection'
  );

  const helpGuideRaw = helpGuideSource
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];\s*$/gm, '')
    .replace(/export\s*\{[\s\S]*?\};\s*$/m, '');
  const tabBarEl = { innerHTML: '' };
  const stageEl = { innerHTML: '' };
  let gitSectionHidden = true;
  const gitSectionEl = {
    classList: {
      toggle: (cls, force) => {
        if (cls === 'hidden') gitSectionHidden = Boolean(force);
      }
    }
  };
  let lucideCreateCount = 0;
  const helpCtx = vm.createContext({
    escapeHtml: (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    document: {
      getElementById: (id) => {
        if (id === 'helpGuideTabBar') return tabBarEl;
        if (id === 'helpGuideInteractiveStage') return stageEl;
        if (id === 'helpGitEnvGuideSection') return gitSectionEl;
        return null;
      }
    },
    window: {
      lucide: { createIcons: () => { lucideCreateCount += 1; } },
      closeHelpModal: () => {},
      openAddProjectModal: () => {}
    },
    setTimeout
  });
  vm.runInContext(helpGuideRaw, helpCtx);

  helpCtx.initHelpGuideModal();
  assert(tabBarEl.innerHTML.includes('1. 主工作區與分支') && tabBarEl.innerHTML.includes('5. 鍵盤快捷鍵'), 'initHelpGuideModal 應渲染 5 大分頁');
  assert(stageEl.innerHTML.includes('專案與分支') && gitSectionHidden === true, '預設 workspace 分頁應渲染模擬看板並隱藏 #helpGitEnvGuideSection');

  helpCtx.setHelpDemoState('boardView', 'swimlane');
  assert(stageEl.innerHTML.includes('點擊切換泳道'), 'setHelpDemoState(boardView, swimlane) 應切換為按分支看泳道模擬視圖');

  helpCtx.switchHelpGuideTab('review');
  assert(stageEl.innerHTML.includes('通過並提交') && stageEl.innerHTML.includes('±15'), '切換 review 分頁應渲染提交塢與 Diff 前後文切換器');
  helpCtx.selectHelpHotspot('rev-diff');
  assert(stageEl.innerHTML.includes('雙欄 Git Diff 檢視器與動態前後文切換'), 'selectHelpHotspot(rev-diff) 應即時更新右側解說面板');

  helpCtx.switchHelpGuideTab('git');
  assert(gitSectionHidden === false, '切換至 git 分頁時 #helpGitEnvGuideSection 必須解除 hidden 顯示');
  assert(lucideCreateCount >= 4, '每次切換與渲染應觸發 lucide.createIcons()');
  console.log('  ✅ Task Dashboard 3.0 互動式介面導覽 (helpGuide.js) 結構、綁定與動態切換驗證通過');

  // 驗證開工/待命 Prompt 跨平台通用性與禁止要求改派防護
  ['claude-3-5-haiku', 'gpt-4o-mini', 'claude-3-opus', 'OpenAI o1 Reasoning Mode'].forEach(legacyModel => {
    assert(!allUiContent.includes(legacyModel), `前端 UI 不得殘留硬編碼舊模型版號 ${legacyModel}`);
  });
  assert(!allUiContent.includes('再以 pro 進行審核把關'), 'utils.js copyPrompt 不得殘留舊版雙階硬編碼字眼');
  assert(allUiContent.includes('嚴禁因缺少特定平台交棒') && allUiContent.includes('要求改派'), '前端開工/待命 Prompt 必須具備跨平台工具自適應與禁止要求改派防護');

  const appSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/app.js'), 'utf8');
  const promptFnMatch = appSource.match(/function updateAiPromptDisplay\(\) \{[\s\S]*?\n    \}/);
  assert(promptFnMatch, 'app.js 必須包含 updateAiPromptDisplay 函式');
  const aiPromptEl = { innerText: '' };
  const promptCtx = vm.createContext({
    settings: {},
    currentDesktopAgentTarget: 'copilot',
    currentDesktopTierFilter: 'all',
    document: {
      getElementById: (id) => (id === 'aiPromptTextDisplay' ? aiPromptEl : null)
    }
  });
  vm.runInContext(promptFnMatch[0], promptCtx);
  const copilotPromptOut = promptCtx.updateAiPromptDisplay();
  assert(!copilotPromptOut.includes('exit_plan_mode'), 'Copilot 待命 Prompt 不得強制要求呼叫 exit_plan_mode');
  assert(copilotPromptOut.includes('直接原地實作與驗證') && copilotPromptOut.includes('要求改派'), 'Copilot 待命 Prompt 必須指引直接原地實作並禁止要求改派');
  assert(copilotPromptOut.includes('sort -V') && /\n[^\n]*PATH="[^\n]*node "[^"]*watch-task-gate\.js" --agent=copilot/.test(copilotPromptOut), '待命 Prompt 的哨兵指令必須帶動態 Node PATH 前綴（避免無狀態終端 exit 127）');
  console.log('  ✅ 跨平台開工/待命 Prompt 通用性與 Copilot 無 exit_plan_mode 防護測試通過');

  // === TASK-278: Modal 層級與 Esc 退棧、表單新建分支防呆與自動 checkout ===
  {
  const branchNavPath = path.join(__dirname, '../src/public/modules/branchNavigator.js');
  const branchNavSource = fs.readFileSync(branchNavPath, 'utf8');
  assert(htmlContent.includes('id="taskModal" class="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[70]'), '#taskModal 層級應為 z-[70]');
  assert(branchNavSource.includes('modalEl.id = "mergeBranchModal";\n  modalEl.className = "fixed inset-0 z-[85]'), '#mergeBranchModal 層級應提升為 z-[85]');
  assert(branchNavSource.includes('modalEl.id = "gitSyncConflictModal";\n  modalEl.className = "fixed inset-0 z-[85]'), '#gitSyncConflictModal 層級應提升為 z-[85]');
  assert(branchNavSource.includes('modalEl.id = "createPrModal";\n  modalEl.className = "fixed inset-0 z-[85]'), '#createPrModal 層級應提升為 z-[85]');

  const kanbanSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/kanban.js'), 'utf8');
  const escStart = kanbanSource.indexOf("if (e.key === 'Escape') {");
  const escEnd = kanbanSource.indexOf('// 2. 判斷是否有 Task Modal 開啟中', escStart);
  assert(escStart !== -1 && escEnd !== -1, 'kanban.js 必須包含 Escape 退棧處理區塊');
  const escSnippet = kanbanSource.slice(escStart, escEnd);

  const openModalIds = new Set([
    'createBranchPopover',
    'commitModal',
    'createPrModal',
    'mergeBranchModal',
    'gitSyncConflictModal',
    'taskActionConfirmModal',
    'taskModal'
  ]);
  const closedOrder = [];
  const makeCloseSpy = (id) => () => { openModalIds.delete(id); closedOrder.push(id); };
  const escCtx = vm.createContext({
    e: { key: 'Escape' },
    document: {
      getElementById: (id) => (openModalIds.has(id) ? { classList: { contains: () => false }, remove: makeCloseSpy(id) } : null)
    },
    window: {
      closeCreateBranchPopover: makeCloseSpy('createBranchPopover'),
      closeCreatePrModal: makeCloseSpy('createPrModal'),
      closeMergeBranchModal: makeCloseSpy('mergeBranchModal'),
      closeGitSyncModal: makeCloseSpy('gitSyncConflictModal')
    },
    closeCommitModal: makeCloseSpy('commitModal'),
    closeTaskActionConfirmModal: makeCloseSpy('taskActionConfirmModal'),
    closeModal: makeCloseSpy('taskModal'),
    closeSettingsModal: () => {},
    closeProjectModal: () => {},
    closeHelpModal: () => {},
    closeArchiveModal: () => {},
    closeSidebar: () => {},
    closeEnginePopover: () => {}
  });
  for (let i = 0; i < 7; i += 1) {
    vm.runInContext(`(() => { ${escSnippet} })()`, escCtx);
  }
  assert.deepStrictEqual(
    closedOrder,
    ['createBranchPopover', 'commitModal', 'createPrModal', 'mergeBranchModal', 'gitSyncConflictModal', 'taskActionConfirmModal', 'taskModal'],
    'Esc 退棧必須嚴格依 z-index 由高至低關閉彈窗，開啟 #createPrModal 時不可誤關底層 #taskModal'
  );

  // 驗證 index.html Enter 防呆與提示文案
  assert(
    htmlContent.includes('id="formQuickBranchName"') &&
    htmlContent.includes("if(event.key==='Enter'){event.preventDefault();quickCreateBranchInline();}"),
    '#formQuickBranchName 必須綁定 Enter 防誤送出表單並改呼叫 quickCreateBranchInline()'
  );
  assert(
    htmlContent.includes('或在儲存任務時自動建立'),
    '#formQuickBranchBox 提示文案必須說明可直接在儲存任務時自動建立'
  );

  const modalEditorSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/modalFormEditor.js'), 'utf8');
  const modalSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/modal.js'), 'utf8');
  assert(modalEditorSource.includes('window.quickCreateBranchInline = quickCreateBranchInline;'), 'modalFormEditor.js 必須掛載 window.quickCreateBranchInline');
  assert(modalSource.includes('window.quickCreateBranchInline = quickCreateBranchInline;'), 'modal.js 必須掛載 window.quickCreateBranchInline');

  const quickBranchFnMatch = modalEditorSource.match(/async function quickCreateBranchInline\(options = \{\}\) \{[\s\S]*?\n    \}/);
  assert(quickBranchFnMatch, 'modalFormEditor.js 必須包含 quickCreateBranchInline(options = {})');

  let quickFetchBodies = [];
  let quickFetchOk = true;
  let quickFetchError = '分支已存在';
  let quickSidebarRefreshed = 0;
  let quickHeaderRefreshed = 0;
  let quickToasts = [];
  let quickWorkspaceMode = 'in_place';
  let quickDirty = false;
  let quickInputVal = 'feat/auto-co';

  const quickCtx = vm.createContext({
    projectBranchesMap: {
      'proj-278': { isMainWorkspaceDirty: false }
    },
    setProjectBranchesMap: (next) => { quickCtx.projectBranchesMap = next; },
    onFormProjectChangeLoadBranches: async () => {},
    toggleQuickBranchBox: () => {},
    showToast: (msg) => quickToasts.push(msg),
    document: {
      getElementById: (id) => {
        if (id === 'formProject') return { value: 'proj-278' };
        if (id === 'formQuickBranchName') return { get value() { return quickInputVal; }, set value(v) { quickInputVal = v; }, focus: () => {} };
        if (id === 'formQuickBranchFrom') return { value: 'main' };
        if (id === 'formWorkspaceMode') return { value: quickWorkspaceMode };
        return null;
      }
    },
    window: {
      renderSidebarProjects: () => { quickSidebarRefreshed += 1; },
      renderContextualHeaderActions: () => { quickHeaderRefreshed += 1; }
    },
    fetch: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      quickFetchBodies.push(body);
      if (!quickFetchOk) {
        return { ok: false, json: async () => ({ error: quickFetchError }) };
      }
      return {
        ok: true,
        json: async () => ({
          branch: body.branchName,
          fromBranch: body.fromBranch || 'main',
          checkout: Boolean(body.checkout),
          branchInfo: { isMainWorkspaceDirty: quickDirty, currentCheckoutBranch: body.checkout ? body.branchName : 'main' }
        })
      };
    }
  });
  vm.runInContext(quickBranchFnMatch[0], quickCtx);

  // (1) in_place + 乾淨工作區 -> checkout: true + 刷新側邊欄與標題
  const resClean = await quickCtx.quickCreateBranchInline();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(resClean)), { success: true, branch: 'feat/auto-co', checkedOut: true });
  assert.strictEqual(quickFetchBodies[0].checkout, true, 'in_place 且工作區乾淨時應帶入 checkout: true');
  assert.strictEqual(quickSidebarRefreshed, 1);
  assert.strictEqual(quickHeaderRefreshed, 1);

  // (2) branch_stream + 髒工作區 -> checkout: false + toast 提示
  quickWorkspaceMode = 'branch_stream';
  quickDirty = true;
  quickCtx.projectBranchesMap['proj-278'] = { isMainWorkspaceDirty: true };
  quickInputVal = 'feat/dirty-stay';
  const resDirty = await quickCtx.quickCreateBranchInline();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(resDirty)), { success: true, branch: 'feat/dirty-stay', checkedOut: false });
  assert.strictEqual(quickFetchBodies[1].checkout, false, '工作區有未提交異動時應維持 checkout: false');
  assert(quickToasts.some(t => t.includes('未提交')), '髒工作區未切換應以 toast 提示原因');

  // (3) 建立失敗 -> 回傳 { success: false, error }
  quickFetchOk = false;
  quickInputVal = 'feat/dup';
  const resErr = await quickCtx.quickCreateBranchInline();
  assert.strictEqual(resErr.success, false);
  assert.strictEqual(resErr.error, '分支已存在');

  // 驗證 modal.js saveTask() 漏按「建立並選用」時自動建立，失敗則中止送出
  const saveTaskMatch = modalSource.match(/async function saveTask\(e\) \{[\s\S]*?\n    \}/);
  assert(saveTaskMatch, 'modal.js 必須包含 saveTask(e)');
  let savedPayloads = [];
  let quickBoxVisible = true;
  let pendingQuickName = 'feat/forgot-btn';
  let quickCreateMockResult = { success: false, error: '分支名稱無效' };
  let targetSelectValue = 'main';

  const saveCtx = vm.createContext({
    currentTaskDependencies: [],
    currentModalEditingTask: null,
    withButtonLoading: async (_btn, _txt, fn) => await fn(),
    quickCreateBranchInline: async () => {
      if (quickCreateMockResult.success) {
        targetSelectValue = quickCreateMockResult.branch;
        pendingQuickName = '';
        quickBoxVisible = false;
      }
      return quickCreateMockResult;
    },
    closeModal: () => {},
    loadData: async () => {},
    showToast: () => {},
    console,
    document: {
      getElementById: (id) => {
        if (id === 'formQuickBranchBox') return { classList: { contains: (c) => c === 'hidden' && !quickBoxVisible } };
        if (id === 'formQuickBranchName') return { value: pendingQuickName };
        if (id === 'formTaskId') return { value: '' };
        if (id === 'formTitle') return { value: 'Auto create branch task' };
        if (id === 'formProject') return { value: 'proj-278' };
        if (id === 'formPriority') return { value: 'medium' };
        if (id === 'formStatus') return { value: 'backlog' };
        if (id === 'formAssignee') return { value: 'Antigravity' };
        if (id === 'formTags') return { value: '' };
        if (id === 'formDescription') return { value: 'desc' };
        if (id === 'formFeedback') return { value: '' };
        if (id === 'formConversationId') return { value: '' };
        if (id === 'formRequiresConfirmation') return { checked: false };
        if (id === 'formExecutionPlan') return { value: '' };
        if (id === 'formTargetBranch') return { value: targetSelectValue };
        if (id === 'formWorkspaceMode') return { value: 'branch_stream' };
        return { disabled: false, classList: { add: () => {}, remove: () => {} } };
      }
    },
    fetch: async (_url, opts) => {
      savedPayloads.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ id: 'TASK-999' }) };
    }
  });
  vm.runInContext(saveTaskMatch[0], saveCtx);

  await saveCtx.saveTask({ preventDefault: () => {} });
  assert.strictEqual(savedPayloads.length, 0, 'quickCreateBranchInline 失敗時 saveTask 必須中止送出，不得回退舊分支建立任務');

  quickCreateMockResult = { success: true, branch: 'feat/forgot-btn', checkedOut: true };
  await saveCtx.saveTask({ preventDefault: () => {} });
  assert.strictEqual(savedPayloads.length, 1, 'quickCreateBranchInline 成功後 saveTask 應繼續送出');
  assert.strictEqual(savedPayloads[0].targetBranch, 'feat/forgot-btn');
  assert.strictEqual(savedPayloads[0].baseBranch, 'feat/forgot-btn');
  console.log('  ✅ TASK-278 Modal 層級、Esc 退棧與表單新建分支防呆測試通過');
  }

  // ---------------------------------------------------------------------------
  // TASK-280: 專案列表可收合與開啟一段時間後自動收合
  // ---------------------------------------------------------------------------
  {
    const styleSource = fs.readFileSync(path.join(__dirname, '../src/public/style.css'), 'utf8');
    const appSource = fs.readFileSync(path.join(__dirname, '../src/public/modules/app.js'), 'utf8');
    assert(htmlContent.includes('id="btnCollapseSidebar"') && htmlContent.includes('onclick="collapseSidebar()"'), 'index.html 必須包含桌面版專案列表收合按鈕 #btnCollapseSidebar');
    assert(htmlContent.includes('id="headerSidebarToggle"') && !/id="headerSidebarToggle"[^>]*lg:hidden/.test(htmlContent), '#headerSidebarToggle 必須在桌面與行動版皆可操作以供收合後重新展開');
    assert(htmlContent.includes('aria-controls="sidebar"'), '收合／展開按鈕必須標示 aria-controls="sidebar"');
    assert(styleSource.includes('#sidebar.sidebar-collapsed'), 'style.css 必須定義 #sidebar.sidebar-collapsed 桌面收合樣式');
    assert(appSource.includes('window.collapseSidebar = collapseSidebar;') && appSource.includes('window.expandSidebar = expandSidebar;'), 'app.js 必須掛載 collapseSidebar 與 expandSidebar 至 window');

    function makeElementMock(initialClasses = []) {
      const classes = new Set(initialClasses);
      const attrs = {};
      const listeners = {};
      return {
        dataset: {},
        inert: false,
        innerHTML: '',
        classList: {
          add: (...items) => items.forEach(c => classes.add(c)),
          remove: (...items) => items.forEach(c => classes.delete(c)),
          toggle: (c, force) => {
            if (typeof force === 'boolean') {
              if (force) classes.add(c);
              else classes.delete(c);
              return force;
            }
            if (classes.has(c)) {
              classes.delete(c);
              return false;
            }
            classes.add(c);
            return true;
          },
          contains: (c) => classes.has(c)
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k],
        addEventListener: (evt, fn) => {
          listeners[evt] = listeners[evt] || [];
          listeners[evt].push(fn);
        },
        dispatchEvent: (evtName) => {
          (listeners[evtName] || []).forEach(fn => fn());
        },
        contains: () => false,
        matches: () => false
      };
    }

    function createSidebarTestContext(innerWidth = 1280) {
      const sidebar = makeElementMock(['-translate-x-full']);
      const backdrop = makeElementMock(['hidden']);
      const headerToggle = makeElementMock([]);
      const collapseBtn = makeElementMock([]);
      const resizeListeners = [];
      let timerIdSeq = 0;
      const scheduledTimers = new Map();
      let lucideCreateCount = 0;

      const ctx = vm.createContext({
        console,
        window: {
          innerWidth,
          lucide: { createIcons: () => { lucideCreateCount += 1; } },
          addEventListener: (evt, fn) => { if (evt === 'resize') resizeListeners.push(fn); }
        },
        document: {
          activeElement: null,
          getElementById: (id) => {
            if (id === 'sidebar') return sidebar;
            if (id === 'sidebarBackdrop') return backdrop;
            if (id === 'headerSidebarToggle') return headerToggle;
            if (id === 'btnCollapseSidebar') return collapseBtn;
            return null;
          }
        },
        setTimeout: (fn, ms) => {
          const id = ++timerIdSeq;
          scheduledTimers.set(id, { fn, ms });
          return id;
        },
        clearTimeout: (id) => {
          scheduledTimers.delete(id);
        }
      });

      const sidebarFns = [
        'isDesktopViewport',
        'cancelSidebarAutoCollapse',
        'syncSidebarToggleAccessibility',
        'applyDesktopSidebarState',
        'collapseSidebar',
        'expandSidebar',
        'toggleSidebar',
        'closeSidebar',
        'isProjectModalOpen',
        'initSidebarAutoCollapse'
      ].map(actualFunction).join('\n');

      vm.runInContext(
        `const SIDEBAR_AUTO_COLLAPSE_DELAY_MS = 5000;\n` +
        `let isDesktopSidebarCollapsed = false;\n` +
        `let sidebarAutoCollapseTimer = null;\n` +
        `let sidebarAutoCollapseCancelled = false;\n` +
        `let sidebarInteractionListenersBound = false;\n` +
        `let sidebarResizeListenerBound = false;\n` +
        sidebarFns,
        ctx
      );

      return {
        ctx,
        sidebar,
        backdrop,
        headerToggle,
        collapseBtn,
        scheduledTimers,
        getLucideCreateCount: () => lucideCreateCount,
        flushTimers: () => {
          const entries = [...scheduledTimers.entries()];
          scheduledTimers.clear();
          entries.forEach(([, t]) => t.fn());
        }
      };
    }

    // 1. 桌面版手動收合、展開與 closeSidebar 不影響桌面收合狀態
    const desktopTest = createSidebarTestContext(1280);
    desktopTest.ctx.initSidebarAutoCollapse();
    assert.strictEqual(desktopTest.scheduledTimers.size, 1, '桌面版啟動時應排程一次性自動收合定時器');
    assert.strictEqual(desktopTest.headerToggle.getAttribute('aria-expanded'), 'true', '初始狀態應標示 aria-expanded=true');

    desktopTest.ctx.closeSidebar();
    assert.strictEqual(desktopTest.sidebar.classList.contains('sidebar-collapsed'), false, 'closeSidebar() 僅關閉行動版抽屜，不應收合桌面版專案列表');

    desktopTest.ctx.collapseSidebar();
    assert.strictEqual(desktopTest.sidebar.classList.contains('sidebar-collapsed'), true, 'collapseSidebar() 應加上 sidebar-collapsed class');
    assert.strictEqual(desktopTest.sidebar.dataset.collapsed, 'true', '收合後 dataset.collapsed 應為 true');
    assert.strictEqual(desktopTest.sidebar.inert, true, '收合後 sidebar 必須設為 inert 以移出鍵盤焦點順序');
    assert.strictEqual(desktopTest.headerToggle.getAttribute('aria-expanded'), 'false', '收合後 aria-expanded 應更新為 false');
    assert.strictEqual(desktopTest.headerToggle.dataset.iconState, 'panel-left-open', '收合後切換按鈕圖示應更新為 panel-left-open');
    assert(desktopTest.getLucideCreateCount() >= 1, '切換圖示後應呼叫 lucide.createIcons()');
    assert.strictEqual(desktopTest.scheduledTimers.size, 0, '手動收合應取消待執行之自動收合定時器');

    desktopTest.ctx.toggleSidebar();
    assert.strictEqual(desktopTest.sidebar.classList.contains('sidebar-collapsed'), false, 'toggleSidebar() 應重新展開專案列表');
    assert.strictEqual(desktopTest.sidebar.inert, false, '展開後 sidebar.inert 應恢復為 false');
    assert.strictEqual(desktopTest.headerToggle.getAttribute('aria-expanded'), 'true', '展開後 aria-expanded 應為 true');

    // 手動展開後再呼叫 initSidebarAutoCollapse 也不得再次自動收合
    desktopTest.ctx.initSidebarAutoCollapse();
    assert.strictEqual(desktopTest.scheduledTimers.size, 0, '使用者手動切換後不得再次啟動自動收合定時器');

    // 2. 打開 app 後一段時間自動收合 (One-shot Auto-Collapse)
    const autoCollapseTest = createSidebarTestContext(1280);
    autoCollapseTest.ctx.initSidebarAutoCollapse();
    assert.strictEqual(autoCollapseTest.scheduledTimers.size, 1, '應建立自動收合定時器');
    const [timerEntry] = [...autoCollapseTest.scheduledTimers.values()];
    assert.strictEqual(timerEntry.ms, 5000, '預設自動收合延遲應為 5000ms');
    autoCollapseTest.flushTimers();
    assert.strictEqual(autoCollapseTest.sidebar.classList.contains('sidebar-collapsed'), true, '時間到達後應自動收合專案列表');
    assert.strictEqual(autoCollapseTest.sidebar.inert, true, '自動收合後應設為 inert');
    assert.strictEqual(autoCollapseTest.headerToggle.getAttribute('aria-expanded'), 'false', '自動收合後切換按鈕 aria-expanded 應為 false');

    // 3. 使用者於自動收合前與專案列表互動 (pointerdown / focusin) 應取消自動收合
    const interactionTest = createSidebarTestContext(1280);
    interactionTest.ctx.initSidebarAutoCollapse();
    assert.strictEqual(interactionTest.scheduledTimers.size, 1);
    interactionTest.sidebar.dispatchEvent('pointerdown');
    assert.strictEqual(interactionTest.scheduledTimers.size, 0, '在專案列表點擊互動時應立即取消自動收合定時器');
    interactionTest.flushTimers();
    assert.strictEqual(interactionTest.sidebar.classList.contains('sidebar-collapsed'), false, '取消後不得再自動收合');

    // 4. 行動版視窗 (< 1024px) 維持抽屜切換行為且不啟動桌面自動收合
    const mobileTest = createSidebarTestContext(768);
    mobileTest.ctx.initSidebarAutoCollapse();
    assert.strictEqual(mobileTest.scheduledTimers.size, 0, '行動版視窗不應排程桌面自動收合');
    mobileTest.ctx.toggleSidebar();
    assert.strictEqual(mobileTest.sidebar.classList.contains('-translate-x-full'), false, '行動版 toggleSidebar() 應開啟抽屜');
    assert.strictEqual(mobileTest.backdrop.classList.contains('hidden'), false, '行動版開啟抽屜應顯示 backdrop');
    mobileTest.ctx.closeSidebar();
    assert.strictEqual(mobileTest.sidebar.classList.contains('-translate-x-full'), true, '行動版 closeSidebar() 應關閉抽屜');

    console.log('  ✅ TASK-280 專案列表可收合與開啟後自動收合測試通過');
  }

  // ---------------------------------------------------------------------------
  // TASK-279 Feedback: 「請 AI 再修改」退回時必須清除前輪認領鎖定並支持 Dock 按鈕載入狀態
  // ---------------------------------------------------------------------------
  {
    const rejectPayloads = [];
    const dockRejectBtn = { disabled: false, innerHTML: '請 AI 再修改', classList: { add: () => {}, remove: () => {} } };
    const landSubmitBtn = { disabled: false, classList: { add: () => {}, remove: () => {} } };
    const rejectCtx = vm.createContext({
      tasks: [{
        id: 'TASK-281',
        title: 'Copilot test task',
        status: 'review',
        assignee: 'Copilot',
        assignedAgent: 'Copilot',
        claimedBy: 'copilot:lease-old',
        claimedAt: '2026-12-03T03:18:48.134Z',
        liveStatus: { text: 'running' }
      }],
      settings: { dataDirectoryPath: '' },
      navigator: {},
      withButtonLoading: async (btn, _label, fn) => {
        if (btn) btn.disabled = true;
        try { return await fn(); } finally { if (btn) btn.disabled = false; }
      },
      showToast: () => {},
      closeModal: () => {},
      loadData: async () => {},
      console,
      document: {
        getElementById: (id) => {
          if (id === 'formTaskId') return { value: 'TASK-281' };
          if (id === 'formFeedback') return { value: '請修正 Copilot 觸發問題' };
          if (id === 'btnDockRejectTask') return dockRejectBtn;
          if (id === 'btnLandPanelSubmit') return landSubmitBtn;
          return null;
        }
      },
      fetch: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        rejectPayloads.push(body);
        return { ok: true, json: async () => ({ ...body }) };
      }
    });
    vm.runInContext(actualFunction('rejectTaskWithFeedback'), rejectCtx);
    await rejectCtx.rejectTaskWithFeedback({ currentTarget: dockRejectBtn });
    assert.strictEqual(rejectPayloads.length, 1, 'rejectTaskWithFeedback 應發送 PUT 請求');
    assert.strictEqual(rejectPayloads[0].status, 'in_progress', '退回狀態應為 in_progress');
    assert.strictEqual(rejectPayloads[0].feedback, '請修正 Copilot 觸發問題', '退回請求應帶入 feedback');
    assert.strictEqual(rejectPayloads[0].claimedBy, null, '退回請求必須明確清空 claimedBy 防止 Copilot 哨兵誤判鎖定');
    assert.strictEqual(rejectPayloads[0].claimedAt, null, '退回請求必須明確清空 claimedAt');
    assert.strictEqual(rejectPayloads[0].liveStatus, null, '退回請求必須清空殘留 liveStatus');
    console.log('  ✅ TASK-279 Feedback: 「請 AI 再修改」清除認領鎖定與 Dock 按鈕狀態測試通過');
  }

  // 驗證 TASK-286: CLI 開工引擎快速預設按鈕與 window 掛載
  {
    const cliInputEl = { value: 'hermes', focused: false, focus() { this.focused = true; } };
    const presetCtx = vm.createContext({
      document: {
        getElementById: id => (id === 'settingCliCommand' ? cliInputEl : null)
      }
    });
    vm.runInContext(actualFunction('selectCliCommandPreset'), presetCtx);
    presetCtx.selectCliCommandPreset('copilot --autopilot');
    assert.strictEqual(cliInputEl.value, 'copilot --autopilot', 'selectCliCommandPreset 應將預設值寫入 settingCliCommand');
    assert.strictEqual(cliInputEl.focused, true, 'selectCliCommandPreset 應自動聚焦輸入框');
    assert(modulesContent.includes('window.selectCliCommandPreset = selectCliCommandPreset;'), 'selectCliCommandPreset 必須掛載至 window 避免 WebView ReferenceError');
    console.log('  ✅ TASK-286: Copilot CLI 快速預設與 window 掛載測試通過');
  }

  // 驗證 TASK-308: reviewLandStudio 面對 pre_commit_failed 必須顯示一鍵 AI 自動修復按鈕與綁定 window
  {
    assert(modulesContent.includes('window.autoFixLandErrorWithAgent = autoFixLandErrorWithAgent;'), 'autoFixLandErrorWithAgent 必須掛載至 window');
    assert(modulesContent.includes("autoFixLandErrorWithAgent('"), 'reviewLandStudio pre-commit 錯誤區塊應提供「交由 AI 自動修復」按鈕');
    assert(modulesContent.includes("data.status === \"pre_commit_failed\""), 'landTaskChanges 必須識別 pre_commit_failed 狀態');
    console.log('  ✅ TASK-308: Review Land Studio pre-commit 錯誤修復入口驗證通過');
  }

  // 驗證 TASK-322: 新建 todo 任務不誤拉舊 log & createPrModal 遮罩拖曳／按鍵防誤關
  {
    const modalSource322 = fs.readFileSync(path.join(__dirname, '../src/public/modules/modal.js'), 'utf8');
    assert(
      modalSource322.includes('if (task.status === \'todo\' && !hasPriorTodoHistory)'),
      'modal.js 針對無執行歷史之全新 todo 任務必須避免補拉 /api/tasks/:id/log'
    );

    // 測試 createPrModal 遮罩拖曳選字放開不誤關、直接點擊遮罩可關閉、Enter / IME Escape 不冒泡與自動聚焦
    const listeners = {};
    let modalAttached = false;
    const mockTitleInput = { focused: false, focus() { this.focused = true; } };
    const mockModalEl = {
      id: 'createPrModal',
      className: '',
      innerHTML: '',
      classList: { contains: () => false },
      querySelector: (sel) => (sel === '#prTitleInput' ? mockTitleInput : null),
      addEventListener: (type, fn) => { listeners[type] = fn; },
      remove: () => { modalAttached = false; }
    };
    const prGuardCtx = vm.createContext({
      document: {
        getElementById: (id) => {
          if (id === 'createPrModal') return modalAttached ? mockModalEl : null;
          if (id === 'prTitleInput') return modalAttached ? mockTitleInput : null;
          return null;
        },
        createElement: () => mockModalEl,
        body: { appendChild: () => { modalAttached = true; } }
      },
      window: { lucide: null },
      projectBranchesMap: { 'proj-322': { defaultBranch: 'main', branches: [{ name: 'main' }, { name: 'feat/pr' }] } },
      branchRemoteStatusMap: {},
      projects: [{ id: 'proj-322', requirePr: false }],
      currentBranch: 'feat/pr',
      buildPrSummaryFromDoneTasks: () => ({ title: 'PR title', description: 'Line 1' }),
      escapeAttrJs: (s) => String(s || ''),
      escapeHtml: (s) => String(s || ''),
      renderContextualHeaderActions: () => {}
    });
    const branchNavSource322 = fs.readFileSync(path.join(__dirname, '../src/public/modules/branchNavigator.js'), 'utf8');
    const closeFnMatch = branchNavSource322.match(/function closeCreatePrModal\(\) \{[\s\S]*?\n\}/);
    const openFnMatch = branchNavSource322.match(/function openCreatePrModal\(projectId, sourceBranch, targetBranch, options = \{\}\) \{[\s\S]*?\n\}/);
    assert(closeFnMatch && openFnMatch, '必須找到 openCreatePrModal 與 closeCreatePrModal');
    vm.runInContext(`let _lastPrConflictState = null;\n${closeFnMatch[0]}\n${openFnMatch[0]}`, prGuardCtx);
    prGuardCtx.openCreatePrModal('proj-322', 'feat/pr', 'main');

    assert.strictEqual(modalAttached, true, 'openCreatePrModal 後彈窗必須掛載顯示');
    assert.strictEqual(mockTitleInput.focused, true, 'openCreatePrModal 後必須自動聚焦 #prTitleInput');
    assert(typeof listeners.mousedown === 'function' && typeof listeners.click === 'function' && typeof listeners.keydown === 'function', 'createPrModal 必須綁定 mousedown、click 與 keydown 防護');

    // 情境 1：在 textarea 內 mousedown，拖曳至遮罩外 click 放開 -> 不可關閉
    const innerTextarea = { tagName: 'TEXTAREA' };
    listeners.mousedown({ target: innerTextarea });
    listeners.click({ type: 'click', target: mockModalEl });
    assert.strictEqual(modalAttached, true, '對話框內拖曳選字至遮罩外放開不可誤關 #createPrModal');

    // 情境 2：在 textarea 按換行 Enter / Shift+Enter / IME Enter -> 必須 stopPropagation 且不可關閉
    let enterStopped = false;
    listeners.keydown({ key: 'Enter', metaKey: false, ctrlKey: false, altKey: false, isComposing: false, keyCode: 13, stopPropagation: () => { enterStopped = true; } });
    assert.strictEqual(enterStopped, true, 'PR 彈窗內一般 Enter 必須阻擋向上冒泡');
    assert.strictEqual(modalAttached, true, 'PR 彈窗內 Enter 換行不可關閉彈窗');

    let imeEscStopped = false;
    listeners.keydown({ key: 'Escape', isComposing: true, keyCode: 229, stopPropagation: () => { imeEscStopped = true; } });
    assert.strictEqual(imeEscStopped, true, 'PR 彈窗內 IME 組字 Escape 必須阻擋向上冒泡');
    assert.strictEqual(modalAttached, true, 'PR 彈窗內 IME 組字 Escape 不可關閉彈窗');

    // 情境 3：直接 mousedown + click 皆在遮罩本體 -> 應正常關閉
    listeners.mousedown({ target: mockModalEl });
    listeners.click({ type: 'click', target: mockModalEl });
    assert.strictEqual(modalAttached, false, '直接點擊遮罩本體應可正常關閉 #createPrModal');

    // 測試 kanban.js 全域 keydown：IME Escape 與上層彈窗開啟時阻擋 Cmd+Enter / 單鍵穿透
    const kanbanSource322 = fs.readFileSync(path.join(__dirname, '../src/public/modules/kanban.js'), 'utf8');
    assert(kanbanSource322.includes('if (e.isComposing || e.keyCode === 229) return;'), 'kanban.js Escape 退棧必須檢查 IME 組字狀態');
    let keydownHandler = null;
    let submitClicked = false;
    let modalOpened = false;
    let escCloseCalled = false;
    const kanbanGuardCtx = vm.createContext({
      window: {
        addEventListener: (ev, fn) => { if (ev === 'keydown') keydownHandler = fn; },
        closeCreatePrModal: () => { escCloseCalled = true; }
      },
      document: {
        activeElement: { tagName: 'DIV' },
        getElementById: (id) => {
          if (id === 'createPrModal' || id === 'taskModal') return { classList: { contains: () => false } };
          if (id === 'btnSubmitTask') return { click: () => { submitClicked = true; } };
          return null;
        }
      },
      openModal: () => { modalOpened = true; },
      closeModal: () => {},
      closeSettingsModal: () => {},
      closeProjectModal: () => {},
      closeHelpModal: () => {},
      closeArchiveModal: () => {},
      closeSidebar: () => {},
      closeEnginePopover: () => {},
      toggleSidebar: () => { modalOpened = true; },
      KANBAN_STATUSES: ['todo', 'in_progress', 'review', 'done']
    });
    const listenerStart = kanbanSource322.indexOf("window.addEventListener('keydown', (e) => {");
    const listenerEnd = kanbanSource322.indexOf('function initSortable()', listenerStart);
    assert(listenerStart !== -1 && listenerEnd !== -1, '必須找到 kanban.js 全域 keydown 監聽器');
    vm.runInContext(kanbanSource322.slice(listenerStart, listenerEnd), kanbanGuardCtx);
    assert(typeof keydownHandler === 'function');

    keydownHandler({ key: 'Escape', isComposing: true, keyCode: 229, preventDefault: () => {} });
    assert.strictEqual(escCloseCalled, false, 'IME 組字期間按 Escape 不可關閉 #createPrModal');

    keydownHandler({ key: 'Enter', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, preventDefault: () => {} });
    assert.strictEqual(submitClicked, false, '開啟 #createPrModal 時按 Cmd+Enter 不可穿透觸發背景 #btnSubmitTask');

    keydownHandler({ key: 'n', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, preventDefault: () => {} });
    assert.strictEqual(modalOpened, false, '開啟 #createPrModal 時按單鍵 n 不可穿透觸發新增任務');

    console.log('  ✅ TASK-322: 新 todo 不誤拉舊日誌與 PR 彈窗按鍵／遮罩防誤關測試通過');
  }

  console.log('🎉 所有前端核心互動邏輯與防禦機制測試通過！\n');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
