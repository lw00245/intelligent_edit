import { Worker } from "bullmq";
import { getRedisClient } from "@/lib/server/redis";
import { getQueueName } from "@/lib/server/task-queue";
import type { TaskQueueJob } from "@/lib/server/task-queue";
import {
  getTaskById,
  markRunning,
  markFailed,
  markSucceeded,
  bindUpstreamTaskId,
} from "@/lib/server/task-repo";
import { submitToPython, fetchPythonTaskStatus } from "@/lib/server/task-service";

const TASK_TYPES = ["插帧", "角色卡"] as const;

const POLL_INTERVAL_MS = 5000;
const POLL_MAX_DURATION_MS = 30 * 60 * 1000;

function normalizeStatusText(v: unknown): string {
  if (typeof v !== "string") return "";
  return v.trim().toLowerCase();
}

function isFinalStatus(rawStatus: string): "success" | "failed" | null {
  if (!rawStatus) return null;
  if (
    rawStatus.includes("success") ||
    rawStatus.includes("done") ||
    rawStatus.includes("complete") ||
    rawStatus.includes("finished") ||
    rawStatus.includes("已完成") ||
    rawStatus.includes("成功")
  ) {
    return "success";
  }
  if (
    rawStatus.includes("fail") ||
    rawStatus.includes("error") ||
    rawStatus.includes("cancel") ||
    rawStatus.includes("失败")
  ) {
    return "failed";
  }
  return null;
}

function deepGet(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (!acc || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

function extractError(data: unknown): string {
  const candidates = [
    deepGet(data, "error"),
    deepGet(data, "detail"),
    deepGet(data, "message"),
    deepGet(data, "data.error"),
    deepGet(data, "data.detail"),
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c;
  }
  return "unknown error";
}

function extractOutputPath(data: unknown): string | null {
  const candidates = [
    deepGet(data, "output_path"),
    deepGet(data, "output_dir"),
    deepGet(data, "result.output_path"),
    deepGet(data, "data.output_path"),
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c;
  }
  return null;
}

async function pollUntilDone(upstreamTaskId: string): Promise<void> {
  const startTime = Date.now();

  while (Date.now() - startTime < POLL_MAX_DURATION_MS) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

    const data = await fetchPythonTaskStatus(upstreamTaskId);
    const rawStatus = normalizeStatusText(
      deepGet(data, "status") ?? deepGet(data, "state") ?? deepGet(data, "task_status")
    );
    const final = isFinalStatus(rawStatus);

    if (final === "success") {
      return;
    }

    if (final === "failed") {
      throw new Error(extractError(data));
    }
  }

  throw new Error("poll timeout");
}

function createWorker(taskType: string) {
  const queueName = getQueueName(taskType as "插帧" | "角色卡");
  const concurrency = Number(process.env.TASK_WORKER_CONCURRENCY || 8);

  const worker = new Worker<TaskQueueJob>(
    queueName,
    async (job) => {
      const { taskId } = job.data;
      const task = await getTaskById(taskId);
      if (!task) {
        throw new Error(`task not found: ${taskId}`);
      }

      await markRunning(task.id);

      try {
        const payload = task.params_json;
        const { upstreamTaskId } = await submitToPython(payload);

        if (!upstreamTaskId) {
          throw new Error("python upstream returned empty task_id");
        }

        await bindUpstreamTaskId(task.id, upstreamTaskId);
        console.log(`[worker:${taskType}] submitted local=${task.id} upstream=${upstreamTaskId}, polling...`);

        await pollUntilDone(upstreamTaskId);

        const finalData = await fetchPythonTaskStatus(upstreamTaskId);
        const outputPath = extractOutputPath(finalData);
        await markSucceeded(task.id, outputPath ?? undefined);
        console.log(`[worker:${taskType}] succeeded local=${task.id}`);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        await markFailed(task.id, detail);
        throw error;
      }
    },
    {
      connection: getRedisClient(),
      concurrency,
    }
  );

  worker.on("completed", (job) => {
    console.log(`[worker:${taskType}] completed ${job.id}`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[worker:${taskType}] failed ${job?.id}: ${err.message}`);
  });

  console.log(`[worker] started taskType=${taskType} queue=${queueName} concurrency=${concurrency}`);
  return worker;
}

for (const taskType of TASK_TYPES) {
  createWorker(taskType);
}
