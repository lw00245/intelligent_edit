import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/user-context";
import { getWalletBalance } from "@/lib/server/wallet-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const balance = await getWalletBalance(userId);
    return NextResponse.json({
      user_id: userId,
      balance_credits: balance,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "查询钱包失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
