import { randomUUID } from "crypto";
import type { PoolClient } from "pg";
import { getPool } from "@/lib/server/db";
import {
  addMockWallet,
  consumeMockWallet,
  getMockWallet,
  isMockBillingMode,
  isTaskCharged,
  markTaskCharged,
} from "@/lib/server/mock-billing-store";

const DOWNLOAD_COST_DEFAULT = 10;

function toSafeInt(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.round(n);
}

function getDownloadCostCredits() {
  const n = Number(process.env.DOWNLOAD_COST_CREDITS || DOWNLOAD_COST_DEFAULT);
  if (!Number.isFinite(n) || n <= 0) {
    return DOWNLOAD_COST_DEFAULT;
  }
  return Math.round(n);
}

export async function ensureMockUserWithWallet(client: PoolClient, userId: number) {
  await client.query(
    `insert into users (id, username, password_hash, status)
     values ($1, $2, 'mock_hash', 1)
     on conflict (id) do nothing`,
    [userId, `mock_user_${userId}`]
  );

  await client.query(
    `insert into user_wallet (user_id, balance_credits)
     values ($1, 0)
     on conflict (user_id) do nothing`,
    [userId]
  );
}

export async function getWalletBalance(userId: number) {
  if (isMockBillingMode()) {
    return getMockWallet(userId);
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    await ensureMockUserWithWallet(client, userId);
    const result = await client.query<{ balance_credits: number }>(
      `select balance_credits from user_wallet where user_id = $1`,
      [userId]
    );
    await client.query("commit");
    return toSafeInt(result.rows[0]?.balance_credits, 0);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function mockRecharge(userId: number, credits: number) {
  if (isMockBillingMode()) {
    return addMockWallet(userId, toSafeInt(credits, 0));
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    await ensureMockUserWithWallet(client, userId);

    const wallet = await client.query<{ balance_credits: number }>(
      `select balance_credits from user_wallet where user_id = $1 for update`,
      [userId]
    );
    const current = toSafeInt(wallet.rows[0]?.balance_credits, 0);
    const next = current + toSafeInt(credits, 0);

    await client.query(
      `update user_wallet
       set balance_credits = $2,
           updated_at = now()
       where user_id = $1`,
      [userId, next]
    );

    await client.query(
      `insert into wallet_ledger (
        user_id, change_type, delta_credits, balance_after, source_type, source_id, idempotency_key
      ) values ($1, 'recharge', $2, $3, 'manual', $4, $5)`,
      [userId, credits, next, `manual_recharge_${userId}`, `recharge:${randomUUID()}`]
    );

    await client.query("commit");
    return next;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function chargeOnDownload(input: {
  taskId: string;
  userId: number;
}) {
  if (isMockBillingMode()) {
    const cost = getDownloadCostCredits();
    if (isTaskCharged(input.taskId)) {
      return {
        charged: false,
        cost,
        reason: "already_charged",
      };
    }

    consumeMockWallet(input.userId, cost);
    markTaskCharged(input.taskId);
    return {
      charged: true,
      cost,
      reason: "charged",
    };
  }

  const pool = getPool();
  const client = await pool.connect();
  const cost = getDownloadCostCredits();

  try {
    await client.query("begin");
    await ensureMockUserWithWallet(client, input.userId);

    const taskResult = await client.query<{ id: string; user_id: number | null; status: string }>(
      `select id, user_id, status from task_job where id = $1 for update`,
      [input.taskId]
    );
    const task = taskResult.rows[0];
    if (!task) {
      throw new Error("任务不存在，无法扣费");
    }

    if (task.user_id !== null && task.user_id !== input.userId) {
      throw new Error("任务不属于当前用户");
    }

    if (task.status !== "succeeded") {
      throw new Error("任务尚未完成，不能下载扣费");
    }

    const charged = await client.query<{ id: number; charge_credits: number }>(
      `select id, charge_credits from download_charge where task_id = $1 for update`,
      [input.taskId]
    );

    if (charged.rowCount && charged.rows[0]) {
      await client.query(
        `update download_charge
         set download_count = download_count + 1,
             updated_at = now()
         where id = $1`,
        [charged.rows[0].id]
      );
      await client.query("commit");
      return {
        charged: false,
        cost: charged.rows[0].charge_credits,
        reason: "already_charged",
      };
    }

    const wallet = await client.query<{ balance_credits: number }>(
      `select balance_credits from user_wallet where user_id = $1 for update`,
      [input.userId]
    );
    const current = toSafeInt(wallet.rows[0]?.balance_credits, 0);

    if (current < cost) {
      throw new Error("余额不足");
    }

    const next = current - cost;
    await client.query(
      `update user_wallet
       set balance_credits = $2,
           updated_at = now()
       where user_id = $1`,
      [input.userId, next]
    );

    const ledgerResult = await client.query<{ id: number }>(
      `insert into wallet_ledger (
        user_id,
        change_type,
        delta_credits,
        balance_after,
        source_type,
        source_id,
        idempotency_key
      ) values ($1, 'consume', $2, $3, 'download_charge', $4, $5)
      returning id`,
      [input.userId, -cost, next, input.taskId, `charge:${input.taskId}`]
    );

    await client.query(
      `insert into download_charge (
        task_id,
        user_id,
        charge_status,
        charge_credits,
        ledger_id,
        download_count
      ) values ($1, $2, 'charged', $3, $4, 1)`,
      [input.taskId, input.userId, cost, ledgerResult.rows[0].id]
    );

    await client.query("commit");
    return {
      charged: true,
      cost,
      reason: "charged",
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
