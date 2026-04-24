import { NextResponse } from "next/server";
import { getTaskById } from "@/lib/server/task-repo";

export const runtime = "nodejs";

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

export async function GET(_request: Request, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const task = await getTaskById(taskId);
  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  return NextResponse.json({ item: task });
}
