import { access } from "fs/promises";
import { join, normalize } from "path";
import { NextRequest, NextResponse } from "next/server";
import { normalizeTaskStatus, submitPipelineTask } from "@/lib/frame-task-service";
import { upsertRoleTaskListItem } from "@/lib/role-task-cache";
import { getRoleCardDatasetRoot, getRoleModelOutputRoot } from "@/lib/project-paths";

export const runtime = "nodejs";

const toListStatus = (phase: string) => {
  if (phase === "success") return "已完成" as const;
  if (phase === "failed") return "失败" as const;
  return "训练中" as const;
};

const formatDateTime = (value: Date) => {
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  const hh = String(value.getHours()).padStart(2, "0");
  const mi = String(value.getMinutes()).padStart(2, "0");
  const ss = String(value.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
};

type SubmitBody = {
  task_name?: string;
  dataset_path?: string;
  max_train_steps?: number;
};

function sanitizeSegment(input: string) {
  const s = input.trim().replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
  return s || "untitled";
}

function parseDatasetName(datasetPath: string) {
  const normalized = datasetPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  const prefix = "OSS/Datasets/";

  if (!normalized.startsWith(prefix)) {
    throw new Error("dataset_path 必须以 /OSS/Datasets/ 开头");
  }

  const rest = normalized.slice(prefix.length).split("/").filter(Boolean);
  if (rest.length === 0) {
    throw new Error("dataset_path 缺少数据集名称");
  }

  return sanitizeSegment(rest[0]);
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

export async function POST(request: NextRequest) {
  let body: SubmitBody;

  try {
    body = (await request.json()) as SubmitBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const taskName = body.task_name?.trim();
  const datasetPath = body.dataset_path?.trim();
  const maxTrainSteps = Number.isFinite(body.max_train_steps) ? Math.max(1, Math.floor(Number(body.max_train_steps))) : 1;

  if (!taskName || !datasetPath) {
    return NextResponse.json({ error: "task_name 和 dataset_path 必填" }, { status: 400 });
  }

  try {
    const datasetName = parseDatasetName(datasetPath);
    const trainDataDir = normalize(join(getRoleCardDatasetRoot(), datasetName));
    const trainDataMeta = await findMetaJsonPath(trainDataDir);
    const outputDir = normalize(join(getRoleModelOutputRoot(), sanitizeSegment(taskName)));

    const submitPayload = {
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

    const { upstream, taskId } = await submitPipelineTask(submitPayload);
    const normalized = normalizeTaskStatus(upstream);
    const finalTaskId = taskId || `role-${Date.now()}`;

    upsertRoleTaskListItem({
      id: finalTaskId,
      name: taskName,
      createdAt: formatDateTime(new Date()),
      status: toListStatus(normalized.phase),
      engine: "anisora/train",
      datasetPath,
      submittedTaskName: taskName,
      submittedDatasetPath: datasetPath,
      submittedMaxTrainSteps: maxTrainSteps,
      submittedOutputDir: outputDir,
    });

    return NextResponse.json({
      ok: true,
      task_id: finalTaskId,
      status: normalized,
      submit_payload: submitPayload,
      upstream,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "提交角色训练任务失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
