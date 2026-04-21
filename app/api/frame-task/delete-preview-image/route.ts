import { access, mkdir, rename } from "fs/promises";
import { basename, join, parse } from "path";
import { NextRequest, NextResponse } from "next/server";
import { resolveProjectPath } from "@/lib/frame-task-service";

export const runtime = "nodejs";

type DeleteBody = {
  project_path?: string;
  name?: string;
};

async function exists(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveUniqueTargetPath(dir: string, fileName: string) {
  const parsed = parse(fileName);
  const baseName = parsed.name;
  const ext = parsed.ext;

  let candidate = join(dir, fileName);
  let i = 1;

  while (await exists(candidate)) {
    candidate = join(dir, `${baseName}_${i}${ext}`);
    i += 1;
  }

  return candidate;
}

export async function POST(request: NextRequest) {
  let body: DeleteBody;

  try {
    body = (await request.json()) as DeleteBody;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const projectPath = body.project_path?.trim() ?? "";
  const name = body.name?.trim() ?? "";

  if (!projectPath || !name) {
    return NextResponse.json({ error: "project_path 和 name 必填" }, { status: 400 });
  }

  if (/\.\./.test(name)) {
    return NextResponse.json({ error: "非法文件名" }, { status: 400 });
  }

  try {
    const { absoluteProjectPath } = resolveProjectPath(projectPath);
    const safeName = basename(name);
    const sourcePath = join(absoluteProjectPath, "quantilized_images", safeName);
    const deletedDir = join(absoluteProjectPath, "deleted_images");
    const targetPath = await resolveUniqueTargetPath(deletedDir, safeName);

    await mkdir(deletedDir, { recursive: true });
    await rename(sourcePath, targetPath);

    return NextResponse.json({
      ok: true,
      moved_to: targetPath,
      file_name: basename(targetPath),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "删除失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
