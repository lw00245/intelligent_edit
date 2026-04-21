export type TaskPhase = "pending" | "running" | "success" | "failed" | "unknown";

export type NormalizedTaskStatus = {
  phase: TaskPhase;
  label: string;
  isFinal: boolean;
  progress: number | null;
  message: string | null;
};

export type TaskStatusCacheRecord = {
  taskId: string;
  updatedAt: number;
  normalized: NormalizedTaskStatus;
  upstream: unknown;
};

export type TaskMetaRecord = {
  taskId: string;
  taskName: string;
  projectPath: string;
  imagesCount: number;
  createdAt: number;
};

export type FrameTaskListStatus = "已完成" | "训练中" | "失败";

export type FrameTaskListItem = {
  id: string;
  name: string;
  createdAt: string;
  status: FrameTaskListStatus;
  model: string;
  uploadPath: string;
  submittedTaskName: string;
  submittedBaseLora: string | null;
  submittedProjectPath: string;
};

type CacheGlobal = typeof globalThis & {
  __frameTaskStatusCache?: Map<string, TaskStatusCacheRecord>;
  __frameTaskMetaCache?: Map<string, TaskMetaRecord>;
  __frameTaskListCache?: Map<string, FrameTaskListItem>;
};

const g = globalThis as CacheGlobal;

const statusCache = g.__frameTaskStatusCache ?? new Map<string, TaskStatusCacheRecord>();
const metaCache = g.__frameTaskMetaCache ?? new Map<string, TaskMetaRecord>();
const listCache = g.__frameTaskListCache ?? new Map<string, FrameTaskListItem>();

if (!g.__frameTaskStatusCache) {
  g.__frameTaskStatusCache = statusCache;
}

if (!g.__frameTaskMetaCache) {
  g.__frameTaskMetaCache = metaCache;
}

if (!g.__frameTaskListCache) {
  g.__frameTaskListCache = listCache;
}

export function getTaskStatusCache(taskId: string) {
  return statusCache.get(taskId) ?? null;
}

export function setTaskStatusCache(record: TaskStatusCacheRecord) {
  statusCache.set(record.taskId, record);
}

export function getTaskMeta(taskId: string) {
  return metaCache.get(taskId) ?? null;
}

export function setTaskMeta(record: TaskMetaRecord) {
  metaCache.set(record.taskId, record);
}

export function isCacheFresh(updatedAt: number, ttlMs: number) {
  return Date.now() - updatedAt <= ttlMs;
}

export function upsertFrameTaskListItem(item: FrameTaskListItem) {
  listCache.set(item.id, item);
}

export function updateFrameTaskListStatus(taskId: string, status: FrameTaskListStatus) {
  const existing = listCache.get(taskId);
  if (!existing) {
    return;
  }

  listCache.set(taskId, {
    ...existing,
    status,
  });
}

export function listFrameTaskItems() {
  return Array.from(listCache.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function getFrameTaskItem(taskId: string) {
  return listCache.get(taskId) ?? null;
}
