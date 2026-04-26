import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/server/session";

export const config = {
  matcher: ["/api/:path*"],
};

export function middleware(request: NextRequest) {
  const contentType = request.headers.get("content-type") || "";
  // Avoid touching multipart requests; mutating request headers here can break form-data parsing downstream.
  if (contentType.toLowerCase().startsWith("multipart/form-data")) {
    return NextResponse.next();
  }

  const sessionUid = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionUid) return NextResponse.next();

  const headers = new Headers(request.headers);
  headers.set("x-user-id", sessionUid);

  return NextResponse.next({ request: { headers } });
}
