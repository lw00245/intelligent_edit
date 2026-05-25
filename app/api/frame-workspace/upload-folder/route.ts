import { NextRequest, NextResponse } from "next/server";
import { uploadFolderToOssProjectPath, type FolderUploadFile } from "@/lib/server/frame-workspace/fs";
import { getRequestUserId } from "@/lib/server/user-context";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const userId = getRequestUserId(request);
    const form = await request.formData();
    const workspacePath = String(form.get("workspace_path") ?? "").trim();
    const files = form.getAll("files");
    const relativePaths = form.getAll("relative_paths").map((item) => String(item ?? ""));

    if (files.length === 0) {
      return NextResponse.json({ error: "请先选择要上传的文件夹" }, { status: 400 });
    }

    if (files.length !== relativePaths.length) {
      return NextResponse.json({ error: "上传文件和路径数量不一致" }, { status: 400 });
    }

    const uploadFiles: FolderUploadFile[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "上传内容中包含非法文件" }, { status: 400 });
      }

      uploadFiles.push({
        relativePath: relativePaths[i] || file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
      });
    }

    const result = await uploadFolderToOssProjectPath(userId, workspacePath, uploadFiles);

    return NextResponse.json({
      ok: true,
      import_id: result.importId,
      workspace_path: result.workspacePath,
      logical_workspace_path: result.logicalWorkspacePath,
      project_path: result.projectPath,
      oss_root: result.ossRoot,
      oss_path: result.ossPath,
      saved_files: result.savedFiles,
      manifest: result.manifest,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "上传文件夹失败",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
