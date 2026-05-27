import { mkdir, readdir, readFile, rm, stat, writeFile } from "fs/promises";
import { basename, dirname, extname, join, normalize } from "path";
import { randomUUID } from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { parseFrameZipFileName } from "@/lib/frame-workspace/parse-zip-name";
import type { FrameProjectManifest, FrameWorkspaceEntry, FrameWorkspaceManifest } from "@/lib/frame-workspace/types";
import { resolveUsername } from "@/lib/server/user-context";
import {
  getOssProjectsAbsRoot,
  getProjectsAbsRoot,
  getWorkspaceAbsRoot,
  normalizeRelativePath,
  toLogicalOssProjectPath,
  toLogicalProjectPath,
  toLogicalWorkspacePath,
} from "@/lib/frame-workspace/paths";

const execFileAsync = promisify(execFile);

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".bmp", ".webp", ".tga"]);
const MANIFEST_FILE = "manifest.json";
const PROJECT_ORIGINAL_DIR = "original_images";
const PROJECT_RESULT_DIR = "result_images";

function sanitizeSegment(input: string) {
  const s = input.trim().replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
  return s || "untitled";
}

function safeJoin(baseDir: string, relParts: string[]) {
  const target = normalize(join(baseDir, ...relParts));
  if (target !== baseDir && !target.startsWith(`${baseDir}/`)) {
    throw new Error("非法路径");
  }
  return target;
}

async function ensureDir(dir: string) {
  await mkdir(dir, { recursive: true });
}

async function readProjectManifest(filePath: string): Promise<FrameProjectManifest | null> {
  try {
    const raw = await readFile(filePath, "utf8");
    const manifest = JSON.parse(raw) as FrameProjectManifest;
    return manifest.projectType === "frame-interpolation" ? manifest : null;
  } catch {
    return null;
  }
}

function countImageFiles(files: FolderUploadFile[]) {
  return files.filter((file) => IMAGE_EXTS.has(extname(file.relativePath).toLowerCase())).length;
}

