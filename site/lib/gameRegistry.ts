import { env } from "cloudflare:workers";
import { listCandidateArchive } from "./reports";

export const GAME_REGISTRY_STATUSES = [
  "CLAIMED",
  "IN_PRODUCTION",
  "WAITING_FOR_QA",
  "WAITING_FOR_HUMAN",
  "READY_FOR_PACKAGING",
  "RELEASE_SUBMITTED",
  "PUBLISHED",
  "ABANDONED",
] as const;

const ALLOWED_STATUS_TRANSITIONS: Record<GameRegistryStatus, readonly GameRegistryStatus[]> = {
  CLAIMED: ["IN_PRODUCTION", "ABANDONED"],
  IN_PRODUCTION: ["WAITING_FOR_QA", "ABANDONED"],
  WAITING_FOR_QA: ["WAITING_FOR_HUMAN", "IN_PRODUCTION", "ABANDONED"],
  WAITING_FOR_HUMAN: ["READY_FOR_PACKAGING", "IN_PRODUCTION", "WAITING_FOR_QA", "ABANDONED"],
  READY_FOR_PACKAGING: ["RELEASE_SUBMITTED", "IN_PRODUCTION", "ABANDONED"],
  RELEASE_SUBMITTED: ["PUBLISHED", "IN_PRODUCTION", "ABANDONED"],
  PUBLISHED: ["ABANDONED"],
  ABANDONED: ["CLAIMED"],
};

export type GameRegistryStatus = (typeof GAME_REGISTRY_STATUSES)[number];

export type GameRegistryRecord = {
  candidateId: string;
  gameIdentityKey: string;
  reportId: string;
  reportTitle: string;
  periodLabel: string;
  title: string;
  titleZh: string;
  route: string;
  category: string;
  market: string;
  deviceId: string | null;
  agentId: string | null;
  status: GameRegistryStatus | null;
  repository: string | null;
  h5Url: string | null;
  auditReportUrl: string | null;
  releaseStatus: string | null;
  note: string | null;
  claimedAt: string | null;
  updatedAt: string | null;
};

type RegistryRow = {
  candidate_id: string;
  game_identity_key: string;
  report_id: string;
  device_id: string;
  agent_id: string;
  status: string;
  repository: string | null;
  h5_url: string | null;
  audit_report_url: string | null;
  release_status: string | null;
  note: string | null;
  claimed_at: string;
  updated_at: string;
};

export type RegistryCandidate = Awaited<ReturnType<typeof listCandidateArchive>>[number];

function getDatabase(): D1Database {
  if (!env.DB) throw new Error("选品数据库尚未连接");
  return env.DB;
}

function getRegistryToken(): string | null {
  const value = (env as unknown as { GAME_REGISTRY_TOKEN?: string }).GAME_REGISTRY_TOKEN;
  return value?.trim() || null;
}

export function hasRegistryToken(): boolean {
  return Boolean(getRegistryToken());
}

export function isRegistryTokenValid(request: Request): boolean {
  const token = getRegistryToken();
  return Boolean(token && request.headers.get("X-Game-Registry-Token") === token);
}

export async function ensureGameRegistrySchema() {
  const db = getDatabase();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS game_registry (
      candidate_id TEXT PRIMARY KEY,
      game_identity_key TEXT NOT NULL UNIQUE,
      report_id TEXT NOT NULL,
      title TEXT NOT NULL,
      title_zh TEXT NOT NULL DEFAULT '',
      route TEXT NOT NULL,
      category TEXT NOT NULL,
      market TEXT NOT NULL,
      device_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      status TEXT NOT NULL,
      repository TEXT,
      h5_url TEXT,
      audit_report_url TEXT,
      release_status TEXT,
      note TEXT,
      claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS game_registry_status_idx ON game_registry(status, updated_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS game_registry_report_idx ON game_registry(report_id)"),
  ]);
}

export function buildGameIdentityKey(candidate: RegistryCandidate): string {
  const reference = candidate.references[0]?.storeUrl ?? candidate.references[0]?.url ?? "";
  return `game:${normalizeIdentityPart(candidate.title)}|ref:${normalizeIdentityPart(reference)}`;
}

