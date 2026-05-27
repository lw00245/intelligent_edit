import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/server/session";
import { dbQuery } from "@/lib/server/db";

const DEFAULT_USER_ID = 1;

export function getRequestUserId(request: NextRequest) {
  const fromCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  const fromHeader = request.headers.get("x-user-id")?.trim();
  const fromQuery = request.nextUrl.searchParams.get("user_id")?.trim();
  const value = fromHeader || fromCookie || fromQuery;

  if (!value) {
    return DEFAULT_USER_ID;
  }

  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    return DEFAULT_USER_ID;
  }

  return n;
}

/**
 * Resolve a numeric userId to its username by querying the database.
 * Falls back to `user_{userId}` if the user is not found.
 * This is used to construct human-readable OSS-style paths (e.g. .../Projects/allen/...).
 */
export async function resolveUsername(userId: number): Promise<string> {
  try {
    const result = await dbQuery<{ username: string }>(
      `SELECT username FROM users WHERE id = $1`,
      [userId],
    );
    const user = result.rows[0];
    if (user?.username) {
      return user.username;
    }
  } catch {
    // DB unavailable — fall through to numeric fallback
  }
  return `user_${userId}`;
}
