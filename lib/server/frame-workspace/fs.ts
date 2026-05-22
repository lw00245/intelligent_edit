import { mkdir, readdir, readFile, rm, stat, writeFile } from "fs/promises";
import { basename, extname, join, normalize } from "path";
import { randomUUID } from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { parseFrameZipFileName } from "@/lib/frame-workspace/parse-zip-name";
import type { FrameWorkspaceEntry, FrameWorkspaceManifest } from "@/lib/frame-workspace/types";
import {
  getProjectsAbsRoot,
  getWorkspaceAbsRoot,
  normalizeRelativePath,
  toLogicalProjectPath,
  toLogicalWorkspacePath,
} from "@/lib/frame-workspace/paths";

const execFileAsync = promisify(execFile);

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".bmp", ".webp", ".tga"]);
const MANIFEST_FILE = "manifest.json";

function sanitizeSegment(input: string) {
  const s = input.trim().replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
  return s || "untitled";
}

function safeJoin(baseDir: string, relParts: string[]) {
  const target = normalize(join(baseDir, ...relParts));
  if (!target.startsWith(baseDir)) {
    throw new Error("非法路径");
  }
  return target;
}

async function ensureDir(dir: string) {
  await mkdir(dir, { recursive: true });
}

export async function listWorkspace(userId: number, relativePath: string) {
  const rel = normalizeRelativePath(relativePath);
  const root = getWorkspaceAbsRoot(userId);
  await ensureDir(root);
  const currentAbs = rel ? safeJoin(root, rel.split("/")) : root;

  let manifest: FrameWorkspaceManifest | null = null;
  try {
    const raw = await readFile(join(currentAbs, MANIFEST_FILE), "utf8");
    manifest = JSON.parse(raw) as FrameWorkspaceManifest;
  } catch {
    manifest = null;
  }

  const entries: FrameWorkspaceEntry[] = [];
  let dirEntries: import("fs").Dirent[] = [];
  try {
    dirEntries = await readdir(currentAbs, { withFileTypes: true });
  } catch {
    throw new Error("目录不存在");
  }

  for (const item of dirEntries) {
    const name = String(item.name);
    if (name === MANIFEST_FILE) continue;
    if (item.isDirectory()) {
      entries.push({ name, type: "dir" });
      continue;
    }
    if (item.isFile() && name.toLowerCase().endsWith(".zip")) {
      const parsedResult = parseFrameZipFileName(name);
      entries.push({
        name,
        type: "zip",
        parsed: parsedResult.ok ? parsedResult.parsed : null,
        parseError: parsedResult.ok ? null : parsedResult.error,
      });
    }
  }

  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name, "zh-CN");
  });

  return {
    path: rel,
    logicalPath: toLogicalWorkspacePath(userId, rel),
    segments: rel ? rel.split("/") : [],
    entries,
    manifest,
  };
}

export async function mkdirWorkspace(userId: number, parentPath: string, name: string) {
  const parentRel = normalizeRelativePath(parentPath);
  const segment = sanitizeSegment(name);
  const root = getWorkspaceAbsRoot(userId);
  await ensureDir(root);
  const parentAbs = parentRel ? safeJoin(root, parentRel.split("/")) : root;
  const targetAbs = safeJoin(parentAbs, [segment]);
  await ensureDir(targetAbs);
  const rel = parentRel ? `${parentRel}/${segment}` : segment;
  return {
    path: rel,
    logicalPath: toLogicalWorkspacePath(userId, rel),
  };
}

async function collectImagesFromDir(dir: string, out: string[]) {
  const items = await readdir(dir, { withFileTypes: true });
  for (const item of items) {
    const full = join(dir, item.name);
    if (item.isDirectory()) {
      await collectImagesFromDir(full, out);
      continue;
    }
    if (item.isFile() && IMAGE_EXTS.has(extname(item.name).toLowerCase())) {
      out.push(full);
    }
  }
}

export async function importZipToProject(
  userId: number,
  workspaceRelPath: string,
  zipFileName: string,
  zipBuffer: Buffer
) {
  const rel = normalizeRelativePath(workspaceRelPath);
  const parsedResult = parseFrameZipFileName(zipFileName);
  if (!parsedResult.ok) {
    throw new Error(parsedResult.error);
  }
  const { parsed } = parsedResult;

  const workspaceRoot = getWorkspaceAbsRoot(userId);
  const workspaceDir = rel ? safeJoin(workspaceRoot, rel.split("/")) : workspaceRoot;
  await ensureDir(workspaceDir);

  const zipAbs = safeJoin(workspaceDir, [sanitizeSegment(zipFileName)]);
  await writeFile(zipAbs, zipBuffer);

  const taskName = sanitizeSegment(parsed.taskName);
  const episode = sanitizeSegment(parsed.episode);
  const scene = sanitizeSegment(parsed.scene);
  const shot = sanitizeSegment(parsed.shot);
  const layer = sanitizeSegment(parsed.layer);

  const projectAbs = safeJoin(getProjectsAbsRoot(userId), [taskName, episode, scene, shot, layer]);
  const originalDir = safeJoin(projectAbs, ["original_images"]);
  await rm(projectAbs, { recursive: true, force: true });
  await ensureDir(originalDir);

  const tempDir = safeJoin(workspaceDir, [`.unzip-${randomUUID()}`]);
  await ensureDir(tempDir);
  try {
    await execFileAsync("unzip", ["-o", zipAbs, "-d", tempDir], { maxBuffer: 64 * 1024 * 1024 });
    const sources: string[] = [];
    await collectImagesFromDir(tempDir, sources);
    if (sources.length === 0) {
      throw new Error("ZIP 内未找到可用图片（png/jpg/jpeg/bmp/webp/tga）");
    }

    const usedNames = new Set<string>();
    let savedCount = 0;
    for (const src of sources) {
      const safeName = sanitizeSegment(basename(src));
      const ext = extname(safeName).toLowerCase();
      if (!IMAGE_EXTS.has(ext)) continue;

      let finalName = safeName;
      let duplicateIdx = 1;
      while (usedNames.has(finalName)) {
        const base = safeName.slice(0, -ext.length) || safeName;
        finalName = `${base}_${duplicateIdx}${ext}`;
        duplicateIdx += 1;
      }
      usedNames.add(finalName);

      const targetPath = safeJoin(originalDir, [finalName]);
      const buf = await readFile(src);
      await writeFile(targetPath, buf);
      savedCount += 1;
    }

    if (savedCount === 0) {
      throw new Error("ZIP 内未找到可用图片");
    }

    const importId = randomUUID();
    const projectPath = toLogicalProjectPath(userId, {
      taskName,
      episode,
      scene,
      shot,
      layer,
    });

    const manifest: FrameWorkspaceManifest = {
      importId,
      workspacePath: toLogicalWorkspacePath(userId, rel),
      projectPath,
      parsed,
      savedFiles: savedCount,
      importedAt: new Date().toISOString(),
    };

    await writeFile(join(workspaceDir, MANIFEST_FILE), JSON.stringify(manifest, null, 2), "utf8");

    return {
      importId,
      projectPath,
      parsed,
      savedFiles: savedCount,
      manifest,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
