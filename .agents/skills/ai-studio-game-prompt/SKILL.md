---
name: ai-studio-game-prompt
description: Use when the user wants a prompt for Google AI Studio / Gemini to replicate or micro-innovate a mobile game — e.g. "生成 AI Studio 提示词", "复刻这个游戏", "Gemini 游戏提示词", "replicate game prompt" — given a selected project name from this repo or a game store link, optionally with screenshots.
---

# AI Studio 游戏复刻提示词

## 概述

为**一个**游戏产出可直接粘贴进 Google AI Studio（Build 模式）的中文三段式提示词，附说明页。提示词**只写方向和底线**（目标、核心规则、微创新、参考链接、开工流程、限制），其余交给 Gemini 自由发挥。提示词的价值是给 Gemini 一个相对完整的第一次输入：它先按“开工流程”提出主题故事、美术设定图和游戏名各 3 个方案，操作人员选定后再制作。质量来自三件事：把核心玩法研究准、让用户确认草案、给 Gemini 找到好的参考截图和实玩视频。资料包只提供方向。

## 固定默认（不要再问用户）

| 项 | 默认 |
|---|---|
| 平台与技术 | 不替操作员选：提示词里留一行“目标平台：【操作员填写：H5 网页 / 原生 Android / 原生 iOS / 跨端】”，并要求 Gemini 研究参考产品的技术和后端、尽量沿用 |
| 商业化 | 最终产品会接入广告变现，并提供付费跳过所有广告；首版不接真实 SDK，但提示词要求 Gemini 预留插屏 / 激励视频位置和“付费去广告”入口（模板“首版不做”已写好） |
| 提示词语言 | 中文；游戏界面文字取目标市场主语言（US → 英文；多市场时首版只做第一个），在“目标”中写明 |
| 保存位置 | 有资料包：`<资料包目录>/08-ai-studio-prompt.md`；否则 `outputs/ai-studio-prompts/<YYYY-MM-DD>-<slug>.md` |
| 项目代号 | 选品项目名（candidates.json 的 `title`）；正式游戏名由 Gemini 在“开工流程”中提案 |
| 微创新 | 资料包 `improvement_points` 默认全部纳入（包括其中提到的可选模式） |

## 流程

### ① 收集资料

**选品项目名：**
1. 在 `outputs/selection-runs/*/02-routes/candidates.json` 中查找：用不区分大小写的方式，把用户输入（空格换成 `-`）与 `candidate_id` 末尾的 slug 或 `title` 做子串匹配。
2. **先看 `product_form`**：不是 `mobile_game` 就立即按停止条件处理，不再继续读取其他字段。
3. 读取 `title`、`title_zh`、`target_user`、`core_job`、`trigger`、`current_alternative`、`improvement_points`、`target_market`。
4. 在 `data/run-plans/*.json` 中找同 slug 条目，读取 `category`、`references`（名称、`url`、`store_url`、`claim`）。
5. 不读取 `04-packages/*/0*.md`：它们是脚本套模板生成的，里面的通用句子会污染提示词。资料包目录只用来确定保存位置。

**商店链接：** 直接研究该游戏。

**研究：** 按 [research-checklist.md](references/research-checklist.md) 逐项研究。

- 每个参考品，先抓 `store_url`（App Store 页面有描述和更新记录）。Google Play 页面经常被截断，只作为备用。
- 差评和玩法规则用网页搜索补充，例如搜“<游戏名> reviews timer”“<游戏类型> rules”。
- 用户提供的截图优先于任何文字来源。
- 为每个参考品找 1–3 个 YouTube 实玩视频（搜“<游戏名> gameplay”“<游戏名> level 1”），优先选无解说、能看清操作的。记下链接，写进提示词的“参考资料”。
- 不需要查格数、时长、关卡数据这类具体数值，这些交给 Gemini 决定。


### ② 草案：输出后停下，等用户确认

用一页**中文**输出以下内容：

1. **核心玩法**：遵循原作品，保持一致，越接近越好，包括体验、节奏、数值感觉。3–6 条核心规则，每条注明来源；对参考品的猜测标注“推测”。参考品之间玩法不一致时，把冲突列为待确认问题。
2. **微创新点**：1–3 个，明显问题的改进，或者创意的提升，注明依据。微创新不得削弱广告变现或“付费跳过所有广告”，例如免费无限道具、取消广告位、承诺完全无广告都不要提。
3. **参考链接**：商店页 + YouTube 实玩视频。
4. **待确认问题**：最多 3 个，只列会改变核心规则的取舍。推测出的胜负条件必须列在这里。

主题故事、美术设定图、游戏名**不在草案里定**：它们由模板的“## 开工流程”交给 Gemini，Gemini 各给 3 个方案，由操作人员在 AI Studio 里确认。

用户确认之前，不写正式提示词。

### ③ 写提示词

1. 复制 [prompt-template.md](references/prompt-template.md) 的骨架，遵守其中的写作规则，填满所有 `{{…}}`。
2. 只保留 `{{PLAYTEST_ISSUES}}` 原样不填。
3. “## 平台与技术”原样粘贴 [platform.md](references/platform.md) 代码块里的文字，`【操作员填写…】` 保留不填。
4. 草案里标为“推测”、而用户没有确认的规则，不写进提示词。
5. 不要往提示词里加草案之外的具体数值或细节规定；“## 开工流程”和“## 自由发挥”原样保留。

### ④ 自检

运行：

```bash
python scripts/validate_ai_studio_prompt.py <输出文件> --competitor "<参考品1>" --competitor "<参考品2>" …
```

- 输出不是 `OK` 时，修改文件后重跑，直到显示 `OK`。
- 再人工确认：微创新点与确认后的草案一致。
- 把检查结果填进说明页的“自检结果”。

### ⑤ 保存并告知用户

- 保存到默认位置。
- 目标文件已存在时，询问用户是覆盖还是另存为 `-v2`。
- 回复用户时说明：文件路径、自检结果，以及“在第 1 段填好目标平台 → 复制 → AI Studio Build → 选择对应平台 → 粘贴”。

## 停止条件

| 情况 | 处理 |
|---|---|
| 找不到项目 | 列出所有 `mobile_game` 候选（名称 + 批次），请用户选择其中一个，或提供商店链接 |
| 同一个 slug 出现在多个批次 | 列出所有批次，请用户选择 |
| `product_form` 不是 `mobile_game` | 停止，说明本技能只处理游戏，并列出所有 `mobile_game` 候选 |
| 查不到玩法细节 | 在草案中标“推测/未知”，并请用户提供截图 |

## 常见错误

- 把资料包里的通用句子（“减少核心任务的步骤……”）抄进提示词。
- 替操作员选定技术栈（React、Kotlin 等），或微创新与广告变现冲突（免费无限撤销 / 道具、无广告）。
- 把提示词写得太死：规定格数、动画时长、配色、关卡数据，挤掉了 Gemini 的发挥空间。
- 没找 YouTube 实玩视频，“参考资料”里只有商店链接。
- 在提示词里替 Gemini 定好主题、美术风格或游戏名，绕过了开工流程的三选一。
- 界面文案里出现参考品的名字。
- 草案还没确认，就写正式提示词。