export async function listGameRegistry(): Promise<GameRegistryRecord[]> {
  await ensureGameRegistrySchema();
  const [candidates, claims] = await Promise.all([
    listCandidateArchive({ productForm: "mobile_game", decision: "ROUTE_SELECTED" }),
    getDatabase().prepare("SELECT * FROM game_registry ORDER BY claimed_at DESC").all<RegistryRow>(),
  ]);
  const byCandidate = new Map(claims.results.map((row) => [row.candidate_id, row]));
  return candidates.map((candidate) => mapRecord(candidate, byCandidate.get(candidate.id) ?? null));
}

export async function claimGame(args: {
  candidateId: string;
  deviceId: string;
  agentId: string;
}): Promise<{ record: GameRegistryRecord; created: boolean }> {
  await ensureGameRegistrySchema();
  const candidate = await findClaimableCandidate(args.candidateId);
  if (!candidate) throw new RegistryError("该候选不是已入选的手机游戏，不能认领", 400);
  if (!args.deviceId.trim() || !args.agentId.trim()) throw new RegistryError("device_id 和 agent_id 不能为空", 400);

  const db = getDatabase();
  const existing = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ? OR game_identity_key = ?")
    .bind(candidate.id, buildGameIdentityKey(candidate)).all<RegistryRow>();
  const candidateClaim = existing.results.find((row) => row.candidate_id === candidate.id);
  const identityClaim = existing.results.find((row) => row.game_identity_key === buildGameIdentityKey(candidate));

  if (identityClaim && identityClaim.candidate_id !== candidate.id) {
    throw new RegistryError(`该游戏已经被候选 ${identityClaim.candidate_id} 认领`, 409, mapRecord(candidate, identityClaim));
  }
  if (candidateClaim && candidateClaim.status !== "ABANDONED") {
    if (candidateClaim.device_id !== args.deviceId) {
      throw new RegistryError(`该游戏已被 ${candidateClaim.device_id} 认领`, 409, mapRecord(candidate, candidateClaim));
    }
    return { record: mapRecord(candidate, candidateClaim), created: false };
  }

  if (candidateClaim?.status === "ABANDONED") {
    await db.prepare(`UPDATE game_registry
      SET device_id = ?, agent_id = ?, status = 'CLAIMED', claimed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP, note = NULL
      WHERE candidate_id = ?`).bind(args.deviceId.trim(), args.agentId.trim(), candidate.id).run();
  } else {
    try {
      await db.prepare(`INSERT INTO game_registry (
        candidate_id, game_identity_key, report_id, title, title_zh, route, category, market,
        device_id, agent_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CLAIMED')`).bind(
        candidate.id,
        buildGameIdentityKey(candidate),
        candidate.reportId,
        candidate.title,
        candidate.titleZh,
        candidate.route,
        candidate.category,
        candidate.market,
        args.deviceId.trim(),
        args.agentId.trim(),
      ).run();
    } catch (error) {
      const race = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ? OR game_identity_key = ?")
        .bind(candidate.id, buildGameIdentityKey(candidate)).all<RegistryRow>();
      const winner = race.results[0];
      if (winner) throw new RegistryError(`该游戏已被 ${winner.device_id} 认领`, 409, mapRecord(candidate, winner));
      throw error;
    }
  }

  const row = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?").bind(candidate.id).first<RegistryRow>();
  if (!row) throw new Error("认领写入后没有找到登记记录");
  return { record: mapRecord(candidate, row), created: true };
}

