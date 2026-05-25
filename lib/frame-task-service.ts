import { readdir } from "fs/promises";
import { extname, isAbsolute, join, normalize, relative } from "path";
import type { NormalizedTaskStatus, TaskPhase } from "@/lib/frame-task-cache";

const DEFAULT_ANIMATE_ROOT = "/root/autodl-fs/Projects/animate";
const DEFAULT_TESTDATA_OSS_ROOT = "/root/autodl-tmp/Projects/next_js_pro/test_data/OSS";
const DEFAULT_UPSTREAM = "http://localhost:8000";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".bmp", ".webp", ".tga"]);

function getAnimateRoot() {
  return process.env.ANIMATE_ROOT?.trim() || DEFAULT_ANIMATE_ROOT;
}

function getUpstreamBase() {
  return process.env.ANIMATE_TASK_API_BASE?.trim() || DEFAULT_UPSTREAM;
}

function getTestDataOssRoot() {
  return process.env.TESTDATA_OSS_ROOT?.trim() || DEFAULT_TESTDATA_OSS_ROOT;
}

function stripLeadingSlash(v: string) {
  return v.replace(/^\/+/, "");
}

function toPosix(v: string) {
  return v.replace(/\\/g, "/");
}

function safeNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) {
    return v;
  }

  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) {
      return n;
    }
  }

  return null;
}

function parseProgress(v: unknown): number | null {
  const n = safeNumber(v);
  if (n === null) {
    return null;
  }
  if (n <= 1 && n >= 0) {
    return Math.round(n * 100);
  }
  if (n < 0) {
    return 0;
  }
  if (n > 100) {
    return 100;
  }
  return Math.round(n);
}

function deepGet(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== "object") {
    return undefined;
  }

  return path.split(".").reduce<unknown>((acc, key) => {
    if (!acc || typeof acc !== "object") {
      return undefined;
    }
    const rec = acc as Record<string, unknown>;
    return rec[key];
  }, obj);
}

