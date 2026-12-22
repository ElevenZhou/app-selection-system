import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { hasSelectionWorkerToken, isSelectionWorkerTokenValid, selectionWorkerAuthError } from "../../../../lib/worker-auth";

export async function POST(request: Request) {
  if (!hasSelectionWorkerToken() || !isSelectionWorkerTokenValid(request)) {
    return selectionWorkerAuthError();
  }
  if (!env.DB) return NextResponse.json({ error: "任务队列尚未连接" }, { status: 500 });
  const body = await request.json() as { id?: unknown; status?: unknown; report_id?: unknown; error?: unknown };
  if (typeof body.id !== "string" || !["completed", "failed"].includes(String(body.status))) return NextResponse.json({ error: "任务只能从 processing 更新为 completed 或 failed" }, { status: 400 });
  if (body.status === "completed" && typeof body.report_id !== "string") {
    return NextResponse.json({ error: "任务完成时必须提供 report_id" }, { status: 400 });
  }
  const updated = await env.DB.prepare("UPDATE selection_requests SET status = ?, report_id = ?, error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'processing'")
    .bind(body.status, body.report_id ?? null, body.error ?? null, body.id).run();
  if (!updated.meta.changes) {
    return NextResponse.json({ error: "任务不存在，或当前状态不是 processing" }, { status: 409 });
  }
  return NextResponse.json({ id: body.id, status: body.status });
}
