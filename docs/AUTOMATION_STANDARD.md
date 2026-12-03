# Task Dashboard — 平台自動化執行與品質門禁標準 (Automation Standard & Execution Gate)

本標準定義 **Task Dashboard** 的雙軌自動化機制、任務生命週期流轉規範、3-Phase 執行門禁，以及任務執行報告格式標準。此規範屬於 **Task Dashboard 平台流程標準**，適用於所有由 Task Dashboard 管理與派工的專案。

---

## 1. 雙軌自動執行機制 (Dual Automation Engines)

Task Dashboard 支援 **Desktop AI 哨兵待命 (Reactive Wakeup)** 與 **獨立 CLI Agent 即時觸發** 兩種自動化驅動模式：

### 模式 A：Desktop AI 哨兵待命 (Reactive Wakeup 即時喚醒 / 或循環排程)
- **運作模式（即時零延遲，0 Token 開銷）**：
  由 Desktop AI（如 Google Antigravity、Claude Code、OpenAI Codex、Cursor 等）透過背景終端指令啟動哨兵腳本：
  ```bash
  node "$HOME/Library/Application Support/TaskDashboard/watch-task-gate.js"
  # 或指定專屬 Agent 認領：
  node "$HOME/Library/Application Support/TaskDashboard/watch-task-gate.js" --agent=antigravity
  ```
- **工作原理**：
  腳本利用 macOS 原生 FSEvents 在背景靜默監聽資料庫 `tasks.json`。一旦任務變更為 `in_progress` 或請求依據 Diff 生成 Commit 訊息 (`requestCommitGen: true`)，哨兵立即輸出完整開工上下文並以 `exit(0)` 正常退出，觸發外部 IDE 的 **Reactive Wakeup** 喚醒機制。
- **Agent 接續開工**：
  AI 被喚醒後，根據哨兵輸出的開工指示執行 **3-Phase Execution Gate**。主 Agent 作為高階 Planner 執行 Phase 1 規劃並擬定 Handoff Contract，依 3-Tier 風險分級與專案 Skill 路由指派通用 Executor（對應 Fast / Balanced 檔位子代理，如 Antigravity Flash、Claude Sonnet、Codex Mini 或 VS Code Copilot Agent Mode；或 micro 原地實作），由主 Agent 於 Phase 3 依契約驗收並推進至 `review`（僅 `riskDoor === "one-way"` 另開獨立 Reasoning Verifier 審查）。任務推進至 `review`（或需確認任務回寫 `executionPlan` 進入「待確認」）後，主 Agent 再次在背景掛載哨兵，進入下一輪無縫待命（待確認期間哨兵會保持靜默，待使用者確認執行後自動喚醒）。

### 模式 B：本機 CLI Agent 自動即時觸發
- 若使用者在 Dashboard 設定中啟用了 **「CLI Agent 模式」**（支援 `agy`、`claude`、`hermes` 或自訂指令）：
- 當任務被建立或拖曳切換至 `in_progress` 時，Task Dashboard Web Server 會**立即自動呼叫本機 CLI 指令**，動態組合目標專案路徑、需求、Harness 驗證指令與 3-Phase Gate 規範傳入。
- **自動交付管線 (Delivery Pipeline)**：
  CLI 執行結束後，Web Server 自動驗收：
  1. 完整採集工作區之已追蹤與未追蹤 Git Diff (`collectGitDiff`)。
  2. 依據 Diff 與 Conventional Commit 規範自動推導 Commit 訊息 (`formatCommitMessageFromSkill`)。
  3. 自動消耗並歸檔 Feedback 至 Description 歷史區塊 (`consumeTaskFeedback`)。
  4. 自動將 CLI 輸出整合成標準結構化任務執行報告 (`formatStructuredExecutionLog`)。
  5. 自動推進任務至 `review` 階段。

---

## 2. 嚴格 3-Phase Execution Gate (執行 SOP)

不論是由 Desktop AI 還是 CLI Agent 驅動，任務執行均須恪遵三階段品質門禁：

