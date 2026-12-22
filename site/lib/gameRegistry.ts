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

// The production token may only report progress. Human review owns release,
// abandonment, and every state after the review gate.
export const AUTOMATED_GAME_REGISTRY_STATUSES = [
  "IN_PRODUCTION",
  "WAITING_FOR_QA",
  "WAITING_FOR_HUMAN",
] as const;

export const PUBLISHING_GAME_REGISTRY_STATUSES = [
  "IN_PRODUCTION",
  "RELEASE_SUBMITTED",
  "PUBLISHED",
] as const;

const ALLOWED_STATUS_TRANSITIONS: Record<GameRegistryStatus, readonly GameRegistryStatus[]> = {
  CLAIMED: ["IN_PRODUCTION", "ABANDONED"],
  IN_PRODUCTION: ["WAITING_FOR_QA", "ABANDONED"],
  WAITING_FOR_QA: ["WAITING_FOR_HUMAN", "IN_PRODUCTION", "ABANDONED"],
  // Only the human-review endpoint may leave the review gate. This prevents
  // a production token from silently approving its own fix cycle.
  WAITING_FOR_HUMAN: ["READY_FOR_PACKAGING", "ABANDONED"],
  READY_FOR_PACKAGING: ["RELEASE_SUBMITTED", "IN_PRODUCTION", "ABANDONED"],
  RELEASE_SUBMITTED: ["PUBLISHED", "IN_PRODUCTION", "ABANDONED"],
  // Published is terminal. A correction is recorded as a new release event;
  // it must not erase the fact that this candidate was published.
  PUBLISHED: [],
  ABANDONED: ["CLAIMED"],
};

export type GameRegistryStatus = (typeof GAME_REGISTRY_STATUSES)[number];
export type AutomatedGameRegistryStatus = (typeof AUTOMATED_GAME_REGISTRY_STATUSES)[number];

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
  stage: string | null;
  checkpointId: string | null;
  deliveryCommit: string | null;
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
  stage: string | null;
  checkpoint_id: string | null;
  delivery_commit: string | null;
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

function getHumanReviewToken(): string | null {
  const value = (env as unknown as { GAME_HUMAN_REVIEW_TOKEN?: string }).GAME_HUMAN_REVIEW_TOKEN;
  return value?.trim() || null;
}

function getPublishingToken(): string | null {
  const value = (env as unknown as { GAME_PUBLISHING_TOKEN?: string }).GAME_PUBLISHING_TOKEN;
  return value?.trim() || null;
}

function getRegistryDeviceTokens(): Record<string, string> | null {
  const raw = (env as unknown as { GAME_REGISTRY_TOKENS_JSON?: string }).GAME_REGISTRY_TOKENS_JSON;
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    // A malformed per-device map must fail closed instead of falling back to
    // the legacy shared token and accidentally granting every device access.
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed).filter((entry): entry is [string, string] => {
      const [device, token] = entry;
      return Boolean(device.trim() && typeof token === "string" && token.trim());
    });
    if (!entries.length) return {};
    return Object.fromEntries(entries.map(([device, token]) => [device.trim(), token.trim()]));
  } catch {
    return {};
  }
}

export function hasRegistryToken(): boolean {
  return Boolean(getRegistryToken() || getRegistryDeviceTokens());
}

export function isPerDeviceRegistryTokenMode(): boolean {
  return getRegistryDeviceTokens() !== null;
}

export function isRegistryTokenValid(request: Request, deviceId?: string): boolean {
  const deviceTokens = getRegistryDeviceTokens();
  const presented = request.headers.get("X-Game-Registry-Token");
  if (deviceTokens) {
    // A device token must always be paired with its device identity. This
    // prevents one production computer from enumerating every other device's
    // registry state with its own token.
    if (!deviceId?.trim()) return false;
    return presented === deviceTokens[deviceId.trim()];
  }
  const token = getRegistryToken();
  return Boolean(token && presented === token);
}

export function hasHumanReviewToken(): boolean {
  return Boolean(getHumanReviewToken());
}

export function isHumanReviewTokenValid(request: Request): boolean {
  const token = getHumanReviewToken();
  return Boolean(token && request.headers.get("X-Game-Human-Review-Token") === token);
}

export function hasPublishingToken(): boolean {
  return Boolean(getPublishingToken());
}

