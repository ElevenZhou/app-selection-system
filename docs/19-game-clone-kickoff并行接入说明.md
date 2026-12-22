# game-clone-kickoff 并行接入说明（历史兼容）

参考技能：<https://github.com/Haa-bb/game-clone-kickoff/blob/main/skills/game-clone-kickoff/SKILL.md>

> 新批量游戏已经改为 Codex 直接制作。本文件只保留旧 AI Studio 试点的可复盘做法，不是新项目入口。

## 保留并吸收的做法

- 先做玩法草案，再写正式提示词；未确认的规则标记为推测，不写入正式提示词；
- 旧流程强制第一步停下来，让操作员选择主题、设定图和游戏名；新批量流程改为 AI 自动选择并保留备用方案；
- 提醒寻找商店截图和实玩视频；
- 把提示词控制在方向与底线，给 AI Studio 留出发挥空间；
- 提供第二轮试玩修复和第三轮上架打磨提示词；
- 用独立校验脚本检查结构、长度、参考链接和竞品名称位置。

## 与现有流程的关系

它作为“游戏复刻轻量模板”与现有制作档案开工提示词并列，不替换现有模板。现有模板更适合完整产品交接、证据、资料包、设计稿、SDK 和验收；game-clone-kickoff 更适合先快速验证一款手机游戏的核心玩法。

旧项目操作员可以选择任一模板，使用结果再回填制作档案。新批量项目不要再走这个模板，直接使用 `game-production-system/.claude/skills/game-production/`。

## 已生成示例

- [Bola Capture 并行开工提示词](game-clone-kickoff-prompts/2026-11-19-bola-capture.md)
- 自检结果：`OK`
- 参考商店页：<https://play.google.com/store/apps/details?id=com.kayac.BolaCapture>
