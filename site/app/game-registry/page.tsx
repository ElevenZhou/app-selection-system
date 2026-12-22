import Link from "next/link";
import { AppShell } from "../components/AppShell";
import { bilingualName } from "../../lib/localization";
import { getChatGPTUser } from "../chatgpt-auth";
import { isSelectionOperator } from "../../lib/worker-auth";
import { listGameRegistry } from "../../lib/gameRegistry";
import { GameRegistryAction } from "./GameRegistryActions";

export const metadata = { title: "游戏认领" };
export const dynamic = "force-dynamic";

export default async function GameRegistryPage() {
  const [games, user] = await Promise.all([listGameRegistry(), getChatGPTUser()]);
  const canReview = Boolean(user && isSelectionOperator(user.email));
  const claimed = games.filter((game) => game.status && game.status !== "ABANDONED").length;

  return (
    <AppShell active="game-registry">
      <section className="page-title-row registry-title">
        <div>
          <p className="eyebrow">GAME PRODUCTION REGISTER</p>
          <h1>游戏认领</h1>
          <p>只显示选品系统中已入选的手机游戏。认领写入中央登记表后，其他电脑不能重复领取。</p>
        </div>
        <div className="selection-count"><strong>{claimed}/{games.length}</strong><span>已认领 / 入选</span></div>
      </section>

      <section className="registry-panel">
        <header className="registry-panel-head">
          <div>
            <span>PRODUCTION REGISTER</span>
            <strong>候选游戏清单</strong>
          </div>
          <p>未认领的游戏可以由一台制作电脑认领；认领后不自动过期。</p>
        </header>
        {games.length ? (
          <div className="registry-table-wrap">
            <table className="registry-table">
              <thead>
                <tr><th>认领</th><th>游戏</th><th>来源</th><th>电脑 / Agent</th><th>状态 / 阶段</th><th>交付链接</th></tr>
              </thead>
              <tbody>
                {games.map((game) => {
                  const isClaimed = Boolean(game.status && game.status !== "ABANDONED");
                  return (
                    <tr key={game.candidateId}>
                      <td>
                        <span className={`registry-check ${isClaimed ? "is-claimed" : "is-open"}`} aria-label={isClaimed ? "已认领" : "未认领"}>
                          {isClaimed ? "✓" : "—"}
                        </span>
                      </td>
                      <td>
                        <strong>{bilingualName(game.title, game.titleZh)}</strong>
                        <small>{game.category} · {game.market}</small>
                      </td>
                      <td>
                        <Link href={`/reports/${game.reportId}`}>{game.periodLabel}</Link>
                        <small>路线 {game.route} · {game.reportTitle}</small>
                      </td>
                      <td>
                        {game.deviceId ? <strong>{game.deviceId}</strong> : <span className="muted">未认领</span>}
                        {game.agentId ? <small>{game.agentId}</small> : null}
                      </td>
                      <td><span className={`registry-status status-${(game.status ?? "OPEN").toLowerCase()}`}>{statusLabel(game.status)}</span>{game.stage ? <small>{game.stage}</small> : null}{game.checkpointId ? <small>{game.checkpointId}</small> : null}</td>
                       <td className="registry-links">
                        {game.repository ? <a href={game.repository} target="_blank" rel="noreferrer">仓库</a> : null}
                        {game.h5Url ? <a href={game.h5Url} target="_blank" rel="noreferrer">H5</a> : null}
                        {game.auditReportUrl ? <a href={game.auditReportUrl} target="_blank" rel="noreferrer">验收</a> : null}
                         {canReview && game.status === "WAITING_FOR_HUMAN" && game.repository && game.h5Url && game.auditReportUrl ? (
                           <span className="registry-review-actions">
                             <GameRegistryAction candidateId={game.candidateId} repository={game.repository} action="APPROVE" />
                             <GameRegistryAction candidateId={game.candidateId} repository={game.repository} action="RETURN" />
                           </span>
                         ) : null}
                        {!game.repository && !game.h5Url && !game.auditReportUrl ? <span className="muted">待补充</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="registry-empty"><strong>当前没有可认领的入选手机游戏</strong><span>新的选品报告入库后会显示在这里。</span></div>
        )}
      </section>
    </AppShell>
  );
}

function statusLabel(status: string | null) {
  return {
    CLAIMED: "已认领",
    IN_PRODUCTION: "制作中",
    WAITING_FOR_QA: "等待验收",
    WAITING_FOR_HUMAN: "等待人工检查",
    READY_FOR_PACKAGING: "可打包",
    RELEASE_SUBMITTED: "已提交上架",
    PUBLISHED: "已发布",
     ABANDONED: "已放弃（已建仓库不可重开）",
  }[status ?? ""] ?? "未认领";
}
