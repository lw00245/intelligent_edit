import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/user-context";
import { mockRecharge } from "@/lib/server/wallet-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: { credits?: unknown };
  try {
    body = (await request.json()) as { credits?: unknown };
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const creditsRaw = Number(body.credits);
  if (!Number.isFinite(creditsRaw) || creditsRaw <= 0) {
    return NextResponse.json({ error: "credits 必须是正数" }, { status: 400 });
  }

  const credits = Math.round(creditsRaw);
  const userId = getRequestUserId(request);

  try {
    const balance = await mockRecharge(userId, credits);
    return NextResponse.json({
      ok: true,
      user_id: userId,
      added_credits: credits,
      balance_credits: balance,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "充值失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
