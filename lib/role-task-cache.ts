import { readFileSync, writeFileSync } from "fs";
import { normalize } from "path";

const ROLE_DATASET_STATE_FILE = "/tmp/next_role_latest_dataset_path.txt";

type RoleDatasetState = {
  datasetAbsPath: string;
  updatedAt: number;
};

export type RoleTaskListStatus = "已完成" | "训练中" | "失败";

export type RoleTaskListItem = {
  id: string;
  name: string;
  createdAt: string;
  status: RoleTaskListStatus;
  engine: string;
  datasetPath: string;
  submittedTaskName: string;
  submittedDatasetPath: string;
  submittedMaxTrainSteps: number;
  submittedOutputDir: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __roleDatasetState__: RoleDatasetState | undefined;
  // eslint-disable-next-line no-var
  var __roleTaskListCache__: Map<string, RoleTaskListItem> | undefined;
}

function getGlobalState() {
  return globalThis.__roleDatasetState__;
}

const roleTaskListCache = globalThis.__roleTaskListCache__ ?? new Map<string, RoleTaskListItem>();

if (!globalThis.__roleTaskListCache__) {
  globalThis.__roleTaskListCache__ = roleTaskListCache;
}

export function setLatestRoleDatasetPath(datasetAbsPath: string) {
  const normalizedPath = normalize(datasetAbsPath);
  globalThis.__roleDatasetState__ = {
    datasetAbsPath: normalizedPath,
    updatedAt: Date.now(),
  };

  try {
    writeFileSync(ROLE_DATASET_STATE_FILE, `${normalizedPath}\n`, "utf-8");
  } catch {
    // ignore file persistence errors
  }
}

export function getLatestRoleDatasetPath() {
  const memPath = getGlobalState()?.datasetAbsPath;
  if (memPath) {
    return memPath;
  }

  try {
    const filePath = readFileSync(ROLE_DATASET_STATE_FILE, "utf-8").trim();
    if (!filePath) {
      return null;
    }
    return normalize(filePath);
  } catch {
    return null;
  }
}

export function upsertRoleTaskListItem(item: RoleTaskListItem) {
  roleTaskListCache.set(item.id, item);
}

export function getRoleTaskItem(taskId: string) {
  return roleTaskListCache.get(taskId) ?? null;
}

export function listRoleTaskItems() {
  return Array.from(roleTaskListCache.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
