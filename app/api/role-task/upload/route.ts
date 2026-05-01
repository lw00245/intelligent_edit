import { mkdir, writeFile } from "fs/promises";
import { extname, join, normalize } from "path";
import { NextRequest, NextResponse } from "next/server";
import { setLatestRoleDatasetPath } from "@/lib/role-task-cache";
import { getRoleCardDatasetRoot } from "@/lib/project-paths";
import { dbQuery } from "@/lib/server/db";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tga"]);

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
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const relativePaths = form.getAll("relative_paths").map((item) => String(item));

    if (!taskNameRaw) {
      return NextResponse.json({ error: "task_name 必填" }, { status: 400 });
    }

    if (files.length === 0) {
      return NextResponse.json({ error: "未检测到上传文件" }, { status: 400 });
    }

    const normalizedRelPaths = files.map((file, i) => toPosix(relativePaths[i] || file.name || ""));

    const taskName = sanitizeSegment(taskNameRaw);

    const rootDir = normalize(getRoleCardDatasetRoot());
    const targetDir = safeJoin(rootDir, [username, taskName]);
    const trainDir = safeJoin(targetDir, ["train"]);
    await mkdir(targetDir, { recursive: true });
    await mkdir(trainDir, { recursive: true });

    let savedCount = 0;
    const usedNames = new Set<string>();

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const relRaw = normalizedRelPaths[i];
      const relParts = relRaw.split("/").filter(Boolean);
      if (relParts.length === 0) {
        continue;
      }

      const originalName = relParts[relParts.length - 1] || file.name;
      const safeName = sanitizeSegment(originalName);
      const ext = extname(safeName).toLowerCase();
      if (!IMAGE_EXTS.has(ext)) {
        continue;
      }

      let finalName = safeName;
      if (usedNames.has(finalName)) {
        const dotIndex = safeName.lastIndexOf(".");
        const base = dotIndex >= 0 ? safeName.slice(0, dotIndex) : safeName;
        const extension = dotIndex >= 0 ? safeName.slice(dotIndex) : "";
        let seq = 1;
        while (usedNames.has(`${base}_${seq}${extension}`)) {
          seq += 1;
        }
        finalName = `${base}_${seq}${extension}`;
      }
      usedNames.add(finalName);

      const targetPath = safeJoin(trainDir, [finalName]);
      const buf = Buffer.from(await file.arrayBuffer());
      await writeFile(targetPath, buf);
      savedCount += 1;
    }

    if (savedCount === 0) {
      return NextResponse.json({ error: "未检测到可用图片文件" }, { status: 400 });
    }

    setLatestRoleDatasetPath(targetDir);

    return NextResponse.json({
      ok: true,
      folder_name: taskName,
      target_dir: targetDir,
      train_dir: trainDir,
      dataset_path: `/OSS/Datasets/${username}/${taskName}`,
      dataset_abs_path: targetDir,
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
