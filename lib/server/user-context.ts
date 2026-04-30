import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/server/session";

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