```mermaid
flowchart TD
    subgraph Phase1["Phase 1: Pre-Flight & Review Feedback Ingestion"]
        P1_1["1. 優先檢閱 task.feedback\n(前次審查意見為最高指示)"] --> P1_2["2. 讀取目標專案架構文檔\n(AGENTS.md / README / HARNESS.md)"]
        P1_2 --> P1_3["3. 執行前置診斷或 Harness 指令\n(npm test / npm run harness:check)"]
        P1_3 --> P1_4["4. 大檔檢索與防迴圈門禁\n(>500 行禁整檔全覽，grep-n 定位切片 30-50 行)"]
        P1_4 --> P1_5["5. GitNexus 影響評估與切片規劃\n(MEDIUM+ 風險必須擬定 Plan 與 Task Slicing)"]
        P1_5 --> P1_6["6. 需確認後執行門禁 (Confirmation Gate)\n(requiresConfirmation=true 必須先填妥 executionPlan)"]
    end

    subgraph Phase2["Phase 2: Rule-Compliant Implementation"]
        P2_1["1. 嚴格遵守目標專案目錄架構與狀態流轉規則"] --> P2_2["2. 最小範圍實作，嚴禁跨專案副作用"]
        P2_2 --> P2_3["3. 按切片計畫依序推進並即時補齊測試"]
    end

    subgraph Phase3["Phase 3: Compliance Manifest & Review Promotion"]
        P3_1["1. 執行專案測試與 Harness 驗證 (取得 Exit Code 0)"] --> P3_PC["2. Pre-Commit 預先自我檢驗門禁\n(主動執行 pre-commit hook 取得 Exit 0)"]
        P3_PC --> P3_2["3. 採集全量完整 Git Diff (含 untracked 檔案)"]
        P3_2 --> P3_3["4. 依任務核心主軸產出標準 Conventional Commit 訊息"]
        P3_3 --> P3_4["5. 送出結構化 JSON Payload (由後端自動組裝執行報告)"]
        P3_4 --> P3_5["6. Chat 精簡回報 (僅回覆摘要與任務卡連結)"]
        P3_5 --> P3_6["7. 呼叫 Task Dashboard API 推進至 review (清空 feedback)"]
    end

    Phase1 --> Phase2 --> Phase3
```

### Subagent 風險分級與跨平台通用調度規範 (Universal 3-Tier Risk Routing)
為消除無差別啟動雙 Subagent 所產生的固定外殼稅與重複 Context 負擔，依據任務階層 (`tier`)、單雙向門禁 (`riskDoor`)、目標 AI 平台（Antigravity、Claude Code、OpenAI Codex、VS Code Copilot）以及當前運行的**三態自適應執行模式**進行動態分流：

#### 三態自適應執行模式 (Execution Profiles)
1. **原生雙階段編排模式 (Native Plan→Execute Orchestrator)**：如 Antigravity `Orchestrator`、Claude Code `Plan Mode`、Copilot/Cursor `Plan→Act`。為防止高階規劃模型消耗額度，**Planning 階段嚴禁預讀任何檔案（含業務碼、`doc/*.md` 與 `SKILL.md`）**；**`exit_plan_mode` 僅適用於當前環境實際暴露該工具的工作階段（如 Antigravity Orchestrator）**，除非任務為待確認 (`requiresConfirmation: true`)，否則須**0 讀碼第 1 步直接 `exit_plan_mode`**，將讀取需求與實作交由後半場的**內建執行模型（如 `Hydrogen`）**完成；在 VS Code Copilot、Claude Code、Codex 或無交棒工具之單階段工作階段中，當前對話即為執行階段，必須自動降級為原地實作或平台自有子代理，**嚴禁因缺少 `exit_plan_mode` 等特定平台工具而停等、發起 `pendingQuestions` 或要求改派工作階段**；僅超大 `heavy` 任務為隔離長 Context 時，才輔以子代理（優先 `Model: "inherit"` 或平台輕量檔位）分擔切片。
2. **單階段委派模式 (Delegated Subagent)**：傳統單階段高階模型（無原生 Plan→Execute 切換）。主 Agent 撰寫最小 `Handoff Contract`，指派單一輕量執行子代理（`Workspace: "inherit"`）依契約於隔離對話內讀碼與實作（若當前工作階段無子代理工具，則直接原地切片實作）。
3. **輕量高速直行模式 (Direct Fast Executor)**：如 Antigravity `Hydrogen` / `Flash`、Copilot Agent Mode、Claude `Haiku` 或單行程 CLI 模式。適合直接掛載哨兵接辦任務：`micro` / `standard` 直接原地切片實作與驗證；`heavy` 若需拆片隔離 Context，可派子代理並設定 `Model: "inherit"`（無子代理工具則原地逐片實作）。

