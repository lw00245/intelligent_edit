import { NextRequest, NextResponse } from "next/server";
import { listWorkspace } from "@/lib/server/frame-workspace/fs";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const path = request.nextUrl.searchParams.get("path") ?? "";
    const data = await listWorkspace(userId, path);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return NextResponse.json(
      {
        error: "读取工作区失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
