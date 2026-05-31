import { NextRequest, NextResponse } from "next/server";
import { listOriginalImages } from "@/lib/frame-task-service";
import { getTaskSubmitMode } from "@/lib/server/config";
import { createTask, markQueued } from "@/lib/server/task-repo";
import { resolveSucceededRoleOutputPathByRef } from "@/lib/server/task-repo";
import { enqueueTask } from "@/lib/server/task-queue";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type SubmitBody = {
  task_name?: string;
  project_path?: string;
  base_lora?: string | null;
};

function parseProjectMetaFromPath(pathLike: string) {
  const normalized = String(pathLike || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (!normalized) {
    return { projectName: "", episode: "", scene: "", shot: "", layer: "" };
  }

  const parts = normalized.split("/").filter(Boolean);
  // If path ends with original_images, drop it
  const tail = parts[parts.length - 1]?.toLowerCase() === "original_images" ? parts.slice(0, -1) : parts;

  if (tail.length >= 5) {
    return {
      projectName: tail[tail.length - 5] ?? "",
      episode: tail[tail.length - 4] ?? "",
      scene: tail[tail.length - 3] ?? "",
      shot: tail[tail.length - 2] ?? "",
      layer: tail[tail.length - 1] ?? "",
    };
  }

  return { projectName: "", episode: "", scene: "", shot: "", layer: "" };
}

function parseFrameNumberFromName(name: string): number | null {
  const noExt = name.replace(/\.[^.]+$/, "").trim();
  if (!noExt) {
    return null;
  }

  if (/^\d+$/.test(noExt)) {
    return Number.parseInt(noExt, 10);
  }

  const trailing = noExt.match(/(\d+)$/);
  if (!trailing) {
    return null;
  }
  return Number.parseInt(trailing[1], 10);
}

function buildFrameConfigFromImagePaths(imagePaths: string[]): number[] {
  const frames = imagePaths
    .map((pathLike) => pathLike.replace(/\\/g, "/").split("/").pop() || "")
    .map((name) => parseFrameNumberFromName(name))
    .filter((n): n is number => Number.isFinite(n));

  return Array.from(new Set(frames)).sort((a, b) => a - b);
}

function inferTaskNameFromProjectPath(projectPath: string) {
  const normalized = projectPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (!normalized) {
    return "";
  }
  const parts = normalized.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

export async function POST(request: NextRequest) {
  let body: SubmitBody;
  try {
    body = (await request.json()) as SubmitBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const taskName = body.task_name?.trim();
  const projectPath = body.project_path?.trim();

  const inferredTaskName = projectPath ? inferTaskNameFromProjectPath(projectPath) : "";
  const finalTaskName = taskName || inferredTaskName;

  if (!finalTaskName || !projectPath) {
    return NextResponse.json({ error: "task_name(或可推断任务名) 和 project_path 必填" }, { status: 400 });
  }

  try {
    const userId = getRequestUserId(request);
    const submitMode = getTaskSubmitMode();
    const imageResult = await listOriginalImages(projectPath);

    if (imageResult.images.length === 0) {
      return NextResponse.json({ error: "original_images 目录下没有可用图片" }, { status: 400 });
    }

    const frameNumbers = buildFrameConfigFromImagePaths(imageResult.absoluteImages);
    if (frameNumbers.length === 0) {
      return NextResponse.json({ error: "无法从 original_images 文件名解析帧号" }, { status: 400 });
    }

    const baseLoraRef = typeof body.base_lora === "string" ? body.base_lora.trim() : "";
    const resolvedBaseLora = baseLoraRef
      ? await resolveSucceededRoleOutputPathByRef(userId, baseLoraRef)
      : null;

    if (baseLoraRef && !resolvedBaseLora) {
      return NextResponse.json(
        { error: "未找到可用角色卡模型路径，请确认角色卡任务已成功且归属当前用户" },
        { status: 400 }
      );
    }

    const projectMeta = parseProjectMetaFromPath(imageResult.projectPath);

    const paramsJson = {
      task_type: "pipeline",
      task_name: finalTaskName,
      params: {
        project_path: imageResult.absoluteProjectPath,
        project_name: projectMeta.projectName,
        episode: projectMeta.episode,
        scene: projectMeta.scene,
        shot: projectMeta.shot,
        layer: projectMeta.layer,
        images: imageResult.absoluteImages,
        frame_config: { 帧号: frameNumbers },
        base_lora_ref: baseLoraRef || null,
        base_lora: resolvedBaseLora,
        inference_config: { 需求: "加载" },
        quantilizer_config: { 需求: "加载" },
      },
      priority: 1,
    };

    const taskId = await createTask({
      userId,
      name: finalTaskName,
      taskType: "插帧",
      paramsJson,
      inputPath: imageResult.projectPath,
    });

    if (submitMode === "queue") {
      await markQueued(taskId);
      await enqueueTask(taskId, "插帧");

      return NextResponse.json({
        ok: true,
        task_id: taskId,
        user_id: userId,
        mode: "queue",
        task_type: "插帧",
        images_count: imageResult.images.length,
        params_json: paramsJson,
      });
    }

    return NextResponse.json({
      ok: true,
      task_id: taskId,
      user_id: userId,
      mode: "direct",
      task_type: "插帧",
      images_count: imageResult.images.length,
      params_json: paramsJson,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "提交插帧任务失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