export async function listWorkspace(userId: number, relativePath: string) {
  const [username] = await Promise.all([resolveUsername(userId)]);
  const rel = normalizeRelativePath(relativePath);
  const root = getWorkspaceAbsRoot(userId);
  await ensureDir(root);
  const currentAbs = rel ? safeJoin(root, rel.split("/")) : root;
  const relParts = rel ? rel.split("/") : [];
  const currentName = relParts.at(-1) ?? "";
  const parentRel = relParts.slice(0, -1).join("/");
  const parentAbs = parentRel ? safeJoin(root, parentRel.split("/")) : root;

  const projectManifest = await readProjectManifest(join(currentAbs, MANIFEST_FILE));
  const parentProjectManifest = currentName === PROJECT_ORIGINAL_DIR ? await readProjectManifest(join(parentAbs, MANIFEST_FILE)) : null;
  let manifest: FrameWorkspaceManifest | null = projectManifest ?? parentProjectManifest;
  if (!manifest) {
    try {
      const raw = await readFile(join(currentAbs, MANIFEST_FILE), "utf8");
      manifest = JSON.parse(raw) as FrameWorkspaceManifest;
    } catch {
      manifest = null;
    }
  }

  if (projectManifest) {
    const ossProjectRoot = rel ? safeJoin(getOssProjectsAbsRoot(username), rel.split("/")) : getOssProjectsAbsRoot(username);
    await ensureDir(safeJoin(currentAbs, [PROJECT_ORIGINAL_DIR]));
    await ensureDir(safeJoin(ossProjectRoot, [PROJECT_ORIGINAL_DIR]));
    await ensureDir(safeJoin(ossProjectRoot, [PROJECT_RESULT_DIR]));
  }

  const entries: FrameWorkspaceEntry[] = [];
  let dirEntries: import("fs").Dirent[] = [];
  try {
    dirEntries = await readdir(currentAbs, { withFileTypes: true });
  } catch {
    throw new Error("目录不存在");
  }

  const existingKeys = new Set<string>();

  for (const item of dirEntries) {
    const name = String(item.name);
    if (name === MANIFEST_FILE) continue;
    if (item.isDirectory()) {
      const childManifest = await readProjectManifest(join(currentAbs, name, MANIFEST_FILE));
      entries.push({ name, type: childManifest ? "project" : "dir", project: childManifest });
      existingKeys.add(`dir:${name}`);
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
      existingKeys.add(`zip:${name}`);
    }
  }

  const ossRoot = getOssProjectsAbsRoot(username);
  const ossProjectRel = parentProjectManifest ? parentRel : rel;
  const ossProjectRoot = ossProjectRel ? safeJoin(ossRoot, ossProjectRel.split("/")) : ossRoot;
  const ossCurrentAbs = parentProjectManifest ? safeJoin(ossProjectRoot, [PROJECT_ORIGINAL_DIR]) : ossProjectRoot;
  if (!projectManifest) {
    try {
      const ossItems = await readdir(ossCurrentAbs, { withFileTypes: true });
      for (const item of ossItems) {
        const name = String(item.name);
        if (item.isFile() && !existingKeys.has(`file:${name}`) && !existingKeys.has(`zip:${name}`)) {
          entries.push({ name, type: "file" });
          existingKeys.add(`file:${name}`);
        }
      }
    } catch {
      // The mirror OSS directory may not exist for old workspace paths until created or uploaded.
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
  const username = await resolveUsername(userId);
  const ossRoot = getOssProjectsAbsRoot(username);
  const ossTargetAbs = safeJoin(ossRoot, rel.split("/"));
  await ensureDir(ossTargetAbs);

  return {
    path: rel,
    logicalPath: toLogicalWorkspacePath(userId, rel),
    ossPath: ossTargetAbs,
  };
}

export async function createFrameProject(userId: number, parentPath: string, name: string) {
  const parentRel = normalizeRelativePath(parentPath);
  const segment = sanitizeSegment(name);
  const root = getWorkspaceAbsRoot(userId);
  await ensureDir(root);
  const parentAbs = parentRel ? safeJoin(root, parentRel.split("/")) : root;
  const projectWorkspaceAbs = safeJoin(parentAbs, [segment]);
  await ensureDir(projectWorkspaceAbs);

  const rel = parentRel ? `${parentRel}/${segment}` : segment;
  await ensureDir(safeJoin(projectWorkspaceAbs, [PROJECT_ORIGINAL_DIR]));

  const username = await resolveUsername(userId);
  const ossRoot = getOssProjectsAbsRoot(username);
  const ossProjectAbs = safeJoin(ossRoot, rel.split("/"));
  await ensureDir(safeJoin(ossProjectAbs, [PROJECT_ORIGINAL_DIR]));
  await ensureDir(safeJoin(ossProjectAbs, [PROJECT_RESULT_DIR]));

  const now = new Date().toISOString();
  const manifest: FrameProjectManifest = {
    projectType: "frame-interpolation",
    projectName: segment,
    workspacePath: toLogicalWorkspacePath(userId, rel),
    projectPath: toLogicalOssProjectPath(username, rel),
    originalImagesCount: 0,
    createdAt: now,
    updatedAt: now,
    lastImportId: null,
    lastTaskId: null,
  };

  const manifestText = JSON.stringify(manifest, null, 2);
  await writeFile(join(projectWorkspaceAbs, MANIFEST_FILE), manifestText, "utf8");
  await writeFile(join(ossProjectAbs, MANIFEST_FILE), manifestText, "utf8");

  return {
    path: rel,
    logicalPath: toLogicalWorkspacePath(userId, rel),
    projectPath: manifest.projectPath,
    ossPath: ossProjectAbs,
    manifest,
  };
}

export async function deleteWorkspaceFolder(userId: number, folderPath: string) {
  const rel = normalizeRelativePath(folderPath);
  if (!rel) {
    throw new Error("不能删除工作区根目录");
  }

  const root = getWorkspaceAbsRoot(userId);
  const targetAbs = safeJoin(root, rel.split("/"));
  const targetStat = await stat(targetAbs);
  if (!targetStat.isDirectory()) {
    throw new Error("只能删除文件夹");
  }

  await rm(targetAbs, { recursive: true, force: false });

  const username = await resolveUsername(userId);
  const ossRoot = getOssProjectsAbsRoot(username);
  const ossTargetAbs = safeJoin(ossRoot, rel.split("/"));
  await rm(ossTargetAbs, { recursive: true, force: true });

  const parentPath = rel.split("/").slice(0, -1).join("/");
  return {
    path: rel,
    parentPath,
    logicalPath: toLogicalWorkspacePath(userId, parentPath),
  };
}

export type FolderUploadFile = {
  relativePath: string;
  buffer: Buffer;
};

export async function uploadFolderToOssProjectPath(
  userId: number,
  workspaceRelPath: string,
  files: FolderUploadFile[]
) {
  const rel = normalizeRelativePath(workspaceRelPath);
  if (!rel) {
    throw new Error("请先进入一个插帧项目，再导入文件夹");
  }

  const workspaceRoot = getWorkspaceAbsRoot(userId);
  const relParts = rel.split("/");
  const isOriginalImagesPath = relParts.at(-1) === PROJECT_ORIGINAL_DIR;
  const projectRel = isOriginalImagesPath ? relParts.slice(0, -1).join("/") : rel;
  const workspaceProjectAbs = safeJoin(workspaceRoot, projectRel.split("/"));
  const manifestPath = join(workspaceProjectAbs, MANIFEST_FILE);
  const manifest = await readProjectManifest(manifestPath);
  if (!manifest) {
    throw new Error("当前路径不是插帧项目，请先点击「新建插帧项目」");
  }

  const username = await resolveUsername(userId);
  const ossRoot = getOssProjectsAbsRoot(username);
  const projectRoot = safeJoin(ossRoot, projectRel.split("/"));
  const targetRoot = safeJoin(projectRoot, [PROJECT_ORIGINAL_DIR]);
  await ensureDir(safeJoin(workspaceProjectAbs, [PROJECT_ORIGINAL_DIR]));
  await rm(targetRoot, { recursive: true, force: true });
  await ensureDir(targetRoot);
  await ensureDir(safeJoin(projectRoot, [PROJECT_RESULT_DIR]));

  let savedCount = 0;
  for (const file of files) {
    const normalizedFilePath = normalizeRelativePath(file.relativePath);
    if (!normalizedFilePath) continue;

    const safeParts = normalizedFilePath.split("/").map(sanitizeSegment);
    const targetAbs = safeJoin(targetRoot, safeParts);
    await ensureDir(dirname(targetAbs));
    await writeFile(targetAbs, file.buffer);
    savedCount += 1;
  }

  const importId = randomUUID();
  const now = new Date().toISOString();
  const nextManifest: FrameProjectManifest = {
    ...manifest,
    originalImagesCount: countImageFiles(files),
    updatedAt: now,
    lastImportId: importId,
  };
  const manifestText = JSON.stringify(nextManifest, null, 2);
  await writeFile(manifestPath, manifestText, "utf8");
  await writeFile(join(projectRoot, MANIFEST_FILE), manifestText, "utf8");

  return {
    importId,
    workspacePath: projectRel,
    logicalWorkspacePath: toLogicalWorkspacePath(userId, projectRel),
    projectPath: nextManifest.projectPath,
    ossRoot,
    ossPath: targetRoot,
    savedFiles: savedCount,
    manifest: nextManifest,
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
