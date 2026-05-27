import { join, normalize } from "path";
import { getTestDataOssRoot } from "@/lib/project-paths";

/** 逻辑前缀（API / 预览用） */
export const FRAME_WORKSPACE_LOGICAL_PREFIX = "OSS/frame-workspace/";
export const FRAME_PROJECTS_LOGICAL_PREFIX = "OSS/frame-projects/";
export const OSS_PROJECTS_LOGICAL_PREFIX = "OSS/Projects/";

export function getFrameStorageRoot() {
  return normalize(join(getTestDataOssRoot(), "frame-storage"));
}

export function getWorkspaceAbsRoot(userId: number) {
  return normalize(join(getFrameStorageRoot(), "workspace", String(userId)));
}

export function getProjectsAbsRoot(userId: number) {
  return normalize(join(getFrameStorageRoot(), "projects", String(userId)));
}

/**
 * OSS mirror root for a given user (by username).
 * E.g. .../test_data/OSS/Projects/allen/
 */
export function getOssProjectsAbsRoot(username: string) {
  return normalize(join(getTestDataOssRoot(), "Projects", username));
}

export function toLogicalWorkspacePath(userId: number, relativePath: string) {
  const rel = normalizeRelativePath(relativePath);
  return rel ? `${FRAME_WORKSPACE_LOGICAL_PREFIX}${userId}/${rel}` : `${FRAME_WORKSPACE_LOGICAL_PREFIX}${userId}`;
}

export function toLogicalProjectPath(
  userId: number,
  segments: { taskName: string; episode: string; scene: string; shot: string; layer: string }
) {
  const { taskName, episode, scene, shot, layer } = segments;
  return `${FRAME_PROJECTS_LOGICAL_PREFIX}${userId}/${taskName}/${episode}/${scene}/${shot}/${layer}`;
}

/**
 * Logical OSS project path using the username for the human-readable segment.
 * E.g. OSS/Projects/allen/2026-05-22/my-project
 */
export function toLogicalOssProjectPath(username: string, relativePath: string) {
  const rel = normalizeRelativePath(relativePath);
  return rel ? `${OSS_PROJECTS_LOGICAL_PREFIX}${username}/${rel}` : `${OSS_PROJECTS_LOGICAL_PREFIX}${username}`;
}

export function normalizeRelativePath(pathLike: string) {
  return pathLike
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .filter((p) => p && p !== "." && p !== "..")
    .join("/");
}

export function todayDateSegment() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
