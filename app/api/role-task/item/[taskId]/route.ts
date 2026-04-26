import { NextResponse } from "next/server";
import { fetchPythonTaskStatus } from "@/lib/server/task-service";
import { getTaskById, markFailed, markSucceeded } from "@/lib/server/task-repo";

export const runtime = "nodejs";

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

function isActiveStatus(status: string) {
  return status === "pending" || status === "queued" || status === "running";
}

function getStaleMinutes() {
  const v = Number(process.env.TASK_STALE_MINUTES ?? 6);
  if (!Number.isFinite(v) || v <= 0) {
    return 6;
  }
  return Math.floor(v);
}

function isOlderThanMinutes(dateLike: unknown, minutes: number) {
  if (!dateLike) return false;
  const t = new Date(String(dateLike)).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t > minutes * 60 * 1000;
}

function normalizeUpstreamStatus(v: unknown): string {
  return typeof v === "string" ? v.trim().toLowerCase() : "";
}

function pickOutputPath(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const rec = data as Record<string, unknown>;
  const out = rec.output_path ?? rec.output_dir;
  if (typeof out === "string" && out.trim()) return out.trim();
  const result = rec.result;
  if (result && typeof result === "object") {
    const out2 = (result as Record<string, unknown>).output_path;
    if (typeof out2 === "string" && out2.trim()) return out2.trim();
  }
  return undefined;
}

async function reconcileTask(taskId: string) {
  const staleMinutes = getStaleMinutes();
  const current = await getTaskById(taskId);
  if (!current || !isActiveStatus(current.status)) {
    return current;
  }

  if (current.upstream_task_id) {
    try {
      const upstream = await fetchPythonTaskStatus(current.upstream_task_id);
      const rec = upstream as Record<string, unknown>;
      const rawStatus = normalizeUpstreamStatus(rec.status ?? rec.state ?? rec.task_status);

      if (
        rawStatus.includes("success") ||
        rawStatus.includes("done") ||
        rawStatus.includes("finished") ||
        rawStatus.includes("complete") ||
        rawStatus.includes("成功") ||
        rawStatus.includes("完成")
      ) {
        await markSucceeded(current.id, pickOutputPath(upstream));
      } else if (
        rawStatus.includes("fail") ||
        rawStatus.includes("error") ||
        rawStatus.includes("cancel") ||
        rawStatus.includes("失败")
      ) {
        await markFailed(current.id, "上游任务返回失败状态");
      }
    } catch {
      if (isOlderThanMinutes(current.started_at ?? current.created_at, staleMinutes)) {
        await markFailed(current.id, "上游状态长时间不可用，自动终止");
      }
    }
  } else if (isOlderThanMinutes(current.created_at, staleMinutes)) {
    await markFailed(current.id, "任务长时间未被消费（队列/Worker 异常），已自动终止");
  }

  return getTaskById(taskId);
}

export async function GET(_request: Request, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const task = await reconcileTask(taskId);
  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const item = {
    id: task.id,
    submittedTaskName: task.name,
    submittedDatasetPath: task.input_path,
    status: task.status,
  };

  return NextResponse.json({ item });
}
