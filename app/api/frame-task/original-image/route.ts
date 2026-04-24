import { access, readFile, readdir, stat } from "fs/promises";
import { basename, extname, join, parse } from "path";
import { NextRequest, NextResponse } from "next/server";
import { resolveProjectPath } from "@/lib/frame-task-service";
import { getTaskSubmitMode } from "@/lib/server/config";
import { getLatestSucceededTaskByInputPath } from "@/lib/server/task-repo";
import { getRequestUserId } from "@/lib/server/user-context";
import { chargeOnDownload } from "@/lib/server/wallet-service";

export const runtime = "nodejs";

function toContentType(name: string) {
  const ext = extname(name).toLowerCase();
  if (ext === ".tga" || ext === ".targa") {
    return "image/x-tga";
  }
  return "application/octet-stream";
}

function dedupe(items: string[]) {
  return Array.from(new Set(items));
}

function buildCandidateNames(inputName: string) {
  const safeName = basename(inputName);
  const parsed = parse(safeName);
  const ext = parsed.ext.toLowerCase();
  const candidates: string[] = [safeName];

  if (parsed.name.endsWith("_fill")) {
    const noFill = parsed.name.slice(0, -"_fill".length);
    candidates.push(`${noFill}${parsed.ext}`);

    if (ext === ".tga") {
      candidates.push(`${noFill}.targa`);
    } else if (ext === ".targa") {
      candidates.push(`${noFill}.tga`);
    }
  }

  const frameMatch = safeName.match(/^frame_(\d+)_/i);
  if (frameMatch) {
    const frameNo = frameMatch[1];
    candidates.push(`frame_${frameNo}.tga`);
    candidates.push(`frame_${frameNo}.targa`);
  }

  return dedupe(candidates);
}

async function findExistingOriginalFile(originalDir: string, name: string) {
  const candidates = buildCandidateNames(name);

  for (const candidate of candidates) {
    const filePath = join(originalDir, candidate);
    try {
      await access(filePath);
      return { filePath, fileName: candidate };
    } catch {
      // try next candidate
    }
  }

  const frameMatch = basename(name).match(/^frame_(\d+)_/i);
  if (frameMatch) {
    const frameNo = Number(frameMatch[1]);
    if (Number.isFinite(frameNo)) {
      const entries = await readdir(originalDir, { withFileTypes: true });
      const matched = entries
        .filter((item) => item.isFile())
        .map((item) => item.name)
        .filter((fileName) => {
          const parsed = parse(fileName);
          const stem = parsed.name;

          if (/^\d+$/.test(stem)) {
            return Number(stem) === frameNo;
          }

          const m = stem.match(/^frame_(\d+)$/i);
          if (m) {
            return Number(m[1]) === frameNo;
          }

          return false;
        })
        .sort((a, b) => {
          const aExt = extname(a).toLowerCase();
          const bExt = extname(b).toLowerCase();
          const aScore = aExt === ".tga" || aExt === ".targa" ? 0 : 1;
          const bScore = bExt === ".tga" || bExt === ".targa" ? 0 : 1;
          if (aScore !== bScore) {
            return aScore - bScore;
          }
          return a.localeCompare(b, "zh-CN");
        });

      if (matched.length > 0) {
        const fileName = matched[0];
        return { filePath: join(originalDir, fileName), fileName };
      }
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  const projectPath = request.nextUrl.searchParams.get("project_path")?.trim() ?? "";
  const name = request.nextUrl.searchParams.get("name")?.trim() ?? "";

  if (!projectPath) {
    return NextResponse.json({ error: "project_path 不能为空" }, { status: 400 });
  }

  if (!name || /\.\./.test(name)) {
    return NextResponse.json({ error: "invalid name" }, { status: 400 });
  }

  try {
    const { absoluteProjectPath } = resolveProjectPath(projectPath);
    const userId = getRequestUserId(request);

    if (getTaskSubmitMode() === "queue") {
      const billableTask = await getLatestSucceededTaskByInputPath(userId, projectPath);

      if (!billableTask) {
        return NextResponse.json({ error: "未找到可扣费的已完成任务" }, { status: 409 });
      }

      try {
        await chargeOnDownload({
          taskId: billableTask.id,
          userId,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        if (detail.includes("余额不足")) {
          return NextResponse.json({ error: "余额不足，请先充值" }, { status: 402 });
        }
        return NextResponse.json({ error: "下载扣费失败", detail }, { status: 409 });
      }
    }

    const originalDir = join(absoluteProjectPath, "original_images");

    const found = await findExistingOriginalFile(originalDir, name);
    if (!found) {
      return NextResponse.json({ error: "原始文件不存在" }, { status: 404 });
    }

    const buf = await readFile(found.filePath);
    const s = await stat(found.filePath);
    const encodedName = encodeURIComponent(found.fileName);

    return new NextResponse(buf, {
      headers: {
        "Content-Type": toContentType(found.fileName),
        "Content-Length": String(buf.length),
        "Cache-Control": "no-store",
        "Last-Modified": s.mtime.toUTCString(),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "下载原始文件失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
