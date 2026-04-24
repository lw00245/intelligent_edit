import { NextRequest } from "next/server";

const DEFAULT_USER_ID = 1;

export function getRequestUserId(request: NextRequest) {
  const fromHeader = request.headers.get("x-user-id")?.trim();
  const fromQuery = request.nextUrl.searchParams.get("user_id")?.trim();
  const value = fromHeader || fromQuery;

  if (!value) {
    return DEFAULT_USER_ID;
  }

  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    return DEFAULT_USER_ID;
  }

  return n;
}
