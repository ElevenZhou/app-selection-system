# AI Studio 游戏复刻提示词 Skill Implementation Plan

> **已被部分取代（2026-11-17）：** 执行中按用户要求多次修订（全中文、轻量提示词、开工流程、操作员填写平台、商业化约束）。本计划中的英文小节名、11 个小节、4000 词上限、web/android 平台文件与 `--platform` 参数均已作废，以设计文档当前版本为准。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增项目内 Skill `ai-studio-game-prompt`，对单个选定游戏输出可直接粘贴进 Google AI Studio 的英文三段式提示词（附中文说明）。

**Architecture:** Skill 正本放 `.agents/skills/ai-studio-game-prompt/`（SKILL.md + 4 个 references），`.claude/skills/` 放跳转文件。新增一个确定性校验脚本 `scripts/validate_ai_studio_prompt.py`，供 Skill 第 ④ 步自检调用，把“结构、长度、禁用词、状态齐全、竞品名”这类可机器判断的自检项从 AI 自觉变成硬检查。

**Tech Stack:** Markdown（SKILL.md 格式，Claude Code / Codex 通用）；Python 3.12 标准库（argparse、re、unittest），与现有 `scripts/*.py` 一致，不引入新依赖。

**Spec:** `docs/superpowers/specs/2026-11-17-ai-studio-game-prompt-design.md`

## Global Constraints

- 只处理 `product_form == "mobile_game"` 的项目。
- 提示词正文为英文；说明页与对照摘要为中文；游戏界面语言按目标市场。
- 两步走：草案未经用户确认，不写正式提示词。
- 平台：`web`（默认）或 `android`；玩法规格共用，仅 Platform & Tech 小节切换。
- 网页平台：React + TypeScript；无外部图片/字体/网络资源；Web Audio 合成音效；localStorage；无后端、不接 Firebase；Capacitor 可打包。
- 安卓平台：Kotlin + Jetpack Compose + Canvas；完全离线；本地持久化；不申请多余权限。
- 主提示词 ≤ 4000 个英文单词。
- 不修改：`site/`、`scripts/build_selection_runs.py`、`templates/`、任何已有资料包文件或 ZIP。
- 输出路径：有资料包 → `<资料包目录>/08-ai-studio-prompt.md`；无资料包 → `outputs/ai-studio-prompts/<YYYY-MM-DD>-<slug>.md`；已存在时询问覆盖或另存 `-v2`。
- 用户要求：全部完成并验收后才提交；提交前新建分支 `feat/ai-studio-game-prompt`，不直接提交 `main`。各任务内**不做 commit**。

## Review Focus

1. 输出文件里三段代码块被 Markdown 嵌套破坏（提示词内部又出现 ```）→ 校验器应报错而不是静默通过。（Task 1 测试 `test_nested_fence_rejected`）
2. 竞品名出现在 Goal 之外的小节（如原创游戏名撞名）→ 必须报错；出现在 Goal 中说明玩法类型 → 允许。（Task 1 测试 `test_competitor_allowed_in_goal_only`）
3. 关卡数据写成 “and so on / etc.” 省略 → 报错。（Task 1 测试 `test_vague_words_in_rules_rejected`）
4. 游戏名在 `data/run-plans` 中匹配多个批次（同 slug 不同 run）→ Skill 必须列出让用户选。（Task 4 Step 3 演练）
5. 选中非游戏项目（如 `dose-quiet`）→ Skill 停止并说明。（Task 4 Step 3 演练）

---

### Task 1: 提示词校验脚本

**Files:**
- Create: `scripts/validate_ai_studio_prompt.py`
- Test: `scripts/tests/test_validate_ai_studio_prompt.py`
- Create: `scripts/tests/fixtures/valid-prompt.md`（最小合规样例，三段 + 11 小节，供测试与 Task 3 模板对照）

**Interfaces:**
- Produces:
  - CLI：`python scripts/validate_ai_studio_prompt.py <file> --platform {web,android} [--competitor NAME ...]`；全部通过退出码 0 并打印 `OK`；否则退出码 1，每条问题一行 `FAIL: <说明>`。
  - 函数：`validate(text: str, platform: str, competitors: list[str]) -> list[str]`（返回问题列表，空即通过）。
  - 输出文件格式约定（Task 3 模板必须遵守）：
    - 三个二级标题，顺序固定：`## 1. Main Prompt`、`## 2. Round 2 — Playtest Fix`、`## 3. Round 3 — Store Polish`；每个标题下第一个代码块为 ```` ```text ```` 围栏，即该轮提示词正文。
    - 主提示词正文内 11 个小节行，顺序固定：`## Goal`、`## Platform & Tech`、`## Core Loop`、`## Exact Rules`、`## Controls & Feel`、`## Levels`、`## Micro-innovations`、`## Screens & States`、`## Visual Style`、`## Out of Scope`、`## Done Checklist`。

