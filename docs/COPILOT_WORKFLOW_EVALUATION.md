# Copilot 流程優化評估 (Copilot Workflow Evaluation)

> **任務**: [TASK-284]　**日期**: 2026-12-03　**範圍**: 哨兵待命 → 計劃回寫 → 實作 → 交付 的 Copilot 端流程

## 1. 摩擦點與根因

| # | 摩擦點 | 根因 | 處置 |
| :-- | :-- | :-- | :-- |
| 1 | 哨兵啟動 exit 127 | Agent 終端為無狀態、不載入 nvm；UI 複製的指令為裸 `node` | 本卡：指引補動態 PATH 前綴；`app.js` 的「複製哨兵待命 Prompt」所有 agent 指令改為前置 `PATH="$(ls -d "$HOME"/.nvm/versions/node/v*/bin ... | sort -V | tail -n 1):$PATH" node`（純 shell 解析，免後端 API） |
| 2 | Node 版本不一致 | `~/.nvm/alias/default` 為 `lts/*`；GitNexus 偵測挑 Node 20+ 且含 gitnexus 的版本 | 後端複用 `gitnexusDetector.js` 的 `listInstalledNvmVersions()`（數值排序，禁字典序）提供已解析 bin 前綴，或提供 POSIX `watch-task-gate.sh` 薄殼 |
| 3 | 喚醒輸出冗長、PATH 重複 | 每個 Code Graph 指令都帶完整前綴 | 結構化區塊；`[GRAPH]` 只印一行完整前綴基底指令，其下列子命令參數（不用 `export`，因每次終端呼叫為獨立行程） |
| 4 | 哨兵一次性退出 | `cleanupAndExit(0)` 是喚醒語意本身 | **不採 `--loop`**（會讓同步等待的 Agent 卡死，且違反防搶單時序）；改為計劃回寫 / 結案腳本成功後才 `--rearm` 拉起新一輪單次哨兵 |
| 5 | 工具名稱不對應 | Copilot App/CLI 用 `task`/`autopilot`；VS Code 用 `runSubagent` | 兩者並存並標註宿主，不刪 `runSubagent`（測試斷言需同時含兩者）；`exit_plan_mode` 僅留於總綱，`--agent=copilot` 輸出與 Copilot 指引維持零出現 |
| 6 | 計劃回寫易出錯 | 手寫 JSON 跳脫；`harness_check.sh` 檢查 3 要求 build-plan 必須同步寫回 `executionPlan` | 零依賴 `node scripts/submit_plan.js <taskId> <planMdPath>`，一次完成校驗與 PUT |

## 2. 優先序

- **P0（本卡已做，文件）**：`.github/copilot-instructions.md` 整併第 2 節三態降級、新增「啟動哨兵與 Node PATH」、修正第 4 節結案 payload（補 `assumptions` / `deviations` / `unverified` / `executionLog`，`keyChanges` 為字串陣列）。PATH 範例使用 `sort -V` 動態解析，不硬編碼版本。
- **P0.5（後續卡）**：`scripts/submit_plan.js`（含 `--rearm`）。
- **P0（本卡已做）**：`app.js` 待命 Prompt 輸出完整 PATH 前綴，`scripts/test_ui_behavior.js` 增加斷言。後續可選：後端以 `gitnexusDetector.js` 解析並提供 Node bin 前綴，統一與 GitNexus 的版本選擇。
- **P1（後續卡）**：`formatWakeupBrief()` 結構化區塊。須保留核心識別字串並同步更新 `test_agent_provider_adapter.js`、`test_confirm_and_wakeup_flow.js`、`test_server.sh`。
- **P2（後續卡）**：`agentProviderAdapter.js` 與文件標註 `task` (Copilot App/CLI) / `runSubagent` (VS Code)，補述 Plan / Autopilot。

## 3. 邊界與假設
- 依使用者最新授權「如需修改程式碼直接調整」，本卡納入 `app.js` 與其測試；`watch-task-gate.js`（Application Support 副本）與 `server.js` 不修改。
- 計劃檔 `.github/harness/plan/task-284-build-plan.md` 已與 `executionPlan` 同步，避免 `harness:check` 檢查 3 失敗。

## 4. TASK-285 後續落地
- git 同步測試失敗根因：宿主以 `GIT_CONFIG_*` 注入 `safe.bareRepository=explicit`，且 `git init --bare` 預設分支非 main 導致 peer clone 無 main。`test_server.sh` 於啟動 server 前以尾端追加索引匯出 `safe.bareRepository=all`（保留宿主其他設定），三處臨時 bare repo 改 `-b main`；未動生產端 `gitService.js`。
- `scripts/submit_plan.js`：校驗 Handoff Contract 並 PUT `{status, executionPlan}`；`--rearm` 於前台 `stdio:'inherit'` 接管單次哨兵（不用 detached）。測試 `scripts/test_submit_plan.js` 用假 Server 隔離。
- `[GRAPH]` 指引改為一行基底指令 + 子命令參數。其餘 `formatWakeupBrief` 版面維持原 bullet 結構以保留既有測試識別字串。
