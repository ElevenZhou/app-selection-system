import { NextResponse } from "next/server";
import {
  claimGame,
  hasRegistryToken,
  isRegistryTokenValid,
  notifyGameClaim,
  RegistryError,
  updateGameRegistry,
  GAME_REGISTRY_STATUSES,
} from "../../../lib/gameRegistry";

export async function GET() {
  try {
    const { listGameRegistry } = await import("../../../lib/gameRegistry");
    return NextResponse.json({ games: await listGameRegistry() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "无法读取游戏登记表" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!hasRegistryToken()) return NextResponse.json({ error: "GAME_REGISTRY_TOKEN 尚未配置" }, { status: 503 });
  if (!isRegistryTokenValid(request)) return NextResponse.json({ error: "认领 Token 无效" }, { status: 401 });

  try {
    const body = await request.json() as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "claim";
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
      const record = await updateGameRegistry({
        candidateId: requiredText(body.candidate_id, "candidate_id"),
        deviceId: requiredText(body.device_id, "device_id"),
        status: status as typeof GAME_REGISTRY_STATUSES[number],
        repository: optionalText(body.repository),
        h5Url: optionalText(body.h5_url),
        auditReportUrl: optionalText(body.audit_report_url),
        releaseStatus: optionalText(body.release_status),
        note: optionalText(body.note),
      });
      return NextResponse.json({ record });
    }
    return NextResponse.json({ error: "action 只能是 claim 或 update" }, { status: 400 });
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
  return String(value).trim() || null;
}