校验规则（全部来自 spec 第 5、6 节）：
- 三段标题与 text 代码块齐全；提示词正文内出现 ```` ``` ```` 视为嵌套破坏。
- 11 个小节齐全且顺序正确。
- 主提示词单词数（`re.findall(r"[A-Za-z0-9']+")`）≤ 4000。
- `Exact Rules`、`Controls & Feel`、`Levels` 三节不含（不区分大小写，整词）：`etc`、`and so on`、`and so forth`、`as appropriate`、`appropriately`、`smooth`、`fun`、`nice`、`similar`。
- `Screens & States` 节须含以下每组任一词：`title|start`、`level select`、`playing|gameplay`、`pause`、`win|victory|complete`、`lose|fail|game over`、`settings`、`first launch|first-time|onboarding`。
- `--competitor` 的每个名字（不区分大小写）不得出现在 Goal 以外的主提示词小节及第 2、3 段。
- `web`：Platform & Tech 须含 `React`、`TypeScript`、`localStorage`、`Capacitor`，且含 `no external`（不区分大小写）；`android`：须含 `Kotlin`、`Compose`。

- [ ] **Step 1: 写失败测试**（`unittest`，读 fixture 后按需替换片段构造坏样例）

```python
class ValidateTests(unittest.TestCase):
    def test_valid_fixture_passes(self):            # validate(fixture,"web",["Match Factory"]) == []
    def test_missing_section_reported(self):        # 删掉 "## Levels" → 有一条含 "Levels"
    def test_section_order_reported(self):          # 交换 Goal 与 Core Loop → 报错
    def test_nested_fence_rejected(self):           # 主提示词内插入 ``` → 报错
    def test_word_limit(self):                      # 追加 4001 个单词 → 含 "4000"
    def test_vague_words_in_rules_rejected(self):   # Levels 节加 "and so on" → 报错；Goal 节加 "fun" → 不报错
    def test_missing_state_reported(self):          # 删掉 Screens 节中的 pause → 含 "pause"
    def test_competitor_allowed_in_goal_only(self): # Goal 含 "Match Factory" → 通过；Visual Style 含 → 报错
    def test_platform_android_requirements(self):   # fixture 用 android 校验 → 报缺 Kotlin/Compose
    def test_cli_exit_codes(self):                  # subprocess 跑 fixture → 0 且输出 "OK"；坏样例 → 1
```

- [ ] **Step 2: 运行确认失败**

Run: `python -m unittest discover -s scripts/tests -v`
Expected: 全部 ERROR/FAIL（模块不存在）

- [ ] **Step 3: 实现 `validate()` 与 CLI**；风格对齐 `scripts/validate_selection_runs.py`（`from __future__ import annotations`、argparse、模块 docstring）。

- [ ] **Step 4: 运行确认通过**

Run: `python -m unittest discover -s scripts/tests -v`
Expected: 10 个测试全部 `ok`

---

### Task 2: 研究清单与平台要求

**Files:**
- Create: `.agents/skills/ai-studio-game-prompt/references/research-checklist.md`
- Create: `.agents/skills/ai-studio-game-prompt/references/platform-web.md`
- Create: `.agents/skills/ai-studio-game-prompt/references/platform-android.md`

**Interfaces:**
- Produces: `platform-*.md` 各含一段可原样嵌入主提示词 `## Platform & Tech` 小节的英文文本（用 ```` ```text ```` 包裹），需满足 Task 1 的平台校验关键词；`research-checklist.md` 为草案必须回答的问题清单。