export async function updateGameRegistry(args: {
  candidateId: string;
  deviceId: string;
  status: GameRegistryStatus;
  repository?: string | null;
  h5Url?: string | null;
  auditReportUrl?: string | null;
  releaseStatus?: string | null;
  note?: string | null;
}) {
  await ensureGameRegistrySchema();
  const db = getDatabase();
  const current = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?").bind(args.candidateId).first<RegistryRow>();
  if (!current) throw new RegistryError("找不到认领记录", 404);
  if (current.device_id !== args.deviceId) throw new RegistryError(`该游戏由 ${current.device_id} 认领，不能由当前设备更新`, 409);

  const currentStatus = current.status as GameRegistryStatus;
  if (currentStatus !== args.status && !ALLOWED_STATUS_TRANSITIONS[currentStatus].includes(args.status)) {
    throw new RegistryError(`不允许从 ${currentStatus} 直接变更为 ${args.status}，请按生产流程推进`, 409);
  }
  if (args.status === "WAITING_FOR_HUMAN" && !args.auditReportUrl && !current.audit_report_url) {
    throw new RegistryError("进入人工检查前必须先提供验收报告链接", 400);
  }
  if (args.status === "READY_FOR_PACKAGING" && currentStatus !== "WAITING_FOR_HUMAN") {
    throw new RegistryError("只有人工检查阶段的项目才能标记为可打包", 409);
  }
  if (args.status === "RELEASE_SUBMITTED" && currentStatus !== "READY_FOR_PACKAGING") {
    throw new RegistryError("只有人工放行后的项目才能提交上架", 409);
  }
  if (args.status === "PUBLISHED" && currentStatus !== "RELEASE_SUBMITTED") {
    throw new RegistryError("只有已提交上架的项目才能标记为已发布", 409);
  }

  await db.prepare(`UPDATE game_registry SET
    status = ?, repository = COALESCE(?, repository), h5_url = COALESCE(?, h5_url),
    audit_report_url = COALESCE(?, audit_report_url), release_status = COALESCE(?, release_status),
    note = COALESCE(?, note), updated_at = CURRENT_TIMESTAMP
    WHERE candidate_id = ?`).bind(
    args.status,
    args.repository ?? null,
    args.h5Url ?? null,
    args.auditReportUrl ?? null,
    args.releaseStatus ?? null,
    args.note ?? null,
    args.candidateId,
  ).run();
  return getGameRegistryRecord(args.candidateId);
}

export async function getGameRegistryRecord(candidateId: string): Promise<GameRegistryRecord | null> {
  const candidate = (await listCandidateArchive({ productForm: "mobile_game", decision: "ROUTE_SELECTED" }))
    .find((item) => item.id === candidateId);
  const row = await getDatabase().prepare("SELECT * FROM game_registry WHERE candidate_id = ?").bind(candidateId).first<RegistryRow>();
  return candidate && row ? mapRecord(candidate, row) : null;
}

export async function notifyGameClaim(record: GameRegistryRecord, origin: string): Promise<boolean> {
  const webhook = (env as unknown as { FEISHU_SELECTION_WEBHOOK_URL?: string }).FEISHU_SELECTION_WEBHOOK_URL?.trim();
  if (!webhook) return false;
  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        msg_type: "text",
        content: {
          text: [
            "游戏已认领",
            `游戏：${record.titleZh || record.title}`,
            `电脑：${record.deviceId}`,
            `Agent：${record.agentId}`,
            `状态：${record.status}`,
            `来源报告：${record.reportTitle}`,
            `登记表：${new URL("/game-registry", origin).toString()}`,
          ].join("\n"),
        },
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export class RegistryError extends Error {
  constructor(message: string, public readonly status: number, public readonly record?: GameRegistryRecord) {
    super(message);
  }
}

async function findClaimableCandidate(candidateId: string) {
  return (await listCandidateArchive({ productForm: "mobile_game", decision: "ROUTE_SELECTED" }))
    .find((candidate) => candidate.id === candidateId) ?? null;
}

function mapRecord(candidate: RegistryCandidate, row: RegistryRow | null): GameRegistryRecord {
  return {
    candidateId: candidate.id,
    gameIdentityKey: row?.game_identity_key ?? buildGameIdentityKey(candidate),
    reportId: candidate.reportId,
    reportTitle: candidate.reportTitle,
    periodLabel: candidate.periodLabel,
    title: candidate.title,
    titleZh: candidate.titleZh,
    route: candidate.route,
    category: candidate.category,
    market: candidate.market,
    deviceId: row?.device_id ?? null,
    agentId: row?.agent_id ?? null,
    status: row ? row.status as GameRegistryStatus : null,
    repository: row?.repository ?? null,
    h5Url: row?.h5_url ?? null,
    auditReportUrl: row?.audit_report_url ?? null,
    releaseStatus: row?.release_status ?? null,
    note: row?.note ?? null,
    claimedAt: row?.claimed_at ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

function normalizeIdentityPart(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}
