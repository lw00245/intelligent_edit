import { NextRequest, NextResponse } from "next/server";
import { listOriginalImages } from "@/lib/frame-task-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectPath = request.nextUrl.searchParams.get("project_path")?.trim() ?? "";

  if (!projectPath) {
    return NextResponse.json({ error: "project_path 不能为空" }, { status: 400 });
  }

  try {
    const result = await listOriginalImages(projectPath);
    return NextResponse.json({
      project_path: result.projectPath,
      images: result.images,
      count: result.images.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "扫描 original_images 失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