内容要求：
- `research-checklist.md`：分“核心循环 / 精确规则（数量、格数、判定、胜负）/ 操作手感 / 关卡与难度 / 特殊机制与道具 / 画面状态 / 差评痛点 / 商业化（仅记录，首版不做）”；每项注明信息来源优先级：用户截图 > 商店截图说明 > 商店描述与更新记录 > 评论 > 推测（须标注）。
- `platform-web.md`：Global Constraints 中网页平台全部条目；竖屏 9:16、safe-area、触控事件、无 hover；禁用文本选择与长按菜单；相对路径。
- `platform-android.md`：Global Constraints 中安卓条目；竖屏锁定；提示可在 AI Studio 浏览器模拟器预览。

- [ ] **Step 1: 写 3 个文件**
- [ ] **Step 2: 验证平台文本能通过关键词检查**

Run: `python -c "import re,sys;t=open('.agents/skills/ai-studio-game-prompt/references/platform-web.md',encoding='utf-8').read();print(all(k.lower() in t.lower() for k in ['React','TypeScript','localStorage','Capacitor','no external']))"`
Expected: `True`；对 android 文件检查 `Kotlin`、`Compose` 同样为 `True`

---

### Task 3: 输出模板

**Files:**
- Create: `.agents/skills/ai-studio-game-prompt/references/prompt-template.md`

**Interfaces:**
- Consumes: Task 1 的输出文件格式约定；Task 2 的平台文本。
- Produces: 输出文件完整骨架（中文说明页 → 三段），每处待填内容用 `{{占位符}}` 标明并附一句写法要求。

内容要求：
- 中文说明页：来源（资料包路径或商店链接）、确认后的草案全文、自检结果（贴校验脚本输出）、使用步骤（复制第 1 段 → AI Studio Build → 选平台 → 粘贴；试玩后用第 2 段；上架前用第 3 段）。
- 每段代码块后附 3–6 行中文对照摘要。
- 第 2 段：`{{PLAYTEST_ISSUES}}` 留空 + 常见问题清单（spec 5.2 五项）。
- 第 3 段：spec 5.3 全部条目。
- 写法规则（spec 5.4）列在模板顶部注释区，供 Skill 写作时遵守。

- [ ] **Step 1: 写模板**
- [ ] **Step 2: 用 fixture 对照结构**：手动核对模板标题/小节与 `scripts/tests/fixtures/valid-prompt.md` 完全一致（标题文本逐字相同）。

---

### Task 4: SKILL.md 主流程与 Claude 跳转文件

**Files:**
- Create: `.agents/skills/ai-studio-game-prompt/SKILL.md`
- Create: `.claude/skills/ai-studio-game-prompt/SKILL.md`

**Interfaces:**
- Consumes: Task 1 CLI；Task 2、3 的 references。
- Produces: 可被 `/ai-studio-game-prompt <游戏名|商店链接> [截图...]` 与 `$ai-studio-game-prompt` 调用的 Skill。

执行前先调用 `superpowers:writing-skills`，按其要求编写与测试 Skill。

SKILL.md 内容要求：
- frontmatter：`name: ai-studio-game-prompt`；`description` 含触发词（AI Studio、Gemini、复刻游戏、游戏提示词、replicate game prompt）。
- 流程五步（spec 第 4 节），第 ② 步明确写“停下，等待用户确认”。
- 资料查找：在 `outputs/selection-runs/*/02-routes/candidates.json` 按 `title` / `candidate_id` 中的 slug 匹配，取 `product_form`、`target_user`、`core_job`、`trigger`、`current_alternative`、`improvement_points`、`target_market`；参考品与链接取 `data/run-plans/*.json` 中同 slug 条目的 `references`。不读取 `04-packages/*/0*.md`。
- 异常表（spec 第 6 节）逐条写入。
- 第 ④ 步：运行 `python scripts/validate_ai_studio_prompt.py <输出文件> --platform <web|android> --competitor <每个参考品名>`，非 `OK` 则修改后重跑；人工自检“微创新与草案一致”“关卡数据可直接使用”两项（脚本无法判断）。
- `.claude` 跳转文件：同名 frontmatter，正文仅一句“读取并严格执行 `.agents/skills/ai-studio-game-prompt/SKILL.md`”。

- [ ] **Step 1: 写两个 SKILL.md**
- [ ] **Step 2: 确认 Claude Code 能发现 Skill**：新开会话输入 `/`，列表出现 `ai-studio-game-prompt`。
- [ ] **Step 3: 演练异常路径**（各开一个 subagent，只跑到第 ② 步之前）：
  - `Calm Sort` → 找到 `2026-07-25-casual-games-2x2x2` 中的候选，读出 2 个改进点和 3 个参考品，停在草案。
  - `Dose Quiet` → 识别为非游戏并停止。
  - `NoSuchGame` → 提示提供商店链接。
  Expected: 三条行为均符合异常表。