| 階層 (Tier) | 適用場景 / 判定規則 | Phase 1 規劃 | Phase 2 實作 (Executor) | Phase 3 驗收 (Verifier) |
| :--- | :--- | :--- | :--- | :--- |
| **`micro`** | 文案錯字、註解微調、格式化、純小範圍樣式，或標註 `tier:micro` | 主 Agent 評估改動範圍 | 主 Agent **原地實作，不啟動 Subagent** | 主 Agent 本地測試 + `harness:check` exit 0 |
| **`standard`** | 一般功能開發、局部 Bug 修復、單元測試補齊，或推斷不出之預設 | **具原生交棒工具之 Orchestrator**：0 讀碼第 1 步 `exit_plan_mode` 交棒；**一般工作階段 / 傳統單階段**：直接進入或撰寫 `Handoff Contract` | **內建執行階段 / 一般 Agent 工作階段 (Copilot / Hydrogen 等)**：先跑 GitNexus（若專案已建置且索引過期則先 `analyze`）再直接切片實作（免降級外開 Subagent，無交棒工具嚴禁停等或要求改派）；**傳統單階段**：指派單一輕量 Subagent 依契約實作 | 主 Agent 依驗收標準審查 diff，執行 harness 後送出 payload 推進 review |
| **`heavy`** | 跨模組重構、資料庫遷移、`riskDoor === "one-way"`、含 `orchestrator`/`cross-model-review` 或 `>=3` 領域技能標籤、或「根據文件規劃/串接 API」 | **具原生交棒工具之 Orchestrator**：0 讀碼第 1 步交棒後半場讀取需求；**其他平台 / 一般工作階段**：直接跑 GitNexus 分析並拆解 `Handoff Contract` Slices | **內建執行階段 / 一般 Agent 工作階段**逐片實作（無交棒工具嚴禁停等或要求改派）；若切片過大須隔離 Context，優先以 `Model: "inherit"` 子代理（或傳統單階段輕量檔位，無子代理工具則原地逐片實作）分擔 | 主 Agent 審查 diff 並驗收推進 review；若 `riskDoor === "one-way"` 或含 `cross-model-review` 另開獨立 **Reasoning Verifier**（如 Pro、Opus、o1）審核 |

- **階層推斷優先序**：
  1. 顯式指定：`task.tier` 為 `micro`、`standard`、`heavy` 之一時直接採用。
  2. 標籤標註：`task.tags` 包含 `tier:micro`、`micro`、`tier:heavy`、`heavy` 等。
  3. 門禁升級：若 `riskDoor === "one-way"`，強制升級為 `heavy`。
  4. 複雜度標籤升級：若 `task.tags` 含 `orchestrator`、`cross-model-review`、`planning-and-task-breakdown`、`incremental-implementation`，或排除通用型別標籤後的領域技能標籤數量 `>= 3`，自動升級為 `heavy`。
  5. 關鍵字推斷：標題與描述包含重構、架構、破壞性變更、根據文件、規劃執行、串接 API、跨模組等推為 `heavy`；包含文案、錯字、註解微調等推為 `micro`；其餘預設為 `standard`。
- **門禁與四大安全守則**：
  1. **確認門禁聯鎖 (Confirmation Gate)**：若任務標註 `requiresConfirmation === true` 且未具備執行計劃，無論何種 Tier 均禁止直接進入實作，必須先完成計劃供確認。
  2. **最新需求覆蓋優先權**：若任務描述包含 `--- 【執行計劃確認意見 / 最新需求覆蓋】 ---` 區塊，其內容具備最高優先權。若與上方舊有需求存在矛盾或規格調整，一律以該區塊最新指示為準覆蓋舊有描述，嚴禁混雜衝突邏輯。
  3. **強制繼承工作區 (`Workspace: "inherit"`)**：Subagent 必須設定 `Workspace: "inherit"`，確保所有 Git Diff 與檔案異動直接落於原專案工作區，嚴禁隔離導致 Diff 脫鉤。
  4. **防搶單時序 (Race Condition Prevention)**：主 Agent 僅於所有執行與審核皆完成並推入 `review`，或需確認任務已回寫 `executionPlan` 進入「待確認」後，才可重新掛載 `watch-task-gate.js` 進入背景待命。**嚴禁於 Subagent 運行期間提前重啟哨兵**，避免重複認領與衝突。