export function isPublishingTokenValid(request: Request): boolean {
  const token = getPublishingToken();
  return Boolean(token && request.headers.get("X-Game-Publishing-Token") === token);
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
    db.prepare(`CREATE TABLE IF NOT EXISTS game_registry_identity_aliases (
      identity_key TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS game_registry_status_idx ON game_registry(status, updated_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS game_registry_report_idx ON game_registry(report_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS game_registry_identity_alias_candidate_idx ON game_registry_identity_aliases(candidate_id)"),
  ]);
  const columns = await db.prepare("PRAGMA table_info(game_registry)").all<{ name: string }>();
  const names = new Set(columns.results.map((column) => column.name));
  await ensureRegistryColumn(db, names, "stage");
  await ensureRegistryColumn(db, names, "checkpoint_id");
  await ensureRegistryColumn(db, names, "delivery_commit");
}

async function ensureRegistryColumn(db: D1Database, names: Set<string>, name: "stage" | "checkpoint_id" | "delivery_commit") {
  if (names.has(name)) return;
  try {
    await db.prepare(`ALTER TABLE game_registry ADD COLUMN ${name} TEXT`).run();
  } catch (error) {
    // Two first requests can initialize the older table concurrently. If the
    // other request won the ALTER, re-read the schema and continue; otherwise
    // surface the real migration failure instead of hiding it.
    const columns = await db.prepare("PRAGMA table_info(game_registry)").all<{ name: string }>();
    if (!columns.results.some((column) => column.name === name)) throw error;
  }
}

export function buildGameIdentityKey(candidate: RegistryCandidate): string {
  // Prefer a normalized store reference because it is a race-safe unique key
  // even when two reports use different titles for the same game. Fall back
  // to the title for candidates without a usable reference.
  const reference = candidate.references
    .map((item) => normalizeReferenceIdentity(item.storeUrl ?? item.url ?? ""))
    .filter(Boolean)
    .sort()[0];
  if (reference) return `ref:${reference}`;
  return `title:${normalizeIdentityPart(candidate.title)}`;
}

function buildGameIdentityAliasKeys(candidate: RegistryCandidate, storedIdentityKey?: string): string[] {
  const keys = new Set<string>();
  const title = normalizeIdentityPart(candidate.title);
  if (title) keys.add(`title:${title}`);
  if (storedIdentityKey?.trim()) keys.add(`key:${storedIdentityKey.trim()}`);
  for (const reference of candidate.references ?? []) {
    const normalized = normalizeReferenceIdentity(reference.storeUrl ?? reference.url ?? "");
    if (normalized) keys.add(`ref:${normalized}`);
  }
  return [...keys];
}

async function ensureIdentityAliases(
  db: D1Database,
  candidates: RegistryCandidate[],
  rows: RegistryRow[],
) {
  const statements = rows.flatMap((row) => {
    const candidate = candidates.find((item) => item.id === row.candidate_id);
    const titleCandidate = candidate ?? ({ title: row.title, references: [] } as RegistryCandidate);
    return buildGameIdentityAliasKeys(titleCandidate, row.game_identity_key).map((key) =>
      db.prepare(`INSERT OR IGNORE INTO game_registry_identity_aliases (identity_key, candidate_id)
        VALUES (?, ?)`).bind(key, row.candidate_id),
    );
  });
  for (let index = 0; index < statements.length; index += 50) {
    await db.batch(statements.slice(index, index + 50));
  }
}

async function findIdentityAliasOwner(
  db: D1Database,
  identityKeys: string[],
  excludedCandidateId: string,
): Promise<RegistryRow | null> {
  if (!identityKeys.length) return null;
  const placeholders = identityKeys.map(() => "?").join(", ");
  return db.prepare(`SELECT r.*
    FROM game_registry_identity_aliases a
    JOIN game_registry r ON r.candidate_id = a.candidate_id
    WHERE a.identity_key IN (${placeholders}) AND r.candidate_id <> ?
    ORDER BY r.claimed_at ASC
    LIMIT 1`).bind(...identityKeys, excludedCandidateId).first<RegistryRow>();
}

function buildLegacyGameIdentityKey(candidate: RegistryCandidate): string {
  const reference = candidate.references[0]?.storeUrl ?? candidate.references[0]?.url ?? "";
  return `game:${normalizeIdentityPart(candidate.title)}|ref:${normalizeIdentityPart(reference)}`;
}

export async function listGameRegistry(deviceId?: string): Promise<GameRegistryRecord[]> {
  await ensureGameRegistrySchema();
  const [candidates, claims] = await Promise.all([
    listCandidateArchive({ productForm: "mobile_game", decision: "ROUTE_SELECTED" }),
    getDatabase().prepare("SELECT * FROM game_registry ORDER BY claimed_at DESC").all<RegistryRow>(),
  ]);
  const byCandidate = new Map(claims.results.map((row) => [row.candidate_id, row]));
  const normalizedDeviceId = deviceId?.trim() || null;
  return candidates.map((candidate) => {
    const direct = byCandidate.get(candidate.id) ?? null;
    const identity = claims.results.find((row) =>
      row.status !== "ABANDONED"
      && isSameGameIdentity(
        candidate,
        row,
        buildGameIdentityKey(candidate),
        buildLegacyGameIdentityKey(candidate),
        candidates.find((item) => item.id === row.candidate_id),
      ),
    );
    if (normalizedDeviceId) {
      const ownClaim = identity?.device_id === normalizedDeviceId
        ? identity
        : direct?.status !== "ABANDONED" && direct?.device_id === normalizedDeviceId
          ? direct
          : null;
      // A production computer needs to see the open queue, but it must not
      // receive another device's assignment or repository details.
      if (ownClaim) return mapRecord(candidate, ownClaim);
      if (!direct && !identity) return mapRecord(candidate, null);
      return null;
    }
    if (direct) return mapRecord(candidate, direct);
    return mapRecord(candidate, identity);
  }).filter((record): record is GameRegistryRecord => record !== null);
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
  if (args.agentId.trim().toLowerCase() !== "codex") {
    throw new RegistryError("新批量游戏只能由 Codex 制作，不能使用 Google AI Studio、Muse 或其他 Agent", 400);
  }

  const db = getDatabase();
  const identityKey = buildGameIdentityKey(candidate);
  const legacyIdentityKey = buildLegacyGameIdentityKey(candidate);
  const allCandidates = await listCandidateArchive({ productForm: "mobile_game", decision: "ROUTE_SELECTED" });
  // Read all active claims before comparing identities. A later selection
  // report may change the title or add another store link, so filtering only
  // by today's identity key can let the same game through under a new key.
  // Include abandoned rows so a newly imported candidate cannot silently
  // recreate a game that was already abandoned under another candidate id.
  // The operator can reclaim the original candidate and keep the history.
  const existing = await db.prepare("SELECT * FROM game_registry")
    .all<RegistryRow>();
  await ensureIdentityAliases(db, allCandidates, existing.results);
  const identityAliasKeys = buildGameIdentityAliasKeys(candidate, identityKey);
  const candidateClaim = existing.results.find((row) => row.candidate_id === candidate.id);
  const identityClaim = existing.results.find((row) =>
    row.candidate_id !== candidate.id
    && row.status !== "ABANDONED"
    && isSameGameIdentity(candidate, row, identityKey, legacyIdentityKey, allCandidates.find((item) => item.id === row.candidate_id)));
  const abandonedIdentityClaim = existing.results.find((row) =>
    row.candidate_id !== candidate.id
    && row.status === "ABANDONED"
    && isSameGameIdentity(candidate, row, identityKey, legacyIdentityKey, allCandidates.find((item) => item.id === row.candidate_id)));
  const aliasClaim = await findIdentityAliasOwner(db, identityAliasKeys, candidate.id);

  if ((identityClaim ?? aliasClaim) && (identityClaim ?? aliasClaim)!.status !== "ABANDONED") {
    const owner = identityClaim ?? aliasClaim!;
    throw new RegistryError(`该游戏已经被候选 ${owner.candidate_id} 认领`, 409, mapRecord(candidate, owner));
  }
  const abandonedOwner = abandonedIdentityClaim ?? (aliasClaim?.status === "ABANDONED" ? aliasClaim : null);
  if (abandonedOwner) {
    throw new RegistryError(`该游戏曾被候选 ${abandonedOwner.candidate_id} 放弃，请重新使用原候选认领，避免丢失历史记录`, 409, mapRecord(candidate, abandonedOwner));
  }
  if (candidateClaim && candidateClaim.status !== "ABANDONED") {
    if (candidateClaim.agent_id.trim().toLowerCase() !== "codex") {
      throw new RegistryError("该项目是历史 Agent 记录，不能按新批量 Codex 流程继续认领", 409, mapRecord(candidate, candidateClaim));
    }
    if (candidateClaim.device_id !== args.deviceId) {
      throw new RegistryError(`该游戏已被 ${candidateClaim.device_id} 认领`, 409, mapRecord(candidate, candidateClaim));
    }
    return { record: mapRecord(candidate, candidateClaim), created: false };
  }

  if (candidateClaim?.status === "ABANDONED") {
    if (candidateClaim.repository) {
      throw new RegistryError(
        "该候选已经创建过游戏仓库，放弃后不能复用同一候选重开，以免覆盖历史过程；请保留旧仓库并选择新的候选",
        409,
        mapRecord(candidate, candidateClaim),
      );
    }
    const reclaimed = await db.prepare(`UPDATE game_registry
      SET device_id = ?, agent_id = ?, status = 'CLAIMED', stage = '已认领', checkpoint_id = NULL, claimed_at = CURRENT_TIMESTAMP,
          repository = NULL, h5_url = NULL, audit_report_url = NULL, release_status = NULL,
          updated_at = CURRENT_TIMESTAMP, note = NULL
      WHERE candidate_id = ? AND status = 'ABANDONED'`).bind(args.deviceId.trim(), args.agentId.trim(), candidate.id).run();
    if (!reclaimed.meta.changes) {
      const winner = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?")
        .bind(candidate.id).first<RegistryRow>();
      if (!winner) throw new RegistryError("认领状态发生变化，请重新读取候选后再试", 409);
      if (winner.device_id !== args.deviceId.trim()) {
        throw new RegistryError(`该游戏已被 ${winner.device_id} 认领`, 409, mapRecord(candidate, winner));
      }
      return { record: mapRecord(candidate, winner), created: false };
    }
  } else {
    try {
      const insertAliases = identityAliasKeys.map((key) => db.prepare(`INSERT INTO game_registry_identity_aliases (
        identity_key, candidate_id
      ) VALUES (?, ?)`).bind(key, candidate.id));
      const insertRegistry = db.prepare(`INSERT INTO game_registry (
        candidate_id, game_identity_key, report_id, title, title_zh, route, category, market,
        device_id, agent_id, status, stage
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CLAIMED', '已认领')`).bind(
        candidate.id,
        identityKey,
        candidate.reportId,
        candidate.title,
        candidate.titleZh,
        candidate.route,
        candidate.category,
        candidate.market,
        args.deviceId.trim(),
        args.agentId.trim(),
      );
      await db.batch([...insertAliases, insertRegistry]);
    } catch (error) {
      const aliasWinner = await findIdentityAliasOwner(db, identityAliasKeys, candidate.id);
      if (aliasWinner) {
        const reason = aliasWinner.status === "ABANDONED"
          ? `该游戏曾被候选 ${aliasWinner.candidate_id} 放弃，请重新使用原候选认领，避免丢失历史记录`
          : `该游戏已被 ${aliasWinner.device_id} 认领`;
        throw new RegistryError(reason, 409, mapRecord(candidate, aliasWinner));
      }
      const race = await db.prepare("SELECT * FROM game_registry")
        .all<RegistryRow>();
      const winner = race.results.find((row) =>
        row.candidate_id === candidate.id
        || row.game_identity_key === identityKey
        || row.game_identity_key === legacyIdentityKey
        || isSameGameIdentity(candidate, row, identityKey, legacyIdentityKey, allCandidates.find((item) => item.id === row.candidate_id)),
      );
      if (winner) {
        const reason = winner.status === "ABANDONED" && winner.candidate_id !== candidate.id
          ? `该游戏曾被候选 ${winner.candidate_id} 放弃，请重新使用原候选认领，避免丢失历史记录`
          : `该游戏已被 ${winner.device_id} 认领`;
        throw new RegistryError(reason, 409, mapRecord(candidate, winner));
      }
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
  stage?: string | null;
  checkpointId?: string | null;
  note?: string | null;
}) {
  await ensureGameRegistrySchema();
  const db = getDatabase();
  const current = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?").bind(args.candidateId).first<RegistryRow>();
  if (!current) throw new RegistryError("找不到认领记录", 404);
  if (current.device_id !== args.deviceId) throw new RegistryError(`该游戏由 ${current.device_id} 认领，不能由当前设备更新`, 409);
  const submittedRepository = normalizeGameRepository(args.repository);
  const currentRepository = normalizeGameRepository(current.repository);

  const currentStatus = current.status as GameRegistryStatus;
  let deliveryCommit: string | null = null;
  if (!GAME_REGISTRY_STATUSES.includes(currentStatus)) {
    throw new RegistryError(`登记表中的当前状态无效：${current.status}`, 409);
  }
  if (current.agent_id.trim().toLowerCase() !== "codex") {
    throw new RegistryError("该项目不是 Codex 生产记录，不能由新批量制作接口继续推进", 409);
  }
  if (currentStatus === "WAITING_FOR_HUMAN") {
    throw new RegistryError("项目正在等待人工检查，制作 Agent 不能继续修改；请等待人工批准或退回", 409);
  }
  if (currentStatus === "READY_FOR_PACKAGING" || currentStatus === "RELEASE_SUBMITTED" || currentStatus === "PUBLISHED" || currentStatus === "ABANDONED") {
    throw new RegistryError("项目已经越过制作人工检查门，制作 Agent 不能再修改中央状态；请使用人工检查或 Muse 上架接口", 409);
  }
  if (args.status === "CLAIMED") {
    throw new RegistryError("CLAIMED 只能通过认领接口产生，不能由制作进度接口写入", 403);
  }
  if (submittedRepository && currentRepository && submittedRepository !== currentRepository) {
    throw new RegistryError("制作 Agent 不能更换已登记的游戏仓库", 409);
  }
  normalizeGameRepository(submittedRepository || currentRepository);
  validatePublicUrl("H5 地址", args.h5Url);
  validatePublicUrl("验收报告地址", args.auditReportUrl);
  if (currentStatus !== args.status && !ALLOWED_STATUS_TRANSITIONS[currentStatus].includes(args.status)) {
    throw new RegistryError(`不允许从 ${currentStatus} 直接变更为 ${args.status}，请按生产流程推进`, 409);
  }
  if (args.status === "WAITING_FOR_HUMAN") {
    if (args.stage?.trim() !== "交付前整理" || !args.checkpointId?.trim()) {
      throw new RegistryError("进入人工检查前必须提交交付阶段的 checkpoint，不能只手工伪造链接", 400);
    }
    const missing = [
      ["repository", args.repository || current.repository],
      ["h5_url", args.h5Url || current.h5_url],
      ["audit_report_url", args.auditReportUrl || current.audit_report_url],
    ].filter(([, value]) => !String(value ?? "").trim()).map(([field]) => field);
    if (missing.length) {
      throw new RegistryError(`进入人工检查前资料不完整：缺少 ${missing.join(", ")}`, 400);
    }
    validateDeliveryLinks(
      submittedRepository || currentRepository,
      args.h5Url || current.h5_url,
      args.auditReportUrl || current.audit_report_url,
    );
    deliveryCommit = await assertHumanReviewEvidence(
      submittedRepository || currentRepository,
      args.candidateId,
      args.h5Url || current.h5_url,
      args.auditReportUrl || current.audit_report_url,
      args.checkpointId || current.checkpoint_id,
    );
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
  if (args.status !== "IN_PRODUCTION" && !submittedRepository && !currentRepository) {
    throw new RegistryError("提交上架状态前必须登记游戏仓库", 400);
  }

  const updated = await db.prepare(`UPDATE game_registry SET
    status = ?, repository = COALESCE(?, repository), h5_url = COALESCE(?, h5_url),
    audit_report_url = COALESCE(?, audit_report_url), release_status = COALESCE(?, release_status),
    stage = COALESCE(?, stage), checkpoint_id = COALESCE(?, checkpoint_id),
    delivery_commit = COALESCE(?, delivery_commit),
    note = COALESCE(?, note), updated_at = CURRENT_TIMESTAMP
    WHERE candidate_id = ? AND status = ?`).bind(
    args.status,
    submittedRepository,
    args.h5Url ?? null,
    args.auditReportUrl ?? null,
    args.releaseStatus ?? null,
    args.stage ?? null,
    args.checkpointId ?? null,
    deliveryCommit,
    args.note ?? null,
    args.candidateId,
    currentStatus,
  ).run();
  if (!updated.meta.changes) {
    throw new RegistryError("项目状态刚刚被其他操作更新，请重新读取后再试", 409);
  }
  return getGameRegistryRecord(args.candidateId);
}

export async function reviewGameRegistry(args: {
  candidateId: string;
  decision: "APPROVE" | "RETURN" | "ABANDON";
  repository?: string | null;
  note?: string | null;
}) {
  await ensureGameRegistrySchema();
  const db = getDatabase();
  const current = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?")
    .bind(args.candidateId)
    .first<RegistryRow>();
  if (!current) throw new RegistryError("找不到认领记录", 404);
  if (current.agent_id.trim().toLowerCase() !== "codex") {
    throw new RegistryError("人工检查接口只处理新批量 Codex 生产记录", 409);
  }
  const submittedRepository = normalizeGameRepository(args.repository);
  const currentRepository = normalizeGameRepository(current.repository);
  normalizeGameRepository(submittedRepository || currentRepository);
  if (submittedRepository && currentRepository && submittedRepository !== currentRepository) {
    throw new RegistryError("人工检查提交的仓库地址与登记表不一致", 409);
  }
  if (args.decision === "ABANDON") {
    if (current.status === "PUBLISHED") {
      throw new RegistryError("已发布项目不能通过人工检查接口放弃", 409);
    }
    const abandoned = await db.prepare(`UPDATE game_registry SET
      status = 'ABANDONED', note = COALESCE(?, note), updated_at = CURRENT_TIMESTAMP
      WHERE candidate_id = ? AND status = ?`).bind(args.note?.trim() || null, args.candidateId, current.status).run();
    if (!abandoned.meta.changes) {
      throw new RegistryError("项目状态刚刚被其他操作更新，请重新读取后再试", 409);
    }
    return getGameRegistryRecord(args.candidateId);
  }

  validatePublicUrl("H5 地址", current.h5_url);
  validatePublicUrl("验收报告地址", current.audit_report_url);

  if (current.status !== "WAITING_FOR_HUMAN") {
    throw new RegistryError(`当前状态是 ${current.status}，只有等待人工检查的项目才能批准或退回`, 409);
  }
  if (args.decision === "RETURN" && !args.note?.trim()) {
    throw new RegistryError("人工退回必须填写修复意见，Codex 需要依据它继续修复", 400);
  }
  let deliveryCommit: string | null = null;
  if (args.decision === "APPROVE") {
    const missing = [
      ["repository", args.repository || current.repository],
      ["h5_url", current.h5_url],
      ["audit_report_url", current.audit_report_url],
    ].filter(([, value]) => !String(value ?? "").trim()).map(([field]) => field);
    if (missing.length) {
      throw new RegistryError(`人工批准前资料不完整：缺少 ${missing.join(", ")}`, 400);
    }
    validateDeliveryLinks(submittedRepository || currentRepository, current.h5_url, current.audit_report_url);
    deliveryCommit = await assertHumanReviewEvidence(
      submittedRepository || currentRepository,
      args.candidateId,
      current.h5_url,
      current.audit_report_url,
      current.checkpoint_id,
    );
  }

  const nextStatus = args.decision === "APPROVE"
    ? "READY_FOR_PACKAGING"
    : "IN_PRODUCTION";
  const nextStage = args.decision === "APPROVE"
    ? "人工已批准，等待 Muse 打包"
    : "人工退回，等待 Codex 修复";
  const reviewed = await db.prepare(`UPDATE game_registry SET
    status = ?, repository = COALESCE(?, repository), note = COALESCE(?, note),
    stage = ?, delivery_commit = COALESCE(?, delivery_commit),
    updated_at = CURRENT_TIMESTAMP
    WHERE candidate_id = ? AND status = ?`).bind(
    nextStatus,
    submittedRepository,
    args.note?.trim() || null,
    nextStage,
    deliveryCommit,
    args.candidateId,
    current.status,
  ).run();
  if (!reviewed.meta.changes) {
    throw new RegistryError("项目状态刚刚被其他操作更新，请重新读取后再试", 409);
  }
  return getGameRegistryRecord(args.candidateId);
}

export async function updatePublishingGameRegistry(args: {
  candidateId: string;
  status: "IN_PRODUCTION" | "RELEASE_SUBMITTED" | "PUBLISHED";
  repository?: string | null;
  releaseStatus?: string | null;
  note?: string | null;
}) {
  await ensureGameRegistrySchema();
  const db = getDatabase();
  const current = await db.prepare("SELECT * FROM game_registry WHERE candidate_id = ?")
    .bind(args.candidateId)
    .first<RegistryRow>();
  if (!current) throw new RegistryError("找不到认领记录", 404);
  const submittedRepository = normalizeGameRepository(args.repository);
  const currentRepository = normalizeGameRepository(current.repository);
  normalizeGameRepository(submittedRepository || currentRepository);
  if (submittedRepository && currentRepository && submittedRepository !== currentRepository) {
    throw new RegistryError("上架提交的仓库地址与登记表不一致", 409);
  }

  const currentStatus = current.status as GameRegistryStatus;
  if (!GAME_REGISTRY_STATUSES.includes(currentStatus)) {
    throw new RegistryError(`登记表中的当前状态无效：${current.status}`, 409);
  }
  if (current.agent_id.trim().toLowerCase() !== "codex") {
    throw new RegistryError("上架流程只支持新批量 Codex 生产记录", 409);
  }
  const publishingTransitions: Record<GameRegistryStatus, readonly GameRegistryStatus[]> = {
    CLAIMED: [],
    // Muse must never be able to operate on a project that has not crossed
    // the human review gate. A same-status update from IN_PRODUCTION would
    // otherwise provide a silent way to start publishing early.
    IN_PRODUCTION: [],
    WAITING_FOR_QA: [],
    WAITING_FOR_HUMAN: [],
    READY_FOR_PACKAGING: ["IN_PRODUCTION", "RELEASE_SUBMITTED"],
    RELEASE_SUBMITTED: ["IN_PRODUCTION", "PUBLISHED"],
    PUBLISHED: ["PUBLISHED"],
    ABANDONED: [],
  };
  if (!publishingTransitions[currentStatus].includes(args.status)) {
    throw new RegistryError(`不允许从 ${currentStatus} 直接变更为 ${args.status}，请按发布流程推进`, 409);
  }
  if (args.status !== "IN_PRODUCTION" && !submittedRepository && !currentRepository) {
    throw new RegistryError("提交上架或标记已发布前必须登记游戏仓库", 400);
  }

  if ((args.status === "RELEASE_SUBMITTED" || args.status === "PUBLISHED") && !args.releaseStatus?.trim()) {
    throw new RegistryError("提交上架或标记已发布时必须填写平台状态，便于追溯实际结果", 400);
  }

  if (args.status === "PUBLISHED") {
    if (currentStatus === "PUBLISHED" && args.releaseStatus?.trim() !== current.release_status?.trim()) {
      throw new RegistryError("已发布项目只能重复提交相同的平台状态，不能覆盖已有发布结果", 409);
    }
    await assertPublishedRepositoryEvidence(
      submittedRepository || currentRepository,
      args.candidateId,
      args.releaseStatus?.trim() ?? "",
      current.delivery_commit,
    );
  }

  const stage = args.status === "IN_PRODUCTION"
    ? "Muse 反馈平台问题，等待 Codex 修复"
    : args.status === "RELEASE_SUBMITTED" ? "Muse 已提交平台审核" : "平台已发布";
  if ((args.status === "RELEASE_SUBMITTED" || args.status === "PUBLISHED") && !args.releaseStatus?.trim()) {
    throw new RegistryError("提交上架或标记已发布时必须填写平台状态，便于追溯实际结果", 400);
  }
  const updated = await db.prepare(`UPDATE game_registry SET
    status = ?, repository = COALESCE(?, repository), release_status = COALESCE(?, release_status),
    stage = ?, note = COALESCE(?, note), updated_at = CURRENT_TIMESTAMP
    WHERE candidate_id = ? AND status = ?`).bind(
    args.status,
    submittedRepository,
    args.releaseStatus?.trim() || null,
    stage,
    args.note?.trim() || null,
    args.candidateId,
    currentStatus,
  ).run();
  if (!updated.meta.changes) {
    throw new RegistryError("项目状态刚刚被其他操作更新，请重新读取后再试", 409);
  }
  return getGameRegistryRecord(args.candidateId);
}

const REQUIRED_PUBLISHED_FILES = [
  "game-production.json",
  "docs/design/GDD-final.md",
  "docs/release/release-record.md",
  "docs/experience/game-production.md",
  "docs/experience/gdd-experience.md",
  "docs/experience/muse-release.md",
  "docs/data-recovery/manifest.json",
  "docs/data-recovery/events.jsonl",
  "docs/data-recovery/checkpoints.jsonl",
  "docs/data-recovery/attempts.md",
  "docs/data-recovery/production-state.json",
] as const;

const REQUIRED_HUMAN_REVIEW_FILES = [
  "game-production.json",
  "docs/design/GDD-v1.md",
  "docs/design/GDD.md",
  "docs/design/selected-direction.md",
  "docs/design/CHANGELOG.md",
  "docs/design/GDD-final.md",
  "docs/experience/game-production.md",
  "docs/experience/gdd-experience.md",
  "docs/data-recovery/manifest.json",
  "docs/data-recovery/events.jsonl",
  "docs/data-recovery/checkpoints.jsonl",
  "docs/data-recovery/attempts.md",
  "docs/data-recovery/production-state.json",
] as const;

type GitHubTreeEntry = { path?: string; type?: string; size?: number };

async function readGitHubTree(repositoryPath: string): Promise<Map<string, number>> {
  const apiUrl = `https://api.github.com/repos/${repositoryPath}/git/trees/main?recursive=1`;
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "1add2-game-studio-selection-system",
      },
    });
  } catch (error) {
    throw new RegistryError(`无法读取游戏仓库的 main 分支文件树：${error instanceof Error ? error.message : "网络错误"}`, 502);
  }
  if (!response.ok) {
    throw new RegistryError(`无法读取游戏仓库的 main 分支文件树（GitHub HTTP ${response.status}）`, 502);
  }
  const payload = await response.json() as { truncated?: boolean; tree?: GitHubTreeEntry[] };
  if (payload.truncated) {
    throw new RegistryError("游戏仓库文件树过大，无法完整核对流程证据；请先减少仓库中的无关文件", 409);
  }
  return new Map(
    (payload.tree ?? [])
      .filter((entry) => entry.type === "blob" && typeof entry.path === "string")
      .map((entry) => [entry.path as string, Number(entry.size ?? 0)]),
  );
}

