import { NextResponse } from "next/server";
import { listTasks } from "@/lib/server/task-repo";

export const runtime = "nodejs";

export async function GET() {
  const items = await listTasks({ taskType: "角色卡" });
  return NextResponse.json({
    items,
  });
}
