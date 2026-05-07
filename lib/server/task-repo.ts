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

type TaskJobSchema = "modern" | "legacy";

type SchemaGlobal = typeof globalThis & {
  __taskJobSchema?: TaskJobSchema;
};

const schemaGlobal = globalThis as SchemaGlobal;

function getQueueName(taskType: TaskType): string {
  if (taskType === "角色卡") {
    return process.env.TASK_QUEUE_NAME_ROLE?.trim() || "task-role";
  }

  return process.env.TASK_QUEUE_NAME_FRAME?.trim() || "task-frame";
}

async function detectTaskJobSchema(): Promise<TaskJobSchema> {
  if (schemaGlobal.__taskJobSchema) {
    return schemaGlobal.__taskJobSchema;
  }

  const result = await dbQuery<{ column_name: string }>(
    `select column_name
     from information_schema.columns
     where table_schema = current_schema() and table_name = 'task_job'`
  );

  const columns = new Set(result.rows.map((row) => row.column_name));
  const isModern = columns.has("name") && columns.has("task_type") && columns.has("input_path");
  schemaGlobal.__taskJobSchema = isModern ? "modern" : "legacy";
  return schemaGlobal.__taskJobSchema;
}

function selectModernTaskColumns() {
  return `
    id,
    user_id,
    name,
    task_type,
    params_json,
    input_path,
    output_path,
    upstream_task_id,
    status,
    attempt_count,
    max_attempts,
    last_error,
    started_at,
    finished_at,
    created_at,
    updated_at
  `;
}

function selectLegacyTaskColumns() {
  return `
    id,
    user_id,
    task_name as name,
    case
      when queue_name = '${getQueueName("角色卡")}' then '角色卡'
      else '插帧'
    end as task_type,
    params_json,
    project_path as input_path,
    upstream_status_json->>'output_path' as output_path,
    upstream_task_id,
    status,
    attempt_count,
    max_attempts,
    last_error,
    started_at,
    finished_at,
    created_at,
    created_at as updated_at
  `;
}