function getRepositoryPath(repository: string): string {
  const normalized = normalizeGameRepository(repository);
  if (!normalized) throw new RegistryError("游戏仓库必须是有效的 GitHub HTTPS 地址", 400);
  return normalized.replace(/^https:\/\/github\.com\//i, "");
}

function getAuditReportPath(repositoryPath: string, auditReportUrl: string): string {
  let url: URL;
  try {
    url = new URL(auditReportUrl);
  } catch {
    throw new RegistryError("验收报告地址无效，不能核对仓库证据", 400);
  }
  const prefix = `/1add2gamestudio/${repositoryPath.split("/")[1]}/blob/main/`;
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw new RegistryError("验收报告地址包含无效编码，不能核对仓库证据", 400);
  }
  const lowerPathname = pathname.toLowerCase();
  const lowerPrefix = prefix.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.hostname.toLowerCase() !== "github.com" ||
    !lowerPathname.startsWith(lowerPrefix) ||
    !lowerPathname.startsWith(`${lowerPrefix}docs/qa/`) ||
    pathname.includes("..") ||
    !pathname.toLowerCase().endsWith(".md")
  ) {
    throw new RegistryError("验收报告地址必须指向当前游戏仓库 main 分支 docs/qa 下的 Markdown 文件", 400);
  }
  return pathname.slice(prefix.length);
}

