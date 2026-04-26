import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/server/db";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);

  const userResult = await dbQuery<{ id: number; username: string; status: number; created_at: string }>(
    `SELECT id, username, status, created_at FROM users WHERE id = $1`,
    [userId],
  );
  const user = userResult.rows[0];

  const statsResult = await dbQuery<{ status: string; count: string }>(
    `SELECT status, count(*)::text as count FROM task_job WHERE user_id = $1 GROUP BY status`,
    [userId],
  );
  const stats: Record<string, number> = {};
  for (const row of statsResult.rows) {
    stats[row.status] = Number(row.count);
  }

  return NextResponse.json({
    user_id: userId,
    username: user?.username ?? `user_${userId}`,
    created_at: user?.created_at ?? null,
    task_stats: {
      total: Object.values(stats).reduce((a, b) => a + b, 0),
      running: (stats["running"] ?? 0) + (stats["queued"] ?? 0),
      succeeded: stats["succeeded"] ?? 0,
      failed: stats["failed"] ?? 0,
    },
  });
}
