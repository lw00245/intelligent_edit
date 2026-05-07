import { Queue } from "bullmq";
import { getRedisClient } from "@/lib/server/redis";
import type { TaskType } from "@/lib/server/task-repo";

export type TaskQueueJob = {
  taskId: string;
  taskType: TaskType;
};

const QUEUE_MAP: Record<TaskType, string> = {
  "插帧": process.env.TASK_QUEUE_NAME_FRAME?.trim() || "task-frame",
  "角色卡": process.env.TASK_QUEUE_NAME_ROLE?.trim() || "task-role",
};

function getQueueName(taskType: TaskType): string {
  return QUEUE_MAP[taskType] || "task-default";
}

type QueueGlobal = typeof globalThis & {
  __taskQueues?: Map<string, Queue<TaskQueueJob>>;
};

const g = globalThis as QueueGlobal;
const queueMap: Map<string, Queue<TaskQueueJob>> = g.__taskQueues ?? new Map<string, Queue<TaskQueueJob>>();
if (!g.__taskQueues) g.__taskQueues = queueMap;

function getQueue(taskType: TaskType): Queue<TaskQueueJob> {
  const name = getQueueName(taskType);
  let queue = queueMap.get(name);
  if (!queue) {
    queue = new Queue<TaskQueueJob>(name, {
      connection: getRedisClient(),
    });
    queue.on("error", () => {});
    queueMap.set(name, queue);
  }
  return queue;
}

function shouldRebuildQueue(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("connection is closed") ||
    message.includes("econnrefused") ||
    message.includes("socket closed") ||
    message.includes("timed out")
  );
}

async function rebuildQueue(taskType: TaskType) {
  const name = getQueueName(taskType);
  const stale = queueMap.get(name);
  if (stale) {
    queueMap.delete(name);
    try {
      await stale.close();
    } catch {
      // Ignore close errors for stale/broken clients.
    }
  }

  const fresh = new Queue<TaskQueueJob>(name, {
    connection: getRedisClient(),
  });
  fresh.on("error", () => {});
  queueMap.set(name, fresh);
  return fresh;
}

export async function enqueueTask(taskId: string, taskType: TaskType): Promise<void> {
  const options = {
    jobId: `task-${taskId}`,
    removeOnComplete: 1000,
    removeOnFail: 1000,
    attempts: 1,
    backoff: {
      type: "exponential" as const,
      delay: 5000,
    },
  };

  const queue = getQueue(taskType);
  try {
    await queue.add("task-submit", { taskId, taskType }, options);
  } catch (error) {
    if (!shouldRebuildQueue(error)) {
      throw error;
    }

    const fresh = await rebuildQueue(taskType);
    await fresh.add("task-submit", { taskId, taskType }, options);
  }
}

export { getQueueName };