function pickTaskId(data: unknown): string | null {
  const candidates = [
    deepGet(data, "task_id"),
    deepGet(data, "taskId"),
    deepGet(data, "id"),
    deepGet(data, "data.task_id"),
    deepGet(data, "data.taskId"),
    deepGet(data, "data.id"),
  ];

  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

function normalizeStatusText(v: unknown): string {
  if (typeof v !== "string") {
    return "";
  }
  return v.trim().toLowerCase();
}

function decidePhase(rawStatus: string): TaskPhase {
  if (!rawStatus) {
    return "unknown";
  }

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

  if (rawStatus.includes("pending") || rawStatus.includes("queue") || rawStatus.includes("wait") || rawStatus.includes("等待")) {
    return "pending";
  }

  if (
    rawStatus.includes("run") ||
    rawStatus.includes("process") ||
    rawStatus.includes("training") ||
    rawStatus.includes("训练") ||
    rawStatus.includes("进行")
  ) {
    return "running";
  }

  return "unknown";
}

function phaseLabel(phase: TaskPhase) {
  if (phase === "pending") return "等待中";
  if (phase === "running") return "执行中";
  if (phase === "success") return "已完成";
  if (phase === "failed") return "失败";
  return "未知";
}

export function resolveProjectPath(projectPath: string) {
  const trimmed = projectPath.trim();
  const normalizedInput = toPosix(stripLeadingSlash(trimmed));
  const frameProjectsPrefix = "OSS/frame-projects/";
  const ossProjectsPrefix = "OSS/Projects/";

  if (normalizedInput.startsWith(frameProjectsPrefix)) {
    const storageRoot = normalize(join(getTestDataOssRoot(), "frame-storage", "projects"));
    const rest = stripLeadingSlash(normalizedInput.slice(frameProjectsPrefix.length));
    const absPath = normalize(join(storageRoot, rest));

    if (!absPath.startsWith(storageRoot)) {
      throw new Error("project_path 超出 frame-projects 允许目录");
    }

    return {
      absoluteProjectPath: absPath,
      relativeProjectPath: `OSS/frame-projects/${rest}`,
    };
  }

  if (normalizedInput.startsWith(ossProjectsPrefix)) {
    const testRoot = normalize(getTestDataOssRoot());
    const rest = stripLeadingSlash(normalizedInput.slice(ossProjectsPrefix.length));
    const absPath = normalize(join(testRoot, "Projects", rest));

    if (!absPath.startsWith(testRoot)) {
      throw new Error("project_path 超出 OSS Projects 允许目录");
    }

    return {
      absoluteProjectPath: absPath,
      relativeProjectPath: `OSS/Projects/${rest}`,
    };
  }

  const testPrefix = "OSS/test_data/Projects/";

  if (normalizedInput.startsWith(testPrefix)) {
    const testRoot = normalize(getTestDataOssRoot());
    const rest = stripLeadingSlash(normalizedInput.slice(testPrefix.length));
    const absPath = normalize(join(testRoot, "Projects", rest));

    if (!absPath.startsWith(testRoot)) {
      throw new Error("project_path 超出 test_data 允许目录");
    }

    return {
      absoluteProjectPath: absPath,
      relativeProjectPath: `OSS/test_data/Projects/${rest}`,
    };
  }

  const animateRoot = normalize(getAnimateRoot());
  const absPath = isAbsolute(trimmed) ? normalize(trimmed) : normalize(join(animateRoot, normalizedInput));

  if (!absPath.startsWith(animateRoot)) {
    throw new Error("project_path 超出允许目录");
  }

  const rel = toPosix(relative(animateRoot, absPath));
  return {
    absoluteProjectPath: absPath,
    relativeProjectPath: stripLeadingSlash(rel),
  };
}

export async function listOriginalImages(projectPath: string) {
  const { absoluteProjectPath, relativeProjectPath } = resolveProjectPath(projectPath);
  const originalDir = join(absoluteProjectPath, "original_images");
  const entries = await readdir(originalDir, { withFileTypes: true });

  const names = entries
    .filter((item) => item.isFile() && IMAGE_EXTS.has(extname(item.name).toLowerCase()))
    .map((item) => item.name)
    .sort((a, b) => a.localeCompare(b, "zh-CN"));

  const images = names.map((name) => `${relativeProjectPath}/original_images/${name}`);
  const absoluteImages = names.map((name) => toPosix(join(absoluteProjectPath, "original_images", name)));

  return {
    absoluteProjectPath: toPosix(absoluteProjectPath),
    projectPath: relativeProjectPath,
    images,
    absoluteImages,
  };
}

export function parseFrameNumbers(input: unknown): number[] {
  if (Array.isArray(input)) {
    const nums = input
      .map((v) => safeNumber(v))
      .filter((v): v is number => v !== null)
      .map((v) => Math.round(v));
    return Array.from(new Set(nums));
  }

  if (typeof input === "string") {
    return parseFrameNumbers(input.split(/[，,\s]+/g).filter(Boolean));
  }

  return [];
}

export async function submitPipelineTask(payload: unknown) {
  const resp = await fetch(`${getUpstreamBase()}/api/v1/tasks/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const detail = typeof data === "object" ? data : { detail: "upstream submit failed" };
    throw new Error(JSON.stringify(detail));
  }

  return {
    upstream: data,
    taskId: pickTaskId(data),
  };
}

export async function fetchTaskStatus(taskId: string) {
  const resp = await fetch(`${getUpstreamBase()}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
    method: "GET",
    cache: "no-store",
  });

  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const detail = typeof data === "object" ? data : { detail: "upstream status failed" };
    throw new Error(JSON.stringify(detail));
  }

  return data;
}

export function normalizeTaskStatus(data: unknown): NormalizedTaskStatus {
  const rawStatus = normalizeStatusText(
    deepGet(data, "status") ??
      deepGet(data, "state") ??
      deepGet(data, "task_status") ??
      deepGet(data, "data.status") ??
      deepGet(data, "data.state")
  );

  const phase = decidePhase(rawStatus);
  const messageCandidate =
    deepGet(data, "message") ?? deepGet(data, "detail") ?? deepGet(data, "error") ?? deepGet(data, "data.message");
  const message = typeof messageCandidate === "string" && messageCandidate.trim() ? messageCandidate : null;

  const progress =
    parseProgress(deepGet(data, "progress")) ??
    parseProgress(deepGet(data, "percentage")) ??
    parseProgress(deepGet(data, "data.progress")) ??
    parseProgress(deepGet(data, "data.percentage"));

  return {
    phase,
    label: phaseLabel(phase),
    isFinal: phase === "success" || phase === "failed",
    progress,
    message,
  };
}
