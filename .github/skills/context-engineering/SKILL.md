---
name: context-engineering
description: "優化 AI 代理人於 Task Dashboard 的上下文結構與規範設置，防止幻覺、大檔過載與循環陷阱。使用時機：規劃任務上下文、檢索大檔程式碼、防範 Token 浪費或設定代理人規範時觸發。"
argument-hint: "描述要優化的上下文範圍或規則設定"
user-invocable: true
freedom: medium
models-tested: [orchestrator, hydrogen, flash, sonnet, opus]
---

# 上下文工程 (Context Engineering)

## 目錄
1. [硬性規則 (Must)](#硬性規則-must)
2. [適用時機與豁免規則](#適用時機與豁免規則)
3. [Context 的層次結構](#context-的層次結構)
4. [常見陷阱與防範矩陣](#常見陷阱與防範矩陣)
5. [完成前檢核](#完成前檢核)

## 硬性規則 (Must)
1. **[MUST] 嚴禁大檔整檔全覽**：面對 > 500 行檔案（如 `index.html` > 4900 行、`server.js` > 4000 行），嚴禁無上限 view_file 或整檔閱讀；一律先使用 `grep -n` 定位關鍵行號後閱讀前後 30-50 行。
2. **[MUST] 檢索上限防止迴圈 (Max 2 Inspections)**：同一檔案相同區塊最多檢索 2 次；確定關鍵邏輯後立即進入實作與測試驗證，嚴防原地循環。
3. **[MUST] 優先滿足 Feedback**：若任務帶有 `task.feedback`，必須視為最高優先權目標，不因其他上下文干擾而偏離。
4. **[MUST] SSOT 隔離防污染**：禁止將任何執行時資料寫入專案內 `data/` 範本，避免污染 Git 上下文。
5. **[MUST] 工具自適應交棒與執行模型調度**：僅於當前工作階段實際暴露原生雙階段交棒工具（如 `Orchestrator` 具備 `exit_plan_mode`）時，Planning 階段才嚴禁讀檔並於 **0 讀碼第 1 步直接 `exit_plan_mode`** 交由內建執行模型（如 `Hydrogen`）讀檔實作；若當前環境無該工具（如 VS Code Copilot Agent 模式、單階段工作階段），則視為已處於執行階段，直接按切片原地實作或視需要呼叫平台自有子代理（優先 `Model: "inherit"`），**嚴禁因缺少 `exit_plan_mode` 等特定平台工具而停等、發起 `pendingQuestions` 或要求改派**；僅 `riskDoor === "one-way"` 或 `cross-model-review` 另開獨立 Verifier。

## 適用時機與豁免規則
- **適用時機**：探索大型檔案結構、規劃任務執行前置檢閱、遭遇 Token 消耗過大、排查重複呼叫迴圈，或具備 Subagent 環境欲隔離實作與審查負載時。
- **豁免規則**：小型設定檔（< 100 行）或純文字說明可直接全覽，無需刻意切片。

## Context 的層次結構

```text
┌──────────────────────────────────────────────┐
│  1. 常駐規範：AGENTS.md, HARNESS.md          │ ← 專案核心執行 SOP 與門禁
├──────────────────────────────────────────────┤
│  2. 專屬技能：.github/skills/                │ ← 各專業領域 SOP
├──────────────────────────────────────────────┤
│  3. 當前切片：agent-status.md / Handoff Contract / task.feedback │ ← 任務執行目標與審查回饋
├──────────────────────────────────────────────┤
│  4. 精準切片原始碼 (grep -n 前後 30-50 行)   │ ← 最小程式碼上下文
├──────────────────────────────────────────────┤
│  5. 測試結果與 Diff 輸出                     │ ← 驗證反饋
└──────────────────────────────────────────────┘
```

## 常見陷阱與防範矩陣

| 陷阱類型 | 症狀表現 | 修正解法 |
| --- | --- | --- |
| 大檔整檔全覽 | 單檔 >500 行連續分頁消耗 Token | 嚴禁無指定行數 `view_file`，一律改以 `grep -n` 定位關鍵函式，僅讀前後 30-50 行 |
| 檢索循環陷阱 | 相同檔案段落重複呼叫多次陷入 Loop | 相同目標檢索限制最多 2 次，隨後立即實作或撰寫測試驗證 |
| Context 污染 | 覆寫倉庫範本 `data/tasks.json` | 嚴格鎖定 Single Source of Truth，執行階段只讀寫 Application Support 資料庫 |
| Commit 漂移 | 歷次 Feedback 導致 Commit 主旨偏離 | Commit 主旨 (subject) 必須鎖定任務原始核心主軸，內文 (body) 綜合實際異動與歷次修正 |
| 盲目重構 | 擅自更動未指涉的架構模組 | 遵循最小修改範圍原則（Fast-Track），不產生無關副作用 |
| 跨平台工具差異卡死 | 在 Copilot 等無 `exit_plan_mode` 工作階段停等或要求改派 | 將「無交棒工具」視為已處於執行階段，立即原地依切片實作，禁止為工具差異寫入 `pendingQuestions` |

## 完成前檢核
- [ ] 檢索目標檔案前，已先用 `grep -n` 鎖定行號，避免整檔載入。
- [ ] 相同片段檢索不超過 2 次，避免陷入 Loop。
- [ ] 保持 Single Source of Truth，未污染倉庫範本。
- [ ] 已遵循工具自適應調度：具備原生交棒工具時 0 讀碼交棒；無該工具之平台直接於當前工作階段原地切片實作，未因工具差異停等或要求改派。
- [ ] 程式碼修改完成後，已執行 `npm run harness:check` 與 `npm test`。
