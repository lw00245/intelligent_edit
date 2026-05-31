import { NextResponse } from "next/server";
import { getTaskById } from "@/lib/server/task-repo";

export const runtime = "nodejs";

type Ctx = {
  params: Promise<{ taskId: string }> | { taskId: string };
};

function parseProjectMeta(pathLike: string) {
  const normalized = String(pathLike || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (!normalized) {
    return {
      projectName: "",
      episode: "",
      scene: "",
      shot: "",
      layer: "",
    };
  }

  const rawParts = normalized.split("/").filter(Boolean);
  const parts =
    rawParts[rawParts.length - 1]?.toLowerCase() === "original_images"
      ? rawParts.slice(0, -1)
      : rawParts;
  const frameProjectsIdx = parts.findIndex((part) => part.toLowerCase() === "frame-projects");
  if (frameProjectsIdx >= 0 && parts.length >= frameProjectsIdx + 7) {
    return {
      projectName: parts[frameProjectsIdx + 2] ?? "",
      episode: parts[frameProjectsIdx + 3] ?? "",
      scene: parts[frameProjectsIdx + 4] ?? "",
      shot: parts[frameProjectsIdx + 5] ?? "",
      layer: parts[frameProjectsIdx + 6] ?? "",
    };
  }

  const projectsIdx = parts.findIndex((part) => part.toLowerCase() === "projects");
  if (projectsIdx >= 0 && parts.length >= projectsIdx + 8) {
    return {
      projectName: parts[projectsIdx + 2] ?? "",
      episode: parts[projectsIdx + 3] ?? "",
      scene: parts[projectsIdx + 4] ?? "",
      shot: parts[projectsIdx + 5] ?? "",
      layer: parts[projectsIdx + 6] ?? "",
    };
  }

  if (parts.length >= 5) {
    return {
      projectName: parts[parts.length - 5] ?? "",
      episode: parts[parts.length - 4] ?? "",
      scene: parts[parts.length - 3] ?? "",
      shot: parts[parts.length - 2] ?? "",
      layer: parts[parts.length - 1] ?? "",
    };
  }

  return {
    projectName: "",
    episode: "",
    scene: "",
    shot: "",
    layer: "",
  };
}

async function resolveTaskId(params: Ctx["params"]) {
  const raw = await Promise.resolve(params);
  return raw.taskId;
}

export async function GET(_request: Request, ctx: Ctx) {
  const taskId = (await resolveTaskId(ctx.params)).trim();
  if (!taskId) {
    return NextResponse.json({ error: "taskId 不能为空" }, { status: 400 });
  }

  const task = await getTaskById(taskId);
  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const paramsObj =
    task.params_json && typeof task.params_json === "object"
      ? (task.params_json as { params?: { base_lora?: string | null; base_lora_ref?: string | null } })
      : null;
  const baseLora = paramsObj?.params?.base_lora ?? null;
  const baseLoraRef = paramsObj?.params?.base_lora_ref ?? null;
  const projectMeta = parseProjectMeta(task.input_path ?? "");

  // Prefer values from params_json.params when available (they may have been parsed at submit time)
  const submittedProjectName =
    (paramsObj as any)?.params?.project_name || projectMeta.projectName || task.name;
  const submittedEpisode = (paramsObj as any)?.params?.episode || projectMeta.episode;
  const submittedScene = (paramsObj as any)?.params?.scene || projectMeta.scene;
  const submittedShot = (paramsObj as any)?.params?.shot || projectMeta.shot;
  const submittedLayer = (paramsObj as any)?.params?.layer || projectMeta.layer;
  const item = {
    id: task.id,
    submittedTaskName: task.name,
    submittedProjectName,
    submittedEpisode,
    submittedScene,
    submittedShot,
    submittedLayer,
    submittedBaseLoraRef: typeof baseLoraRef === "string" ? baseLoraRef : null,
    submittedBaseLora: typeof baseLora === "string" ? baseLora : null,
    submittedProjectPath: task.input_path ?? "",
    createdAt: task.created_at,
    status: task.status,
  };

  return NextResponse.json({ item });
}
