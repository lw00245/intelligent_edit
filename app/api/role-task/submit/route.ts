import { access, readdir, rm, writeFile } from "fs/promises";
import { join, normalize } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getTaskSubmitMode } from "@/lib/server/config";
import { createTask, markQueued } from "@/lib/server/task-repo";
import { enqueueTask } from "@/lib/server/task-queue";
import { dbQuery } from "@/lib/server/db";
import { getRequestUserId } from "@/lib/server/user-context";
import { getRoleCardDatasetRoot, getRoleModelOutputRoot } from "@/lib/project-paths";

export const runtime = "nodejs";

type SubmitBody = {
  task_name?: string;
  dataset_path?: string;
  max_train_steps?: number;
};

type MetaItem = {
  file_path: string;
  text: string;
  type: "image";
};

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tga"]);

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

async function validateDirExists(datasetRoot: string, hint: string) {
  try {
    await access(datasetRoot);
  } catch {
    throw new Error(`${hint}: ${datasetRoot}`);
  }
}

async function validateTrainDirHasImages(trainDir: string) {
  const entries = await readdir(trainDir, { withFileTypes: true });
  const hasImage = entries.some((entry) => {
    if (!entry.isFile()) {
      return false;
    }
    const lower = entry.name.toLowerCase();
    return (
      lower.endsWith(".jpg") ||
      lower.endsWith(".jpeg") ||
      lower.endsWith(".png") ||
      lower.endsWith(".webp") ||
      lower.endsWith(".bmp") ||
      lower.endsWith(".tga")
    );
  });

  if (!hasImage) {
    throw new Error(`train 目录没有可用图片: ${trainDir}`);
  }
}

function buildMetaText(taskName: string) {
  const safeTaskName = taskName.trim() || "unknown";
  return `This is about a charactor named ${safeTaskName}.`;
}

async function writeTrainMetaJson(datasetRoot: string, trainDir: string, taskName: string) {
  const entries = await readdir(trainDir, { withFileTypes: true });

  const imageNames = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const lower = name.toLowerCase();
      return Array.from(IMAGE_EXTS).some((ext) => lower.endsWith(ext));
    })
    .sort((a, b) => a.localeCompare(b, "en"));

  if (imageNames.length === 0) {
    throw new Error(`train 目录没有可用图片: ${trainDir}`);
  }

  const metaItems: MetaItem[] = imageNames.map((name) => ({
    file_path: `train/${name}`,
    text: buildMetaText(taskName),
    type: "image",
  }));

  const metaPath = normalize(join(datasetRoot, "meta.json"));
  await writeFile(metaPath, `${JSON.stringify(metaItems, null, 2)}\n`, "utf8");
  return metaPath;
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
    const userResult = await dbQuery<{ username: string }>(
      "SELECT username FROM users WHERE id = $1",
      [userId]
    );
    const usernameRaw = userResult.rows[0]?.username ?? `user_${userId}`;
    const username = sanitizeSegment(usernameRaw);
    const submitMode = getTaskSubmitMode();
    const datasetInfo = parseDatasetPath(datasetPath);
    const datasetRoot = datasetInfo.userSegment
      ? normalize(join(getRoleCardDatasetRoot(), datasetInfo.userSegment, datasetInfo.datasetName))
      : normalize(join(getRoleCardDatasetRoot(), datasetInfo.datasetName));
    const trainDataDir = normalize(join(datasetRoot, "train"));
    await validateDirExists(datasetRoot, "dataset_path 对应目录不存在");
    await validateDirExists(trainDataDir, "dataset_path 缺少 train 目录");
    await validateTrainDirHasImages(trainDataDir);
    const trainDataMeta = await writeTrainMetaJson(datasetRoot, trainDataDir, taskName);

    const outputDir = normalize(join(getRoleModelOutputRoot(), username, sanitizeSegment(taskName)));
    await rm(outputDir, { recursive: true, force: true });

    const paramsJson = {
      task_type: "anisora",
      task_name: taskName,
      params: {
        task_type: "train",
        train_data_dir: datasetRoot,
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
    if (
      detail.includes("dataset_path 对应目录不存在") ||
      detail.includes("dataset_path 缺少 train 目录") ||
      detail.includes("train 目录没有可用图片")
    ) {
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
