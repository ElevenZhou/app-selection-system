import Link from "next/link";
import { AppShell } from "../components/AppShell";

export const metadata = { title: "经验知识库" };

const knowledgeGroups = [
  {
    kicker: "START",
    title: "开工提示词",
    description: "新批量游戏由 Codex 直接读取知识库，在本地生成 GDD、制作 H5 并运行验证；旧 AI Studio Skill 仅保留作历史兼容。",
    items: ["Codex 游戏生产 Skill", "H5 平台技术要求", "UI 质感与移动端底线"],
    link: "https://github.com/1add2gamestudio/game-production-system/tree/main/.claude/skills/game-production",
    action: "在 GitHub 查看 Skill",
    tone: "blue",
  },
  {
    kicker: "BUILD",
    title: "游戏制作经验",
    description: "收集每个游戏的制作总结，保留证据边界，再把反复验证的做法提炼成 Codex 可调用的能力。",
    items: ["Potion Sort 可迁移经验", "状态机与存档", "可解性和异常场景"],
    link: "https://github.com/1add2gamestudio/game-production-system/tree/main/experience",
    action: "在 GitHub 查看经验",
    tone: "green",
  },
  {
    kicker: "QUALITY",
    title: "上线前验收",
    description: "每个游戏提交打包前，逐项检查实际流程、内容、数值、素材、性能、商业化和营销准备。",
    items: ["31 项证据化检查", "第三方 SDK 数据清单", "READY / HOLD / BLOCKED"],
    link: "https://github.com/1add2gamestudio/game-production-system/blob/main/prompts/pre-release-audit.md",
    action: "查看验收提示词",
    tone: "red",
  },
  {
    kicker: "RELEASE",
    title: "Muse 打包与上架",
    description: "沉淀 H5 到 AAB / IPA，再到 Google Play 和 App Store 的实际操作经验，账号和密钥不进仓库。",
    items: ["打包 Skill", "上架 Skill", "失败与拒审经验"],
    link: "https://github.com/1add2gamestudio/game-production-system/tree/main/.claude/skills/muse-publishing",
    action: "在 GitHub 查看上架 Skill",
    tone: "gold",
  },
] as const;

export default function KnowledgePage() {
  return (
    <AppShell active="knowledge">
      <section className="page-title-row knowledge-title">
        <div>
          <p className="eyebrow">PRODUCTION KNOWLEDGE / SOURCE OF TRUTH</p>
          <h1>经验知识库</h1>
          <p>所有制作电脑共享同一套 Skill、经验和验收规则。平台负责展示和入口，Agent 从 GitHub 拉取实际文件。</p>
        </div>
        <Link className="primary-action" href="https://github.com/1add2gamestudio/game-production-system" target="_blank" rel="noreferrer">打开知识仓库 ↗</Link>
      </section>

      <section className="knowledge-rule panel">
        <div><span className="section-index">UPGRADE RULE</span><h2>经验如何变成 Skill</h2></div>
        <div className="knowledge-rule-steps"><span><b>01</b>先收集原始总结</span><span><b>02</b>跨项目验证复用</span><span><b>03</b>写成清晰步骤</span><span><b>04</b>人工确认后升级</span></div>
      </section>

      <section className="knowledge-grid">
        {knowledgeGroups.map((group) => <article className={`knowledge-card tone-${group.tone}`} key={group.title}>
          <span className="knowledge-kicker">{group.kicker}</span>
          <h2>{group.title}</h2>
          <p>{group.description}</p>
          <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
          <a href={group.link} target="_blank" rel="noreferrer">{group.action} ↗</a>
        </article>)}
      </section>
    </AppShell>
  );
}
