import { NextRequest, NextResponse } from "next/server";
import { deleteWorkspaceFolder } from "@/lib/server/frame-workspace/fs";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type Body = {
  path?: string;
};

export async function POST(request: NextRequest) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const path = body.path?.trim();
  if (!path) {
    return NextResponse.json({ error: "文件夹路径必填" }, { status: 400 });
  }

  try {
    const userId = getRequestUserId(request);
    const result = await deleteWorkspaceFolder(userId, path);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        error: "删除文件夹失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
