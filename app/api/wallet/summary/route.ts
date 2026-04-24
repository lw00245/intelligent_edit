import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/server/db";
import { getMockWallet, isMockBillingMode } from "@/lib/server/mock-billing-store";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type ConsumeRecord = {
  id: number;
  consumed_credits: number;
  source_type: string;
  source_id: string | null;
  created_at: string;
};

function toSafeInt(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.round(n);
}

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);

  if (isMockBillingMode()) {
    return NextResponse.json({
      user_id: userId,
      balance_credits: getMockWallet(userId),
      total_recharged_credits: 0,
      total_consumed_credits: 0,
      consume_history: [],
      mode: "mock-memory",
    });
  }

  try {
    const walletResult = await dbQuery<{ balance_credits: number | string }>(
      `select balance_credits from user_wallet where user_id = $1`,
      [userId]
    );

    const sumResult = await dbQuery<{
      total_recharged_credits: number | string;
      total_consumed_credits: number | string;
    }>(
      `select
         coalesce(sum(case when delta_credits > 0 then delta_credits else 0 end), 0) as total_recharged_credits,
         coalesce(sum(case when delta_credits < 0 then -delta_credits else 0 end), 0) as total_consumed_credits
       from wallet_ledger
       where user_id = $1`,
      [userId]
    );

    const historyResult = await dbQuery<{
      id: number | string;
      consumed_credits: number | string;
      source_type: string;
      source_id: string | null;
      created_at: Date | string;
    }>(
      `select
         id,
         -delta_credits as consumed_credits,
         source_type,
         source_id,
         created_at
       from wallet_ledger
       where user_id = $1 and delta_credits < 0
       order by created_at desc
       limit 20`,
      [userId]
    );

    const totals = sumResult.rows[0] ?? {
      total_recharged_credits: 0,
      total_consumed_credits: 0,
    };

    const consumeHistory: ConsumeRecord[] = historyResult.rows.map((row) => ({
      id: toSafeInt(row.id, 0),
      consumed_credits: toSafeInt(row.consumed_credits, 0),
      source_type: row.source_type,
      source_id: row.source_id,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    }));

    return NextResponse.json({
      user_id: userId,
      balance_credits: toSafeInt(walletResult.rows[0]?.balance_credits, 0),
      total_recharged_credits: toSafeInt(totals.total_recharged_credits, 0),
      total_consumed_credits: toSafeInt(totals.total_consumed_credits, 0),
      consume_history: consumeHistory,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "查询账户汇总失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
