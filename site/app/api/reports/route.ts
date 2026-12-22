import { NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { hasSelectionWorkerToken, isSelectionOperator, isSelectionWorkerTokenValid, selectionWorkerAuthError } from "../../../lib/worker-auth";
import { listReports, saveReport } from "../../../lib/reports";

export async function GET() {
  return NextResponse.json({ reports: await listReports() });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (user && !isSelectionOperator(user.email)) {
    return NextResponse.json({ error: "当前账号没有提交选品报告的权限" }, { status: 403 });
  }
  if (!user && (!hasSelectionWorkerToken() || !isSelectionWorkerTokenValid(request))) {
    return selectionWorkerAuthError();
  }
  try {
    const input = await request.json();
    const id = await saveReport(input);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid report" },
      { status: 400 },
    );
  }
}