function assertAuditReportReady(text: string) {
  for (const section of ["A. 核心玩法", "B. 新手体验", "C. 内容与数值", "D. 存档与异常场景", "E. 表现与素材", "F. 性能与稳定性", "G. 商业化", "H. 上架与营销准备"]) {
    if (!text.includes(section)) throw new RegistryError(`验收报告缺少检查部分：${section}`, 409);
  }
  const scores = new Map<number, number | null>();
  let currentItem: number | null = null;
  for (const line of text.split(/\r?\n/)) {
    const item = line.match(/^\s*(?:[-*]\s*)?(?:\*{0,2})?(\d{1,2})(?:[.、)]|\s)(?:\*{0,2})?/);
    if (item) {
      const number = Number(item[1]);
      currentItem = number >= 1 && number <= 31 ? number : null;
    }
    if (currentItem === null) continue;
    const score = line.match(/(?:得分|评分|分数)\s*[:：]\s*(N\/?A|[0-5](?:\.\d+)?)/i);
    if (!score) continue;
    scores.set(currentItem, /^N\/?A$/i.test(score[1]) ? null : Number(score[1]));
  }
  const missingScores = Array.from({ length: 31 }, (_, index) => index + 1).filter((number) => !scores.has(number));
  if (missingScores.length) {
    throw new RegistryError(`验收报告缺少第 ${missingScores.join(", ")} 项的得分或 N/A`, 409);
  }
  for (const requiredText of ["第三方 SDK 与数据收集清单", "平均分", "最低分", "阻断项", "下一步修复顺序"]) {
    if (!text.includes(requiredText)) throw new RegistryError(`验收报告缺少必备部分：${requiredText}`, 409);
  }
  const conclusions = [...text.matchAll(/^\s*\*{0,2}(READY_FOR_PACKAGING|HOLD_FOR_FIX|BLOCKED)\*{0,2}\s*$/gim)];
  if (!conclusions.length || conclusions.at(-1)?.[1] !== "READY_FOR_PACKAGING") {
    throw new RegistryError("验收报告最终结论不是 READY_FOR_PACKAGING，不能进入人工放行", 409);
  }
  const numericScores = Array.from(scores.values()).filter((score): score is number => score !== null);
  if (!numericScores.length) throw new RegistryError("验收报告没有可计算的数值评分", 409);
  if (numericScores.some((score) => score < 0 || score > 5)) {
    throw new RegistryError("验收报告存在超出 0 到 5 分范围的评分", 409);
  }
  const calculatedAverage = numericScores.reduce((sum, score) => sum + score, 0) / numericScores.length;
  const belowThree = numericScores.filter((score) => score < 3).length;
  const belowFour = numericScores.filter((score) => score < 4).length;
  if (belowThree > 0 || belowFour > 1 || calculatedAverage < 4) {
    throw new RegistryError(`验收报告评分门禁未通过：平均分 ${calculatedAverage.toFixed(2)}，低于 3 分 ${belowThree} 项，低于 4 分 ${belowFour} 项`, 409);
  }
  const average = text.match(/^\s*(?:[-*]\s*)?(?:\*{0,2})平均分\s*[:：]\s*([0-5](?:\.\d+)?)/m);
  if (!average || Number(average[1]) < 4 || Number(average[1]) > 5 || Math.abs(Number(average[1]) - calculatedAverage) > 0.06) {
    throw new RegistryError("验收报告平均分不足 4 分或无法读取，不能进入人工放行", 409);
  }
}

