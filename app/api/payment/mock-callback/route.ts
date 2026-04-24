import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/server/db";
import {
  addMockWallet,
  getMockOrderById,
  getMockOrderByOutTradeNo,
  isMockBillingMode,
  updateMockOrderPaid,
} from "@/lib/server/mock-billing-store";
import { ensureMockUserWithWallet } from "@/lib/server/wallet-service";

export const runtime = "nodejs";

type MockCallbackBody = {
  order_id?: unknown;
  out_trade_no?: unknown;
  provider_trade_no?: unknown;
};

type PaymentOrderRow = {
  id: string;
  user_id: number;
  out_trade_no: string;
  credits_to_add: number;
  status: string;
};

function toSafeInt(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.round(n);
}

export async function POST(request: NextRequest) {
  let body: MockCallbackBody;
  try {
    body = (await request.json()) as MockCallbackBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const orderId = typeof body.order_id === "string" ? body.order_id.trim() : "";
  const outTradeNo = typeof body.out_trade_no === "string" ? body.out_trade_no.trim() : "";
  const providerTradeNo =
    typeof body.provider_trade_no === "string" && body.provider_trade_no.trim()
      ? body.provider_trade_no.trim()
      : `MOCKPAY_${Date.now()}`;

  if (!orderId && !outTradeNo) {
    return NextResponse.json({ error: "order_id 或 out_trade_no 至少提供一个" }, { status: 400 });
  }

  if (isMockBillingMode()) {
    const order = orderId ? getMockOrderById(orderId) : getMockOrderByOutTradeNo(outTradeNo);
    if (!order) {
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }

    if (order.status === "paid") {
      return NextResponse.json({
        ok: true,
        idempotent: true,
        order_id: order.orderId,
        out_trade_no: order.outTradeNo,
        status: "paid",
        mode: "mock-memory",
      });
    }

    const paid = updateMockOrderPaid(order.orderId, providerTradeNo);
    const balance = addMockWallet(order.userId, order.creditsToAdd);

    return NextResponse.json({
      ok: true,
      idempotent: false,
      order_id: paid?.orderId ?? order.orderId,
      out_trade_no: paid?.outTradeNo ?? order.outTradeNo,
      provider_trade_no: providerTradeNo,
      status: "paid",
      credited_credits: order.creditsToAdd,
      balance_credits: balance,
      mode: "mock-memory",
    });
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("begin");

    const whereSql = orderId ? "id = $1" : "out_trade_no = $1";
    const whereValue = orderId || outTradeNo;

    const orderResult = await client.query<PaymentOrderRow>(
      `select id, user_id, out_trade_no, credits_to_add, status
       from payment_order
       where ${whereSql}
       for update`,
      [whereValue]
    );

    const order = orderResult.rows[0];
    if (!order) {
      await client.query("rollback");
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }

    if (order.status === "paid") {
      await client.query("commit");
      return NextResponse.json({
        ok: true,
        idempotent: true,
        order_id: order.id,
        out_trade_no: order.out_trade_no,
        status: "paid",
      });
    }

    await ensureMockUserWithWallet(client, order.user_id);

    const walletResult = await client.query<{ balance_credits: number }>(
      `select balance_credits from user_wallet where user_id = $1 for update`,
      [order.user_id]
    );

    const current = walletResult.rows[0]?.balance_credits ?? 0;
    const next = toSafeInt(current, 0) + toSafeInt(order.credits_to_add, 0);

    await client.query(
      `update user_wallet
       set balance_credits = $2,
           updated_at = now()
       where user_id = $1`,
      [order.user_id, next]
    );

    await client.query(
      `insert into wallet_ledger (
        user_id,
        change_type,
        delta_credits,
        balance_after,
        source_type,
        source_id,
        idempotency_key
      ) values ($1, 'recharge', $2, $3, 'payment', $4, $5)`,
      [order.user_id, toSafeInt(order.credits_to_add, 0), next, order.out_trade_no, `recharge:${order.id}`]
    );

    await client.query(
      `update payment_order
       set status = 'paid',
           provider_trade_no = $2,
           updated_at = now()
       where id = $1`,
      [order.id, providerTradeNo]
    );

    await client.query("commit");

    return NextResponse.json({
      ok: true,
      idempotent: false,
      order_id: order.id,
      out_trade_no: order.out_trade_no,
      provider_trade_no: providerTradeNo,
      status: "paid",
      credited_credits: toSafeInt(order.credits_to_add, 0),
      balance_credits: next,
    });
  } catch (error) {
    await client.query("rollback");
    return NextResponse.json(
      {
        error: "支付回调处理失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
