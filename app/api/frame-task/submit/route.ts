import { NextRequest, NextResponse } from "next/server";
import { setTaskMeta, setTaskStatusCache, upsertFrameTaskListItem } from "@/lib/frame-task-cache";
import { listOriginalImages, normalizeTaskStatus, submitPipelineTask } from "@/lib/frame-task-service";

export const runtime = "nodejs";

type SubmitBody = {
  task_name?: string;
  project_path?: string;
  base_lora?: string | null;
};

function shellEscapeSingleQuoted(input: string) {
  return `'${input.replace(/'/g, `'"'"'`)}'`;
}

function toCurlCommand(payload: unknown) {
  const body = JSON.stringify(payload, null, 0);
  return `curl -sS -X POST http://localhost:8000/api/v1/tasks/submit -H 'Content-Type: application/json' -d ${shellEscapeSingleQuoted(body)}`;
}

function toListStatus(phase: string) {
  if (phase === "success") return "已完成" as const;
  if (phase === "failed") return "失败" as const;
  return "训练中" as const;
}

function formatDateTime(value: Date) {
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  const hh = String(value.getHours()).padStart(2, "0");
  const mi = String(value.getMinutes()).padStart(2, "0");
  const ss = String(value.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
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

  if (!taskName || !projectPath) {
    return NextResponse.json({ error: "task_name 和 project_path 必填" }, { status: 400 });
  }

  try {
    const finalTaskName = taskName.startsWith("一键生成-") ? taskName : `一键生成-${taskName}`;
    const imageResult = await listOriginalImages(projectPath);

    if (imageResult.images.length === 0) {
      return NextResponse.json({ error: "original_images 目录下没有可用图片" }, { status: 400 });
    }

    const submitPayload = {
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

    console.log("[frame-task] submit curl:");
    console.log(toCurlCommand(submitPayload));

    const { upstream, taskId } = await submitPipelineTask(submitPayload);
    const normalized = normalizeTaskStatus(upstream);

    if (taskId) {
      const createdAt = formatDateTime(new Date());
      const trimmedTaskName = taskName;
      const submittedProjectPath = `/${imageResult.projectPath}`;
      const trimmedBaseLora = body.base_lora?.trim() || null;
      setTaskMeta({
        taskId,
        taskName: finalTaskName,
        projectPath: imageResult.projectPath,
        imagesCount: imageResult.images.length,
        createdAt: Date.now(),
      });

      setTaskStatusCache({
        taskId,
        updatedAt: Date.now(),
        normalized,
        upstream,
      });

      upsertFrameTaskListItem({
        id: taskId,
        name: trimmedTaskName,
        createdAt,
        status: toListStatus(normalized.phase),
        model: trimmedBaseLora || "-",
        uploadPath: submittedProjectPath,
        submittedTaskName: trimmedTaskName,
        submittedBaseLora: trimmedBaseLora,
        submittedProjectPath,
      });
    }

    return NextResponse.json({
      ok: true,
      task_id: taskId,
      images_count: imageResult.images.length,
      status: normalized,
      upstream,
      submit_payload: submitPayload,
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