### Handoff Contract 規格與 Executor 禁讀守則
為達成精準交接並徹底杜絕 Token 浪費，Planner 與 Executor 之間以 Handoff Contract 嚴格隔離上下文：

- **Handoff Contract 欄位規格**：
  寫入 `.github/harness/plan/<task-id>-build-plan.md`，必須包含以下欄位：
  - **Baseline**：當前 git 分支與 HEAD commit hash。
  - **Impact**：GitNexus upstream 影響分析結果與風險等級。
  - **Edit Targets**：修改目標檔案與行號區間（`file:Lstart-Lend`）及具體改動說明。
  - **Read Allowlist**：明確允許 Executor 讀取的檔案與行範圍（以 Edit Targets 與必要 context 為限）。
  - **Do-Not-Read**：禁讀清單，嚴禁讀取專案架構文件（README、HARNESS、CLAUDE、docs/、skills/）與其他 build plan。
  - **Constraints**：最小範圍實作、零依賴、嚴禁寫入 `data/` 範本、不得 commit、不得呼叫 Task Dashboard API。
  - **Escalation**：資訊不足時最多允許額外讀取 2 次，仍不足即停止並向主 Agent 回報缺口。
  - **Slices**：切片清單，每行必須帶 `[TASK-ID]` 與明確的驗收指令。
  - **Return Format**：規範 Executor 回傳格式（`modifiedFiles` 清單與每個切片的 `{command, cwd, exitCode, rawLog}`）。

- **Executor 禁讀守則與執行邊界**：
  1. **只讀契約與 Allowlist**：Executor 僅能讀取 Handoff Contract 與 Read Allowlist 內檔案與行範圍；**嚴禁執行 Phase 1 前置診斷、harness 基線或 GitNexus，嚴禁讀取 README/HARNESS/docs/skills 等重複文件**。
  2. **單點檢索上限與回報**：資訊不足時最多額外讀取 2 次（>500 行檔案必須先 `grep -n` 再切片）；仍不足時立即停止並回報 Planner。
  3. **不推進狀態與不提交**：Executor 僅負責依切片實作與執行驗收指令，不得推進任務狀態，不得執行 git commit。
  4. **嚴格依 Return Format 回報**：實作完成後向主 Agent 回報 modifiedFiles 與切片驗收日誌。

- **需確認任務 (requiresConfirmation) 之交接原則**：
  - 階段一由 Planner 擬定 `executionPlan` 與 Handoff Contract；使用者確認後進入階段二，主 Agent **只讀 Handoff Contract 就委派 Executor，不重新進行分析**。

- **狀態檔職責分工**：
  - `.github/worklog/agent-status.md` 的 `## Active Task` 與 `## Execution Tracking` 由 Task Dashboard 伺服器負責維護；Agent 僅在 `## Delegation` 區段記錄指派資訊（Executor、契約路徑、目前切片），嚴禁覆寫交接內容。

### Phase 1: Pre-Flight & Review Feedback Ingestion (審查回饋與前置檢閱)
1. **最高優先級門禁（Review Feedback 檢查）**：
   - 讀取任務物件中的 `task.feedback`。
   - **若 `feedback` 包含內容**：代表使用者對前次審查提出的最高修正指示（如具體修改、重構、暫存 `git stash`、切換狀態等）。AI **必須優先將 Feedback 作為本次開工的絕對目標**，嚴禁在未滿足 Feedback 要求前直接判定為完成並推回 `review`。
2. **閱讀目標專案架構規範文檔**：
   - 檢閱專案內的 `AGENTS.md`、`CLAUDE.md`、`README.md`、`HARNESS.md`。
3. **執行前置診斷或 Harness 指令**：
   - 執行專案的診斷指令（如 `npm run harness:check` 或單元測試），確認基底狀態健康。
4. **大檔掃描與 Token 節約鐵律 (Targeted Inspection & Anti-Loop Gate)**：
   - **禁止大檔整檔盲讀 [SHIM-001]**：目標檔案若超過 500 行，嚴禁無上限全覽。一律先以 `grep -n` 定位關鍵函式、變數或行號，再以切片閱讀前後 30-50 行。
   - **單點檢索上限 [SHIM-002] (Max 2 Inspections)**：同一檔案相同區塊最多檢索 2 次；確定關鍵邏輯後立即進入修改與驗證，嚴禁原地循環重複呼叫。
   - **Fast-Track 輕量分流**：單一變數/邏輯修正優先進行精準微調與單元測試，避免發散式跨組件多輪思維。
