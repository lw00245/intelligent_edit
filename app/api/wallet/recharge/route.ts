import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/user-context";
import { mockRecharge } from "@/lib/server/wallet-service";

export const runtime = "nodejs";

type RechargeBody = {
  credits?: unknown;
};

export async function POST(request: NextRequest) {
  let body: RechargeBody;
  try {
    body = (await request.json()) as RechargeBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const credits = Math.round(Number(body.credits));
  if (!Number.isFinite(credits) || credits <= 0) {
    return NextResponse.json({ error: "credits 必须是正整数" }, { status: 400 });
  }

  const userId = getRequestUserId(request);

  try {
    const balance = await mockRecharge(userId, credits);
    return NextResponse.json({
      ok: true,
      user_id: userId,
      recharged_credits: credits,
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
