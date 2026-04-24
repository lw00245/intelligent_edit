import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/server/db";
import { createMockOrder, isMockBillingMode } from "@/lib/server/mock-billing-store";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type CreateOrderBody = {
  amount_cents?: unknown;
  credits_to_add?: unknown;
  provider?: unknown;
};

function makeOutTradeNo() {
  const now = Date.now();
  const rand = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, "0");
  return `MOCK${now}${rand}`;
}

export async function POST(request: NextRequest) {
  let body: CreateOrderBody;
  try {
    body = (await request.json()) as CreateOrderBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const amountCents = Math.round(Number(body.amount_cents));
  const creditsToAdd = Math.round(Number(body.credits_to_add));
  const provider = typeof body.provider === "string" && body.provider.trim() ? body.provider.trim() : "mock";

  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return NextResponse.json({ error: "amount_cents 必须是正整数" }, { status: 400 });
  }

  if (!Number.isFinite(creditsToAdd) || creditsToAdd <= 0) {
    return NextResponse.json({ error: "credits_to_add 必须是正整数" }, { status: 400 });
  }

  const userId = getRequestUserId(request);
  const id = randomUUID();
  const outTradeNo = makeOutTradeNo();

  if (isMockBillingMode()) {
    createMockOrder({
      orderId: id,
      outTradeNo,
      userId,
      amountCents,
      creditsToAdd,
      provider,
      providerTradeNo: null,
      status: "pending",
    });

    return NextResponse.json({
      ok: true,
      order_id: id,
      out_trade_no: outTradeNo,
      user_id: userId,
      status: "pending",
      amount_cents: amountCents,
      credits_to_add: creditsToAdd,
      provider,
      mode: "mock-memory",
    });
  }

  try {
    await dbQuery(
      `insert into payment_order (
        id,
        user_id,
        out_trade_no,
        provider,
        amount_cents,
        credits_to_add,
        status
      ) values ($1, $2, $3, $4, $5, $6, 'pending')`,
      [id, userId, outTradeNo, provider, amountCents, creditsToAdd]
    );

    return NextResponse.json({
      ok: true,
      order_id: id,
      out_trade_no: outTradeNo,
      user_id: userId,
      status: "pending",
      amount_cents: amountCents,
      credits_to_add: creditsToAdd,
      provider,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "创建支付订单失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