5. **GitNexus 風險評估與切片規劃門禁 (GitNexus Risk Assessment & Slicing Gate)**：
   - 若專案具備 GitNexus 索引：異動關鍵函式/模組前，**必須使用 GitNexus 進行影響分析 (`impact`) 評估風險**。
   - 若風險等級為 **MEDIUM（中級）、HIGH（高級）、CRITICAL（極高）** 或 `UNKNOWN`：
     - **必須建立 Plan（實作計畫 / Implementation Plan）**，嚴禁直接盲目異動。
     - **必須切片處理（Task Slicing）**：將大範圍變更拆解為清晰、獨立、可個別驗證的子切片（Slices），依序分步推進。
6. **需確認後執行門禁 (Execution Plan Confirmation Gate)**：
   - 若任務標記為 `requiresConfirmation: true` 且尚未提供 `executionPlan`（或為空）：
     - 開工首要任務為**擬定完整執行計劃**（包含執行步驟、架構評估、驗證方式）。
     - 將執行計劃寫入 `task.executionPlan`。
     - **嚴禁在未填寫執行計劃前跳過規劃**；任務在計劃填妥後方會正式進入「待確認」狀態，並供使用者點擊「確認並執行」。回寫 `executionPlan` 後，Desktop AI 哨兵應立即在背景重啟 `watch-task-gate.js` 待命（待確認期間哨兵不會重複認領），待使用者確認點選後自動喚醒進入 Phase 2 代碼實作。
7. **執行中互動問答門禁 (Interactive Clarification Gate)**：
   - 若任務在 `in_progress` 執行中途遇到**業務需求、規格邊界或 `outOfScope` 授權確認**等模糊事項，**嚴禁僅在 Chat 停等**，必須呼叫 `PUT http://localhost:3030/api/tasks/<task_id>` 寫入結構化 `pendingQuestions`（支援 `single` / `multi` / `text` 題型、`options` 與 `recommended` 推薦項），維持 `status: "in_progress"` 並立即重啟背景哨兵待命。
   - **禁止工具差異提問**：`pendingQuestions` 嚴格限於業務與規格確認，**嚴禁針對執行環境工具集差異（例如當前工作階段無 `exit_plan_mode` 或子代理工具）發起提問或要求使用者改派工作階段**；缺少特定平台工具時必須自動原地降級直行。
   - 待答期間（`awaitingInput: true`）哨兵保持靜默且禁止推進至 `review`；使用者於 Dashboard 彈窗作答後經 `POST /api/tasks/<task_id>/answer` 寫入 `--- 【執行中問答確認 / 最新需求覆蓋】 ---` 並自動喚醒接續實作。

### Phase 2: Rule-Compliant Implementation (合規實作)
1. 嚴格遵守該專案的目錄架構、狀態流轉規則與切片計畫。
2. 僅在該專案的範疇內修改程式碼，不得跨專案產生不相關的副作用。
3. 若存在切片計畫，按切片逐步進行最小範圍實作與即時驗證。

### Phase 3: Compliance Manifest & Review Promotion (合規驗證與交付)
1. 執行該專案的測試與驗證指令（如 `npm test`、`npm run build:app`），取得 Exit Code 0。
2. **Pre-Commit 預先自我檢驗門禁 (Pre-Commit Self-Verification Gate)**：
   - **主動偵測**：檢查專案是否存在 `.git/hooks/pre-commit`、`.husky/pre-commit`，或 `package.json` 中的 `scripts.pre-commit` / `scripts.lint`。
   - **暫存與模擬驗證**：若存在 Pre-commit 機制，Agent 必須先執行 `git add -A` 暫存變更，並主動執行該 Pre-commit 腳本（或執行 `git commit --dry-run` 模擬提交）。
   - **原地自癒 (Self-Healing)**：若 Pre-commit 檢驗失敗（如 lint 格式錯誤、缺少測試日誌或 Harness Evidence 檢核不符），Agent **必須在 Phase 3 內原地排查並修復完畢**，確保 Pre-commit 順利獲得 Exit Code 0 後，方可推進至 `review`。
   - **無狀態終端 Node 環境注入與環境阻塞 1 次停損規則 (Env Blocker Stop-Loss)**：
     - 在 `--norc --noprofile` 無狀態終端中禁止依賴互動式 `nvm use`；若哨兵已提供 `PATH="$HOME/.nvm/versions/node/vX.Y.Z/bin:$PATH"` 專案環境配方，執行測試、打包或委派 Subagent（如 Copilot `runSubagent` / `task`）時**必須完整帶入該 `PATH` 前綴與工作區路徑**。
     - 若隔離 Worktree 之舊分支 `package.json` 尚未包含主分支新增的 `harness` script，一律改跑既有測試並將缺項寫入 `unverified`，**嚴禁跨分支從主目錄搬運 `.github/` 或修改 `package.json` 湊門禁**。
     - 遇本機環境限制（如原生模組 `node-sass` ABI/arm64 不相容、本地 API Proxy 未啟動、Worktree 無獨立 `node_modules`）**嘗試 1 次失敗即停損寫入 `unverified` 並正常推進 `review`**，嚴禁建立暫時 symlink、重搭基建或將任務滯留於 `in_progress`。
