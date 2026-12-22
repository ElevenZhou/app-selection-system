import { env } from "cloudflare:workers";

const WORKER_TOKEN_HEADER = "X-Selection-Worker-Token";

function getSelectionWorkerToken(): string | null {
  const value = (env as unknown as { SELECTION_WORKER_TOKEN?: string }).SELECTION_WORKER_TOKEN;
  return value?.trim() || null;
}

export function hasSelectionWorkerToken(): boolean {
  return Boolean(getSelectionWorkerToken());
}

export function isSelectionWorkerTokenValid(request: Request): boolean {
  const token = getSelectionWorkerToken();
  return Boolean(token && request.headers.get(WORKER_TOKEN_HEADER) === token);
}

export function selectionWorkerAuthError(): Response {
  return Response.json(
    { error: "选品 Worker Token 无效或尚未配置" },
    { status: 401 },
  );
}

export function isSelectionOperator(email: string): boolean {
  const configured = (env as unknown as { SELECTION_OPERATOR_EMAILS?: string }).SELECTION_OPERATOR_EMAILS
    ?.split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean) ?? [];
  // A missing allowlist must not grant every signed-in account write access.
  return configured.length > 0 && configured.includes(email.trim().toLowerCase());
}
