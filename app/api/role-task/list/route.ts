import { NextRequest, NextResponse } from "next/server";
import { listTasks, markFailed } from "@/lib/server/task-repo";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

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

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  let ownItems = await listTasks({ taskType: "角色卡", userId });

  const staleMinutes = getStaleMinutes();
  const staleQueued = ownItems.filter(
    (t) =>
      (t.status === "queued" || t.status === "pending") &&
      !t.upstream_task_id &&
      isOlderThanMinutes(t.created_at, staleMinutes)
  );

  if (staleQueued.length > 0) {
    await Promise.all(
      staleQueued.map((t) =>
        markFailed(t.id, "任务长时间未被消费（队列/Worker 异常），已自动终止")
      )
    );
    ownItems = await listTasks({ taskType: "角色卡", userId });
  }

  return NextResponse.json({ items: ownItems });
}