3. **全量完整 Git Diff 採集**：
   - 記錄實際修改檔案清單 `modifiedFiles`。
   - 記錄產生的 `diff`：必須包含已追蹤 (`git diff HEAD`) 與未追蹤 (`git diff --no-index /dev/null <untracked>`) 檔案之全量完整無截斷 diff。
4. **依據任務核心主軸與 Git Diff 實質變更產出標準 Commit 訊息 (`commitMessage`)**：
   - 結構化 Commit 格式：`task.commitMessage = { "subject": "<type>(<scope>): <clean_subject>", "body": "- <重點 1>\n- <重點 2>" }`。
   - **【核心主軸原則】**：即使任務歷經多次 Feedback 修訂，Commit 主旨 (subject) 必須嚴格鎖定任務原始核心主軸，內文 (body) 則綜合全量實際異動項目與歷次 Feedback 修訂重點，嚴禁將主旨退化為最後單一一次 Feedback 的局部微調。
   - **【實質變更防偽守則】**：
     - **拒絕照抄負向抱怨或測試標題**：若任務標題為抱怨句、問題陳述或測試性標題（例如「commit 提供的內容僅僅只是帶入 harness 結果與任務標題，未針對 diff 的實質變動產出」），必須提煉為具備明確動詞與受詞的正向工程句（例如 `feat(git): 升級 Commit 訊息產出機制支援依據 Git Diff 深度語意提煉`）。
     - **Body 徹底剔除罐頭字串**：嚴禁填入空泛通用字串（如「後端服務邏輯調校與開工引擎強化」、「前端面板視圖與彈窗互動優化」、「程式碼與架構規範檢驗通過」）或僅條列測試通過訊息。Body 必須由實質 Git Diff 提取意圖註解、異動函式、API 路由、UI 元件與模組符號，或由 Agent 提交的高品質 `task.keyChanges` / `task.resolution` 組合而成。
5. **交付報告結構化組裝與二元驗收門禁 [GATE-001]**：
   - Agent 交付傳送結構化 JSON Payload，由後端依據標準規格自動組裝任務執行報告。二元門禁嚴格檢驗 `executionLog` 客觀證據與要求 `exitCode === 0`，未達標準一律阻擋推進（HTTP 400）。
   - 格式包含以下四大核心章節與折疊原生輸出：
     ```markdown
     # 📋 任務執行報告 (Task Execution Report)

     ## 1. 任務目標與根因分析 (Objective & Root Cause)
     - **核心目標**：...
     - **問題根因 / 挑戰**：...

     ## 2. 解決方案與核心異動 (Resolution & Key Changes)
     - **處理邏輯**：...
     - **檔案異動明細**：
       - `path/to/file`: 核心邏輯異動說明

     ## 3. 歷次審查因應 (Feedback Addressed)  <!-- 若有 feedback 則列出 -->
     - 具體針對使用者前次回饋之處置說明

     ## 4. 品質驗證與交付證明 (Verification & Test Evidence)
     - **執行指令**：`npm test`
     - **退出碼 (Exit Code)**：`0` (驗證通過 ✅)
     - **測試指標**：通過測試案例數量與覆蓋率說明

     <details>
     <summary>點擊展開原生終端與 Harness 輸出記錄 (Raw Terminal Output)</summary>

     ```text
     [原生終端指令輸出，保留可用輸出且不得截斷，敏感憑證嚴禁寫入]
     ```
     </details>
     ```
