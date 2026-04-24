import { NextRequest, NextResponse } from "next/server";
import { fetchPythonTaskStatus } from "@/lib/server/task-service";
import { getTaskById } from "@/lib/server/task-repo";

export const runtime = "nodejs";

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

function fromDbStatus(status: string) {
  if (status === "succeeded") {
    return { phase: "success", label: "已完成", isFinal: true, progress: 100, message: null };
  }
  if (status === "failed") {
    return { phase: "failed", label: "失败", isFinal: true, progress: null, message: null };
  }
  if (status === "running") {
    return { phase: "running", label: "执行中", isFinal: false, progress: null, message: null };
  }
  return { phase: "pending", label: "等待中", isFinal: false, progress: null, message: null };
}

export async function GET(request: NextRequest, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const dbTask = await getTaskById(taskId);
  if (!dbTask) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const normalized = fromDbStatus(dbTask.status);

  return NextResponse.json({
    task_id: taskId,
    source: "db",
    status: normalized,
    task: dbTask,
  });
}
