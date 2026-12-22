import { NextResponse } from "next/server";
import { buildAiStudioPrompt } from "../../../../lib/aiStudioPrompt";
import { getBuildProject, getCandidateById } from "../../../../lib/reports";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const candidate = await getCandidateById(id);
    if (!candidate) return NextResponse.json({ error: "候选项目不存在" }, { status: 404 });
    const project = await getBuildProject(id);
    const prompt = project?.promptText || buildAiStudioPrompt(candidate);
    return NextResponse.json({ candidate, project, prompt });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "项目读取失败" }, { status: 500 });
  }
}

export async function PATCH() {
  // This workspace is retained as a read-only archive. New batch games use
  // /game-registry and the role-scoped game production API instead.
  return NextResponse.json(
    { error: "历史制作档案只读；新批量游戏请从游戏生产台进入" },
    { status: 410 },
  );
}
