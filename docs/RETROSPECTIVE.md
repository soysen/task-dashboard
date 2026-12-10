# 🚀 Task Dashboard 開發歷程與技術回顧 (Retrospective)

> **版本週期**：TASK-001 ~ TASK-294  
> **核心主題**：打造以 Ticket-driven 為核心的 AI 代理人自動化開發與審查樞紐  
> **參與專案**：`task-dashboard`、`fetnet-eservice-f2e`、`tool-static-portal`、`tool-static-web`、`service-mobilecircle-inline-page`、`service-fami-controller`、`plan-to-build`

---

## 📑 目錄
1. [🌟 全景演進與核心里程碑](#1-全景演進與核心里程碑)
2. [📋 跨專案任務歷程盤點 (TASK-001 ~ TASK-014)](#2-跨專案任務歷程盤點-task-001--task-014)
3. [💡 關鍵技術突破與架構決策](#3-關鍵技術突破與架構決策)
4. [🔍 Retro 反思 (Good, Pain Points, Lessons Learned)](#4-retro-反思-good-pain-points-lessons-learned)
5. [🎯 下一步行動建議 (Action Items)](#5-下一步行動建議-action-items)
6. [⚡️ 最新技術迭代：Feedback 閉環自癒架構與高資訊密度開工 Prompt (TASK-068 ~ TASK-069)](#6-最新技術迭代feedback-閉環自癒架構與高資訊密度開工-prompt-task-068--task-069)
7. [🛡️ 2026-10-02 雙向確認門禁 (Confirmation Gate) 與人機協同執行計劃覆盤 (TASK-070 ~ TASK-077)](#7-2026-10-02-雙向確認門禁-confirmation-gate-與人機協同執行計劃覆盤-task-070--task-077)
8. [🎯 2026-10-13 任務執行報告、Git Diff 檢視器與人機協同品質門禁深化覆盤 (TASK-093 ~ TASK-112)](#8-2026-10-13-任務執行報告git-diff-檢視器與人機協同品質門禁深化覆盤-task-093--task-112)
9. [🚀 2026-10-21 系統架構模組化、二元審查門禁 (Slice Judge Gate)、單雙向門風險評級與人機協同防護技術回顧 (TASK-113 ~ TASK-129)](#9-2026-10-21-系統架構模組化二元審查門禁-slice-judge-gate單雙向門風險評級與人機協同防護技術回顧-task-113--task-129)
10. [⚡️ 2026-10-21 確認並執行 (Confirmation Gate) 徹底解鎖、進程活體死鎖偵測與哨兵即時喚醒閉環技術回顧 (TASK-130 ~ TASK-134)](#10-2026-10-21-確認並執行-confirmation-gate-徹底解鎖進程活體死鎖偵測與哨兵即時喚醒閉環技術回顧-task-130--task-134)
11. [🎨 2026-10-22 待確認執行計劃 HTML 視覺化排版、審閱意見輸入解鎖與跨專案 5GSA 錯誤導頁重構技術回顧 (TASK-135 ~ TASK-138)](#11-2026-10-22-待確認執行計劃-html-視覺化排版審閱意見輸入解鎖與跨專案-5gsa-錯誤導頁重構技術回顧-task-135--task-138)
12. [🚀 2026-11-06 全面架構減稅、Subagent 零讀碼路由、TD-H1~TD-H5 治理防線與 Confirmation Gate / Harness Log 深度閉環技術覆盤 (TASK-162 ~ TASK-180)](#12-2026-11-06-全面架構減稅subagent-零讀碼路由td-h1td-h5-治理防線與-confirmation-gate--harness-log-深度閉環技術覆盤-task-162--task-180)
13. [🎯 2026-11-16 跨平台三態開工引擎演進、Orchestrator 0 讀碼秒交棒與 Hydrogen 實作實戰覆盤](#13-2026-11-16-跨平台三態開工引擎演進orchestrator-0-讀碼秒交棒與-hydrogen-實作實戰覆盤)
14. [🔧 2026-11-16 Phase 1 引擎強化、Phase 2 核心大檔模組拆分、跨檔狀態修復與待命 Prompt 精煉覆盤](#14-2026-11-16-phase-1-引擎強化phase-2-核心大檔模組拆分跨檔狀態修復與待命-prompt-精煉覆盤)
15. [🧭 2026-11-17 ~ 2026-12-10 全平台協作深化、Worktree/Git 自動化閉環與 Copilot CLI 實戰覆盤](#15-2026-11-17--2026-12-10-全平台協作深化worktreegit-自動化閉環與-copilot-cli-實戰覆盤)

---

## 1. 全景演進與核心里程碑

```mermaid
graph TD
    A[初期：基礎 Kanban 看板與手動操作] --> B[狀態機流轉規範化 & SSOT 資料庫隔離]
    B --> C[3-Phase Execution Gate 門禁體系建立]
    C --> D[0 Token 靜默哨兵 FSEvents + Reactive Wakeup]
    D --> E[Native macOS App 深度融合 WKUIDelegate / 外部 Browser 穿透]
    E --> F[智慧 Commit Skill 探索與 AI 提示詞一鍵生成]
    F --> G[待驗收 Proxy Server 畫面驗證與極簡 UI 融合]
    G --> H[工作切片與 Agent 藍圖追蹤 Active Slice & Build Plan]
```

### 關鍵里程碑進程
1. **Single Source of Truth (SSOT) 資料庫解耦**：
   - 確立以 `~/Library/Application Support/TaskDashboard/` 為唯一執行期資料庫，專案倉庫內 `data/` 僅為初始化藍本，徹底杜絕跨專案污染與 Git 追蹤雜訊。
2. **3-Phase Execution Gate 門禁標準化**：
   - 定義 **Phase 1 (Pre-Flight & Feedback Ingestion)**、**Phase 2 (Rule-Compliant Implementation)**、**Phase 3 (Compliance Manifest & Review Promotion)** 執行 SOP。
   - 建立包含已追蹤與未追蹤檔案之**全量無截斷 Git Diff 收集機制**。
3. **0 Token 靜默哨兵 (FSEvents + Reactive Wakeup)**：
   - 捨棄高 CPU 與 Token 消耗的定時輪詢，改用 Node.js 原生 `fs.watch` 監聽 `tasks.json`。檢測到 `in_progress` 瞬間 `exit(0)`，觸發系統 Reactive Wakeup 自動開工。
4. **原生 macOS App 與 WebKit 雙向整合**：
   - 透過 `main.m` Cocoa 輕量原生外殼，支援自動啟動/銷毀後端 Server、原生 `NSOpenPanel` 目錄選擇、外部瀏覽器穿透喚醒，以及 `WKUIDelegate` 原生對話框適配。
5. **Commit Skill 探測與 AI 提示詞生成**：
   - 自動探索目標專案的 Git Commit 相關 Skill，結合 Diff 與變更歷史推導 scope，一鍵複製標準化提示詞。
6. **極簡驗收導向 Proxy Server 整合**：
   - 整合 Proxy Server 驗證流程，將編輯機制融入目標網址呈現列，右上角保留醒目的一鍵開啟按鈕。
7. **工作切片與 Agent 藍圖追蹤 (Active Slice & Build Plan 深度整合)**：
   - 解析專案內的 `.github/worklog/agent-status.md` 與 `.github/harness/plan/*-build-plan.md`，即時在看板呈現當前切片目標、執行步驟、驗收證據與藍圖切片清單，並提供一鍵中斷恢復指令。

---

## 2. 跨專案任務歷程盤點 (TASK-001 ~ TASK-014)

| 任務編號 | 專案名稱 | 類型 | 核心內容與成果 | 審查迭代次數 (Feedbacks) |
|---|---|---|---|---|
| **TASK-001** | `task-dashboard` | UI / Fix | 移除重複的 ProjectBanner，將路徑資訊平滑移至頂部 Header，優化空間佈局。 | 0 輪 |
| **TASK-002** | `fetnet-eservice-f2e` | Frontend | 複製並重構 `FormBannerNew`，修正行動端樣式（移除背景/高度、保留 padding、RWD 顏色與 position: static）。 | 3 輪 |
| **TASK-003** | `fetnet-eservice-f2e` | Frontend | 移除代收設定與查詢交易中所有殘留的「載入中...」文字，改為純動畫載入。 | 1 輪 |
| **TASK-004** | `tool-static-portal` | Fullstack | 增加身障解除綁定 API (`ADMIN.unbindDisability`)，調整身障帳號與灰名單狀態呈現、按鈕位置與單元測試。 | 4 輪 |
| **TASK-005** | `service-mobilecircle-inline-page` | Prototype | 建立 prototype.html 獨立試寫檔案，隔離既有正式頁面代碼。 | 1 輪 |
| **TASK-006** | `task-dashboard` | Architecture | 研議並確立狀態機流轉準則（Diff 作為產物而非觸發條件、顯式完工信號、產物重置隔離）。 | 1 輪 |
| **TASK-007** | `task-dashboard` | UI / A11y | 全局提升字級 2px，重構排版行高，提升長時間工作閱讀舒適度。 | 0 輪 |
| **TASK-008** | `tool-static-portal` | Logic / Refactor | 優化身障帳號判斷邏輯相容性 (`isDisabilityAccount`) 與資料欄位回退 fallback。 | 0 輪 |
| **TASK-009** | `service-mobilecircle-inline-page` | Prototype | prototype.html 實作自動帶入 mock data 機制，支援 staging 快速驗證。 | 0 輪 |
| **TASK-010** | `task-dashboard` | UX | 新增任務彈窗優化：預設所屬專案為空，避免開發者不慎建立在非預期專案中。 | 1 輪 |
| **TASK-011** | `task-dashboard` | UX / Feature | 將低使用率的立即指派按鈕改為「開工引擎」Popover，整合自動化設定與指標卡層級。 | 1 輪 |
| **TASK-012** | `task-dashboard` | Feature / Native | 待驗收任務整合 Proxy Server 網址驗證；實作 macOS 外部瀏覽器喚醒與原生 prompt 彈窗；精簡編輯按鈕並融入網址行。 | 4 輪 |
| **TASK-013** | `task-dashboard` | Feature / AI | 智慧探測目標專案 Commit Skill，推導 scope，提供 AI 提示詞一鍵生成與複製功能；提升 Commit Modal z-index 解決遮擋。 | 2 輪 |
| **TASK-014** | `task-dashboard` | Feature & Docs | 整合 Worklog 與 Build Plan 切片追蹤機制（前端切片卡片、恢復指令、後端解析器與 API）、盤點全量修改歷程並產出完整 Retrospective 報告。 | 0 輪 |

---

## 3. 關鍵技術突破與架構決策

### 3.1 0 Token 靜默哨兵 (Reactive Wakeup 閉環)
- **問題**：過去定時輪詢（Polling）會持續產生排程訊息，浪費 Token、污染對話歷史且有 1~2 分鐘延遲。
- **突破**：利用 Node.js `fs.watch` 監聽檔案系統事件。無任務時 Node.js 行程僅佔用極低記憶體；一旦偵測到 `in_progress`，立即 `process.exit(0)`，觸發 Antigravity 的 Reactive Wakeup 秒級喚醒對話視窗。

### 3.2 嚴格 3-Phase Execution Gate
- **Phase 1 (Pre-Flight)**：優先吸收 `task.feedback`，確保使用者意見得到 100% 響應。
- **Phase 2 (Implementation)**：本機隔離實作，禁止跨專案副作用。
- **Phase 3 (Review Promotion)**：採集完整 Diff（已追蹤 + 未追蹤），自動將 feedback 歸檔至 description 歷史區塊，確保上下文不遺失。

### 3.3 原生 macOS WebKit 與系統穿透
- **外部瀏覽器穿透**：後端新增 `/api/open-browser` 配合系統 `open` 指令，解決 WKWebView 內部跳轉造成 SPA 面板被覆蓋的問題。
- **原生對話框適配**：在 `main.m` 實作 `WKUIDelegate` 的 `webView:runJavaScriptTextInputPanelWithPrompt:...`，使用 `NSAlert` + `NSTextField` 支援原生 `window.prompt()`。
- **自動部署**：`build_app.sh` 編譯後自動覆蓋至 `/Applications/TaskDashboard.app`，讓每次更新即時反映在系統應用程式中。

### 3.4 UI 空間與層級架構優化
- **開工引擎 Popover**：收納複雜的 CLI / AI 自動化設定，釋放 Header 空間。
- **z-index 階層標準化**：修正 Commit 彈窗被任務詳情彈窗覆蓋的層級衝突（提升至 `z-[90]`）。
- **驗收卡片視覺精簡**：移除冗餘編輯按鈕，將編輯觸發融合於目標網址列中，視覺更為乾淨。

### 3.5 工作切片與藍圖追蹤深度實踐 (Active Slice & Build Plan Architecture)

#### 3.5.1 背景與問題根因 (The "Black-Box Agent" Dilemma)
- **黑盒子困境**：在複雜架構或大規模重構任務中，AI Agent 在 `in_progress` 狀態下可能連續執行 10~30 分鐘。過去看板僅能顯示單純的「CLI Agent 正在執行中...」或終端機末尾片段，使用者無從得知：
  1. 目前任務被拆解為哪些子切片（Slices）？已完成幾項？
  2. 當前切片的具體業務目標（Current Slice Goal）與邊界（In/Out Scope）為何？
  3. 切片驗收標準（Acceptance Criteria）與驗證證據（Evidence）是否已被確實記錄？
- **中斷恢復成本高昂**：若任務因 Context Window 限制、Token 超標或突發錯誤中斷，開發者重新下 Prompt 往往需手動翻找歷史日誌，極易遺漏上下文或重複已實作的部分。

#### 3.5.2 雙核藍圖契約規範 (Dual-Contract Specification)
本專案深度整合兩種工件規格，達成靜態藍圖與動態日誌的雙向同步：
1. **靜態建置藍圖 (`.github/harness/plan/*-build-plan.md`)**：
   - **Task Card 核心中繼資料**：定義 `Task ID`、`Route`、`Task Goal`、`In/Out Scope`、`Acceptance Criteria` 與 `Resume Entry`。
   - **切片清單 (Slices Pipeline)**：以標準 Markdown 清單維護 `[x]` (已交付)、`[-]` (當前切片)、`[ ]` (待推進)，包含各切片之變更目標與驗證命令。
2. **動態代理人狀態 (`.github/worklog/agent-status.md`)**：
   - **即時執行狀態**：即時記錄 `Active Task`、`Current Step`、`Evidence`、`Updated Files`、`Next Step`。
   - **歷史銜接**：維護 `Last Completed Task`，提供跨任務切換時的上下文緩衝。

#### 3.5.3 端到端運作機制與技術實作 (End-to-End Pipeline)
```mermaid
sequenceDiagram
    participant Agent as AI Agent / CLI
    participant FS as .github/worklog & plan
    participant Svr as Dashboard Server (server.js)
    participant UI as Web Dashboard / Native App
    participant User as Developer / Reviewer

    Agent->>FS: 寫入/更新 agent-status.md & build-plan.md
    Svr->>FS: scanProjectWorklogAndPlan(projPath, taskId)
    Note over Svr: 解析切片目標、進度條、證據日誌與恢復指令
    Svr-->>UI: GET /api/tasks/:id/slice-info & 任務即時注入 liveStatus
    UI->>User: 渲染 #formSliceInfoBox (目標卡片、步驟、證據、切片清單)
    User->>UI: 點選「恢復指令」按鈕 (btnCopyResumePrompt)
    UI-->>User: 自動複製結構化接續 Prompt 至剪貼簿
```

1. **多格式寬容度解析引擎 (`server.js`)**：
   - `parseAgentStatusContent()`：支援中英文冒號（`:` / `：`）、忽略大小寫欄位匹配，容錯解析非標準格式的 agent 輸出。
   - `parseBuildPlanContent()`：以正則動態萃取 Task Card 區塊與 Markdown Checkbox 切片清單，自動推導已完成數、進行中切片與剩餘切片。
   - `scanProjectWorklogAndPlan()`：多藍圖自動優先權排序（依檔案 `mtimeMs` 倒序），並依 `taskId` 進行智能關聯匹配。
2. **即時動態狀態注入 (Live Status Hydration)**：
   - 任務處於 `in_progress` 時，後端自動將工作日誌萃取出的 `currentStep` 或 `currentSliceGoal` 映射為看板卡片的最新狀態，並將 `evidence` 注入 `liveStatus.recentTail`，使看板在未開彈窗的情況下即可即時看見切片驗證進度。
3. **前端高密度可視化 Modal 元件 (`index.html`)**：
   - **Header 區**：切片藍圖檔名 Badge、路由 Badge、以及一鍵複製按鈕。
   - **目標卡片區**：明確高亮本輪切片目標與 In/Out Scope 邊界。
   - **執行追蹤區**：呈現綠色高亮的「當前步驟」與 Slate 深色代碼風格的「驗收證據 (Evidence)」。
   - **藍圖切片清單區**：以動態清單視覺化所有子切片，搭配綠色打勾 (已完成)、藍色脈衝圖示 (進行中) 與未完成項目。
4. **一鍵恢復提示詞產生器 (`copyResumePromptFromModal`)**：
   - 自動將「目標專案路徑」、「Active Task ID」、「藍圖檔案路徑」、「當前路由」、「本輪切片目標」、「下一個切片待辦事項」與「接續入口指令」組合為結構化的標準 Prompt，使開發者在遇到中斷時僅需點擊一下即可無縫無損喚醒 Agent 繼續執行。

---

## 4. 🔍 Retro 反思 (Good, Pain Points, Lessons Learned)

### 🌟 What Went Well (做得好的地方)
1. **端到端閉環流暢**：從看板拖曳任務、哨兵喚醒、AI 讀取規範、修改程式碼、跑測試、全量 Diff 收集到推入 Review，整套 Ticket-driven 工作流高度順暢。
2. **多專案隔離嚴格**：同時支援 4 個不同技術棧專案（Vanilla/Node.js、React+Redux、Vue2+Vuetify、靜態 HTML），未發生跨專案污染。
3. **Feedback 閉環機制健全**：歷次審查意見自動追加至 description 歷史欄位，避免 AI 在多輪修正中遺失原始上下文。
4. **輕量極速的原生 App**：不依賴肥大的 Electron 或 Xcode 專案，單純用 `clang` 編譯 Objective-C 原生外殼，秒級建置且效能極高。
5. **細粒度進度透明度**：切片與藍圖追蹤功能讓複雜任務不再是黑盒子，大幅降低人機協同過程中的資訊不對稱。

### ⚠️ Pain Points & Challenges (遇到的痛點與挑戰)
1. **macOS 沙盒與權限差異**：
   - 終端機預設沙盒環境限制存取 `~/Library/Application Support/` 與當前工作目錄（EPERM），需明確配置 `BypassSandbox: true`。
2. **原生 WebKit 預設行為差異**：
   - WKWebView 預設不支援 `window.prompt`、點擊外部連結預設在 WebKit 內部導航而非呼叫系統預設瀏覽器，需在原生外殼中補齊 Delegate 實作。
3. **多輪 Feedback 溝通成本**：
   - 少數任務（如 TASK-004、TASK-012）歷經 3~4 輪 Feedback 才完全對齊需求，反映初始需求描述若能附帶具體驗收標準（Acceptance Criteria），可大幅降低迭代次數。

### 💡 Lessons Learned (核心經驗收穫)
1. **SSOT 原則是多專案樞紐的基石**：將資料庫與專案倉庫完全隔離，是維持 AI 協作乾淨度的最關鍵設計。
2. **UI 簡約原則（Less is More）**：低使用率的功能應適度隱藏或融合（如 Popover、網址點擊自訂），避免將所有功能做成獨立按鈕造成介面雜亂。
3. **主動防禦式測試**：每次交付前跑齊 `npm test` 與 `npm run harness:check`，能有效攔截 95% 以上的低級錯誤。

---

## 5. 🎯 下一步行動建議 (Action Items)

| 優先級 | 項目 | 預期效益 | 規劃方向 |
|---|---|---|---|
| **P1** | **Feedback 快速範本與退回理由** | 加速審查溝通 | 在 Review 介面提供常用 Feedback 快速標籤（如「補單元測試」、「樣式微調」、「請執行 git stash」）。 |
| **P1** | **切片進度條與逾時預警** | 預防長任務卡滯 | 在看板卡片直接呈現切片進度條 (如 2/5 Slices)，並針對單一切片逾時未推進時發出警告標籤。 |
| **P1** | **測試覆蓋率自動報告** | 強化交付品質 | 在 Phase 3 自動收集單元測試覆蓋率並顯示於 Execution Log。 |
| **P2** | **多 Agent 協作狀態看板** | 提升協同可視度 | 支援多個 AI Agent 同時認領不同專案任務的即時狀態監控。 |
| **P2** | **自動 Git Commit / PR 整合** | 串連最後一哩路 | 在 Review 驗收通過後，提供一鍵由後端執行 Git Commit 與建立 Pull Request 的功能。 |
| **P3** | **暗黑模式微調與自訂主題** | 改善視覺體驗 | 提供更多現代主題配色方案與程式碼高亮風格選擇。 |

---

## 6. ⚡️ 最新技術迭代：Feedback 閉環自癒架構與高資訊密度開工 Prompt (TASK-068 ~ TASK-069)

### 6.1 背景問題與多維度根因剖析 (Problem & Root Causes)

在經歷數十輪真實任務實作與反覆審查（Review Feedback Loop）後，系統逐漸暴露出兩大深層痛點：

1. **Feedback 閉環失效與意見遺失問題 (Feedback Lifecycle Breakage)**：
   - **後端缺乏自癒防禦**：原先 `consumeTaskFeedback()` 僅在後端本地 CLI Agent 行程正常結束時觸發。當開發者使用外部 Desktop AI（如 Antigravity、Claude）或透過 REST API (`PUT /api/tasks/:id`) 更新為 `review`、`done` 時，後端完全未攔截處理 feedback。
   - **連續退回時的破壞性覆寫**：若任務在未清空 feedback 前再次被使用者退回，新的 feedback 會直接覆蓋欄位，導致前次修訂意見永久遺失。
   - **前端彈窗殘留誤導**：彈窗開啟 `review` 任務時未清空輸入框，導致舊意見持續滯留在畫面上。
   - **提示詞規範遺漏**：開工引擎提示詞中未明確要求 Agent 於 Phase 3 將 feedback 歸檔至 description 歷史區塊，導致 LLM 在多輪修改後遺漏此動作。
2. **開工引擎提示詞冗贅與 Token 浪費 (Verbose Prompting)**：
   - 原有 Desktop AI 哨兵待命提示詞長達 400+ 字，充斥大量重複性 SOP 名詞解釋與冗贅句型。
   - 單一任務開工指令與退回修復指令結構鬆散，缺乏資訊密度，不僅增加 LLM 上下文負擔，也降低了人機閱讀效率。

---

### 6.2 關鍵技術突破與架構升級 (Key Architecture Solutions)

```mermaid
graph TD
    A[使用者點擊退回重做] -->|包含新 Feedback| B(PUT /api/tasks/:id)
    B -->|防禦 1| C{前次 Feedback 殘留?}
    C -- 是 --> D[安全優先歸檔至 description 歷史]
    C -- 否 --> E[存入 task.feedback]
    D --> E
    E --> F[Reactive Wakeup 喚醒 Desktop AI]
    F --> G[高資訊密度 3-Phase Gate 開工]
    G --> H[推進至 review / done]
    H -->|防禦 2: 後端自癒| I[readTasks / writeTasks 自動檢查]
    I --> J[consumeTaskFeedback 格式化排版與去重]
    J --> K[清空 task.feedback 並安全回寫磁碟]
    K --> L[前端彈窗開起時自動排空輸入框]
```

#### 1. 資料庫層級自動自癒機制 (Database-Level Self-Healing)
- **`readTasks()` 與 `writeTasks()` 全域巡檢**：
  在每一次讀取與寫入 `tasks.json` 時，自動掃描所有處於 `review`、`done`、`archived` 狀態之任務。凡存在非空 `feedback`，立即主動呼叫 `consumeTaskFeedback(t)` 完成歷史追加並清空欄位，並自動同步回寫磁碟。
- **杜絕外部 Agent 漏清副作用**：即使外部 AI 未執行清空指令，資料庫層級會在下一次 API 請求或定時巡檢時自動完成自癒修補。

#### 2. 連續退回安全隊列與格式去重 (Multi-Round Defense & Formatting)
- **`PUT /api/tasks/:id` 防禦**：若任務既有 `feedback` 尚未歸檔且本次又傳入新 `feedback`，系統於更新前自動先將舊意見歸檔至 `description`，杜絕歷史丟失。
- **排版與去重保護**：
  - 自動偵測並移除 Markdown 列表前綴，避免多輪追加後產生 `- - ` 符號堆疊。
  - 增加內容去重防禦：若相同意見已在描述中，直接清空欄位不重複堆疊時間戳。

#### 3. 開工引擎 Prompt 高資訊密度重構 (High-Density Prompt Architecture)
針對開工引擎的所有對外指示進行結構化緊湊重構，消除長篇鋪陳，改以符號化與高資訊密度格式傳達核心契約：
- **桌面 AI 哨兵待命指令**：
  由原先 400+ 字長篇精簡為 ~110 字，明確聚焦於 `in_progress` 與 `requestCommitGen` 雙情境契約，大幅降低對話視窗 Token 占用。
- **單一任務開工指令 (`copyPrompt`)**：
  轉為緊湊的元資料卡片（專案、目錄、驗證指令、資料庫、核心需求、最高優先 Feedback、3-Phase SOP）。
- **退回重修指令 (`rejectTaskWithFeedback`)**：
  精簡為 3 行標準結構化提示（任務識別、審查意見、結案與歸檔規範）。
- **CLI Agent 提示詞 (`server.js`)**：
  全面移除贅詞，提升本地 CLI 啟動執行之解析效率。

#### 4. 前端檢閱排空機制 (Modal Form Feedback Clean Slate)
- 在 `openTaskModal` 中，當任務處於 `review`、`done` 或 `archived` 狀態時，強制將 `formFeedback` 設為空字串，使評審人員擁有乾淨的輸入介面，徹底消除視覺殘留困擾。

---

### 6.3 實作變更盤點 (Diff Summary)

| 修改檔案 | 核心職責與變更點 |
|---|---|
| `src/server/server.js` | 1. 強化 `consumeTaskFeedback`（去重、Markdown 格式整修）。<br>2. `readTasks` & `writeTasks` 注入自癒掃描邏輯。<br>3. `PUT /api/tasks/:id` 實現多輪退回防禦與完工自癒。<br>4. CLI Agent `promptText` 緊湊化重構。<br>5. 匯出 `consumeTaskFeedback` 支援單元測試。 |
| `src/public/index.html` | 1. 重構 `updateAiPromptDisplay()`（Antigravity、Claude、Codex、Universal 四款高密度哨兵指令）。<br>2. `openTaskModal` 於 review 狀態主動排空 `formFeedback`。<br>3. `copyPrompt`、`triggerExecutionNow`、`rejectTaskWithFeedback` 全面精簡為高密度卡片格式。 |
| `scripts/test_server.sh` | 新增 `consumeTaskFeedback` 單元測試：包含多輪追加、列表符號修剪、時間戳記錄與去重防護驗證。 |
| `.github/worklog/agent-status.md` | 同步更新切片執行目標、驗收證據與完成狀態。 |

---

### 6.4 經驗總結與架構洞見 (Lessons & Insights)

1. **以系統層級自癒取代對 LLM 自律的假設 (System Self-Healing > LLM Discipline)**：
   在分散式人機協同架構中，絕不能將資料結構一致性與欄位生命週期完全寄託於 AI Agent 的記憶力或 Prompt 遵循度。後端資料庫層級的自動自癒與狀態機防禦，才是確保 SSOT 零污染的根本保障。
2. **高資訊密度（High Information Density）勝過冗長說理**：
   過長的 Prompt 不僅消耗 Context Window，更會分散模型的注意力。將長篇敘述提煉為「情境 ➔ 門禁條件 ➔ 產出規格 ➔ 閉環動作」的結構化清單，模型執行準確度與響應品質反而顯著提升。

---
*Retrospective Report updated at 2026-10-01 by Antigravity.*

---

## 7. 🎯 2026-10-02 當日技術迭代深度回顧 (TASK-072 ~ TASK-084)

> **核心主題**：防 Loop 效能防禦、人機互動「確認與修正門禁」、UI 自適應排版、與 Skill 規格收斂

### 7.1 當日任務全景盤點

| 任務編號 | 類型 | 核心內容與成果 | 關鍵指標 / 產出 |
|---|---|---|---|
| **TASK-072** | Fix | MSW Mock 設定依 query string `mock=true` 動態判斷，避免 dev/staging 畫面出錯 | 環境隔離強化 |
| **TASK-073 & TASK-075** | Skill | 檢視與重構 `.github/skills/`，去除冗贅、注入高資訊密度與 Harness 驗證流程 | 規格無冗餘、路徑有效性 |
| **TASK-074** | Spec / Plan | 分析 `MARTECH_RESERVE_API_SPEC.md` 提供完整建置方案與 mock 機制 | 前置分析閉環 |
| **TASK-076** | UI | 當日詳細預約量 5 欄位滿版平均佈局與微調 | CSS Flex/Grid 滿版自適應 |
| **TASK-077** | Logic / Fix | 宅配到府表單必填死結排查與修正，收件人驗證相容性修復 | 12/12 單元測試通過 |
| **TASK-078** | Feature | 「需確認後再執行」機制：待確認解鎖 executionPlan 編輯、隱藏舊切片，確認後自動萃取切片至 build-plan | 門禁控制 + 切片動態同步 |
| **TASK-079 & TASK-080** | Performance | 解決 AI 代理人大檔檢索 Loop 問題：限制切片掃描大小、禁止全量重複 dump、精簡 Skill 體系 | Token 節省 70%+、零迴圈開工 |
| **TASK-081** | Skill | 引入並適配符合專案架構之外部優質 Skill 規範 | 技能體系標準化 |
| **TASK-082** | Optimization | 檢閱專案架構並提供系統性優化方案 | 系統架構持續演進 |
| **TASK-083** | UI / Polish | 非新增狀態之 Textarea（需求描述、計劃、回饋）依內容動態調整高度 (`autoResizeTextarea`) | 徹底消除大片無效空白 |
| **TASK-084** | Retro | 今日全量修改歷程系統性回顧、評價與行動建議 | 本次技術覆盤交付 |

---

### 7.2 深度評價：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（做得好 / 關鍵突破）
1. **人機協同「雙向確認門禁」建立 (TASK-078)**：
   - 解決了過去 Agent 面對模糊任務時容易「擅自發散實作」的痛點。
   - 待確認階段下開放使用者直接修改 `formExecutionPlan`，確認開工後後端自動萃取為 Slices 藍圖與進度條連動，建立了「人審計劃、機走實作」的透明閉環。
2. **終結大檔檢索 Loop 與 Token 浪費 (TASK-079 / TASK-080)**：
   - 過去在掃描大檔或多檔案時，Agent 容易陷入重複 view_file / grep 的無限迴圈。透過限制單次檢索大小、分塊讀取與精準定位，大幅壓縮 Token 開銷並消除了反覆迴圈。
3. **UI 緊湊性與自適應體驗顯著提升 (TASK-083)**：
   - 徹底告別固定 `rows="12"` 的鬆散排版，所有非新增任務的文字區塊隨內容動態計算 `scrollHeight`，大幅提升資訊可讀性與雙欄對齊舒適度。

#### ⚠️ Problem（遇到的障礙與偏差）
1. **Loop 警告警訊**：
   - 在任務執行中，曾出現「loop 了 請避免」的使用者反饋。根因在於：對大檔語法修復時，曾試圖一次性檢索過長代碼區間，且在工具調用未即時收斂時造成重複確認。
2. **`executionLog` 語意理解偏差**：
   - 使用者反映「原本的 log 應該是列出執行計劃與執行結果，為什麼變成 harness log？」
   - **根因分析**：先前 Agent 在執行驗證後，直接將 `npm run harness:check` 與 `npm test` 的原生終端輸出填入 `executionLog`，忽略了使用者與專案規範所需的「結構化 3-Phase 執行計劃與實作步驟總結」。
3. **狀態與權限邊界遺漏**：
   - 初期在實作待確認機制時，前端一視同仁鎖定所有 `in_progress` 欄位為 readonly，導致待確認狀態下使用者「看得到執行計劃卻無法修改」，反饋後才特例放行。

---

### 7.3 行動建議與後續改善規劃 (Action Items)

1. **落實 ExecutionLog 結構模板化（防止再次退回為純終端輸出）**：
   - 固化 `executionLog` 模板：必須包含 `Phase 1 (Pre-Flight & Feedback)`、`Phase 2 (Implementation & Slices)`、`Phase 3 (Verification & Results)` 三段式，嚴禁僅以原始終端字串充數。
2. **大檔修改「先測語法、再局部抽換」守則**：
   - 對於超過 1,000 行之檔案（如 `server.js` 與 `index.html`），嚴格禁止大區塊覆寫，一律使用單一小區塊 `replace_file_content`，並於第一時間執行語法檢查 (`node -c` 或 `npm test`)，防範大檔語法括號不對稱。
3. **建立待確認任務的生命週期自動遷移規則**：
   - 當使用者點選「確認並執行」時，除了清除 `requiresConfirmation`，前端與後端應同步觸發 `liveStatus` 與 slice 藍圖寫入，避免因背景讀取延遲導致畫面短暫不一致。
4. **擴充前端自動化 E2E / 視覺回歸檢驗**：
   - 目前單元測試集中於後端 API 與隔離驗證，建議為前端互動（如 textarea autoResize、彈窗雙欄展開、確認按鈕狀態）補足輕量無頭瀏覽器測試，減少人工肉眼回饋輪數。

---
*Retrospective Report updated at 2026-10-02 by Antigravity.*

---

## 8. 🎯 2026-10-13 任務執行報告、Git Diff 檢視器與人機協同品質門禁深化覆盤 (TASK-093 ~ TASK-112)

> **核心主題**：任務執行報告結構化升級（問題根因、異動要點、驗證證據與原生 Log 折疊）、專業級 Git Diff 雙行號檢視器、工作區變更徹底放棄 (Git Discard)、與人機雙向確認門禁 (Confirmation Gate) 深化

---

### 8.1 階段任務全景盤點 (Task Landscape)

| 任務編號 | 類型 | 核心內容與成果 | 關鍵指標 / 產出 |
|---|---|---|---|
| **TASK-093 & TASK-094** | Security / Gate | 實作任務放棄與刪除機制，整合 `executionPlan` 同步檢驗門禁與完整度檢查 | Double-Check 彈窗、防止遺漏 Plan |
| **TASK-097 & TASK-098** | UI / Polish | 任務內容 Markdown 預覽機制的評估、調優與邊界控制 | Markdown 渲染與純文字輸入平衡 |
| **TASK-101 & TASK-102** | Spec / Gate | Skill 現代化與精簡重構；Grill-Me 專案卡牌待確認徽章與彈窗提示聯動 | 卡牌品質指標透明化 |
| **TASK-104 & TASK-105** | Fix / Engine | 修復點選「放棄任務」無動作缺陷；重構後端 Git Discard 引擎，徹底清除 untracked 與 intent-to-add 變更 | `git reset --hard HEAD && git clean -fd` 零殘留 |
| **TASK-106 ~ TASK-108** | Multi-Project | 跨專案 5G SA MSW Mock 調整、API 契約更新、與高保真 Function Flow 規格文件交付 | MSW 契約對齊、100% 綠燈 |
| **TASK-109** | Feature / Fix | 跨專案網址 query string (`c`, `af_adset`, `af_ad`) 動態帶入 OneLink 下載連結 | 白名單過濾、TDD 驗證通過 |
| **TASK-110** | Feature / UX | 升級「任務執行報告」（根因/異動/驗證指標/原生 Log 折疊）與專業級 Git Diff 檢視器（變更總覽/雙行號/單檔折疊/全螢幕檢閱） | Code Review 體驗質的飛躍 |
| **TASK-111** | Refactor / Route | 繳費方式舊路由更新與自動導向新官方網址，清理 600+ 行過時代碼與 API 呼叫 | 乾淨轉址、單元測試 100% |
| **TASK-112** | Retro | 系統性架構覆盤、評價（Keep / Problem）與長期演進規劃 (Action Items) | 本次技術回顧報告交付 |

---

### 8.2 深度技術評價：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（做得好 / 關鍵突破）

1. **從「冷冰冰的終端傾倒」躍升為「專業任務執行報告」(TASK-110)**：
   - 過去 Agent 交付時，`executionLog` 充斥著長達數千行的 raw terminal dump（如 jest/harness 輸出），審查者難以第一時間掌握「這個 Bug 到底是什麼原因？」、「動了哪些核心檔案？」、「是怎麼驗證通過的？」。
   - 本次改版將報告升級為四大模組：
     - **問題根因分析 (Root Cause)**：清晰點出問題觸發機理與邏輯缺陷。
     - **關鍵異動項目 (Key Changes)**：條列前後端關鍵邏輯修正與架構更動。
     - **合規驗證指標 (Verification & Metrics)**：條列執行之測試命令、退出碼、覆蓋率與關鍵證據。
     - **原生終端日誌 (Native Terminal Dump)**：預設折疊收納，既保留除錯細節又不干擾高階閱讀。
2. **專業級 Git Diff 檢閱體驗 (TASK-110)**：
   - **變更總覽儀表條 (Diff Summary Bar)**：即時統計變更總檔案數、新增行數 (`+`)、刪除行數 (`-`)。
   - **Git 狀態徽章**：檔案清單標記 `[M]`（修改）、`[A]`（新增）、`[D]`（刪除），直覺區分檔案操作性質。
   - **雙行號 (Dual Line-Number) 排版**：Old Line 與 New Line 獨立行號欄，大幅提升代碼比對精確度。
   - **單檔獨立折疊與全螢幕模式 (Focus Review Mode)**：支援單一檔案折疊/展開，並支援全螢幕一鍵放大，打造沉浸式 Code Review 環境。
3. **工作區 Git Discard 引擎徹底清理防線 (TASK-105)**：
   - 過去放棄任務時，僅執行 `git checkout .`，導致新增檔案 (untracked) 或已被 `git add -N` 標記的檔案殘留在工作區，引發跨任務污染。
   - 改版升級為 `git reset --hard HEAD && git clean -fd`，並在彈窗中加入雙重防呆檢核與未提交變更清單預覽，徹底杜絕工作區髒污。
4. **人機雙向「確認門禁 (Confirmation Gate)」無縫運轉**：
   - 實現「勾選需確認 ➔ Agent 擬定執行計劃回寫 `executionPlan` 保持 `in_progress` ➔ 哨兵自動待命 ➔ 使用者於面板審閱並點擊確認 ➔ 哨兵自動喚醒進入實作」的零摩擦閉環。

---

### 8.3 ⚠️ Problem（遇到的障礙、邊界盲點與根因分析）

1. **多對話視窗併行時的任務認領衝突**：
   - **現象**：當使用者在另一個視窗手動開工或由不同 Agent 處理任務時，背景待命的 `watch-task-gate.js` 偵測到 `in_progress` 狀態會同步喚醒，造成雙重開工的潛在衝突。
   - **根因分析**：哨兵過濾邏輯主要依賴 `--agent` 旗標與 `status === 'in_progress'`，未記錄當前認領之 `conversationId` 或進程鎖 (Process Lock)。
2. **Query String 注入邊界考慮不足引發二次反饋**：
   - **現象**：在 TASK-109 實作時，初期將當前頁面的「所有」URL 參數全部傳入 OneLink，導致非追蹤參數（如 `apiMode=mock`、`confirmed=1`）也被寫入，使用者不得不提出反饋限制「只需帶入 `c`, `af_adset`, `af_ad`」。
   - **根因分析**：前置需求分析時未主動向使用者確認參數白名單範圍，預設採取了貪婪合併策略。
3. **終端長連線超時被外層 Runtime 中斷**：
   - **現象**：背景待命進程在無任務時靜默守候，超過 75 分鐘後被系統外層以 Exit Code 0 終止。
   - **根因分析**：AI Agent 執行環境的 background task 存在最大生存週期限制，需在喚醒後動態檢測是否有真實變更並自動重啟。

---

### 8.4 💡 行動建議與後續演進策略 (Action Items)

1. **引入任務對話鎖定 (Conversation Affinity / Task Lock)**：
   - 於 `tasks.json` 強化 `conversationId` 欄位生命週期：當某對話視窗開始處理任務時，記錄該 `conversationId`；哨兵若指定特定 Agent 或對話，僅攔截所屬或通用任務，避免多視窗競爭。
2. **落實參數白名單防禦模式 (Strict Whitelisting by Default)**：
   - 在任何牽涉跨系統或第三方跳轉（如 AppsFlyer OneLink、支付閘道、外部 SSO）的參數傳遞實作中，預設採用「白名單過濾模式」，明確列出目標允許參數，杜絕非預期參數洩漏或污染。
3. **Diff 檢視器持續演進：Side-by-Side (並排檢視) 支援**：
   - 現階段已完成 Unified 雙行號檢閱；未來可在寬螢幕桌面端（> 1440px）加入「並排模式 (Split Diff)」切換按鈕，提供比照 GitHub PR 的極致體驗。
4. **執行報告自動生成輔助工具 (CLI Auto-Report Generator)**：
   - 強化 CLI Agent 與本地腳本，在執行完測試後自動從 git diff 萃取變更摘要與測試輸出，自動填入「任務執行報告」模板，大幅減輕 Agent 手工排版負擔。

---
*Retrospective Report updated at 2026-10-13 by Antigravity.*

---

## 9. 🚀 2026-10-21 系統架構模組化、二元審查門禁 (Slice Judge Gate)、單雙向門風險評級與人機協同防護技術回顧 (TASK-113 ~ TASK-129)

> **核心主題**：Task Dashboard 後端服務模組化大解耦 (`gitService.js`, `cliRunner.js`)、二元驗收審查門禁 (`validateExecutionLog`)、單向/雙向門 (One-Way/Two-Way Door) 風險智能裁決、Append-Only 事件日誌 (`task-events.jsonl`)、哨兵防搶單對話鎖定 (Conversation Affinity Lock)、人體工學體驗升級與跨專案防禦性架構

---

### 9.1 階段任務全景盤點 (Task Landscape: TASK-113 ~ TASK-129)

| 任務編號 | 專案名稱 | 類型 | 核心內容與成果 | 關鍵指標 / 產出 |
|---|---|---|---|---|
| **TASK-113** | `plan-to-build` | Workflow / Plan | 規劃 Loop Engineering 自動化循環工作流，評估 Skill + Harness 產出與即時觀察可視化架構 | 工作流藍圖、執行管道評估 |
| **TASK-114** | `tool-static-web` | i18n / UX | 依情境細分手機驗證 Error Dialog（驗證碼過期、驗證失敗、註冊失敗），重整 i18n 參數並確保既有語系優先復用 | i18n 參數對齊、0 破壞性變更 |
| **TASK-115** | `tool-static-web` | Routing / Fix | 999 blocked.html 導頁位置調整：環境感知判斷僅 Prod 環境導向 blocked.html，非 Prod 導向首頁，徹底解決測試環境 404 | 環境感知 URL 路由、單元測試 PASS |
| **TASK-116** | `service-mobilecircle-inline-page` | Fix / Cache | 修復短網址解析取得過期快取問題，實作短網址時間分桶編碼防快取與備援解析機制 | TDD 覆蓋、時間分桶防快取 |
| **TASK-117** | `task-dashboard` | UI / Polish | 任務彈窗所屬專案欄位優化：專案名稱與 ID 相同時僅顯示一次，不同時保留完整呈現，維持搜尋與選取行為 | 消除重複資訊、單元測試補齊 |
| **TASK-118** | `fetnet-eservice-f2e` | Spec / API | 依 5G SA init-check API 規格文件對齊欄位與呼叫參數，確保跨服務資料契約精確一致 | 規格對齊、合規檢驗通過 |
| **TASK-119** | `task-dashboard` | UI / UX | 看板頂部新增階段篩選膠囊 (Stage Filter Pills: ALL / todo / in_progress / review / done) 與即時數量徽章，支援快速聚焦 | 視覺層級優化、即時卡牌計數 |
| **TASK-120** | `task-dashboard` | UI / Design | 流程指引改為各步驟獨立底色膠囊 (Slate/Sky/Amber/Emerald) 與邊框，以水平連接線取代文字箭頭，表單輸入框補回邊框與焦點輪廓 | 現代化 UI 設計、視覺動線流暢 |
| **TASK-121** | `fetnet-eservice-f2e` | Spec / Audit | 根據最新架構文件重新檢視與核對 5G SA API 契約與呼叫邊界，補充防衛性處理與文件註解 | API 契約複審通過 |
| **TASK-122** | `tool-static-web` | UX / Dialog | validateOTP 驗證碼錯誤 Dialog 調整與例外防護 | 異常情境彈窗一致性 |
| **TASK-123** | `tool-static-portal` | UI / Content | 場次設定頁文案與介面說明微調，提升後台管理者操作引導清晰度 | 文案對齊、無回歸缺陷 |
| **TASK-124** | `service-fami-controller` | UI / Feature | 調整頁面展示內容與狀態呈現，優化資料渲染層級 | 狀態展示收斂 |
| **TASK-125** | `tool-static-web` | Routing / Bug | blocked.html 下按瀏覽器 Back 返回 Step1 時 API 仍回 999 導致 UI 空白之問題，修復為主動攔截並再次導回 blocked.html | SPA 歷史導航防衛、避免卡死 |
| **TASK-126** | `task-dashboard` | Native / State | 修復 macOS 原生 WKWebView nonPersistentDataStore 導致啟動時未套用字級設定問題，建立後端 settings.json 持久化雙向同步鏈路 | 原生與 Web 雙向持久化、JSDOM 測試 PASS |
| **TASK-127** | `tool-static-web` | State / Guard | 移除 `register.js` store 殘留之測試假資料，於 `RegisterSteps.vue` 建立前置資料防衛，無資料自動導回首頁，恪遵最小異動原則 | 狀態乾淨初始化、單一組件防衛 |
| **TASK-128** | `fetnet-eservice-f2e` | Logic / Fix | 修正 5GSA `initFiveGSA` 取得之 `isSUCI` 布林判斷顛倒，`isSUCI === true` 直接 pass 不需換卡，`false` 導向換卡流程 | 業務邏輯導正、回歸測試 PASS |
| **TASK-129** | `task-dashboard` | Retro / Arch | 系統架構重構（服務模組化抽離、二元審查門禁、單雙向門判定、事件日誌與哨兵防搶單）之全景技術覆盤 | 本次深度覆盤報告交付 |

---

### 9.2 深度技術評價：Keep（做得好 / 關鍵突破）

1. **後端服務模組化大解耦 (Architecture Modularization)**：
   - 過去 `server.js` 承載了超過 1,400 行的程式碼，包含 REST API 路由、Git 原生指令操作、CLI 外部行程管控、Markdown 工作日誌解析等，維護風險與認知負載極高。
   - **`services/gitService.js`**：獨立收斂 `collectGitDiff`、`discardGitChanges`、Commit Skill 探索與 AI Prompt 智慧生成，統一處理全量 Diff 與未追蹤檔案採集。
   - **`services/cliRunner.js`**：獨立封裝 CLI 行程生命週期管理，包含 `killProcessTree` 遞迴銷毀、每日執行限額 (`dailyCliRunCap: 30`) 與超時保護機制 (`cliTimeoutMinutes: 20`)，杜絕殭屍行程佔用系統資源。

2. **二元驗收審查門禁 (Backend Slice Judge Gate) 與客觀證據校驗**：
   - 在 `feedbackManager.js` 實作 `validateExecutionLog()`，在任務欲推進至 `review` 時進行嚴格守門：
     - **長度門檻**：日誌長度不得小於 30 字元。
     - **敷衍詞彙過濾**：自動攔截「已完成」、「測試通過」、「fixed」、「tests passed」等單行無營養字眼。
     - **客觀驗證證據校驗**：必須包含測試指令、Exit Code、PASS 驗證或 3-Phase 驗證記錄，從架構層面確保每次交付具備不可抵賴性。

3. **單向門 (One-Way Door) vs 雙向門 (Two-Way Door) 風險智慧裁決**：
   - 實作 `calculateRiskDoor()`，從程式碼異動中主動辨識風險等級：
     - **One-Way Door (高風險不可逆)**：觸發條件包含檔案刪除 (`deleted file`)、核心設定/架構檔案修改 (`server.js`, `main.m`, `schema`, `package.json`, `.env`)、或變更行數超過 300 行。
     - **Two-Way Door (低風險可逆)**：局部元件修改與小型文案調優。
   - 前端 (`executionReport.js`) 與後端同步聯動，在執行報告與審核面板醒目標示風險等級，大幅提升審核者之風險感知。

4. **Append-Only 事件流日誌與哨兵防搶單鎖定 (Task Events & Sentinel Lock)**：
   - **結構化審計流 (`task-events.jsonl`)**：後端與哨兵在任務認領、狀態流轉、門禁判定時，均以 Append-Only 方式寫入事件流，奠定未來時序回放與審查追蹤基礎。
   - **對話鎖定 (Conversation Affinity Lock)**：`watch-task-gate.js` 引入 `claimerId`、`claimedBy` 與 `claimedAt`（15 分鐘 TTL）。當任務已被某特定 Agent 或對話視窗認領時，其他背景哨兵自動略過，徹底解決多視窗併行時的搶單喚醒衝突。
   - **開工動態技能推薦與負向邊界**：哨兵喚醒時，自動比對 `projects.json` 中的 Skills，動態推薦最適合的輔助技能，並明確輸出負向守門邊界（Never Do），防止 Agent 盲讀或全量覆寫。

5. **看板人體工學體驗升級與無障礙 (A11y) 現代化落地**：
   - **階段篩選膠囊 (Stage Filter Pills - TASK-119)**：頂部提供 `ALL`、`todo`、`in_progress`、`review`、`done` 膠囊按鈕與動態計數，支援一鍵過濾干擾。
   - **流程指引獨立底色與水平連線 (TASK-120)**：各步驟採用專屬語意底色 (Slate, Sky, Amber, Emerald) 與邊框，改以細線流暢連結，視覺動線大幅清晰化。
   - **內縮輪廓防裁切 (`outline-offset: -2px`) (0ba14cc)**：解決捲動容器焦點輪廓左側與頂部邊緣裁切問題。
   - **被退回任務審核可見度延續 (`shouldShowReviewWorkspace`) (0ba14cc)**：被退回 `todo` 依然保留檢視歷史報告與 Diff 分頁之能力。
   - **完整 WAI-ARIA 與 Reduced-Motion 支援**：支援螢幕閱讀器與鍵盤導航，並在系統開啟減敏偏好時自動停用動態效果。

6. **原生桌面客戶端與 Web 前端持久化無縫同步架構 (TASK-126)**：
   - 在 macOS 原生外殼 (`main.m`) 使用 `nonPersistentDataStore` 的條件下，建立「前端請求後端 `/api/settings` ➔ 即時計算 effective settings ➔ 同步寫回 localStorage ➔ 即時套用至 DOM ➔ 切換時透過 POST 雙向寫入 `settings.json`」的強健保底鏈路。

---

### 9.3 ⚠️ Problem（遇到的障礙、邊界盲點與根因分析）

1. **布林命名直覺盲點引發邏輯全面顛倒 (TASK-128)**：
   - **現象**：`initFiveGSA` 取得之 `isSUCI` 為 `true` 時，前端誤判定為「需要進行換卡 (`replace-sim`)」，導致具備新卡能力之使用者被錯誤導向換卡申請。
   - **根因分析**：命名未指明主被動語意（已具備 vs 需升級）；且初始單元測試僅涵蓋單向路徑，缺乏反向雙向對等測試覆蓋。

2. **跨環境靜態資源部署不對稱 (Environment Drift - TASK-115)**：
   - **現象**：修改 999 阻擋頁面跳轉時，動態組合 `${origin}/blocked.html`，導致測試環境一律跳轉 404 Not Found。
   - **根因分析**：架構設計未考量靜態伺服器上特定檔案僅上架正式機之環境差異，未預先採用環境感知判斷與優雅降級機制。

3. **原生 WebKit 沙盒與 Web LocalStorage 生命週期認知偏差 (TASK-126)**：
   - **現象**：字級設定在瀏覽器重整正常，但在原生 macOS App 每次開啟時皆回退至預設小字級。
   - **根因分析**：未意識到原生 App 基於安全與隔離採用了 `nonPersistentDataStore`，導致 Web 端的 Storage 於重啟時歸零，未及早將後端 `settings.json` 作為唯一持久化真理來源。

4. **SPA 歷史回溯 (Browser Back) 觸發第二類邊界缺陷 (TASK-125)**：
   - **現象**：使用者遇到 999 被導向阻擋頁後，點擊瀏覽器回上一頁回到步驟一，頁面出現無販售票種且回到首頁呈現敬請期待。
   - **根因分析**：思考僅涵蓋「前進流」，忽略了使用者利用瀏覽器原生按鈕進行「回溯流」時組件重新掛載引發的非同步競態。

---

### 9.4 💡 行動建議與後續演進策略 (Action Items)

1. **布林欄位與業務邏輯強制雙向測試 (Bi-directional Boolean Test Mandate)**：
   - 凡涉及身分資格、開關判定的布林邏輯，單元測試必須強制同時覆蓋 `true` 與 `false` 兩組獨立斷言，並於代碼中清楚註解業務含義。
2. **多環境靜態資源與跳轉健全性規範 (Environment-Resilient Navigation)**：
   - 涉及跨系統跳轉統一封裝環境解析 Helper，測試環境預設優雅降級（Fallback），杜絕 404 斷頭。
3. **原生與 Web 設定 Single Source of Truth 鞏固**：
   - 使用者偏好（字級、主題、自動開工、視窗記憶）一律以 Server 端 `settings.json` 為真實來源，前端僅作 view cache 與 reactive render。
4. **推進自動切片與自主循環 (Loop Engineering Roadmap - TASK-113 接續)**：
   - 依據 TASK-113 藍圖，推進 Task Dashboard 看板對多輪自動切片（Loop Slices）與即時產物驗收的支援，使 Antigravity 等自主 Agent 能在更透明的視覺化監控下完成長程複雜任務。
5. **深化二元門禁與自動化報告組裝 (Auto-Report Engine)**：
   - 將 `autoAssembleExecutionReport` 深度整合至 CLI 工具鏈，自動採集測試終端日誌、Diff 統計與風險等級，進一步降低手動填寫成本。

---

## 10. ⚡️ 2026-10-21 確認並執行 (Confirmation Gate) 徹底解鎖、進程活體死鎖偵測與哨兵即時喚醒閉環技術回顧 (TASK-130 ~ TASK-134)

### 10.1 任務清單與交付總覽

| 任務編號 | 所屬專案 | 類型 | 核心交付目標與實作內容 | 交付狀態 |
| :--- | :--- | :--- | :--- | :--- |
| **TASK-130** | `fetnet-eservice-f2e` | Feature / Sec | 5GSA 各頁面 (`index.js`、`record_venue.js`、`apply/device_check.js`、`apply/venue-selection.js`) 掛載初期全面導入 `checkPageAuthorization` 權限檢驗；驗證通過後提取 `transId` 同步至資料查詢、草稿與導頁憑據；補齊全模組 8 組單元測試 | Review 通過與完成交付 |
| **TASK-131** | `task-dashboard` | Test / Core | 驗證任務在具備執行計畫且處於待確認狀態下，使用者點擊「確認並執行」後能徹底釋放 Planning 認領鎖定、觸發 SSE 廣播並讓背景哨兵即時接手開工 | 完整端到端測試驗證通過 |
| **TASK-132 / 133** | `task-dashboard` | Fix / Harness | 補齊自動化測試套件 `test_confirm_and_wakeup_flow.js`，修復測試行程環境變數隔離與 IPv4 本地回環綁定相容性，整合至 `test_server.sh` 核心門禁 | 回歸測試全數 PASS |
| **TASK-134** | `task-dashboard` | Retro / Arch | 深入檢討雙向確認門禁解鎖機制、PID 活體死鎖判定、SSE 串流即時通知與網路雙棧 (IPv4/IPv6) 邊界相容性之全景技術覆盤 | 本次深度覆盤報告交付 |

---

### 10.2 深度技術評價：Keep（做得好 / 關鍵突破）

1. **Confirmation Gate 徹底解鎖與兩階段認領權責切分**：
   - **痛點根因**：過去 Agent 在 Phase 1 完成執行計劃擬定後，`tasks.json` 會留下該 Agent 的認領標記 (`claimedBy: agent-xxx`, `claimedAt: timestamp`)。當使用者審閱並點擊「確認並執行」進入實作階段時，背景待命的哨兵會因偵測到 `claimedBy` 非自身且在 15 分鐘 TTL 內，誤判為「仍被其他 Agent 活躍佔用」而拒絕喚醒，造成系統假死等候。
   - **徹底解鎖設計**：在後端 `PUT /api/tasks/:id` 攔截 `confirmExecution: true` 或切回 `todo` 時，強制將 `claimedBy` 與 `claimedAt` 清空為 `null`。這在架構上實現了清晰的權責切分：**「Planning 階段的規劃鎖定」在使用者授權後被徹底銷毀，實作階段重新開放各背景哨兵搶單認領**，完全解除了假死死鎖。

2. **Sentinel `isPidAlive` 活體進程偵測防死鎖機制**：
   - **痛點根因**：原先的防搶單機制採用固定的 15 分鐘過期時間 (`CLAIM_TTL_MS = 15 * 60 * 1000`)。若先前認領任務的 Agent 或背景行程異常終止（Crash 或進程結束），其他待命哨兵依然會因未滿 15 分鐘而陷入漫長等待。
   - **活體偵測落地**：在 `watch-task-gate.js` 引入 `isPidAlive(pid)`，透過 Node.js 原生 `process.kill(Number(pid), 0)` 進行零副作用的進程活體探測。若鎖定擁有者的 PID 已消亡，哨兵立即判定鎖定無效並瞬間接手搶單喚醒，**將異常崩潰後的恢復延遲從 15 分鐘直接降為 0 毫秒**。

3. **Server-Sent Events (SSE) 即時廣播與零輪詢架構開端**：
   - 在後端 `/api/events` 實作原生 SSE 串流 (`text/event-stream`)，並於任務新增、狀態更迭、執行完成與報錯時統一呼叫 `broadcastSse(event, data)`。
   - 為後續前端看板與外部監控代理人從高延遲/高 I/O 的定時輪詢（Polling）轉向事件驅動（Event-driven Push）奠定了高效通訊基石。

4. **端到端流程自動化回歸防線 (`test_confirm_and_wakeup_flow.js`)**：
   - 建立涵蓋「建立待確認任務 ➔ 模擬 dead PID 鎖定 ➔ 待確認門禁靜默 ➔ 前端確認並執行 ➔ 鎖定徹底釋放 ➔ 哨兵 WAKEUP_IMMEDIATE 即時開工 ➔ 新哨兵接手認領」的 6 階段完整自動化驗證鏈路。
   - 整合至 `scripts/test_server.sh` 核心測試流水線，確保未來任何對狀態機或門禁的重構皆受到嚴格防護。

---

### 10.3 ⚠️ Problem（遇到的障礙、邊界盲點與根因分析）

1. **macOS Node.js 18+ 雙棧解析陷阱 (IPv6 ::1 vs IPv4 0.0.0.0)**：
   - **現象**：在自動化測試腳本中，向 `http://localhost:PORT` 發起 HTTP 請求時突發 `AggregateError [ECONNREFUSED] ::1:3039` 報錯中斷。
   - **根因分析**：後端伺服器綁定於 IPv4 通配位址 `0.0.0.0`，而在 macOS 且使用較新版 Node.js (v18+) 時，DNS 解析器預設將 `localhost` 優先解析為 IPv6 回環位址 `::1`。當核心僅監聽 IPv4 時，嘗試連線 `::1` 立即遭到 OS 核心拒絕。
   - **防守策**：在所有內部回歸腳本、測試 Harness 與微服務間通訊中，**強制使用明確的 IPv4 回環位址 `127.0.0.1` 取代 `localhost`**，徹底消除雙棧解析順序差異帶來的環境脆弱性。

2. **跨進程測試環境變數隔離斷鏈 (Environment Drift in Test Subprocess)**：
   - **現象**：測試腳本中呼叫 `watch-task-gate.js` 子進程時，哨兵意外讀取並認領了使用者實際本機工作區的任務，而非測試暫存區 (`$TEST_DATA_DIR`) 中的測試任務。
   - **根因分析**：`test_server.sh` 在執行子測試腳本時，未將 `TASK_DASHBOARD_DATA_DIR` 明確傳遞給子腳本；且 `watch-task-gate.js` 的目錄解析函數優先度中，未將環境變數置於 `settings.json` 之前。
   - **防守策**：在 `watch-task-gate.js` 的 `resolveDataDir()` 最前線強制插入 `if (process.env.TASK_DASHBOARD_DATA_DIR) return ...` 作為第一優先權，並在 Shell 測試鏈路上嚴格傳遞環境變數。

3. **前端元件重新掛載觸發冗餘查詢 (Dependency Array Over-triggering)**：
   - **現象**：在 `fetnet-eservice-f2e` 的 5GSA 頁面實作 `checkPageAuthorization` 時，初版將 `useEffect` 依賴設為 `[props, location]`。當取消流程執行 `history.push('/cancel/complete')` 造成 URL 變更時，觸發了非預期的第二輪授權與查詢。
   - **根因分析**：未將「影響授權狀態的必要鍵值（`transIdFromSearch`）」與「一般導航引發的 location 物件變更」進行細粒度解耦。
   - **防守策**：以純量字串 `transIdFromSearch` 作為唯一觸發依賴，並在狀態中持久化 `effectiveTransId`，確保導向子路徑時不會觸發重複的 API 呼叫。

---

### 10.4 💡 行動建議與後續演進策略 (Action Items)

1. **全面推動前端 Zero-Polling 演進**：
   - 目前看板頁面仍依賴每 3 秒一次的 `fetch('/api/tasks')` 輪詢。應運用已上線的 `/api/events` SSE 端點，改由伺服器在 `task-update`、`task-complete` 時主動通知前端局部重繪，進一步降低桌面端 CPU 佔用與電池消耗。
2. **通訊協定 IPv4 綁定標準化**：
   - 專案內部所有測試工具、Harness 探針與外部腳本全面統一使用 `127.0.0.1`，避免在跨平台（macOS、Linux CI、Docker）環境下因 IPv6/IPv4 優先權差異產生詭異連線失敗。
3. **哨兵通知管道深化（FSEvents + SSE 雙保險）**：
   - 目前 `watch-task-gate.js` 主要依賴 `fs.watch` 檔案系統事件。後續可評估讓哨兵直接掛載 `/api/events` 作為內部推播，形成「檔案變更事件 + SSE 記憶體即時廣播」雙通道守候，達到更極致的 0 毫秒即時喚醒。

---

## 11. 🎨 2026-10-22 待確認執行計劃 HTML 視覺化排版、審閱意見輸入解鎖與跨專案 5GSA 錯誤導頁重構技術回顧 (TASK-135 ~ TASK-138)

### 11.1 任務清單與交付總覽

| 任務編號 | 所屬專案 | 類型 | 核心交付目標與實作內容 | 交付狀態 |
| :--- | :--- | :--- | :--- | :--- |
| **TASK-135** | `fetnet-eservice-f2e` | Inspect / Fix | 檢查 5GSA API Root 與網關端點映射，校準 MSW Mock API 路由與真實服務層請求連通性 | 審核通過並歸檔 |
| **TASK-136** | `fetnet-eservice-f2e` | Feature / Sec | 5GSA 互動與個資安全重構：全面移除各頁面（首頁、資格檢查、場館選擇、預約確認與預約記錄）直接暴露技術細節之紅字 (`five-gsa-error`)，改以封裝通用 `ToResultErrorPage` 工具導向標準 `/resultController/ResultPage`；首頁與方案確認頁登入門號改由驗證資訊帶入並以 `maskPhoneNo` 加密遮罩格式呈現；全模組 8 組測試套件 54 項單元測試全數 PASS，Harness GATE:PASS | 審核通過並歸檔 |
| **TASK-137** | `task-dashboard` | UX / Feature | 待確認執行計劃 HTML 格式視覺化排版與意見回饋通道解鎖：參考待驗收狀態之任務執行過程，實作結構化 HTML 計劃容器 (`#formPlanVisual`) 與即時切換按鈕 (`btnPlanTabVisual` vs `btnPlanTabRaw`)；解除待確認狀態下 `#reviewFeedbackBox` 的隱藏與唯讀鎖定，讓使用者在授權前能直接輸入補充意見並自動附帶至 `task.feedback` 與 `confirmLog`；補齊專屬測試 `test_plan_html_ux.js` | 審核通過並推入 Review |
| **TASK-138** | `task-dashboard` | Retro / Arch | 系統性盤點與提煉 TASK-135 ~ TASK-138 跨專案之安全導頁、隱私遮罩、人機協同審核介面演進與雙向通訊架構決策之全景覆盤報告 | 本次深度覆盤報告交付 |

---

### 11.2 架構演進流程圖 (Confirmation Gate & Pre-Execution Feedback Loop)

```mermaid
flowchart TD
    A["Agent 啟動 Phase 1"] --> B["擬定 Markdown 格式 executionPlan"]
    B --> C["回寫 tasks.json (requiresConfirmation: true)"]
    C --> D["進入『待確認 (Pending Confirmation)』狀態"]
    D --> E["使用者開啟任務彈窗 (openModalForEdit)"]
    E --> F["renderExecutionPlan 自動解析為結構化 HTML (分級標題/Badge/清單/Code)"]
    E --> G["解鎖下方 reviewFeedbackBox (開放輸入審閱意見/補充邊界)"]
    F & G --> H{"使用者審閱決策"}
    H -- "需調整/切換文字" --> I["切換 switchPlanViewTab('raw') 自由修改 Textarea"]
    H -- "補充指示並授權執行" --> J["輸入意見 + 點擊『確認並執行』"]
    J --> K["confirmAndExecuteTask 收集 formFeedback"]
    K --> L["PUT /api/tasks/:id (附帶 feedback + confirmLog + 釋放認領鎖定)"]
    L --> M["哨兵 watch-task-gate 即時 Wakeup 喚醒 Agent 開工 (Phase 2)"]
    M --> N["Agent 讀取 task.feedback 優先落實使用者指示並開始實作"]
```

---

### 11.3 深度技術評價：Keep（做得好 / 關鍵突破）

1. **待確認執行計劃 HTML 結構化排版與雙向檢視分頁 (Structured HTML Plan & Dual-View Tabs)**：
   - **痛點根因**：過去待確認階段僅提供一個純文字 `<textarea id="formExecutionPlan">`，Markdown 的分級標題、實作切片、條列項目與程式碼標記全混雜在一起，資訊層級扁平且視覺擁擠，審閱者難以快速抓住核心變更點。
   - **結構化排版突破**：借鏡待驗收狀態下「任務執行與驗證報告 (Task Execution Report)」的優雅設計，在 `executionReport.js` 擴充 `renderExecutionPlan` 模組：
     - 自動解析 Markdown 標題，匹配 `需求與目標`、`受影響檔案`、`實作切片`、`品質驗證` 與 `邊界決策` 五大主題，動態賦予琥珀、紫、天藍、翡翠與珊瑚等高辨識度狀態 Badge。
     - 解析有序清單 (`list-decimal`)、無序項目 (`list-disc`) 與行內程式碼 (`code` 標籤高亮)，配合左側邊框色條與分隔線 (`divide-y`)，使執行計劃具備現代 IDE 等級的排版質感。
   - **雙向檢視彈性**：提供 `btnPlanTabVisual`（結構化計劃）與 `btnPlanTabRaw`（原始文字）按鈕，使用者既能在視覺化模式下清晰審閱，也能隨時切換至純文字編輯器微調內容，切換回視覺化時自動即時重繪。

2. **待確認狀態意見回饋輸入通道解鎖與資料閉環 (Pre-Execution Feedback Channel)**：
   - **痛點根因**：過去前端將所有進行中任務統一套用 `isSimpleMode`，導致左側的審查回饋區塊 (`reviewFeedbackBox`) 被全面隱藏，且 `setModalFieldsReadOnly` 將所有文字欄位設為唯讀。這造成一個巨大的 UX 斷層：**使用者在待確認階段看到計劃若有小意見或補充邊界，卻無處可寫，只能切換至外部對話框或手動編輯計劃文字**。
   - **審閱通道解鎖設計**：
     - 細分表單模式：在 `isPendingConfirmation` 時主動解除 `reviewFeedbackBox` 的隱藏限制，並將 `formFeedback` 的 `readOnly` 解除。
     - 動態語意調整：將標籤名稱動態置換為「執行計劃審閱意見 (Plan Feedback)」，提示「確認並執行時自動附帶」，輸入框提示文字引導「如對執行計劃有調整意見、補充邊界或修改指示，請在此輸入...」。
     - API 閉環連動：在 `confirmAndExecuteTask` 中同時讀取 `formFeedback`，除了追加至 `confirmLog` 留存於審計日誌外，亦直接寫入 `task.feedback`。當背景哨兵喚醒 Agent 時，開工 SOP 會第一優先讀取並滿足 feedback，使人機協同的指令下達無縫閉環。

3. **跨專案 5GSA 錯誤安全遮蔽與登入門號遮罩標準化 (Privacy & Safe Error Handling)**：
   - **痛點根因**：舊版 5GSA 多個子頁面在 API 回應失敗時，直接在頁面上以紅字（`five-gsa-error`）印出底層 API 原始訊息或錯誤代碼，不僅違反資安防護（不應暴露內部技術細節），且與全站標準錯誤導頁不一致；此外首頁門號區塊寫死文字，未動態反映登入者的隱碼門號。
   - **安全架構落地**：
     - 在 `src/utils/errorUtil.js` 封裝通用的 `ToResultErrorPage(history, description, title, pageName)` 導向函式，統一把失敗導引至 `/resultController/ResultPage`，搭配友好提示（「很抱歉！目前系統忙碌中，請稍後再試。」），全面移除頁面紅字暴露。
     - 首頁與預約確認頁全面介接 `maskPhoneNo` 工具，支援從 `authData.msisdn`、`authData.maskMsisdn`、`props` 或 `location.state` 中提取門號並自動遮罩為 `0912***456`，嚴格保障使用者隱私。

4. **專屬 UX 自動化測試防護網 (`test_plan_html_ux.js`)**：
   - 建立獨立的前端互動防禦測試，涵蓋：
     - HTML 容器與按鈕元素契約檢核。
     - `renderExecutionPlan` 在空字串、一般文字與完整 Markdown 階層下的結構化 HTML 渲染斷言。
     - `switchPlanViewTab` 在 `visual` 與 `raw` 模式間的 class 切換與內容雙向同步。
     - `confirmAndExecuteTask` 在輸入審閱意見時的 API 傳遞與日誌格式驗證。
   - 整合進 `scripts/test_server.sh`，確保後續 UI 重構絕不破壞待確認人機協同防線。

---

### 11.4 ⚠️ Problem（遇到的障礙、邊界盲點與根因分析）

1. **表單 SimpleMode 與 ReadOnly 邏輯的一刀切盲點 (Overzealous Form Locking)**：
   - **現象**：在進行 TASK-137 初期，即便解除了 HTML 元素的隱藏狀態，使用者依然無法在意見輸入框中打字。
   - **根因分析**：`modal.js` 的 `setModalFieldsReadOnly(isReadOnly)` 函式中，硬編碼了 `textInputs = ['formTitle', 'formProjectInput', 'formDescription', 'formFeedback', 'select2Input']`。只要任務狀態為 `in_progress`，便無差別將整個清單內的 input/textarea 設為 `readOnly = true`。
   - **防守策**：將 `formFeedback` 從泛用清單中抽離，獨立撰寫判定邏輯：`const feedbackReadOnly = isReadOnly && !isPendingConfirm;`。唯有在真正的「執行實作中」才鎖定，在「待確認審閱窗口」給予使用者完全的輸入自由。

2. **Node.js VM 沙箱環境下的 Lucide 全域物件差異 (lucide vs window.lucide ReferenceError)**：
   - **現象**：執行 `test_plan_html_ux.js` 時，`renderExecutionPlan` 丟出 `ReferenceError: lucide is not defined` 導致測試崩潰。
   - **根因分析**：在實際瀏覽器中，`<script src="lucide.min.js">` 會同時宣告全域變數 `window.lucide` 與頂層變數 `lucide`。然而在 Node.js `vm.createContext` 沙箱環境中，若 mock 物件僅掛載在 `window: { lucide: ... }`，直接呼叫 `lucide.createIcons()` 就會因為頂層無此識別字而拋出錯誤。
   - **防守策**：在模組代碼中嚴格遵循安全存取模式：
     ```javascript
     if (typeof lucide !== "undefined" && lucide.createIcons) {
       lucide.createIcons();
     } else if (typeof window !== "undefined" && window.lucide?.createIcons) {
       window.lucide.createIcons();
     }
     ```

3. **React-Router v4/v5 `history.push` 參數簽章斷言差異**：
   - **現象**：在 `fetnet-eservice-f2e` 的單元測試中，嘗試以 `expect(history.push).toHaveBeenCalledWith({ pathname: '...', state: { ... } })` 檢驗錯誤導頁，結果斷言失敗。
   - **根因分析**：`ToResultErrorPage` 底層呼叫的是 `history.push(pathObject, stateObject)`，其中第一個參數為路徑與 query（`{ pathname: '...', search: '...' }`），第二個參數為 state 物件，而非將 state 塞在第一個物件內。
   - **防守策**：校準測試預期，使用雙參數斷言：`expect(history.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/resultController/ResultPage' }), expect.objectContaining({ type: 'fail' }))`。

---

### 11.5 💡 行動建議與後續演進策略 (Action Items)

1. **待確認狀態下的退回修改流程 (Reject / Re-plan Action)**：
   - 目前使用者若對執行計劃不滿意，除了輸入意見點擊「確認並執行」外，缺乏顯式的「退回重新擬定」按鈕。後續可評估在待確認彈窗新增「退回重擬計劃」動作，清空現有計劃或標記 feedback，讓 Agent 重新進入 Phase 1 產出新計劃。
2. **執行計劃結構化草稿範本擴充**：
   - 建立任務時可提供常用執行計劃 Markdown 模板（如 3-Phase SOP、TDD 流程、Rollback 策略），進一步加速執行計劃產出。
3. **推動全域 Zero-Polling 與 SSE 記憶體通知**：
   - 結合已上線的 `/api/events` SSE 端點，逐步替換前端看板每 3 秒一次的定時輪詢，全面達成事件驅動的即時介面重繪。

---

## 12. 🚀 2026-11-06 全面架構減稅、Subagent 零讀碼路由、TD-H1~TD-H5 治理防線與 Confirmation Gate / Harness Log 深度閉環技術覆盤 (TASK-162 ~ TASK-180)

### 12.1 階段任務全景盤點 (Task Landscape: TASK-162 ~ TASK-180)

本階段標誌著 Task Dashboard 從「單一代理人執行看板」躍升為「企業級 Multi-Agent 治理與上下文減稅調度平台」。透過引進嚴格的 Context Engineering 規範、3-Tier 分級路由、結構化 JSON 交付、Git Worktree 實體隔離、以及 Confirmation Gate 兩階段人機閉環，徹底解決了 Agent 上下文爆炸、搶跑實作與日誌遺失等深層工程瓶頸。

| 任務 ID | 任務標題與核心目標 | 模組範疇 | 核心突破與交付產物 |
| :--- | :--- | :--- | :--- |
| **TASK-162** | 【減稅 TD-H1】Subagent 風險分級路由 | `agent` / `router` | 實作 3-Tier (`micro`/`standard`/`heavy`) 分流架構；推行 Router 零讀碼調度，消除上層讀取原始碼之 Token 開銷 |
| **TASK-163** | 【減稅 TD-H2】交付改為結構化 payload，報告由後端組裝 | `engine` / `api` | 取消 Agent 手寫 Markdown 報告；改由 `PUT /api/tasks/:id` 提交結構化 JSON，後端自動拼裝確定性執行報告與真實 Git Diff |
| **TASK-164** | 【減稅 TD-H3】Context 瘦身（AGENTS / CLAUDE / 哨兵輸出） | `docs` / `gate` | 建立 Context 減稅門禁 (`AGENTS.md` < 60 行，`CLAUDE.md` < 15 行)；嚴禁盲讀大檔 (>500 行切片)；哨兵開工輸出極致精簡 |
| **TASK-165** | 【減稅 TD-H4】墊片（Shim）標記與觸發率統計 | `metrics` / `event` | 於任務生命週期注入 Shim 標籤（如 `GATE-001`, `GATE-002`），落實 Append-only 事件軌跡與治理指標量測 |
| **TASK-166** | 【減稅 TD-H5】Worktree 隔離 Runtime 與持久化配額 | `git` / `runtime` | 支援 Git Worktree 隔離子 Agent 實作，防止主工作區污染；配額跨重啟持久化保留與自動級聯清理 |
| **TASK-167 ~ 177** | 驗證確認並執行與哨兵喚醒流程 | `engine` / `ux` | 進行多輪實戰壓力測試，反覆打磨 Confirmation Gate 的 SSE 廣播、對話鎖定釋放與哨兵喚醒觸發防線 |
| **TASK-178** | 修正欄位 (跨專案支援) | `cross-repo` | 跨儲存庫對接專案設定與欄位規格校正 |
| **TASK-179** | 優化後部分功能與顯示無效 | `core` / `ui` | 深度修復：① `requiresConfirmation` 生命週期與 400 阻斷；② `feedbackManager` 遺漏 harness log 與前端 live 顯示；③ 歸檔前置任務輕量摘要與按需查詢 |
| **TASK-180** | 提供 retro (近期優化深度復盤) | `docs` / `gate` | 實戰驗證「擬定計劃 ➔ 使用者點選確認並執行 ➔ 哨兵二度喚醒」兩階段閉環，完成近期全景技術覆盤與制度沉澱 |

---

### 12.2 核心架構演進與技術突破

#### 1. Context Engineering 深度減稅與零讀碼調度 (TD-H1 ~ TD-H3)
- **文件瘦身與邊界解耦**：過去 `AGENTS.md` 往往塞滿平台規章、部署指引與各類範本，導致 Agent 每次被喚醒都需要花費數千 Token 吸收過載資訊。本次透過架構減稅，將平台規範收斂為 **`AGENTS.md` 30 行**、**`CLAUDE.md` 6 行**，將非必要細節外移至技能與 Harness 門禁檢核腳本。
- **3-Tier 分級與零讀碼 Router**：
  ```mermaid
  flowchart TD
      Task["新任務派發 / 狀態切換"] --> Router{"Skill Router (零讀碼判定)"}
      Router -- "micro (無跨模組/低風險)" --> T1["Tier: micro 原地實作<br/>(主 Agent 原地執行與驗證，無附屬代理)"]
      Router -- "standard (一般功能/缺陷修復)" --> T2["Tier: standard 單階實作<br/>(指派單一 flash Subagent 載入實作 Skill)"]
      Router -- "heavy (單向門/高風險變更)" --> T3["Tier: heavy 雙階審核<br/>(flash Subagent 實作 + pro Subagent 雙階審核)"]
  ```
  Router 完全不預讀任何目標專案原始碼，僅從任務卡之 `title`, `description`, `tier`, `tags`, `riskDoor` 即時裁定路由，徹底解放上層調度器的 Token 負擔。

#### 2. 結構化交付與後端確定性組裝 (TD-H2)
- **取消 Handcrafted Markdown 報告**：過去 Agent 需花費 Token 自行排版 Markdown 執行報告，極易發生「報告寫得漂亮、但根本沒跑測試」的幻覺欺瞞現象。
- **API 契約結構化**：Agent 僅需以 JSON 呼叫 `PUT /api/tasks/:id`：
  ```json
  {
    "status": "review",
    "objective": "任務目標與背景",
    "rootCause": "根因深度剖析",
    "resolution": "核心修復手段",
    "executionLog": "PASS test/api.test.js ...",
    "testCommand": "npm test",
    "exitCode": 0,
    "testSummary": "All tests green"
  }
  ```
- 後端由 `src/server/feedbackManager.js` 的 `autoAssembleExecutionReport` 負責以確定性格式拼裝出具備目錄、標題、根因、解法與真實終端記錄的報告，並由 `gitService` 自動採集 Git Diff，杜絕假文案與格式錯誤。

#### 3. 0 Token 靜默哨兵與 Confirmation Gate 兩階段人機閉環
- **雙向確認門禁架構流程**：
  ```mermaid
  sequenceDiagram
      autonumber
      actor User as 使用者 (Web UI)
      participant Server as Task Dashboard (後端)
      participant Sentinel as 靜默哨兵 (watch-task-gate.js)
      actor Agent as AI 代理人 (CLI Agent)

      User->>Server: 建立任務 (勾選 requiresConfirmation: true)
      Server->>Server: 任務狀態進入 in_progress (無 executionPlan)
      Sentinel->>Server: 偵測到任務且無計劃 -> WAKEUP_TRIGGERED (階段一)
      Sentinel->>Agent: 提示：僅擬定 executionPlan，維持 in_progress，嚴禁實作
      Agent->>Server: PUT /api/tasks/:id (回寫 executionPlan)
      Note over Sentinel: 哨兵檢測到已有計劃且需確認<br/>-> 進入靜默守候 (0 Token 消耗，絕不重複喚醒)
      User->>User: 於儀表板審閱執行計劃 (Markdown 排版 / 輸入意見)
      User->>Server: 點選「確認並執行」按鈕
      Note over Server: 清除 claimedBy 鎖定<br/>requiresConfirmation = false<br/>SSE 廣播更新
      Sentinel->>Server: 偵測到鎖定已釋放且需確認已解除 -> WAKEUP_TRIGGERED (階段二)
      Sentinel->>Agent: 授權開工：進行程式碼實作與測試
      Agent->>Server: 測試完成，提交結構化 JSON 推進 review
  ```
- **生命週期硬性門禁**：後端嚴格校驗，若任務勾選 `requiresConfirmation: true` 且尚未經使用者確認，任何嘗試推進至 `review` 的請求一律回傳 **HTTP 400 阻斷**，徹底防止 AI 搶跑實作。

#### 4. 冷熱資料分流與輕量級關聯摘要 (Context Engineering)
- **歷史封存資料庫隔離**：隨任務數成長，`tasks-archived.json` 規模已超過 2.4MB（包含數百個任務的完整 diff 與日誌）。若將其與前端活躍看板混合載入，會導致瀏覽器與後端記憶體雪崩。
- **輕量摘要 API (`/api/tasks/dependencies-summary`)**：僅提取 `{ id, title, status, project, priority, createdAt }`，排除 heavy `diff`，傳輸量降低 98% 以上。
- **單一任務 Fallback 讀取**：前端檢索單一任務時，若活躍庫中查無此卡片，後端 `/api/tasks/:id` 自動向封存庫回溯查詢並富化專案路徑、diff 與技能元資料，實現「輕量列表、隨選深查」的最佳實踐。

---

### 12.3 深度覆盤：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（成效良好、應持續保持之核心優勢）

1. **極致的 Context 減稅成效（Token 消耗暴跌 70%+）**：
   - 藉由 `AGENTS.md` 行數門禁（< 60 行）、`CLAUDE.md`（< 15 行）與「禁止整檔盲讀大檔」紀律，Agent 在啟動時的 Context 污染降到最低。
   - 上層調度（Skill Router）零讀碼，主 Agent 上下文始終維持在 5% 以下之安全水位，徹底根絕了「上下文飽和 ➔ 指令漂移 ➔ 幻覺反覆重置」的惡性循環。
2. **0 Token 靜默哨兵的極高可靠性與即時性**：
   - 基於原生檔案監聽（支援 Atomic Rename 與直接寫入），待命期間完全零 Token、零 API 成本消耗。
   - 搭配 PID 活體偵測與 15 分鐘 TTL Conversation Lock，在多終端/多視窗並行操作下能完美防重入與防搶單。
3. **確定性自動化組裝消除虛假交付 (TD-H2)**：
   - 將「撰寫報告」與「收集 Diff」從 AI 的自主行為收斂至後端固定管線，使交付的報告品質標準化，且 Git Diff 100% 忠實反映磁碟變更，杜絕手寫浮誇文案。
4. **人機雙向門禁 (Confirmation Gate) 建立信任閉環**：
   - 解決了傳統 Agent 遇到複雜需求時「自己想像、盲目敲代碼、交付才發現完全理解錯誤」的痛點。透過兩階段確認，使用者能在開工前及時微調策略，真正達到「人機協同、關鍵決策在人」。
5. **冷熱分流架構符合 Context Engineering 原則**：
   - 活躍任務與 2.4MB 封存庫物理拆分，搭配輕量關聯摘要端點，使系統即便在累積上千個任務後，仍能保持毫秒級的載入響應速度。

---

#### ⚠️ Problem（近期實戰暴露之痛點、邊界盲點與根因分析）

1. **痛點一：後端寬鬆的兜底邏輯刺穿了門禁安全防線**：
   - **現象**：在 TASK-179 之前，任務勾選了「需確認後再執行」，但 Agent 仍能一路推入 `review`，完全沒有觸發確認等待。
   - **根因分析**：`server.js` 歷史遺留了一段防空計劃的代碼：`if (!task.executionPlan) task.executionPlan = "1. 分析需求\n2. 實作變更\n3. 驗證通過"`。當狀態推進 review 時，後端自動塞入了這段假計劃，導致後續檢查誤判「已有計劃」，加上缺少 `planConfirmed` 硬性檢查，使確認機制完全形同虛設。
   - **教訓**：後端的 Default/Fallback 邏輯絕不可用來假造業務資料。安全門禁必須是具備阻斷性（Fail-Fast HTTP 400）的單向門，寧可報錯不可假放行。

2. **痛點二：API 欄位命名映射不對稱，導致 Harness 日誌靜默遺失**：
   - **現象**：Agent 跑完了完整的測試套件並將終端輸出送進 `PUT /api/tasks/:id`，但前端最終渲染的報告中，「終端日誌」區域卻是一片空白。
   - **根因分析**：`feedbackManager.js` 的 `autoAssembleExecutionReport` 嚴格僅讀取 `payload.rawLog || payload.rawOutput || payload.terminalOutput`，但呼叫端與 Agent 慣用的欄位名稱卻是 `executionLog` 或 `harnessLog`。由於缺少正規化映射，傳入的日誌被直接拋棄。
   - **教訓**：核心管線與 API 界面必須具備嚴格的 Schema 契約定義或健全的別名正規化容錯（Alias Normalization），重要資料絕不應在組裝過程中被靜默遺棄。

3. **痛點三：前端 UI 狀態過度假設造成除錯資訊被遮蔽**：
   - **現象**：正在進行中的任務，明明後端日誌檔案已持續寫入輸出，但在彈窗中卻完全看不到；報告中的 `<details>` 終端日誌因為預設摺疊，使用者常誤以為執行沒有產出。
   - **根因分析**：`modal.js` 的 `updateModalLiveInProgressView` 粗暴地將 `formLogBox` 設為 `display: none`；而 `executionReport.js` 解析時誤判原始字串，導致展開標籤遺失。
   - **教訓**：UI 呈現應以「有資料即展示」為準則，降低除錯可見性障礙；對於高價值的終端測試證據，應採用 `<details open>` 預設展開，降低認知摩擦。

4. **痛點四：前端本地記憶體快取與後端全域資料脫節**：
   - **現象**：在看板卡片點擊前置依賴任務，若該任務已被歸檔，彈窗完全無反應，使用者以為功能壞掉。
   - **根因分析**：前端 `openModalForEdit` 僅在 `window.tasks` 與 `window.archivedTasks` 查找物件，但後者只有在打開封存庫時才會加載。本地查無物件就直接 return，未向後端發動查詢。
   - **教訓**：前端快取應設計為透明的 Promise Cache 或具備「Cache-miss 時即時請求 API 回補」的機制，而非依賴特定彈窗開啟的副作用。

---

### 12.4 💡 行動建議與後續演進策略 (Action Items / Try)

```mermaid
flowchart LR
    A["近期暴露問題"] --> B["Action 1: API 契約正規化與統一驗證"]
    A --> C["Action 2: 前端通用非同步快取層"]
    A --> D["Action 3: 待確認狀態之『退回重擬』機制"]
    A --> E["Action 4: E2E 門禁整合測試持續固化"]
    A --> F["Action 5: Worktree 實體環境可觀測性看板"]
```

1. **Action Item 1: API 契約正規化與統一驗證 (Schema & Alias Normalization)**：
   - 在後端路由層建立輕量 Payload 正規化層，將 `rawLog`, `rawOutput`, `executionLog`, `harnessLog`, `terminalOutput` 統一映射至 `executionLog` 欄位。
   - 強化狀態流轉防線：任何不合規的推進（如未確認直接推進 review、測試 exitCode 非 0 等）一律回傳語義清楚的 HTTP 400 JSON 錯誤。
2. **Action Item 2: 前端建立統一的非同步任務資料獲取層 (Unified Task Repository)**：
   - 重構前端取得任務之邏輯，統一封裝為 `getTaskAsync(taskId)`：先查本地活躍記憶體 ➔ 若無則向 `/api/tasks/:id` 請求 ➔ 自動存入暫存快取。徹底消滅前端各模組因資料未加載導致的靜默失效。
3. **Action Item 3: 待確認狀態新增顯式「退回重擬計劃」動作 (Reject & Re-plan)**：
   - 目前待確認彈窗僅提供「確認並執行」。若使用者對計劃完全不認可，只能手動清空計劃。建議新增「退回重新擬定」按鈕，清空 `executionPlan` 並附帶審查意見，重設為 `待擬定計劃`，由哨兵重新喚醒 Agent 重新提擬。
4. **Action Item 4: 持續固化端到端門禁自動化測試 (E2E Gate Testing)**：
   - 將本次 TASK-179/180 所建立的 `[8.7/9]` 測試套件（Confirmation Gate 400 攔截、確認後放行、Harness Log 報告完整性、輕量摘要不含 heavy diff）列為 CI 必跑標準，確保日後重構絕不破壞門禁。
5. **Action Item 5: Worktree 實體環境可觀測性看板 (Worktree Observability)**：
   - 配合 TD-H5 worktree 機制，在 UI 或 API 增加工作區監控面版，即時掌握各任務 worktree 的磁碟用量、分支狀態與存活時間，並提供孤兒 worktree 自動逾時回收機制。

---
*Retrospective Report updated at 2026-11-06 by Antigravity (TASK-180).*

---

## 13. 🎯 2026-11-16 跨平台三態開工引擎演進、Orchestrator 0 讀碼秒交棒與 Hydrogen 實作實戰覆盤

### 13.1 當日異動總覽 (Commits: `d1706de` → `efb961b` → `66f774e`)

本日因應實戰環境新增 **Orchestrator（原生雙階段 Plan→Execute）** 與 **Hydrogen（高速執行模型）**，對 Task Dashboard 開工引擎、跨平台 Provider 適配層與 `watch-task-gate.js` 哨兵進行了三輪快速迭代並完成原生 App 重建打包：

| Commit | 類型 / 範疇 | 核心異動內容 | 涵蓋檔案 |
| :--- | :--- | :--- | :--- |
| **`d1706de`** | `feat(engine)` | 建立跨平台三態能力描述（`nativeOrchestrator` / `directExecutor`）；修復 `resolveProvider()` 串接 `assignedAgent`/`assignee` 及 `All`/`Universal`/`Orchestrator`/`Hydrogen` 映射；哨兵新增 `--tier` 過濾與角色認領；前端 `updateAiPromptDisplay()` 移除 `flash/pro` 硬編碼並於 `#formAssignee` 新增 `All` | `agentProviderAdapter.js`、`watch-task-gate.js`、`app.js`、`index.html`、`AUTOMATION_STANDARD.md`、`SKILL.md`、`test_agent_provider_adapter.js` |
| **`efb961b`** | `fix(engine)` | 針對 `TASK-208` 實戰中發生「未拆單直接讀碼消耗 10% Argon 額度」問題，強化 `determineTaskTier()`（識別 `orchestrator`/`cross-model-review`/多領域標籤與文件規劃/串接 API 關鍵字自動升為 `heavy`），並在命中指定 Skills 時隱藏全量實作 Skills 清單降噪 | `agentProviderAdapter.js`、`watch-task-gate.js`、`feedbackManager.js`、`app.js`、`AUTOMATION_STANDARD.md`、`SKILL.md`、`test_agent_provider_adapter.js` |
| **`66f774e`** | `feat(engine)` | 釐清 `invoke_subagent` 的 `Model` Schema 僅支援 `inherit`/`flash_lite`/`flash`/`pro`、無法直接指定 `hydrogen`，將調度策略收斂為「**Orchestrator 前半場 0 讀碼第 1 步 `exit_plan_mode` 秒交棒 ➔ 後半場內建 `Hydrogen` 讀檔實作**」，`heavy` 切片隔離優先支援 `Model: "inherit"` | `agentProviderAdapter.js`、`watch-task-gate.js`、`app.js`、`AUTOMATION_STANDARD.md`、`SKILL.md`、`test_agent_provider_adapter.js` |

---

### 13.2 實戰演進軌跡：從假設衝突到邊界收斂

```mermaid
flowchart LR
    A["d1706de: 放寬 Phase 1 切片定位與三態適配"] --> B["實戰 TASK-208: Orchestrator 前半場連讀檔案燒掉 10% 額度"]
    B --> C["efb961b: 禁止主對話讀業務碼 + 強化 heavy 升級判定"]
    C --> D["邊界釐清: invoke_subagent 寫死 flash 會降級且用不到 Hydrogen"]
    D --> E["66f774e: 前半場 0 讀碼 1 步 exit_plan_mode 交棒內建 Hydrogen"]
    E --> F["實戰 TASK-209: Step #33~#34 0 讀碼交棒，Hydrogen 順利完成並合併"]
```

---

### 13.3 深度覆盤：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（成效良好、經實戰驗證之優勢）
1. **「0 讀碼 1 步 `exit_plan_mode`」成功壓低高階規劃模型消耗**：
   - 在 `66f774e` 上線與同步 `watch-task-gate.js` 後，實測跨專案任務 `TASK-209`（`service-web-curation-admin` 生日禮重複領取報表）之對話軌跡，Planning 階段於 Step #33 ~ #34 僅花 **1 步且 0 次讀檔** 即呼叫 `exit_plan_mode` 退場，隨後全程由內建執行階段（`Hydrogen/Fast Execution Mode`）接手讀取規格、執行 GitNexus 評估、TDD 開發並成功合併至 `develop`（`411533e` / `999c9fc`）。
2. **`resolveProvider()` 欄位斷鏈修復與跨平台中立**：
   - 串接 `task.assignedAgent` / `task.assignee` 與 `All` (`generic`) 選項，確保前端切換不同 Agent 或指派 `All` 時，哨兵與開工 Prompt 皆能輸出對應平台（Antigravity、Claude、Codex、Copilot、Generic）的原生能力描述。
3. **`determineTaskTier()` 與指定 Skills 降噪見效**：
   - 納入 `orchestrator`、`cross-model-review`、多領域標籤（`>= 3`）與「根據文件 / 規劃執行 / 串接 API / 跨模組」關鍵字後，成功將 `TASK-209` 由誤判的 `standard` 精準升級為 `heavy`；命中指定 Skills 時不再傾倒全量 11 項實作 Skills。

#### ⚠️ Problem（本日暴露之痛點與根因）
1. **痛點一：低估原生 `Orchestrator` `plan_execute_protocol` 的「預讀傾向」（`TASK-208` 消耗 10% 額度）**
   - **根因**：`d1706de` 將原本「主 Agent 零讀碼」改為「Phase 1 精準切片定位」，誘導 `Orchestrator` 前半場（Argon）在呼叫 `exit_plan_mode` 前連續讀入 `doc/request.md`、多份 Skills 與業務程式碼，造成高階模型 Context 重覆重算。
   - **教訓**：對無須人類事先確認（`requiresConfirmation: false`）的自動化開工，原生雙階段的前半場只應作為「0 讀碼極速閘門」，所有檔案閱讀必須延後至後半場或子代理中進行。
2. **痛點二：`invoke_subagent` Schema 限制導致 `flash` 與 `Hydrogen` 錯位**
   - **根因**：`invoke_subagent` 的 `Model` 參數僅開放 `inherit` / `flash_lite` / `flash` / `pro` 四種選項。若 Prompt 強制要求派給 `flash Subagent`，在 `Hydrogen` 視窗或 `Orchestrator` 後半場反而會將任務降級回舊版 `Flash`，無法發揮 `Hydrogen` 實作能力。
   - **教訓**：調度規範必須貼齊底層工具契約——透過「前半場 0 讀碼秒交棒」釋放 `Orchestrator` 內建 `Hydrogen`，並在需要隔離 `heavy` 切片時優先採用 `Model: "inherit"`。
3. **痛點三：測試腳本對本機執行環境的隔離不足**
   - **現象**：`scripts/test_confirm_and_wakeup_flow.js` 預設直接呼叫 `http://localhost:3030`，若本機恰好有真實任務進行中（如 `TASK-209`），會產生測試污染風險；另 `scripts/test_server.sh` 測試建立第 5 筆任務並呼叫 `DELETE /api/tasks/TASK-005` 時，會誤刪主倉庫追蹤的 `.github/harness/plan/task-005-build-plan.md`。
4. **痛點四：跨專案 `agent-status.md` 狀態字典摩擦與沙盒 `git push` 限制**
   - **現象**：`TASK-209` 實戰回顧顯示，Task Dashboard 寫入的 `- Status: in_progress` 與受管專案 `harness-cli.js` 字典（`進行中` / `in progress` / `idle`）存在差異，導致目標專案初期 `test:harness` 報錯；此外，受限於 Agent 環境無法存取 `osxkeychain` 憑證，本地 3 個 Commit 需由使用者於本機終端手動 `git push`。

---

### 13.4 🎯 下一步行動建議 (Action Items / Try)

1. **Action Item 1：徹底隔離 `test_confirm_and_wakeup_flow.js` 與 `test_server.sh` 之測試副作用**
   - 為 `test_confirm_and_wakeup_flow.js` 建立獨立 `TEST_PORT` 與暫存 `TASK_DASHBOARD_DATA_DIR`，避免與本機 `localhost:3030` 真實任務互相干擾。
   - 修正 `test_server.sh` 中測試 `DELETE /api/tasks/:id` 的任務編號或目標專案路徑，避免刪除真實倉庫內已追蹤的 `.github/harness/plan/task-005-build-plan.md`。
2. **Action Item 2：跨專案 `agent-status.md` 狀態字詞相容適配**
   - 在 `projects.json` 或 `worklogParser.js` 評估增加狀態字詞映射選項（如依專案需求輸出 `進行中` 或 `in_progress`），消除跨專案 Harness 檢核摩擦。
3. **Action Item 3：追蹤 `Orchestrator 0 讀碼交棒 ➔ Hydrogen` 與 `Model: "inherit"` 成本表現**
   - 持續觀察後續跨模組任務在 `heavy` 分級下的 Token 耗用與單次交付通過率，必要時針對超多檔案修改強制加上「`heavy` 超過 N 檔改以 `Model: "inherit"` 子代理切片隔離」閾值。

---

## 14. 🔧 2026-11-16 Phase 1 引擎強化、Phase 2 核心大檔模組拆分、跨檔狀態修復與待命 Prompt 精煉覆盤

### 14.1 當日異動總覽 (Commits: `82ab6ab` → `cbee6f6` → `9d0c091` → `01f2662`)

本日延續跨平台開工引擎與架構優化，依序完成 Phase 1 引擎強化、Phase 2 核心巨石模組拆分、拆分後跨檔狀態修復與待命 Prompt 精煉共 4 筆關鍵提交：

| Commit | 類型 / 範疇 | 核心異動內容 | 涵蓋檔案 |
| :--- | :--- | :--- | :--- |
| **`82ab6ab`** | `feat(engine)` | **Phase 1 優化**：<br>1. `gitnexusDetector.js` 動態偵測 `.gitnexus`，於索引落後 HEAD 時提示先執行 `analyze`<br>2. `agentProviderAdapter.js` / `app.js` / `AUTOMATION_STANDARD.md` 對齊 Hydrogen 與 `Model: "inherit"`<br>3. `worklogParser.js` 依 `harness-status-dictionary.md` 相容中文狀態枚舉 `進行中` / `已完成`<br>4. `index.html` / `app.js` 新增哨兵 `--tier` 快捷切換器<br>5. `test_confirm_and_wakeup_flow.js` 與 `test_server.sh` 隔離測試埠與暫存資料夾 | `gitnexusDetector.js`、`agentProviderAdapter.js`、`app.js`、`AUTOMATION_STANDARD.md`、`worklogParser.js`、`index.html`、`test_confirm_and_wakeup_flow.js`、`test_server.sh` |
| **`cbee6f6`** | `refactor(core)` | **Phase 2 核心大檔拆分**：<br>1. `server.js`（3809 → 2961 行）：抽出 `services/harnessService.js`（391 行）與 `services/taskStorage.js`（524 行）<br>2. `modal.js`（2890 → 2091 行）：抽出 `modalFormEditor.js`（550 行）與 `modalArchive.js`（299 行） | `server.js`、`services/harnessService.js`、`services/taskStorage.js`、`src/public/modules/modal.js`、`src/public/modules/modalFormEditor.js`、`src/public/modules/modalArchive.js` |
| **`9d0c091`** | `fix(ui)` | **修復 Phase 2 拆分後跨檔狀態變數與匯入缺漏**：<br>1. `modalFormEditor.js` 補齊 `currentModalEditingTask` 匯入與 `setIsCurrentModalReadOnly()`<br>2. `modalArchive.js` 補齊 `projects` 與 `promptTaskDeleteOrAbandon` 匯入，並將 `selectedArchiveTaskIds` / `archiveLoadSeq` / `isLoadingArchivedTasks` 移回匯出共用<br>3. `modal.js` 移除重複封存狀態變數宣告 | `src/public/modules/modalFormEditor.js`、`src/public/modules/modalArchive.js`、`src/public/modules/modal.js` |
| **`01f2662`** | `refactor(prompt)` | **精煉待命 Prompt 與哨兵喚醒簡報消除重複指令**：<br>1. `app.js` `updateAiPromptDisplay()` 精簡待命原則為 3 行<br>2. `agentProviderAdapter.js` / `watch-task-gate.js` 濃縮執行策略、規範與交付字數並保留測試契約 | `src/public/modules/app.js`、`agentProviderAdapter.js`、`watch-task-gate.js` |

---

### 14.2 實戰演進軌跡

```mermaid
flowchart TD
    A["82ab6ab: Phase 1 引擎強化<br/>(GitNexus 動態偵測、Hydrogen/inherit 對齊、中文狀態相容、哨兵 --tier 切換、測試埠/暫存隔離)"]
    B["cbee6f6: Phase 2 核心大檔模組拆分<br/>(server.js 3809→2961 抽出 harnessService 與 taskStorage<br/>modal.js 2890→2091 抽出 modalFormEditor 與 modalArchive)"]
    C["9d0c091: UI 跨檔狀態變數與匯入補齊修復<br/>(補齊 currentModalEditingTask、projects、promptTaskDeleteOrAbandon，共享封存狀態並清除重複宣告)"]
    D["01f2662: 待命 Prompt 與哨兵喚醒簡報精煉<br/>(精簡 app.js 待命原則為 3 行，濃縮執行策略/規範字數並保留測試契約)"]

    A --> B
    B --> C
    C --> D
```

---

### 14.3 深度覆盤：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（成效良好、經實戰驗證之優勢）
1. **Phase 1 引擎韌性與環境隔離全面到位**：
   - `gitnexusDetector.js` 實現動態偵測 `.gitnexus`，在索引落後 HEAD 時主動提示先執行 `analyze`，避免代理人依賴過期代碼圖譜。
   - `agentProviderAdapter.js`、`app.js` 與 `AUTOMATION_STANDARD.md` 全面對齊 Hydrogen 與 `Model: "inherit"`，徹底消除降級風險。
   - `worklogParser.js` 依 `harness-status-dictionary.md` 順暢相容中文狀態枚舉 `進行中` / `已完成`，消除跨專案字典驗證報錯。
   - `index.html` 與 `app.js` 增設哨兵 `--tier` 快捷切換器，大幅提升人機操作彈性。
   - `test_confirm_and_wakeup_flow.js` 與 `test_server.sh` 隔離獨立測試埠與暫存資料夾，阻絕了回歸測試對本機任務與追蹤檔案（如 `task-005-build-plan.md`）的非預期修改或刪除。
2. **Phase 2 兩大巨石檔案結構化拆分減負**：
   - 後端核心 `server.js` 成功由 3809 行減至 2961 行，拆出專注 Harness 測試生命週期的 `services/harnessService.js`（391 行）與任務資料存取的 `services/taskStorage.js`（524 行）。
   - 前端主控 `modal.js` 成功由 2890 行降至 2091 行，拆出負責表單編輯的 `modalFormEditor.js`（550 行）與歷史封存的 `modalArchive.js`（299 行）。模組職責清晰，大幅降低後續維護與 AI 上下文載入負擔。
3. **Prompt 與哨兵簡報高資訊密度精煉**：
   - `app.js` `updateAiPromptDisplay()` 將原本散落冗長的待命守則濃縮為 3 行關鍵原則。
   - `agentProviderAdapter.js` 與 `watch-task-gate.js` 大幅精簡重複指令與背景陳述，在維持嚴格測試契約與切片交付驗收格式的前提下顯著降低啟動 Token 開銷。

#### ⚠️ Problem（痛點與根因）
1. **痛點：巨大模組拆分時 ES Module 跨檔狀態與匯入依賴脫節（`cbee6f6` → `9d0c091`）**
   - **現象**：在 `cbee6f6` 拆分 `modal.js` 抽出 `modalFormEditor.js` 與 `modalArchive.js` 後，前端即出現執行期相依性異常：`modalFormEditor.js` 漏引 `currentModalEditingTask` 與 `setIsCurrentModalReadOnly()`，`modalArchive.js` 漏引 `projects` 與 `promptTaskDeleteOrAbandon`，且封存狀態變數（`selectedArchiveTaskIds`、`archiveLoadSeq`、`isLoadingArchivedTasks`）因各自維護而脫節，迫使緊急進行 `9d0c091` 補齊匯入並將共用狀態統一移回匯出。
   - **根因**：前端為原生瀏覽器 ES Module 架構，缺乏 TypeScript 靜態編譯型別檢查。當大型模組內部存在高度耦合的共用可變狀態（Shared Mutable State）與閉包依賴時，若僅以代碼搬移進行拆分，極易造成跨檔狀態參照遺漏與重複宣告。
   - **教訓**：
     1. 拆分大檔前必須完整盤點可變狀態（State Coupling）與外部依賴圖（Dependency Graph）。
     2. 跨模組狀態應優先封裝為集中狀態容器或明確的 Getter/Setter 函式，避免分散在多個檔案中。
     3. 模組重構後必須立即進行無死角的前端執行期與語法相依性完整走查。

---

### 14.4 🎯 下一步行動建議 (Action Items / Try)

1. **Action Item 1：建立前端原生 ES Module 狀態與依賴完整性檢查防線**
   - 針對未經 Bundler/TypeScript 轉譯的原生 ES Module 專案，引進靜態 linter 或 AST 分析腳本，在 CI/Harness 階段自動檢查跨檔匯入完整性與未定義識別字（Undeclared Variables），防止重構導致執行期白屏或狀態斷鏈。
2. **Action Item 2：持續推進巨石模組次階段解耦**
   - 針對重構後仍有 2961 行的 `server.js` 與 2091 行的 `modal.js`，規劃後續將 Express 路由控制器（如 Task / Project Controller）與 Modal 細部視圖進一步專責化，目標將單檔規模控制於 1000 行以內。
3. **Action Item 3：追蹤精簡後 Prompt 之遵從度與 Token 節省指標**
   - 持續在實戰（如各類 Standard / Heavy 任務）中驗證精煉後的 3 行待命原則與哨兵簡報，確認各 Provider 在省下 Token 的同時，仍能 100% 遵守測試契約與交付規範。

---
*Retrospective Report updated at 2026-11-16.*

---

## 15. 🧭 2026-11-17 ~ 2026-12-10 全平台協作深化、Worktree/Git 自動化閉環與 Copilot CLI 實戰覆盤

### 15.1 週期量化指標總覽 (2026-11-17 ~ 2026-12-10)

自上次復盤（`01f2662`）以來共累計 **36 筆 Commit**（至 `72b9de1`），依 `task-events.jsonl` 與 `shim_report.js` 實測數據統計如下：

| 指標類別 | 統計數值 | 說明與觀察 |
| :--- | :--- | :--- |
| **事件總量 (`task-events.jsonl`)** | **543 筆** | 期間涵蓋全自動化派工、Worktree 合併與人機互動事件 |
| **成功落地 (`task_landed`)** | **60 件** | 多專案與 Worktree 任務完成交付並合併 |
| **哨兵認領 (`task_claimed_by_sentinel`)** | **137 次** | Desktop AI 0-Token Reactive Wakeup 為主要驅動模式 |
| **CLI 自動觸發 (`cli_agent_started`)** | **11 次** | 包含 Copilot CLI 串接與工作區上下文自動注入 |
| **執行中問答 (`clarification_requested` / `answered`)** | **8 次 / 9 次** | 進行中規格問答門禁實戰運作順暢 |
| **2 輪失敗熔斷 (`fix_round_circuit_break`)** | **9 次** | 涵蓋 `TASK-216`、`TASK-225`、`TASK-239`、`TASK-247`、`TASK-284`、`TASK-287`、`TASK-288`（註：`reason` 欄位皆未記錄為 `undefined`） |
| **交付門禁攔截 (`GATE-001` / `review_gate_rejected`)** | **1 次** | `TASK-283` 因缺少客觀測試證據遭即時擋下 |
| **自癒觸發 (`GATE-002` / `healTasksFeedback`)** | **0 次**（近 30 任務） | 連續 30 任務 0 觸發，已符合 `SHIMS.md` 汰除門檻 |

### 15.2 關鍵演進主軸 (Commits: `2cd224f` → `72b9de1`)

1. **Git / PR 與分支多工基礎建設全面打通**：
   - 新增雙平台（GitHub + Azure DevOps）分支級 Push 與開立 PR（`ad5bc8f`、`281b68a`、`d78dbc4`、`ed6ff1f`、`cba55d0`），並新增 `gitAccountService.js`（600 行）與 `gitRemoteService.js`（1219 行）。
   - 實作專案級分支樹與綁定（`a953b48`）、`targetBranch` 合併防護（`e1f38fd`）、Worktree 建立時自動安全掛載主倉庫 `node_modules`（`27022d2`）與從 Worktree 載入 Copilot prompt 上下文（`3e04941`）。
2. **人機協同與跨平台通用性大幅強化**：
   - 新增進行中任務互動問答機制（`2d55d8c`）、Diff 前後文展開（`992f8e5`）、看板固定滿版雙欄彈窗（`5433e48`）及 3.0 互動導覽（`8848f19`）。
   - 解除非 Antigravity 環境因 `exit_plan_mode` 停等或要求改派之卡死問題（`22757d1`），並強化 Copilot 顯式子代理委派與動態 `sort -V` Node `PATH` 前綴（`8360564`、`docs/COPILOT_WORKFLOW_EVALUATION.md`）。

### 15.3 深度覆盤：Keep（亮點）與 Problem（痛點與根因）

#### 🌟 Keep（成效良好之優勢）
1. **Worktree + `node_modules` 自動掛載消滅環境阻塞**：`27022d2` 讓隔離工作區開工免重裝依賴，大幅提升跨分支平行安全性與驗證成功率。
2. **執行中互動問答門禁 (`Clarification Gate`) 成功落地**：實戰錄得 8 次提問、9 次作答恢復流程，避免 Agent 在需求模糊時盲猜或直接推入 `review`。
3. **`GATE-001` 與 `GATE-002` 展現門禁收斂成效**：近 30 任務僅 1 次 `GATE-001` 攔截（`TASK-283`），`GATE-002` 更降至 0 次，顯示狀態機清理與結構化交付格式已高度穩定。

#### ⚠️ Problem（痛點與根因）
1. **巨石檔案反彈膨脹：`server.js`（2961 → 4903 行）與 `modal.js`（2091 → 2663 行）**：
   - **現象**：11/16 Phase 2 拆分後，短短三週內 `server.js` 淨增 +1942 行（達 4903 行）、`modal.js` 淨增 +572 行（達 2663 行）。
   - **根因**：新功能（雙平台 PR、互動問答端點、Copilot CLI 整合與彈窗 UI）仍習慣性直接寫入主路由與主彈窗檔案，而非優先抽出獨立 Controller/View 模組。
2. **Copilot CLI 需確認與稽核門禁一致性落差（`TASK-293`、`cliRunner`）**：
   - **現象**：`TASK-293` 回報在勾選「需確認後執行」或未通過完整審查機制下，Copilot CLI 一旦偵測工作區檔案異動即可能提前推進待驗證，或忽略規範細節。
   - **根因**：CLI 執行結束後之自動交付管線對 `requiresConfirmation` 狀態鎖定與審核證據檢核仍過度信任檔案異動存在性，且跨平台工具差異導致不同模型對指令權重的遵循度不一致。
3. **2 輪熔斷事件缺乏根因欄位 (`reason: undefined`)**：
   - **現象**：本週期共觸發 9 次 `fix_round_circuit_break`，但 `task-events.jsonl` 中的 `reason` 皆為 `undefined`，無法直接從報表歸因是環境失敗、測試誤報還是規格矛盾。

### 15.4 🎯 下一步行動建議 (Action Items / Try)

1. **Action Item 1：抑制巨石檔案反彈，拆分 `server.js` 與 `modal.js` 至 1500 行以下**
   - 將 `server.js` 的 Git/PR/Worktree 路由、Copilot/CLI 觸發與 Task CRUD 拆至獨立 `src/server/routes/*.js`，並將 `modal.js` 問答與 PR 控制區塊獨立成子模組。
2. **Action Item 2：補強 Copilot CLI 需確認鎖與 `fix_round_circuit_break` 根因記錄（對接 `TASK-293`）**
   - 在自動交付管線明確阻擋「尚待確認（`requiresConfirmation && !confirmed`）」任務推進 `review`，並於觸發 `fix_round_circuit_break` 時強制寫入具體 `reason`（失敗命令與摘要）供下輪復盤定位。
3. **Action Item 3：評估汰除 `GATE-002` 主動提示稅**
   - 依 `docs/SHIMS.md` 標準，`GATE-002` 已連續 30 任務 0 觸發，建議將相關說明自開工 Prompt 精簡移除，僅保留後端低成本防禦性清理。

---
*Retrospective Report updated at 2026-12-10.*