export async function createTask(input: {
  userId?: number;
  name: string;
  taskType: TaskType;
  paramsJson: unknown;
  inputPath?: string;
  outputPath?: string;
}): Promise<string> {
  const id = randomUUID();
  const schema = await detectTaskJobSchema();

  if (schema === "modern") {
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

  await dbQuery(
    `insert into task_job (
      id, user_id, task_name, project_path, base_lora,
      status, params_json, queue_name
    ) values ($1, $2, $3, $4, null, 'pending', $5::jsonb, $6)`,
    [
      id,
      input.userId ?? null,
      input.name,
      input.inputPath ?? null,
      JSON.stringify(input.paramsJson),
      getQueueName(input.taskType),
    ]
  );

  return id;
}

export async function getTaskById(taskId: string): Promise<TaskRecord | null> {
  const schema = await detectTaskJobSchema();
  const selectClause = schema === "modern" ? selectModernTaskColumns() : selectLegacyTaskColumns();
  const result = await dbQuery<TaskRecord>(
    `select ${selectClause} from task_job where id = $1`,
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
  const schema = await detectTaskJobSchema();
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (filters?.userId !== undefined) {
    conditions.push(`user_id = $${paramIndex++}`);
    values.push(filters.userId);
  }
  if (filters?.taskType) {
    if (schema === "modern") {
      conditions.push(`task_type = $${paramIndex++}`);
      values.push(filters.taskType);
    } else {
      conditions.push(`queue_name = $${paramIndex++}`);
      values.push(getQueueName(filters.taskType));
    }
  }
  if (filters?.status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(filters.status);
  }

  const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
  const limit = filters?.limit ?? 50;
  const offset = filters?.offset ?? 0;
  const selectClause = schema === "modern" ? selectModernTaskColumns() : selectLegacyTaskColumns();

  const result = await dbQuery<TaskRecord>(
    `select ${selectClause} from task_job ${where} order by created_at desc limit ${limit} offset ${offset}`,
    values
  );
  return result.rows;
}

export async function markQueued(taskId: string): Promise<void> {
  const schema = await detectTaskJobSchema();
  if (schema === "modern") {
    await dbQuery(
      `update task_job set status = 'queued', updated_at = now() where id = $1`,
      [taskId]
    );
    return;
  }

  await dbQuery(`update task_job set status = 'queued' where id = $1`, [taskId]);
}

export async function markRunning(taskId: string): Promise<void> {
  const schema = await detectTaskJobSchema();
  if (schema === "modern") {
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
    return;
  }

  await dbQuery(
    `update task_job
     set status = 'running',
         started_at = coalesce(started_at, now()),
         last_error = null,
         attempt_count = attempt_count + 1
     where id = $1`,
    [taskId]
  );
}

export async function bindUpstreamTaskId(taskId: string, upstreamTaskId: string): Promise<void> {
  const schema = await detectTaskJobSchema();
  if (schema === "modern") {
    await dbQuery(
      `update task_job set upstream_task_id = $2, updated_at = now() where id = $1`,
      [taskId, upstreamTaskId]
    );
    return;
  }

  await dbQuery(`update task_job set upstream_task_id = $2 where id = $1`, [taskId, upstreamTaskId]);
}

export async function markSucceeded(taskId: string, outputPath?: string): Promise<void> {
  const schema = await detectTaskJobSchema();
  if (schema === "modern") {
    await dbQuery(
      `update task_job
       set status = 'succeeded',
           output_path = coalesce($2, output_path),
           finished_at = now(),
           updated_at = now()
       where id = $1`,
      [taskId, outputPath ?? null]
    );
    return;
  }

  await dbQuery(
    `update task_job
     set status = 'succeeded',
         upstream_status_json = case
           when $2 is null then upstream_status_json
           else jsonb_set(coalesce(upstream_status_json, '{}'::jsonb), '{output_path}', to_jsonb($2::text), true)
         end,
         finished_at = now()
     where id = $1`,
    [taskId, outputPath ?? null]
  );
}

export async function getLatestSucceededTaskByInputPath(userId: number, inputPath: string): Promise<TaskRecord | null> {
  const schema = await detectTaskJobSchema();
  const selectClause = schema === "modern" ? selectModernTaskColumns() : selectLegacyTaskColumns();
  const pathColumn = schema === "modern" ? "input_path" : "project_path";
  const result = await dbQuery<TaskRecord>(
    `select ${selectClause} from task_job
     where user_id = $1 and ${pathColumn} = $2 and status = 'succeeded'
     order by finished_at desc nulls last, created_at desc
     limit 1`,
    [userId, inputPath]
  );
  return result.rows[0] ?? null;
}

export async function resolveSucceededRoleOutputPathByRef(
  userId: number,
  roleTaskRef: string
): Promise<string | null> {
  const schema = await detectTaskJobSchema();
  const ref = roleTaskRef.trim();
  if (!ref) {
    return null;
  }

  if (schema === "modern") {
    const result = await dbQuery<{ resolved_output_path: string | null }>(
      `select coalesce(nullif(output_path, ''), nullif(params_json #>> '{params,output_dir}', '')) as resolved_output_path
       from task_job
       where user_id = $1
         and task_type = '角色卡'
         and status = 'succeeded'
         and (
           id::text = $2
           or name = $2
           or output_path = $2
           or params_json #>> '{params,output_dir}' = $2
         )
       order by finished_at desc nulls last, created_at desc
       limit 1`,
      [userId, ref]
    );

    const path = result.rows[0]?.resolved_output_path?.trim() || "";
    return path || null;
  }

  const queueName = getQueueName("角色卡");
  const result = await dbQuery<{ resolved_output_path: string | null }>(
    `select coalesce(
        nullif(upstream_status_json->>'output_path', ''),
        nullif(params_json #>> '{params,output_dir}', '')
      ) as resolved_output_path
     from task_job
     where user_id = $1
       and queue_name = $3
       and status = 'succeeded'
       and (
         id::text = $2
         or task_name = $2
         or upstream_status_json->>'output_path' = $2
         or params_json #>> '{params,output_dir}' = $2
       )
     order by finished_at desc nulls last, created_at desc
     limit 1`,
    [userId, ref, queueName]
  );

  const path = result.rows[0]?.resolved_output_path?.trim() || "";
  return path || null;
}

export async function markFailed(taskId: string, error: string): Promise<void> {
  const schema = await detectTaskJobSchema();
  if (schema === "modern") {
    await dbQuery(
      `update task_job
       set status = 'failed',
           last_error = $2,
           finished_at = now(),
           updated_at = now()
       where id = $1`,
      [taskId, error]
    );
    return;
  }

  await dbQuery(
    `update task_job
     set status = 'failed',
         last_error = $2,
         finished_at = now()
     where id = $1`,
    [taskId, error]
  );
}
