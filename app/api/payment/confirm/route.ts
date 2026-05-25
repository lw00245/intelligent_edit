import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/user-context";
import { mockRecharge } from "@/lib/server/wallet-service";
import { dbQuery } from "@/lib/server/db";
import { isMockBillingMode, getMockOrderById, updateMockOrderPaid } from "@/lib/server/mock-billing-store";

export const runtime = "nodejs";

type ConfirmBody = {
  order_id?: unknown;
};

export async function POST(request: NextRequest) {
  let body: ConfirmBody;
  try {
    body = (await request.json()) as ConfirmBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const orderId = typeof body.order_id === "string" && body.order_id.trim() ? body.order_id.trim() : "";
  if (!orderId) {
    return NextResponse.json({ error: "order_id 不能为空" }, { status: 400 });
  }

  const userId = getRequestUserId(request);

  // Mock / Fake mode: memory-based
  if (isMockBillingMode()) {
    const order = getMockOrderById(orderId);
    if (!order) {
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }
    if (order.userId !== userId) {
      return NextResponse.json({ error: "无权操作此订单" }, { status: 403 });
    }
    if (order.status === "paid") {
      return NextResponse.json({ error: "订单已支付，请勿重复确认" }, { status: 400 });
    }
    if (order.status !== "pending") {
      return NextResponse.json({ error: "订单状态不允许确认" }, { status: 400 });
    }

    updateMockOrderPaid(orderId, `FAKE_${Date.now()}`);
    const balance = await mockRecharge(userId, order.creditsToAdd);

    return NextResponse.json({
      ok: true,
      order_id: orderId,
      status: "paid",
      added_credits: order.creditsToAdd,
      balance_credits: balance,
    });
  }

  // Database mode
  try {
    const orderResult = await dbQuery<{
      id: string;
      user_id: number;
      status: string;
      credits_to_add: number;
    }>(
      `select id, user_id, status, credits_to_add
       from payment_order
       where id = $1`,
      [orderId]
    );

    if (orderResult.rowCount === 0 || !orderResult.rows[0]) {
      return NextResponse.json({ error: "订单不存在" }, { status: 404 });
    }

    const order = orderResult.rows[0];
    if (Number(order.user_id) !== userId) {
      return NextResponse.json({ error: "无权操作此订单" }, { status: 403 });
    }
    if (order.status === "paid") {
      return NextResponse.json({ error: "订单已支付，请勿重复确认" }, { status: 400 });
    }
    if (order.status !== "pending") {
      return NextResponse.json({ error: "订单状态不允许确认" }, { status: 400 });
    }

    await dbQuery(
      `update payment_order
       set status = 'paid',
           updated_at = now()
       where id = $1`,
      [orderId]
    );

    const balance = await mockRecharge(userId, Number(order.credits_to_add));

    return NextResponse.json({
      ok: true,
      order_id: orderId,
      status: "paid",
      added_credits: order.credits_to_add,
      balance_credits: balance,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "确认支付失败",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}