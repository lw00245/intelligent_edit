import { NextResponse } from "next/server";
import { fetchTaskStatus, normalizeTaskStatus } from "@/lib/frame-task-service";
import { getRoleTaskItem, upsertRoleTaskListItem } from "@/lib/role-task-cache";

export const runtime = "nodejs";

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

function toListStatus(phase: string) {
  if (phase === "success") return "已完成" as const;
  if (phase === "failed") return "失败" as const;
  return "训练中" as const;
}

export async function POST(_request: Request, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const existing = getRoleTaskItem(taskId);
  if (!existing) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  try {
    const upstream = await fetchTaskStatus(taskId);
    const normalized = normalizeTaskStatus(upstream);
    const nextItem = {
      ...existing,
      status: toListStatus(normalized.phase),
    };

    upsertRoleTaskListItem(nextItem);

    return NextResponse.json({
      ok: true,
      item: nextItem,
      status: normalized,
      upstream,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "刷新任务状态失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
