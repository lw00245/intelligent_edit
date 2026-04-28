import { NextRequest, NextResponse } from "next/server";
import { listOriginalImages } from "@/lib/frame-task-service";
import { getTaskSubmitMode } from "@/lib/server/config";
import { createTask, markQueued } from "@/lib/server/task-repo";
import { enqueueTask } from "@/lib/server/task-queue";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

type SubmitBody = {
  task_name?: string;
  project_path?: string;
  base_lora?: string | null;
};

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

    const paramsJson = {
      task_type: "pipeline",
      task_name: finalTaskName,
      params: {
        project_path: imageResult.absoluteProjectPath,
        images: imageResult.absoluteImages,
        frame_config: { 帧号: [1, 4, 7, 10] },
        base_lora: body.base_lora ?? null,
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