async function assertOfficialProductionSystemCommit(commit: string) {
  if (!/^[0-9a-f]{40}$/i.test(commit)) {
    throw new RegistryError("game-production.json 缺少有效的生产系统 commit", 409);
  }
  const response = await fetch(`https://api.github.com/repos/1add2gamestudio/game-production-system/commits/${commit}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "1add2-game-studio-selection-system",
    },
  });
  if (!response.ok) {
    throw new RegistryError("game-production.json 的生产系统 commit 不属于官方 game-production-system 仓库", 409);
  }
  // A commit on an unrelated branch is not an approved production-system
  // version. The comparison must show that main is the same commit or a
  // descendant of it.
  const comparison = await fetch(`https://api.github.com/repos/1add2gamestudio/game-production-system/compare/${commit}...main`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "1add2-game-studio-selection-system",
    },
  });
  if (!comparison.ok) {
    throw new RegistryError("game-production.json 的生产系统 commit 不在官方 game-production-system/main 历史中", 409);
  }
  const comparisonPayload = await comparison.json() as { status?: string };
  if (comparisonPayload.status !== "ahead" && comparisonPayload.status !== "identical") {
    throw new RegistryError("game-production.json 的生产系统 commit 不在官方 game-production-system/main 历史中", 409);
  }
}

