import { mkdir, writeFile } from "fs/promises";
import { dirname, join, normalize } from "path";
import { NextRequest, NextResponse } from "next/server";
import { getTestDataOssRoot } from "@/lib/project-paths";
import { dbQuery } from "@/lib/server/db";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

function sanitizeSegment(input: string) {
  const s = input.trim().replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
  return s || "untitled";
}

function toPosix(v: string) {
  return v.replace(/\\/g, "/");
}

function safeJoin(baseDir: string, relParts: string[]) {
  const target = normalize(join(baseDir, ...relParts));
  if (!target.startsWith(baseDir)) {
    throw new Error("非法路径");
  }
  return target;
}

export async function POST(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const userResult = await dbQuery<{ username: string }>(
      "SELECT username FROM users WHERE id = $1",
      [userId]
    );
    const usernameRaw = userResult.rows[0]?.username ?? `user_${userId}`;
    const username = sanitizeSegment(usernameRaw);
    const form = await request.formData();
    const taskNameRaw = String(form.get("task_name") ?? "").trim();
    const episodeRaw = String(form.get("episode") ?? "").trim();
    const sceneRaw = String(form.get("scene") ?? "").trim();
    const shotRaw = String(form.get("shot") ?? "").trim();
    const layerRaw = String(form.get("layer") ?? "").trim();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const relativePaths = form.getAll("relative_paths").map((item) => String(item));

    if (files.length === 0) {
      return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });
    }

    if (!taskNameRaw || !episodeRaw || !sceneRaw || !shotRaw || !layerRaw) {
      return NextResponse.json({ error: "任务名称、剧集、场景、镜头、图层必填" }, { status: 400 });
    }

    const normalizedRelPaths = files.map((file, i) => toPosix(relativePaths[i] || file.name || ""));
    const firstRelPath = normalizedRelPaths[0];
    const firstParts = firstRelPath.split("/").filter(Boolean);

    if (firstParts.length < 2) {
      return NextResponse.json({ error: "请上传文件夹，不支持单文件上传" }, { status: 400 });
    }

    const folderNameRaw = firstParts[0];
    const datasetName = sanitizeSegment(folderNameRaw);
    const taskName = sanitizeSegment(taskNameRaw);
    const episode = sanitizeSegment(episodeRaw);
    const scene = sanitizeSegment(sceneRaw);
    const shot = sanitizeSegment(shotRaw);
    const layer = sanitizeSegment(layerRaw);

    const rootDir = normalize(getTestDataOssRoot());
    const targetDir = safeJoin(rootDir, ["Projects", username, taskName, episode, scene, shot, layer]);
    await mkdir(targetDir, { recursive: true });

    let savedCount = 0;

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const relRaw = normalizedRelPaths[i];
      const relParts = relRaw.split("/").filter(Boolean);

      if (relParts.length < 2) {
        continue;
      }

      if (relParts[0] !== folderNameRaw) {
        continue;
      }

      const subParts = relParts.length > 1 ? relParts.slice(1) : relParts;
      const safeParts = subParts.map((part) => sanitizeSegment(part));
      if (safeParts.length === 0) {
        continue;
      }

      const targetPath = safeJoin(targetDir, safeParts);
      await mkdir(dirname(targetPath), { recursive: true });
      const buf = Buffer.from(await file.arrayBuffer());
      await writeFile(targetPath, buf);
      savedCount += 1;
    }

    return NextResponse.json({
      ok: true,
      dataset_name: datasetName,
      target_dir: targetDir,
      project_path: `/OSS/test_data/Projects/${username}/${taskName}/${episode}/${scene}/${shot}/${layer}`,
      saved_files: savedCount,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "上传失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
