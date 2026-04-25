import { NextRequest, NextResponse } from "next/server";
import { readdir, stat } from "fs/promises";
import { join, normalize } from "path";
import { getLatestRoleDatasetPath } from "@/lib/role-task-cache";
import { getRoleCardDatasetRoot, getTestDataOssRoot } from "@/lib/project-paths";

const IMAGE_NAME_RE = /\.(png|jpg|jpeg|bmp|webp)$/i;

async function findTrainDir(datasetAbsPath: string) {
  const directTrain = join(datasetAbsPath, "train");
  try {
    const s = await stat(directTrain);
    if (s.isDirectory()) {
      return directTrain;
    }
  } catch {
    // ignore and continue with deep search
  }

  const queue: string[] = [datasetAbsPath];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }

    let entries: Awaited<ReturnType<typeof readdir>>;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      if (entry.name.toLowerCase() === "train") {
        return join(current, entry.name);
      }

      queue.push(join(current, entry.name));
    }
  }

  return null;
}

function resolveDatasetFromParam(datasetPathParam: string): string | null {
  const normalized = datasetPathParam.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  const prefix = "OSS/Datasets/";
  if (!normalized.startsWith(prefix)) {
    return null;
  }
  const rest = normalized.slice(prefix.length).split("/").filter(Boolean)[0];
  if (!rest) return null;
  return normalize(join(getTestDataOssRoot(), "Datasets", "role_card", rest));
}

async function resolveDatasetAbsPath(datasetPathParam?: string) {
  if (datasetPathParam) {
    return resolveDatasetFromParam(datasetPathParam);
  }

  const cached = getLatestRoleDatasetPath();
  if (cached) {
    return cached;
  }

  const root = normalize(getRoleCardDatasetRoot());
  let entries: Awaited<ReturnType<typeof readdir>>;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return null;
  }

  let pickedPath: string | null = null;
  let pickedMtime = -1;

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const datasetDir = join(root, entry.name);
    const trainDir = await findTrainDir(datasetDir);
    try {
      if (!trainDir) {
        continue;
      }

      const datasetStat = await stat(datasetDir);
      if (datasetStat.mtimeMs > pickedMtime) {
        pickedMtime = datasetStat.mtimeMs;
        pickedPath = datasetDir;
      }
    } catch {
      continue;
    }
  }

  return pickedPath;
}

export async function GET(request: NextRequest) {
  try {
    const datasetParam = request.nextUrl.searchParams.get("dataset") ?? undefined;
    const datasetAbsPath = await resolveDatasetAbsPath(datasetParam);
    if (!datasetAbsPath) {
      return NextResponse.json({ images: [], message: "没有预览文件" });
    }

    const trainDir = await findTrainDir(datasetAbsPath);
    if (!trainDir) {
      return NextResponse.json({ images: [], message: "没有预览文件" });
    }

    const files = (await readdir(trainDir, { withFileTypes: true }))
      .filter((item) => item.isFile() && IMAGE_NAME_RE.test(item.name))
      .map((item) => item.name)
      .sort((a, b) => a.localeCompare(b, "zh-CN"));

    return NextResponse.json({ images: files });
  } catch {
    return NextResponse.json({ images: [], message: "没有预览文件" });
  }
}