async function assertDeliveryCommitIsCurrent(repositoryPath: string, deliveryCommit: string) {
  if (!/^[0-9a-f]{40}$/i.test(deliveryCommit)) {
    throw new RegistryError("生产状态缺少有效的人工验收版本 commit", 409);
  }
  const response = await fetch(`https://api.github.com/repos/${repositoryPath}/commits/main`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "1add2-game-studio-selection-system",
    },
  });
  if (!response.ok) {
    throw new RegistryError(`无法读取游戏仓库 main 分支版本（GitHub HTTP ${response.status}）`, 502);
  }
  const payload = await response.json() as {
    sha?: string;
    parents?: Array<{ sha?: string }>;
  };
  // delivery_commit is the deployed game/evidence commit. The next commit is
  // the production-state transition, so no code or asset commit may appear
  // while the project is waiting for human review.
  if (
    payload.sha?.toLowerCase() === deliveryCommit.toLowerCase() ||
    payload.parents?.length !== 1 ||
    payload.parents[0]?.sha?.toLowerCase() !== deliveryCommit.toLowerCase()
  ) {
    throw new RegistryError("等待人工检查期间游戏仓库发生了未登记的版本变化，请重新验收并发布 H5", 409);
  }
}

async function assertHumanReviewEvidence(
  repository: string | null,
  candidateId: string,
  h5Url: string | null | undefined,
  auditReportUrl: string | null | undefined,
  expectedCheckpointId: string | null | undefined,
): Promise<string> {
  if (!repository || !h5Url || !auditReportUrl || !expectedCheckpointId?.trim()) {
    throw new RegistryError("进入人工检查前必须同时提供游戏仓库、H5 地址和验收报告地址", 400);
  }
  const repositoryPath = getRepositoryPath(repository);
  const files = await readGitHubTree(repositoryPath);
  const missing = REQUIRED_HUMAN_REVIEW_FILES.filter((path) => !files.has(path) || (files.get(path) ?? 0) <= 0);
  if (missing.length) {
    throw new RegistryError(`游戏仓库 main 缺少人工验收证据：${missing.join(", ")}`, 409);
  }

  const metadataText = await readPublishedEvidenceFile(repositoryPath, "game-production.json");
  let metadata: { candidate_id?: unknown; repository?: unknown; production_agent?: unknown; production_system_commit?: unknown };
  try {
    metadata = JSON.parse(metadataText) as typeof metadata;
  } catch {
    throw new RegistryError("game-production.json 不是合法 JSON，不能进入人工检查", 409);
  }
  if (
    metadata.candidate_id !== candidateId ||
    metadata.production_agent !== "Codex" ||
    typeof metadata.repository !== "string" ||
    normalizeGameRepository(metadata.repository) !== repository
  ) {
    throw new RegistryError("game-production.json 与当前候选、仓库或 Codex 生产身份不一致", 409);
  }
  await assertOfficialProductionSystemCommit(String(metadata.production_system_commit ?? ""));

  const stateText = await readPublishedEvidenceFile(repositoryPath, "docs/data-recovery/production-state.json");
  let state: {
    status?: unknown;
    central_status?: unknown;
    next_stage?: unknown;
    checkpoint_id?: unknown;
    delivery_commit?: unknown;
    h5_url?: unknown;
    audit_report_url?: unknown;
  };
  try {
    state = JSON.parse(stateText) as typeof state;
  } catch {
    throw new RegistryError("docs/data-recovery/production-state.json 不是合法 JSON，不能进入人工检查", 409);
  }
  const isCentralSyncRecovery =
    state.status === "blocked" &&
    state.note === "中央选品平台状态同步失败，禁止继续制作。";
  if (
    (state.status !== "waiting_for_human" && !isCentralSyncRecovery) ||
    state.central_status !== "WAITING_FOR_HUMAN" ||
    state.next_stage !== null ||
    state.checkpoint_id !== expectedCheckpointId.trim() ||
    String(state.h5_url ?? "").replace(/\/$/, "") !== h5Url.trim().replace(/\/$/, "") ||
    state.audit_report_url !== auditReportUrl.trim()
  ) {
    throw new RegistryError("游戏仓库尚未保存到等待人工检查的生产状态", 409);
  }
  const deliveryCommit = String(state.delivery_commit ?? "").trim();
  if (!/^[0-9a-f]{40}$/i.test(deliveryCommit)) {
    throw new RegistryError("生产状态缺少有效的人工验收版本 commit", 409);
  }
  await assertDeliveryCommitIsCurrent(repositoryPath, deliveryCommit);

  const auditPath = getAuditReportPath(repositoryPath, auditReportUrl);
  const auditText = await readPublishedEvidenceFile(repositoryPath, auditPath);
  assertAuditReportReady(auditText);

  let h5Response: Response;
  try {
    h5Response = await fetch(h5Url, { headers: { "user-agent": "1add2-game-studio-selection-system" } });
  } catch (error) {
    throw new RegistryError(`H5 地址无法访问：${error instanceof Error ? error.message : "网络错误"}`, 409);
  }
  if (!h5Response.ok) {
    throw new RegistryError(`H5 地址无法访问（HTTP ${h5Response.status}），不能进入人工检查`, 409);
  }
  return deliveryCommit.toLowerCase();
}

