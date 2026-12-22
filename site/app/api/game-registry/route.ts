import { NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSelectionOperator } from "../../../lib/worker-auth";
import {
  claimGame,
  hasHumanReviewToken,
  hasPublishingToken,
  hasRegistryToken,
  isHumanReviewTokenValid,
  isPublishingTokenValid,
  isRegistryTokenValid,
  isPerDeviceRegistryTokenMode,
  notifyGameClaim,
  RegistryError,
  reviewGameRegistry,
  updatePublishingGameRegistry,
  updateGameRegistry,
  AUTOMATED_GAME_REGISTRY_STATUSES,
  GAME_REGISTRY_STATUSES,
  PUBLISHING_GAME_REGISTRY_STATUSES,
} from "../../../lib/gameRegistry";

export async function GET(request: Request) {
  if (!hasRegistryToken()) return NextResponse.json({ error: "游戏登记 Token 尚未配置" }, { status: 503 });
  const deviceId = new URL(request.url).searchParams.get("device_id")?.trim() ?? "";
  if (!isRegistryTokenValid(request, deviceId)) return NextResponse.json({ error: "游戏登记 Token 无效，或 Token 不属于当前设备" }, { status: 401 });
  try {
    const { listGameRegistry } = await import("../../../lib/gameRegistry");
    return NextResponse.json({ games: await listGameRegistry(isPerDeviceRegistryTokenMode() ? deviceId : undefined) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "无法读取游戏登记表" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "claim";
    if (action === "human-review") {
      const user = await getChatGPTUser();
      const operatorReview = Boolean(user && isSelectionOperator(user.email));
      if (!operatorReview && !hasHumanReviewToken()) return NextResponse.json({ error: "人工检查权限尚未配置" }, { status: 503 });
      if (!operatorReview && !isHumanReviewTokenValid(request)) return NextResponse.json({ error: "人工检查权限无效" }, { status: 401 });
      const decision = requiredText(body.decision, "decision").toUpperCase();
      if (!["APPROVE", "RETURN", "ABANDON"].includes(decision)) {
        return NextResponse.json({ error: "decision 只能是 APPROVE、RETURN 或 ABANDON" }, { status: 400 });
      }
      const record = await reviewGameRegistry({
        candidateId: requiredText(body.candidate_id, "candidate_id"),
        decision: decision as "APPROVE" | "RETURN" | "ABANDON",
        repository: optionalText(body.repository),
        note: optionalText(body.note),
      });
      return NextResponse.json({ record });
    }

    if (action === "publishing-update") {
      if (!hasPublishingToken()) return NextResponse.json({ error: "GAME_PUBLISHING_TOKEN 尚未配置" }, { status: 503 });
      if (!isPublishingTokenValid(request)) return NextResponse.json({ error: "上架 Token 无效" }, { status: 401 });
      const status = requiredText(body.status, "status");
      if (!PUBLISHING_GAME_REGISTRY_STATUSES.includes(status as typeof PUBLISHING_GAME_REGISTRY_STATUSES[number])) {
        return NextResponse.json({ error: "上架状态只能是 IN_PRODUCTION、RELEASE_SUBMITTED 或 PUBLISHED" }, { status: 400 });
      }
      const record = await updatePublishingGameRegistry({
        candidateId: requiredText(body.candidate_id, "candidate_id"),
        status: status as "IN_PRODUCTION" | "RELEASE_SUBMITTED" | "PUBLISHED",
        repository: optionalText(body.repository),
        releaseStatus: optionalText(body.release_status),
        note: optionalText(body.note),
      });
      return NextResponse.json({ record });
    }

    if (!hasRegistryToken()) return NextResponse.json({ error: "GAME_REGISTRY_TOKEN 或 GAME_REGISTRY_TOKENS_JSON 尚未配置" }, { status: 503 });
    const deviceId = typeof body.device_id === "string" ? body.device_id.trim() : "";
    if (!isRegistryTokenValid(request, deviceId)) return NextResponse.json({ error: "认领 Token 无效，或 Token 不属于当前设备" }, { status: 401 });

    if (action === "claim") {
      const result = await claimGame({
        candidateId: requiredText(body.candidate_id, "candidate_id"),
        deviceId: requiredText(body.device_id, "device_id"),
        agentId: requiredText(body.agent_id, "agent_id"),
      });
      const feishuNotified = result.created ? await notifyGameClaim(result.record, new URL(request.url).origin) : false;
      return NextResponse.json({ ...result, feishu_notified: feishuNotified }, { status: result.created ? 201 : 200 });
    }
    if (action === "update") {
      const status = requiredText(body.status, "status");
      if (!GAME_REGISTRY_STATUSES.includes(status as typeof GAME_REGISTRY_STATUSES[number])) {
        return NextResponse.json({ error: "status 无效" }, { status: 400 });
      }
      if (!AUTOMATED_GAME_REGISTRY_STATUSES.includes(status as typeof AUTOMATED_GAME_REGISTRY_STATUSES[number])) {
        return NextResponse.json({ error: "该状态必须由人工检查接口处理" }, { status: 403 });
      }
      const record = await updateGameRegistry({
        candidateId: requiredText(body.candidate_id, "candidate_id"),
        deviceId: requiredText(body.device_id, "device_id"),
        status: status as typeof GAME_REGISTRY_STATUSES[number],
        repository: optionalText(body.repository),
        h5Url: optionalText(body.h5_url),
        auditReportUrl: optionalText(body.audit_report_url),
        releaseStatus: optionalText(body.release_status),
        stage: optionalText(body.stage),
        checkpointId: optionalText(body.checkpoint_id),
        note: optionalText(body.note),
      });
      return NextResponse.json({ record });
    }
    return NextResponse.json({ error: "action 只能是 claim、update、human-review 或 publishing-update" }, { status: 400 });
  } catch (error) {
    if (error instanceof RegistryError) return NextResponse.json({ error: error.message, record: error.record ?? null }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : "无法写入游戏登记表" }, { status: 500 });
  }
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new RegistryError(`${field} 不能为空`, 400);
  return value.trim();
}

function optionalText(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new RegistryError("字段必须是文本", 400);
  const text = value.trim();
  if (text.length > 2000) throw new RegistryError("文本字段不能超过 2000 个字符", 400);
  return text || null;
}
