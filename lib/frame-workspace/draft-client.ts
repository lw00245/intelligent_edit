import {
  FRAME_DRAFT_STORAGE_KEY,
  type FrameImportDraft,
} from "@/lib/frame-workspace/types";

export function saveFrameImportDraft(draft: FrameImportDraft) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(`${FRAME_DRAFT_STORAGE_KEY}:${draft.importId}`, JSON.stringify(draft));
}

export function loadFrameImportDraft(importId: string): FrameImportDraft | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(`${FRAME_DRAFT_STORAGE_KEY}:${importId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FrameImportDraft;
  } catch {
    return null;
  }
}

export function removeFrameImportDraft(importId: string) {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(`${FRAME_DRAFT_STORAGE_KEY}:${importId}`);
}
