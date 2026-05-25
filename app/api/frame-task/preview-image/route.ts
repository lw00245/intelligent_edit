import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import { extname, join } from "path";
import sharp from "sharp";
import { resolveProjectPath } from "@/lib/frame-task-service";

export const runtime = "nodejs";

function toContentType(name: string) {
  const ext = extname(name).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".bmp") return "image/bmp";
  if (ext === ".tga" || ext === ".targa") return "image/x-tga";
  return "application/octet-stream";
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
    const filePath = join(absoluteProjectPath, "quantilized_images", name);
    const buf = await readFile(filePath);
    const s = await stat(filePath);
    const ext = extname(name).toLowerCase();

    if (ext === ".tga" || ext === ".targa") {
      const TGA = (await import("tga-js")).default;
      const tga = new TGA();
      tga.load(new Uint8Array(buf));
      const { width, height } = tga.header;
      const imgData = { width, height, data: new Uint8ClampedArray(width * height * 4) };
      tga.getImageData(imgData);
      const png = await sharp(Buffer.from(imgData.data), { raw: { width, height, channels: 4 } }).png().toBuffer();
      return new NextResponse(png, {
        headers: {
          "Content-Type": "image/png",
          "Content-Length": String(png.length),
          "Cache-Control": "public, max-age=120",
          "Last-Modified": s.mtime.toUTCString(),
        },
      });
    }

    return new NextResponse(buf, {
      headers: {
        "Content-Type": toContentType(name),
        "Content-Length": String(buf.length),
        "Cache-Control": "public, max-age=120",
        "Last-Modified": s.mtime.toUTCString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "not found",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 404 }
    );
  }
}
