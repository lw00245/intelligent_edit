import { readdir, readFile } from "fs/promises";
import { extname, join } from "path";
import { NextRequest, NextResponse } from "next/server";
import { resolveProjectPath } from "@/lib/frame-task-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectPath = request.nextUrl.searchParams.get("project_path")?.trim() ?? "";
  if (!projectPath) {
    return NextResponse.json({ error: "project_path 不能为空" }, { status: 400 });
  }

  try {
    const { absoluteProjectPath } = resolveProjectPath(projectPath);
    const previewDir = join(absoluteProjectPath, "quantilized_images");
    const configPath = join(absoluteProjectPath, "original_images_config.json");

    let excludedFrames = new Set<number>();
    try {
      const cfgRaw = await readFile(configPath, "utf-8");
      const cfg = JSON.parse(cfgRaw) as { 帧号?: unknown };
      if (Array.isArray(cfg.帧号)) {
        excludedFrames = new Set(
          cfg.帧号
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n))
            .map((n) => Math.round(n))
        );
      }
    } catch {
      excludedFrames = new Set<number>();
    }

    const entries = await readdir(previewDir, { withFileTypes: true });
    const allFiles = entries
      .filter((item) => {
        if (!item.isFile()) {
          return false;
        }

        const ext = extname(item.name).toLowerCase();
        if (ext !== ".tga" && ext !== ".targa" && ext !== ".png" && ext !== ".jpg" && ext !== ".jpeg" && ext !== ".bmp" && ext !== ".webp") {
          return false;
        }

        // Keep all common quantized outputs, including *_fill and *_original variants.
        if (!/^frame_\d+_/i.test(item.name)) {
          return false;
        }

        const match = item.name.match(/^frame_(\d+)_/i);
        if (!match) {
          return false;
        }

        return true;
      })
      .map((item) => item.name)
      .sort((a, b) => a.localeCompare(b, "zh-CN"));

    const filteredFiles = allFiles.filter((name) => {
      const match = name.match(/^frame_(\d+)_/i);
      if (!match) {
        return true;
      }

      const frameNo = Number(match[1]);
      if (!Number.isFinite(frameNo)) {
        return true;
      }

      return !excludedFrames.has(frameNo);
    });

    // Some successful tasks may only contain *_original frames that are listed in config.
    // Fall back to the full output list instead of returning empty preview data.
    const files = filteredFiles.length > 0 ? filteredFiles : allFiles;

    return NextResponse.json({ images: files });
  } catch (err) {
    return NextResponse.json(
      {
        error: "读取预览结果失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
