import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/server/db";
import { verifyPassword } from "@/lib/server/auth-utils";
import { SESSION_COOKIE_NAME } from "@/lib/server/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = await request.json() as { username?: string; password?: string };
  const username = body.username?.trim();
  const password = body.password;

  if (!username || !password) {
    return NextResponse.json({ error: "用户名和密码必填" }, { status: 400 });
  }

  const result = await dbQuery<{ id: number; password_hash: string; status: number }>(
    `SELECT id, password_hash, status FROM users WHERE username = $1`,
    [username],
  );

  const user = result.rows[0];
  if (!user) {
    return NextResponse.json({ error: "用户名或密码错误" }, { status: 401 });
  }

  if (user.status !== 1) {
    return NextResponse.json({ error: "账号已禁用" }, { status: 403 });
  }

  if (!verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "用户名或密码错误" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, user_id: user.id, username });
  response.cookies.set(SESSION_COOKIE_NAME, String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