async function assertPublishedRepositoryEvidence(
  repository: string | null,
  candidateId: string,
  releaseStatus: string,
  expectedDeliveryCommit: string | null,
) {
  if (!repository) throw new RegistryError("标记已发布前必须登记游戏仓库", 400);
  const repositoryPath = getRepositoryPath(repository);
  const files = await readGitHubTree(repositoryPath);
  const missing = REQUIRED_PUBLISHED_FILES.filter((path) => !files.has(path) || (files.get(path) ?? 0) <= 0);
  if (missing.length) {
    throw new RegistryError(`游戏仓库 main 缺少发布完成证据：${missing.join(", ")}`, 409);
  }

  const metadataText = await readPublishedEvidenceFile(repositoryPath, "game-production.json");
  let metadata: { candidate_id?: unknown; repository?: unknown; production_agent?: unknown; production_system_commit?: unknown };
  try {
    metadata = JSON.parse(metadataText) as typeof metadata;
  } catch {
    throw new RegistryError("game-production.json 不是合法 JSON，不能标记为已发布", 409);
  }
  if (
    metadata.candidate_id !== candidateId ||
    metadata.production_agent !== "Codex" ||
    typeof metadata.production_system_commit !== "string" ||
    typeof metadata.repository !== "string" ||
    normalizeGameRepository(metadata.repository) !== repository
  ) {
    throw new RegistryError("game-production.json 缺少有效的 Codex 生产身份、生产系统版本或仓库地址", 409);
  }
  await assertOfficialProductionSystemCommit(metadata.production_system_commit);

  const manifestText = await readPublishedEvidenceFile(repositoryPath, "docs/data-recovery/manifest.json");
  let manifest: { external_delivery_allowed?: unknown; training_allowed?: unknown; redaction_status?: unknown };
  try {
    manifest = JSON.parse(manifestText) as typeof manifest;
  } catch {
    throw new RegistryError("docs/data-recovery/manifest.json 不是合法 JSON，不能标记为已发布", 409);
  }
  if (
    manifest.external_delivery_allowed !== true ||
    manifest.training_allowed !== true ||
    manifest.redaction_status !== "已检查"
  ) {
    throw new RegistryError("数据回收 manifest 未同时确认外部交付、训练授权和脱敏检查，不能标记为已发布", 409);
  }

  const stateText = await readPublishedEvidenceFile(repositoryPath, "docs/data-recovery/production-state.json");
  let state: { status?: unknown; next_stage?: unknown; publication_status?: unknown; delivery_commit?: unknown };
  try {
    state = JSON.parse(stateText) as typeof state;
  } catch {
    throw new RegistryError("docs/data-recovery/production-state.json 不是合法 JSON，不能标记为已发布", 409);
  }
  if (state.status !== "published" || state.next_stage !== null || state.publication_status !== releaseStatus) {
    throw new RegistryError("游戏仓库没有与平台状态一致的已发布 production-state，不能标记为已发布", 409);
  }
  if (!expectedDeliveryCommit || String(state.delivery_commit ?? "").toLowerCase() !== expectedDeliveryCommit.toLowerCase()) {
    throw new RegistryError("已发布状态没有绑定到人工验收通过的游戏版本，不能标记为已发布", 409);
  }
  await assertOnlyReleaseEvidenceChanged(repositoryPath, expectedDeliveryCommit);
}

async function assertOnlyReleaseEvidenceChanged(repositoryPath: string, deliveryCommit: string) {
  if (!/^[0-9a-f]{40}$/i.test(deliveryCommit)) {
    throw new RegistryError("中央登记缺少有效的人工验收版本 commit", 409);
  }
  const response = await fetch(`https://api.github.com/repos/${repositoryPath}/compare/${deliveryCommit}...main`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "1add2-game-studio-selection-system",
    },
  });
  if (!response.ok) {
    throw new RegistryError(`无法核对人工验收版本之后的仓库变化（GitHub HTTP ${response.status}）`, 502);
  }
  const payload = await response.json() as {
    status?: string;
    files?: Array<{ filename?: string }>;
  };
  if (payload.status !== "ahead" && payload.status !== "identical") {
    throw new RegistryError("已发布仓库不是人工验收版本的后续版本，不能标记为已发布", 409);
  }
  // GitHub compare returns at most 300 changed files. Refuse to decide when
  // the response is truncated instead of silently allowing an unreviewed
  // game change outside the returned list.
  if (!Array.isArray(payload.files) || payload.files.length >= 300) {
    throw new RegistryError("人工验收版本之后的仓库变化过多，无法完整核对，不能标记为已发布", 409);
  }
  const allowedPrefixes = ["docs/release/", "docs/experience/", "docs/data-recovery/"];
  const unexpected = payload.files
    .map((file) => String(file.filename ?? "").replace(/\\/g, "/"))
    .filter((path) => !allowedPrefixes.some((prefix) => path.startsWith(prefix)));
  if (unexpected.length) {
    throw new RegistryError(`人工验收后禁止修改游戏代码、素材或配置：${unexpected.join(", ")}`, 409);
  }
}

