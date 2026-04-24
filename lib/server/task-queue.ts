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
    queueMap.set(name, queue);
  }
  return queue;
}

export async function enqueueTask(taskId: string, taskType: TaskType): Promise<void> {
  const queue = getQueue(taskType);
  await queue.add(
    "task-submit",
    { taskId, taskType },
    {
      jobId: `task-${taskId}`,
      removeOnComplete: 1000,
      removeOnFail: 1000,
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
    }
  );
}

export { getQueueName };
