import { NextRequest, NextResponse } from "next/server";
import { importZipToProject } from "@/lib/server/frame-workspace/fs";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const form = await request.formData();
    const workspacePath = String(form.get("workspace_path") ?? "").trim();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请上传 ZIP 文件" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".zip")) {
      return NextResponse.json({ error: "仅支持 .zip 文件" }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const result = await importZipToProject(userId, workspacePath, file.name, buf);

    return NextResponse.json({
      ok: true,
      import_id: result.importId,
      project_path: result.projectPath,
      parsed: result.parsed,
      saved_files: result.savedFiles,
      manifest: result.manifest,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "导入 ZIP 失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
