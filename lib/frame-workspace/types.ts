export type FrameZipParsed = {
  taskName: string;
  roleCardName: string;
  episode: string;
  scene: string;
  shot: string;
  layer: string;
};

export type FrameProjectManifest = {
  projectType: "frame-interpolation";
  projectName: string;
  workspacePath: string;
  projectPath: string;
  originalImagesCount: number;
  createdAt: string;
  updatedAt: string;
  lastImportId?: string | null;
  lastTaskId?: string | null;
};

export type FrameWorkspaceEntry = {
  name: string;
  type: "dir" | "project" | "zip" | "file";
  project?: FrameProjectManifest | null;
  parsed?: FrameZipParsed | null;
  parseError?: string | null;
};

export type FrameWorkspaceManifest = Partial<FrameProjectManifest> & {
  importId?: string;
  workspacePath: string;
  projectPath: string;
  parsed?: FrameZipParsed;
  savedFiles?: number;
  importedAt?: string;
  source?: "zip-import" | "folder-upload" | "project";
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
  source?: "zip-import" | "folder-upload" | "project";
};

export const FRAME_DRAFT_STORAGE_KEY = "frame-import-draft";
