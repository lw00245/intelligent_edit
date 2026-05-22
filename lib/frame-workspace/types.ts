export type FrameZipParsed = {
  taskName: string;
  roleCardName: string;
  episode: string;
  scene: string;
  shot: string;
  layer: string;
};

export type FrameWorkspaceEntry = {
  name: string;
  type: "dir" | "zip";
  parsed?: FrameZipParsed | null;
  parseError?: string | null;
};

export type FrameWorkspaceManifest = {
  importId: string;
  workspacePath: string;
  projectPath: string;
  parsed: FrameZipParsed;
  savedFiles: number;
  importedAt: string;
};

/** 前端 sessionStorage 草稿，导入后进入详情页 */
export type FrameImportDraft = {
  importId: string;
  workspacePath: string;
  projectPath: string;
  taskName: string;
  roleCardName: string;
  episode: string;
  scene: string;
  shot: string;
  layer: string;
  savedFiles: number;
  importedAt: string;
};

export const FRAME_DRAFT_STORAGE_KEY = "frame-import-draft";
