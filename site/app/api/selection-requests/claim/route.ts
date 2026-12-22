import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { hasSelectionWorkerToken, isSelectionWorkerTokenValid, selectionWorkerAuthError } from "../../../../lib/worker-auth";

export async function POST(request: Request) {
  if (!hasSelectionWorkerToken() || !isSelectionWorkerTokenValid(request)) {
    return selectionWorkerAuthError();
  }
  if (!env.DB) return NextResponse.json({ error: "任务队列尚未连接" }, { status: 500 });
  await env.DB.prepare(`UPDATE selection_requests
    SET status = 'queued', error = '上一个 Worker 超时，任务已自动重新排队', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'processing' AND updated_at < datetime('now', '-6 hours')`).run();
  const task = await env.DB.prepare("SELECT id, mode, quantity, request FROM selection_requests WHERE status = 'queued' ORDER BY created_at LIMIT 1").first<{ id: string; mode: string; quantity: number; request: string }>();
  if (!task) return NextResponse.json({ task: null, message: "没有待处理任务" });
  const claimed = await env.DB.prepare("UPDATE selection_requests SET status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'queued'").bind(task.id).run();
  if (!claimed.meta.changes) {
    return NextResponse.json({ task: null, message: "任务刚刚被其他 Worker 领取" }, { status: 409 });
  }
  return NextResponse.json({ task: { ...task, status: "processing" } });
}