6. **Chat 精簡回報原則 (Chat-Report Symmetry 升級)**：
   - AI 在完成交付後，於 Chat 視窗中**僅需提供簡潔摘要（1~2 行）與任務卡連結**，宣告實作結論與測試通過。
   - 完整 4 章節任務執行報告統一由後端依據 JSON payload 結構化自動組裝至 `task.executionLog`，**嚴禁在 Chat 視窗全量重複傾倒整份 Markdown 報告**，徹底消除 Output Token 雙重收稅。
7. **推進狀態至 Review 與 Feedback 歸檔自癒 [GATE-002]**：
   - 將 feedback 內容附加寫入 `task.description` 尾端（保留原始需求，以 `\n\n--- 【歷次審查意見 / Feedback 記錄】 ---\n[Timestamp]\n- <feedback>` 區隔），並清空 `task.feedback`。
   - 系統若於 review/done 狀態偵測到殘留未清空之 feedback，自動觸發自癒清理歸檔並記錄 `GATE-002` 事件。
   - 將任務狀態更新為 `status: "review"`，重置 `requestCommitGen: false`。

---

## 3. 平台 API 交付與狀態流轉規範 (API-First Delivery)

為避免 Agent 在受管專案中透過原生腳本硬編碼讀寫底層資料庫，Task Dashboard 提供標準 REST API 進行任務生命週期管理：

### 推薦：透過 REST API 以結構化 Payload 推進 Review
當 Agent 完成 Phase 1~3 實作與驗證後，直接呼叫本機 Task Dashboard API 傳送結構化 Payload（由後端確定性程式碼自動組裝報告，舊版 `executionLog` 字串仍向下相容支援）：
```bash
curl -X PUT "http://localhost:3030/api/tasks/<task_id>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "review",
    "objective": "完成功能實作與防禦強化",
    "rootCause": "原先機制未具備結構化防禦",
    "resolution": "遵循最小範圍原則實作並通過驗證",
    "keyChanges": [
      { "path": "src/module.js", "description": "實作核心邏輯" }
    ],
    "feedbackAddressed": "已修復先前審查指出的邊界問題",
    "testCommand": "npm test",
    "exitCode": 0,
    "testSummary": "所有整合測試 100% 通過"
  }'
```
> [!NOTE]
> 當透過 API 推進至 `review` 時，Task Dashboard 後端會**自動觸發交付管線**：
> 1. 自動採集該專案的工作區全量 Git Diff。
> 2. 自動產出符合 Conventional Commit 規範的結構化 Commit 訊息。
> 3. 自動消耗並將 Feedback 歸檔至 Description 歷史中。
> 4. 自動格式化日誌並提取測試覆蓋率報告。

### 備用：離線或無 HTTP 連線時之 Node.js 回寫
若本機 Web Server 暫時未啟動，可直接回寫唯一真實資料庫（`~/Library/Application Support/TaskDashboard/tasks.json`）：
```bash
node -e '
const fs = require("fs"); const path = require("path"); const os = require("os");
const dbPath = path.join(os.homedir(), "Library/Application Support/TaskDashboard/tasks.json");
const tasks = JSON.parse(fs.readFileSync(dbPath, "utf8"));
const task = tasks.find(t => t.id === "<task_id>");
if (task) {
  task.status = "review";
  task.requestCommitGen = false;
  // 附加 feedback 至 description 並清空 feedback
  if (task.feedback) {
    const timeStr = new Date().toISOString().replace("T", " ").slice(0, 19);
    task.description = (task.description || "") + "\n\n--- 【歷次審查意見 / Feedback 記錄】 ---\n[" + timeStr + "]\n- " + task.feedback;
    task.feedback = "";
  }
  fs.writeFileSync(dbPath, JSON.stringify(tasks, null, 2));
}
'
```

---

## 4. Single Source of Truth 與資料隔離原則

- **唯一真實資料庫**：
  `~/Library/Application Support/TaskDashboard/tasks.json`（或透過 REST API `http://localhost:3030/api/tasks`）。
- **範本資料夾隔離**：
  `task-dashboard` 倉庫內的 `data/` 目錄僅作為全新檢出時的初始結構範本，**執行時嚴禁覆寫專案內的 `data/tasks.json`**。
- **Diff 產物隔離**：
  任務切換至 `in_progress` 時，後端自動重置前次殘留之 `diff`、`modifiedFiles` 與 `commitMessage`，避免跨任務或重試時產物殘留造成誤判。
