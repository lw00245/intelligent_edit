import { randomUUID } from "crypto";
import { dbQuery } from "@/lib/server/db";

export type TaskType = "插帧" | "角色卡";

export type TaskStatus = "pending" | "queued" | "running" | "succeeded" | "failed";

export type TaskRecord = {
  id: string;
  user_id: number | null;
  name: string;
  task_type: TaskType;
  params_json: unknown;
  input_path: string | null;
  output_path: string | null;
  upstream_task_id: string | null;
  status: TaskStatus;
  attempt_count: number;
  max_attempts: number;
  last_error: string | null;
  started_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export async function createTask(input: {
  userId?: number;
  name: string;
  taskType: TaskType;
  paramsJson: unknown;
  inputPath?: string;
  outputPath?: string;
}): Promise<string> {
  const id = randomUUID();
  await dbQuery(
    `insert into task_job (
      id, user_id, name, task_type, params_json,
      input_path, output_path, status
    ) values ($1, $2, $3, $4, $5::jsonb, $6, $7, 'pending')`,
    [
      id,
      input.userId ?? null,
      input.name,
      input.taskType,
      JSON.stringify(input.paramsJson),
      input.inputPath ?? null,
      input.outputPath ?? null,
    ]
  );
  return id;
}

export async function getTaskById(taskId: string): Promise<TaskRecord | null> {
  const result = await dbQuery<TaskRecord>(
    `select * from task_job where id = $1`,
    [taskId]
  );
  return result.rows[0] ?? null;
}

export async function listTasks(filters?: {
  userId?: number;
  taskType?: TaskType;
  status?: TaskStatus;
  limit?: number;
  offset?: number;
}): Promise<TaskRecord[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (filters?.userId !== undefined) {
    conditions.push(`user_id = $${paramIndex++}`);
    values.push(filters.userId);
  }
  if (filters?.taskType) {
    conditions.push(`task_type = $${paramIndex++}`);
    values.push(filters.taskType);
  }
  if (filters?.status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(filters.status);
  }

  const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
  const limit = filters?.limit ?? 50;
  const offset = filters?.offset ?? 0;

  const result = await dbQuery<TaskRecord>(
    `select * from task_job ${where} order by created_at desc limit ${limit} offset ${offset}`,
    values
  );
  return result.rows;
}

export async function markQueued(taskId: string): Promise<void> {
  await dbQuery(
    `update task_job set status = 'queued', updated_at = now() where id = $1`,
    [taskId]
  );
}

export async function markRunning(taskId: string): Promise<void> {
  await dbQuery(
    `update task_job
     set status = 'running',
         started_at = coalesce(started_at, now()),
         last_error = null,
         attempt_count = attempt_count + 1,
         updated_at = now()
     where id = $1`,
    [taskId]
  );
}

export async function bindUpstreamTaskId(taskId: string, upstreamTaskId: string): Promise<void> {
  await dbQuery(
    `update task_job set upstream_task_id = $2, updated_at = now() where id = $1`,
    [taskId, upstreamTaskId]
  );
}

export async function markSucceeded(taskId: string, outputPath?: string): Promise<void> {
  await dbQuery(
    `update task_job
     set status = 'succeeded',
         output_path = coalesce($2, output_path),
         finished_at = now(),
         updated_at = now()
     where id = $1`,
    [taskId, outputPath ?? null]
  );
}

export async function getLatestSucceededTaskByInputPath(userId: number, inputPath: string): Promise<TaskRecord | null> {
  const result = await dbQuery<TaskRecord>(
    `select * from task_job
     where user_id = $1 and input_path = $2 and status = 'succeeded'
     order by finished_at desc nulls last, created_at desc
     limit 1`,
    [userId, inputPath]
  );
  return result.rows[0] ?? null;
}

export async function markFailed(taskId: string, error: string): Promise<void> {
  await dbQuery(
    `update task_job
     set status = 'failed',
         last_error = $2,
         finished_at = now(),
         updated_at = now()
     where id = $1`,
    [taskId, error]
  );
}
