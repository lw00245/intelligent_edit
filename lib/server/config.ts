export type TaskSubmitMode = "direct" | "queue";

const DEFAULT_PG_URL = "postgres://postgres:postgres@127.0.0.1:5432/animation_task_console";
const DEFAULT_REDIS_URL = "redis://127.0.0.1:6379";

export function getPostgresUrl() {
  return process.env.POSTGRES_URL?.trim() || DEFAULT_PG_URL;
}

export function getRedisUrl() {
  return process.env.REDIS_URL?.trim() || DEFAULT_REDIS_URL;
}

export function getTaskSubmitMode(): TaskSubmitMode {
  const mode = process.env.TASK_SUBMIT_MODE?.trim().toLowerCase();
  return mode === "queue" ? "queue" : "direct";
}
