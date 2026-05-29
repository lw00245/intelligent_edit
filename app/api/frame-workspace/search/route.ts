import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { getRequestUserId } from "@/lib/server/user-context";
import {
  getWorkspaceAbsRoot,
  normalizeRelativePath,
} from "@/lib/frame-workspace/paths";
import type { FrameProjectManifest, FrameWorkspaceEntry } from "@/lib/frame-workspace/types";

export const runtime = "nodejs";

const MANIFEST_FILE = "manifest.json";

async function readProjectManifest(filePath: string): Promise<FrameProjectManifest | null> {
  try {
    const raw = await readFile(filePath, "utf8");
    const manifest = JSON.parse(raw) as FrameProjectManifest;
    return manifest.projectType === "frame-interpolation" ? manifest : null;
  } catch {
    return null;
  }
}

type SearchResult = {
  name: string;
  type: FrameWorkspaceEntry["type"];
  path: string;
  project?: FrameProjectManifest | null;
};

async function searchWorkspaceRecursive(
  absRoot: string,
  relPath: string,
  keyword: string,
  results: SearchResult[]
) {
  const currentAbs = relPath ? join(absRoot, relPath) : absRoot;
  let dirEntries: import("fs").Dirent[] = [];
  try {
    dirEntries = await readdir(currentAbs, { withFileTypes: true });
  } catch {
    return;
  }

  for (const item of dirEntries) {
    const name = String(item.name);
    if (name === MANIFEST_FILE) continue;

    const itemRelPath = relPath ? `${relPath}/${name}` : name;

    if (item.isDirectory()) {
      const childManifest = await readProjectManifest(join(currentAbs, name, MANIFEST_FILE));
      const type = childManifest ? "project" : "dir";
      if (name.toLowerCase().includes(keyword)) {
        results.push({ name, type, path: itemRelPath, project: childManifest ?? undefined });
      }
      await searchWorkspaceRecursive(absRoot, itemRelPath, keyword, results);
      continue;
    }

    if (item.isFile() && name.toLowerCase().endsWith(".zip")) {
      if (name.toLowerCase().includes(keyword)) {
        results.push({ name, type: "zip", path: itemRelPath });
      }
      continue;
    }

    if (item.isFile()) {
      if (name.toLowerCase().includes(keyword)) {
        results.push({ name, type: "file", path: itemRelPath });
      }
    }
  }
}

export async function GET(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const keyword = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
    if (!keyword) {
      return NextResponse.json({ ok: true, results: [] });
    }

    const root = getWorkspaceAbsRoot(userId);
    const results: SearchResult[] = [];
    await searchWorkspaceRecursive(root, "", keyword, results);

    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return NextResponse.json(
      {
        error: "搜索失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