async function readPublishedEvidenceFile(repositoryPath: string, path: string): Promise<string> {
  const response = await fetch(`https://raw.githubusercontent.com/${repositoryPath}/main/${path}`, {
    headers: { "user-agent": "1add2-game-studio-selection-system" },
  });
  if (!response.ok) {
    throw new RegistryError(`无法读取游戏仓库的 ${path}（GitHub HTTP ${response.status}）`, 502);
  }
  return response.text();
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
    stage: row?.stage ?? null,
    checkpointId: row?.checkpoint_id ?? null,
    deliveryCommit: row?.delivery_commit ?? null,
    note: row?.note ?? null,
    claimedAt: row?.claimed_at ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

function normalizeIdentityPart(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

function isSameGameIdentity(
  candidate: RegistryCandidate,
  row: RegistryRow,
  identityKey: string,
  legacyIdentityKey: string,
  claimedCandidate?: RegistryCandidate,
): boolean {
  if (row.game_identity_key === identityKey || row.game_identity_key === legacyIdentityKey) return true;
  const candidateTitle = normalizeIdentityPart(candidate.title);
  // A later report may use a different store URL or a slightly different
  // identity key. An exact normalized title is a conservative duplicate gate
  // for this small internal registry; avoiding duplicate production is safer
  // than allowing two computers to build the same named game.
  if (normalizeIdentityPart(row.title) === candidateTitle) return true;
  const candidateReferences = new Set(
    candidate.references
      .map((reference) => normalizeReferenceIdentity(reference.storeUrl ?? reference.url ?? ""))
      .filter(Boolean),
  );
  const claimedReferences = new Set(
    (claimedCandidate?.references ?? [])
      .map((reference) => normalizeReferenceIdentity(reference.storeUrl ?? reference.url ?? ""))
      .filter(Boolean),
  );
  if (candidateReferences.size > 0 && claimedReferences.size > 0) {
    for (const reference of candidateReferences) {
      if (claimedReferences.has(reference)) return true;
    }
  }
  if (candidateReferences.size > 0 && row.game_identity_key.startsWith("refs:")) {
    const storedReferences = row.game_identity_key.slice("refs:".length).split("|").filter(Boolean);
    if (storedReferences.some((reference) => candidateReferences.has(reference))) return true;
  }
  if (candidateReferences.size > 0 && row.game_identity_key.startsWith("ref:")) {
    if (candidateReferences.has(row.game_identity_key.slice("ref:".length))) return true;
  }
  if (candidateReferences.size > 0 && row.game_identity_key.startsWith("game:")) {
    const legacyReference = row.game_identity_key.split("|ref:")[1] ?? "";
    if (candidateReferences.has(normalizeReferenceIdentity(legacyReference))) return true;
  }
  if (candidateReferences.size > 0) return false;

  if (row.game_identity_key === `title:${candidateTitle}`) return true;
  if (row.game_identity_key.startsWith("game:")) {
    const legacyTitle = row.game_identity_key.slice("game:".length).split("|ref:")[0];
    return legacyTitle === candidateTitle;
  }
  return false;
}

function normalizeReferenceIdentity(value: string): string {
  if (!value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol)) return normalizeIdentityPart(value);
    url.hash = "";
    url.search = "";
    url.hostname = url.hostname.toLowerCase();
    url.pathname = url.pathname.replace(/\/+/g, "/").replace(/\/$/, "");
    return url.toString().replace(/\/$/, "");
  } catch {
    return normalizeIdentityPart(value);
  }
}

function normalizeGameRepository(repository?: string | null): string | null {
  if (!repository?.trim()) return null;
  let url: URL;
  try {
    url = new URL(repository.trim());
  } catch {
    throw new RegistryError("游戏仓库必须是有效的 GitHub HTTPS 地址", 400);
  }
  const pathParts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  if (
    url.protocol !== "https:"
    || url.hostname.toLowerCase() !== "github.com"
    || url.port
    || url.username
    || url.password
    || url.search
    || url.hash
    || pathParts.length !== 2
    || pathParts[0].toLowerCase() !== "1add2gamestudio"
    || pathParts[1].toLowerCase() === "game-production-system"
  ) {
    throw new RegistryError("游戏仓库必须属于 GitHub 组织 1add2gamestudio，且不能是 game-production-system", 400);
  }
  return `https://github.com/${pathParts[0].toLowerCase()}/${pathParts[1].toLowerCase()}`;
}

function validateDeliveryLinks(repository: string | null, h5Url?: string | null, auditReportUrl?: string | null) {
  if (!repository) throw new RegistryError("人工检查前必须先登记游戏仓库", 400);
  const repositoryParts = repository.replace(/^https:\/\/github\.com\//i, "").split("/");
  const repositoryName = repositoryParts[1];
  const expectedH5Path = `/${repositoryName}/`;
  const expectedAuditPrefix = `/1add2gamestudio/${repositoryName}/blob/main/docs/qa/`;
  const h5 = validatePublicUrl("H5 地址", h5Url, true);
  const audit = validatePublicUrl("验收报告地址", auditReportUrl, true);
  if (
    h5.protocol !== "https:" ||
    h5.hostname.toLowerCase() !== "1add2gamestudio.github.io"
    || h5.pathname.replace(/\/+$/, "/") !== expectedH5Path
    || h5.search
    || h5.hash
  ) {
    throw new RegistryError(`H5 地址必须是当前游戏仓库对应的 GitHub Pages 地址：https://1add2gamestudio.github.io/${repositoryName}/`, 400);
  }
  if (
    audit.protocol !== "https:" ||
    audit.hostname.toLowerCase() !== "github.com"
    || audit.pathname.toLowerCase().replace(/\/+$/, "") !== audit.pathname
    || !audit.pathname.toLowerCase().startsWith(expectedAuditPrefix)
    || audit.search
    || audit.hash
  ) {
    throw new RegistryError("验收报告地址必须是当前游戏仓库 main 分支 docs/qa 下的 GitHub 链接", 400);
  }
}

function validatePublicUrl(label: string, value?: string | null, required = false) {
  if (!value?.trim()) {
    if (required) throw new RegistryError(`${label}必须是有效的 HTTP(S) 地址`, 400);
    return;
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new RegistryError(`${label}必须是有效的 HTTP(S) 地址`, 400);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new RegistryError(`${label}必须使用 http 或 https 协议`, 400);
  }
  if (url.username || url.password || !url.hostname || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new RegistryError(`${label}不能包含账号、密码或控制字符`, 400);
  }
  if (url.port || url.search || url.hash) {
    throw new RegistryError(`${label}不能包含端口、查询参数或片段`, 400);
  }
  return url;
}
