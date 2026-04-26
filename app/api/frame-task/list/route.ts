import { NextRequest, NextResponse } from "next/server";
import { listTasks } from "@/lib/server/task-repo";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  const items = await listTasks({ taskType: "插帧", userId });
  return NextResponse.json({ items });
}
