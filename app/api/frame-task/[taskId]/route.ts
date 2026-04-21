import { NextRequest, NextResponse } from "next/server";
import { fetchTaskStatus, normalizeTaskStatus } from "@/lib/frame-task-service";
import { getTaskMeta, getTaskStatusCache, isCacheFresh, setTaskStatusCache, updateFrameTaskListStatus } from "@/lib/frame-task-cache";

export const runtime = "nodejs";

const CACHE_TTL_MS = 4000;

function toListStatus(phase: string) {
  if (phase === "success") return "已完成" as const;
  if (phase === "failed") return "失败" as const;
  return "训练中" as const;
}

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

export async function GET(request: NextRequest, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";
  const cached = getTaskStatusCache(taskId);

  if (cached && !forceRefresh && isCacheFresh(cached.updatedAt, CACHE_TTL_MS)) {
    return NextResponse.json({
      task_id: taskId,
      source: "memory-cache",
      updated_at: cached.updatedAt,
      status: cached.normalized,
      meta: getTaskMeta(taskId),
      upstream: cached.upstream,
    });
  }

  try {
    const upstream = await fetchTaskStatus(taskId);
    const normalized = normalizeTaskStatus(upstream);
    const updatedAt = Date.now();

    setTaskStatusCache({
      taskId,
      updatedAt,
      normalized,
      upstream,
    });
    updateFrameTaskListStatus(taskId, toListStatus(normalized.phase));

    return NextResponse.json({
      task_id: taskId,
      source: "upstream",
      updated_at: updatedAt,
      status: normalized,
      meta: getTaskMeta(taskId),
      upstream,
    });
  } catch (err) {
    if (cached) {
      return NextResponse.json({
        task_id: taskId,
        source: "memory-cache-fallback",
        updated_at: cached.updatedAt,
        status: cached.normalized,
        meta: getTaskMeta(taskId),
        upstream: cached.upstream,
        stale: true,
        warning: err instanceof Error ? err.message : String(err),
      });
    }

    return NextResponse.json(
      {
        error: "查询任务状态失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }
}
