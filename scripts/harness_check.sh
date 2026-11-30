#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
echo "🔍 執行 Task Dashboard Harness 診斷與規範檢核..."

# 1. 檢查檔案完整性
echo "  [1/5] 檢查關鍵架構檔案..."
FILES=(
  "package.json"
  "AGENTS.md"
  "HARNESS.md"
  "README.md"
  "docs/LESSONS.md"
  "src/native/main.m"
  "src/server/server.js"
  "src/public/index.html"
  "src/public/style.css"
  "src/public/modules/app.js"
  "src/public/modules/kanban.js"
  "src/public/modules/modal.js"
  "src/public/modules/diffViewer.js"
  "src/public/modules/executionReport.js"
  "data/tasks.json"
  "data/projects.json"
  "data/settings.json"
  "scripts/build_app.sh"
  "scripts/install_to_desktop.sh"
)

for f in "${FILES[@]}"; do
  if [ ! -f "$PROJECT_DIR/$f" ]; then
    echo "❌ 缺少必要檔案: $f"
    exit 1
  fi
done
echo "    ✅ 所有核心架構檔案齊全"

# 2. 檢查 JSON 語法正確性
echo "  [2/5] 驗證 JSON 資料格式..."
node -e 'JSON.parse(require("fs").readFileSync("package.json"))'
node -e 'JSON.parse(require("fs").readFileSync("data/tasks.json"))'
node -e 'JSON.parse(require("fs").readFileSync("data/projects.json"))'
node -e 'JSON.parse(require("fs").readFileSync("data/settings.json"))'
echo "    ✅ 所有 JSON 設定與資料庫格式正常"

# 3. 檢查編譯工具鏈
echo "  [3/5] 檢查 macOS 編譯工具鏈..."
if ! command -v clang &> /dev/null; then
  echo "❌ 找不到 clang 編譯器"
  exit 1
fi
echo "    ✅ clang $(clang --version | head -n 1)"

# 4. 檢查 Node.js 執行環境
echo "  [4/5] 檢查 Node.js 環境..."
if ! command -v node &> /dev/null; then
  echo "❌ 找不到 node"
  exit 1
fi
echo "    ✅ node $(node --version)"

# 5. 驗證 tasks.json 的 Diff 完整性與 3-Phase Gate / executionPlan 合規門禁
echo "  [5/8] 檢驗 Task Diff 完整性與 3-Phase Gate / executionPlan 合規度..."
node -e '
const fs = require("fs");
const path = require("path");
const os = require("os");
let tasksFile = path.join(__dirname || ".", "data/tasks.json");
try {
  const appSupportFile = path.join(os.homedir(), "Library/Application Support/TaskDashboard/tasks.json");
  if (fs.existsSync(appSupportFile)) {
    tasksFile = appSupportFile;
  }
} catch (e) {
  tasksFile = "data/tasks.json";
}
const tasks = JSON.parse(fs.readFileSync(tasksFile, "utf8"));
for (const task of tasks) {
  // 檢查 1: 已交付/已結案任務之 diff 完整度
  if ((task.status === "review" || task.status === "done") && Array.isArray(task.modifiedFiles) && task.modifiedFiles.length > 0) {
    if (!task.diff || task.diff.includes("\n...\n") || task.diff.trim() === "...") {
      console.error(`❌ 任務 ${task.id} (${task.title}) 之 diff 內容不完整或含有截斷預設占位符！`);
      process.exit(1);
    }
  }

  // 檢查 2: 勾選需確認執行 (requiresConfirmation: true) 的任務，若已進入 review 或 done，必須確保 executionPlan 已寫回且非空
  if (task.requiresConfirmation && (task.status === "review" || task.status === "done")) {
    if (!task.executionPlan || !task.executionPlan.trim()) {
      console.error(`❌ 任務 ${task.id} (${task.title}) 勾選了需確認後執行，但進入 ${task.status} 階段卻未同步寫回 executionPlan！`);
      process.exit(1);
    }
  }

  // 檢查 3: 任務若在其專案之 .github/harness/plan/ 已產出 build-plan.md，則 tasks.json 的 executionPlan 不可為空脫鉤
  if (task.status !== "archived" && task.projectPath && fs.existsSync(task.projectPath)) {
    const planDir = path.join(task.projectPath, ".github", "harness", "plan");
    if (fs.existsSync(planDir)) {
      const cleanId = (task.id || "").toLowerCase().replace(/^task-/, "");
      try {
        const planFiles = fs.readdirSync(planDir).filter(f => f.toLowerCase().includes(cleanId) && f.endsWith(".md"));
        if (planFiles.length > 0 && (!task.executionPlan || !task.executionPlan.trim())) {
          console.error(`❌ 任務 ${task.id} (${task.title}) 在專案中已建立 build plan (${planFiles.join(", ")})，但 tasks.json 未同步寫回 executionPlan！`);
          process.exit(1);
        }
      } catch (e) {}
    }
  }
}
'
echo "    ✅ 所有已交付任務之 git diff 與 executionPlan 均符合全量完整度與同步門禁規範"

