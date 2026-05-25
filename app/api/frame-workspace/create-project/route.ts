import { NextRequest, NextResponse } from "next/server";
import { createFrameProject } from "@/lib/server/frame-workspace/fs";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type Body = {
  parent_path?: string;
  name?: string;
};

export async function POST(request: NextRequest) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json({ error: "插帧项目名称必填" }, { status: 400 });
  }

  try {
    const userId = getRequestUserId(request);
    const result = await createFrameProject(userId, body.parent_path ?? "", name);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        error: "创建插帧项目失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
