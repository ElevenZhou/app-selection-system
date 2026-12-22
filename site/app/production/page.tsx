import Link from "next/link";
import { AppShell } from "../components/AppShell";
import { listGameRegistry } from "../../lib/gameRegistry";

export const metadata = { title: "游戏生产" };
export const dynamic = "force-dynamic";

const stages = [
  { key: "CLAIMED", label: "已认领", hint: "等待开始" },
  { key: "IN_PRODUCTION", label: "制作中", hint: "H5 游戏开发" },
  { key: "WAITING_FOR_QA", label: "等待验收", hint: "AI 质量审查" },
  { key: "WAITING_FOR_HUMAN", label: "人工检查", hint: "提交前放行" },
  { key: "READY_FOR_PACKAGING", label: "可打包", hint: "交给 Muse" },
  { key: "RELEASE_SUBMITTED", label: "已提交", hint: "平台审核中" },
  { key: "PUBLISHED", label: "已发布", hint: "完成闭环" },
] as const;

export default async function ProductionPage() {
  const games = await listGameRegistry();
  const activeGames = games.filter((game) => game.status !== "ABANDONED");
  const unclaimed = games.filter((game) => !game.status || game.status === "ABANDONED");

  return (
    <AppShell active="production">
      <section className="page-intro production-hero">
        <div>
          <p className="eyebrow">GAME PRODUCTION / CONTROL ROOM</p>
          <h1>游戏生产</h1>
          <p className="dashboard-subtitle">从选品认领到人工放行，集中查看每一款 H5 游戏的生产进度。</p>
        </div>
        <div className="production-hero-actions">
          <Link className="primary-action" href="/game-registry">打开游戏认领</Link>
          <Link className="text-link" href="/knowledge">查看经验知识库 →</Link>
        </div>
      </section>

      <section className="metric-ribbon production-kpis" aria-label="游戏生产数据总览">
        <div><span>入选游戏</span><strong>{games.length}</strong><small>来自选品系统</small></div>
        <div><span>正在生产</span><strong>{activeGames.filter((game) => game.status === "IN_PRODUCTION").length}</strong><small>各电脑独立制作</small></div>
        <div><span>等待人工</span><strong>{activeGames.filter((game) => game.status === "WAITING_FOR_HUMAN").length}</strong><small>检查后决定放行</small></div>
        <div><span>已发布</span><strong>{activeGames.filter((game) => game.status === "PUBLISHED").length}</strong><small>完成生产闭环</small></div>
      </section>

      <section className="production-flow panel">
        <div className="section-heading">
          <div><span className="section-index">PRODUCTION FLOW</span><h2>生产阶段</h2></div>
          <span className="muted">中央登记表实时状态</span>
        </div>
        <div className="production-stage-grid">
          {stages.map((stage, index) => {
            const count = activeGames.filter((game) => game.status === stage.key).length;
            return <Link className="production-stage" href="/game-registry" key={stage.key}>
              <span className="stage-number">0{index + 1}</span>
              <strong>{count}</strong>
              <b>{stage.label}</b>
              <small>{stage.hint}</small>
            </Link>;
          })}
        </div>
      </section>

      <section className="production-lower">
        <article className="panel production-queue">
          <div className="section-heading">
            <div><span className="section-index">ACTIVE WORK</span><h2>当前项目</h2></div>
            <Link className="text-link" href="/game-registry">全部项目 →</Link>
          </div>
          {activeGames.length ? <div className="production-project-list">
            {activeGames.slice(0, 8).map((game) => <Link className="production-project" href="/game-registry" key={game.candidateId}>
              <span className={`production-dot production-dot-${(game.status ?? "open").toLowerCase()}`} />
              <div><b>{game.titleZh || game.title}</b><small>{game.deviceId ?? "尚未认领"} · {statusLabel(game.status)}{game.stage ? ` · ${game.stage}` : ""}</small></div>
              <strong>{game.route}</strong>
            </Link>)}
          </div> : <div className="production-empty"><strong>还没有生产中的项目</strong><span>先从游戏认领表领取一款入选游戏。</span><Link href="/game-registry">去认领游戏 →</Link></div>}
        </article>
        <aside className="dark-panel production-next">
          <span className="section-index">NEXT ACTION</span>
          <h2>{unclaimed.length ? "先认领一款游戏" : "生产队列已建立"}</h2>
          <p>{unclaimed.length ? `当前有 ${unclaimed.length} 款入选游戏尚未分配到电脑。认领成功后，其他电脑不能重复领取。` : "每台电脑按登记状态推进，人工检查是提交平台前的唯一放行点。"}</p>
          <Link className="light-link" href={unclaimed.length ? "/game-registry" : "/knowledge"}>{unclaimed.length ? "打开认领表 →" : "查看生产知识 →"}</Link>
        </aside>
      </section>
    </AppShell>
  );
}

function statusLabel(status: string | null) {
  return { CLAIMED: "已认领", IN_PRODUCTION: "制作中", WAITING_FOR_QA: "等待验收", WAITING_FOR_HUMAN: "等待人工检查", READY_FOR_PACKAGING: "可打包", RELEASE_SUBMITTED: "已提交上架", PUBLISHED: "已发布" }[status ?? ""] ?? "未认领";
}