# 6. 驗證現代化 Skills 規範與目錄完整性
echo "  [6/8] 檢驗 .github/skills 現代化架構與規範門禁..."
node "$PROJECT_DIR/.github/scripts/validate-skills.js"
echo "    ✅ 所有核心 Skills 符合現代化規格 (TOC、Must 前置、Freedom 分級與檢核清單)"

# 7. 驗證 Context 減稅規範門禁 (AGENTS.md < 60 行，CLAUDE.md < 15 行)
echo "  [7/8] 檢驗 Context 減稅規範門禁 (AGENTS.md < 60 行，CLAUDE.md < 15 行)..."
AGENTS_LINES=$(wc -l < "$PROJECT_DIR/AGENTS.md" | tr -d ' ')
CLAUDE_LINES=$(wc -l < "$PROJECT_DIR/CLAUDE.md" | tr -d ' ')

if [ "$AGENTS_LINES" -ge 60 ]; then
  echo "❌ Context 稅超標：AGENTS.md 行數達 $AGENTS_LINES 行 (上限 60 行)！請精簡為兩跳路標。"
  exit 1
fi

if [ "$CLAUDE_LINES" -ge 15 ]; then
  echo "❌ Context 稅超標：CLAUDE.md 行數達 $CLAUDE_LINES 行 (上限 15 行)！請精簡為路標。"
  exit 1
fi
echo "    ✅ AGENTS.md ($AGENTS_LINES 行) 與 CLAUDE.md ($CLAUDE_LINES 行) 符合 Context 減稅標準"

# 8. 檢驗 Skill Router 模式合規門禁（防舊版強制雙階字眼回歸）
echo "  [8/8] 檢驗 Skill Router 模式合規門禁（防舊版強制雙階字眼回歸）..."
if grep -rnE "再以 pro 審核把關|再用 pro 審核把關|回寫 tasks\.json 推入 review|回寫 tasks\.json 推進至 review" "$PROJECT_DIR/src/public/modules/app.js" "$PROJECT_DIR/src/public/modules/utils.js" "$PROJECT_DIR/.github/skills/" > /dev/null 2>&1; then
  echo "❌ 發現舊版強制雙階字眼殘留！必須全面遵循 Skill Router 調度模式："
  grep -rnE "再以 pro 審核把關|再用 pro 審核把關|回寫 tasks\.json 推入 review|回寫 tasks\.json 推進至 review" "$PROJECT_DIR/src/public/modules/app.js" "$PROJECT_DIR/src/public/modules/utils.js" "$PROJECT_DIR/.github/skills/"
  exit 1
fi
echo "    ✅ Skill Router 提示與 Context Engineering 規範無舊版雙階殘留"

# 9. 檢驗高頻教訓熱區 docs/LESSONS.md 行數上限 (<= 30 行)
echo "  [9/9] 檢驗 docs/LESSONS.md 熱區行數守門 (<= 30 行)..."
LESSONS_LINES=$(wc -l < "$PROJECT_DIR/docs/LESSONS.md" | tr -d ' ')
if [ "$LESSONS_LINES" -gt 30 ]; then
  echo "❌ docs/LESSONS.md 行數達 $LESSONS_LINES 行 (硬上限 30 行)！請將重複 >= 2 次之教訓升格至 harness_check.sh 或 AGENTS.md 並移除該行。"
  exit 1
fi
echo "    ✅ docs/LESSONS.md ($LESSONS_LINES 行) 符合 <= 30 行熱區上限"

echo "🎉 Harness Check 通過！專案處於健康且合規狀態。"
