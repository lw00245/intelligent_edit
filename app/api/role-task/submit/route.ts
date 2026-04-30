import { access } from "fs/promises";
import { join, normalize } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getTaskSubmitMode } from "@/lib/server/config";
import { createTask, markQueued } from "@/lib/server/task-repo";
import { enqueueTask } from "@/lib/server/task-queue";
import { getRequestUserId } from "@/lib/server/user-context";
import { getRoleCardDatasetRoot, getRoleModelOutputRoot } from "@/lib/project-paths";

export const runtime = "nodejs";

type SubmitBody = {
  task_name?: string;
  dataset_path?: string;
  max_train_steps?: number;
};

function sanitizeSegment(input: string) {
  const s = input.trim().replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
  return s || "untitled";
}

function parseDatasetPath(datasetPath: string) {
  const normalized = datasetPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  const prefix = "OSS/Datasets/";

  if (!normalized.startsWith(prefix)) {
    throw new Error("dataset_path 必须以 /OSS/Datasets/ 开头");
  }

  const rest = normalized.slice(prefix.length).split("/").filter(Boolean);
  if (rest.length === 0) {
    throw new Error("dataset_path 缺少数据集名称");
  }

  if (rest.length === 1) {
    return {
      userSegment: null,
      datasetName: sanitizeSegment(rest[0]),
    };
  }

  return {
    userSegment: sanitizeSegment(rest[0]),
    datasetName: sanitizeSegment(rest[1]),
  };
}

async function findMetaJsonPath(datasetRoot: string) {
  const direct = join(datasetRoot, "meta.json");
  try {
    await access(direct);
    return direct;
  } catch {
    return join(datasetRoot, "meta.json");
  }
}

async function validateDatasetRoot(datasetRoot: string) {
  try {
    await access(datasetRoot);
  } catch {
    throw new Error(`dataset_path 对应目录不存在: ${datasetRoot}`);
  }
}

async function validateMetaJsonPath(metaPath: string) {
  try {
    await access(metaPath);
  } catch {
    throw new Error(`数据集缺少 meta.json: ${metaPath}`);
  }
}

export async function POST(request: NextRequest) {
  let body: SubmitBody;
  try {
    body = (await request.json()) as SubmitBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const taskName = body.task_name?.trim();
  const datasetPath = body.dataset_path?.trim();
  const maxTrainSteps = Number.isFinite(body.max_train_steps)
    ? Math.max(1, Math.floor(Number(body.max_train_steps)))
    : 1;

  if (!taskName || !datasetPath) {
    return NextResponse.json({ error: "task_name 和 dataset_path 必填" }, { status: 400 });
  }

  try {
    const userId = getRequestUserId(request);
    const submitMode = getTaskSubmitMode();
    const datasetInfo = parseDatasetPath(datasetPath);
    const trainDataDir = datasetInfo.userSegment
      ? normalize(join(getRoleCardDatasetRoot(), datasetInfo.userSegment, datasetInfo.datasetName))
      : normalize(join(getRoleCardDatasetRoot(), datasetInfo.datasetName));
    await validateDatasetRoot(trainDataDir);
    const trainDataMeta = await findMetaJsonPath(trainDataDir);
    await validateMetaJsonPath(trainDataMeta);
    const outputDir = normalize(join(getRoleModelOutputRoot(), sanitizeSegment(taskName)));

    const paramsJson = {
      task_type: "anisora",
      task_name: taskName,
      params: {
        task_type: "train",
        train_data_dir: trainDataDir,
        train_data_meta: trainDataMeta,
        output_dir: outputDir,
        max_train_steps: maxTrainSteps,
      },
    };

    const taskId = await createTask({
      userId,
      name: taskName,
      taskType: "角色卡",
      paramsJson,
      inputPath: datasetPath,
      outputPath: outputDir,
    });

    if (submitMode === "queue") {
      await markQueued(taskId);
      await enqueueTask(taskId, "角色卡");

      return NextResponse.json({
        ok: true,
        task_id: taskId,
        user_id: userId,
        mode: "queue",
        task_type: "角色卡",
        params_json: paramsJson,
      });
    }

    return NextResponse.json({
      ok: true,
      task_id: taskId,
      user_id: userId,
      mode: "direct",
      task_type: "角色卡",
      params_json: paramsJson,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    if (detail.includes("dataset_path 对应目录不存在") || detail.includes("数据集缺少 meta.json")) {
      return NextResponse.json(
        {
          error: "数据集校验失败",
          detail,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: "提交角色训练任务失败",
        detail,
      },
      { status: 500 }
    );
  }
}