---

### Task 5: 两个试点生成

**Files:**
- Create: `outputs/ai-studio-prompts/2026-11-17-rotate-the-rings.md`
- Create: `outputs/selection-runs/2026-07-25-casual-games-2x2x2/04-packages/pkg-2026-07-25-casual-games-2x2x2-a-calm-sort/08-ai-studio-prompt.md`

**Interfaces:**
- Consumes: Task 4 的 Skill。

- [ ] **Step 1: 试点一**：用商店链接 `https://play.google.com/store/apps/details?id=game.genix.rotate.ring.circle` 运行 Skill（平台 web）；**草案交用户确认**后生成。
- [ ] **Step 2: 试点二**：用 `Calm Sort` 运行（平台 web）；**草案交用户确认**后生成。
- [ ] **Step 3: 校验**

Run: `python scripts/validate_ai_studio_prompt.py <每个输出文件> --platform web --competitor <参考品名…>`
Expected: 两个文件均输出 `OK`

- [ ] **Step 4: 确认未改动已有文件**

Run: `git status --porcelain`
Expected: 只有新增文件（`??`），没有 `M` 开头的已有文件（Task 6 的文档修改除外，此时尚未进行）

---

### Task 6: 文档与实测记录

**Files:**
- Modify: `README.md`（在“## 随时选品技能”一节之后新增“## AI Studio 游戏复刻提示词”小节）
- Modify: `docs/15-同事交接与共享服务器迁移指南.md`（末尾追加 Codex 使用说明）
- Create: `docs/ai-studio-prompt-pilots.md`

内容要求：
- README 小节：用途、两种调用方式、输入形式、输出位置、两步走说明、链接到 spec。
- docs/15：Codex 读 `.agents/skills/`，调用 `$ai-studio-game-prompt`；依赖 Python 3 运行校验脚本。
- pilots 记录：spec 第 7 节评分表（列：试点、提示词版本、首次可玩、规则正确、状态齐全、关卡、手感 1–5、修复轮数、问题摘要），预置三行：Rotate the Rings 手写基准、Rotate the Rings Skill 版、Calm Sort Skill 版，数值留空待用户实测。

- [ ] **Step 1: 写三处文档**
- [ ] **Step 2: 检查链接有效**

Run: `grep -o '](docs/[^)]*)' README.md | sed 's/](//;s/)$//' | sed 's/#.*//' | while read p; do [ -e "$p" ] || echo MISSING $p; done`
Expected: 无输出

---

### Task 7: 用户实测与迭代（需用户配合）

- [ ] **Step 1**: 用户把三份提示词（手写基准 + 两个 Skill 版）分别粘进 AI Studio，按评分表填写 `docs/ai-studio-prompt-pilots.md` 并提供截图。
- [ ] **Step 2**: 根据问题修改 Skill / 模板 / 平台文本（修改校验规则时同步补测试并跑 `python -m unittest discover -s scripts/tests -v`）。
- [ ] **Step 3**: 重新生成并复测，直到两个 Skill 版评分均明显优于手写基准（用户判定）。

---

### Task 8: 提交

- [ ] **Step 1: 全量验证**

Run: `python -m unittest discover -s scripts/tests -v`
Expected: 全部 `ok`

- [ ] **Step 2: 新建分支并提交**（先向用户展示 `git status` 与将提交的文件列表，确认后执行）

```bash
git checkout -b feat/ai-studio-game-prompt
git add .agents .claude/skills/ai-studio-game-prompt scripts/validate_ai_studio_prompt.py scripts/tests docs/superpowers README.md "docs/15-同事交接与共享服务器迁移指南.md" docs/ai-studio-prompt-pilots.md outputs/ai-studio-prompts "outputs/selection-runs/2026-07-25-casual-games-2x2x2/04-packages/pkg-2026-07-25-casual-games-2x2x2-a-calm-sort/08-ai-studio-prompt.md"
git commit -m "feat: add AI Studio game replication prompt skill" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected: `git log --oneline -1` 显示该提交；`git status` 干净。是否推送到远端另行询问用户。
