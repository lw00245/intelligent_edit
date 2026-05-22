import type { FrameZipParsed } from "@/lib/frame-workspace/types";

const ZIP_SUFFIX = /\.zip$/i;

/**
 * 从右向左解析，避免任务名中的下划线干扰：
 * {任务名称}_{角色卡}_{剧集}_{场景}_{镜头}_{图层}.zip
 */
export function parseFrameZipFileName(fileName: string): { ok: true; parsed: FrameZipParsed } | { ok: false; error: string } {
  const base = fileName.trim().replace(ZIP_SUFFIX, "");
  if (!base) {
    return { ok: false, error: "文件名为空" };
  }

  const parts = base.split("_").filter((p) => p.length > 0);
  if (parts.length < 6) {
    return {
      ok: false,
      error: "命名需至少 6 段：任务名称_角色卡_剧集_场景_镜头_图层.zip",
    };
  }

  const layer = parts.pop()!;
  const shot = parts.pop()!;
  const scene = parts.pop()!;
  const episode = parts.pop()!;
  const roleCardName = parts.pop()!;
  const taskName = parts.join("_");

  if (!taskName || !roleCardName || !episode || !scene || !shot || !layer) {
    return { ok: false, error: "解析后存在空字段，请检查命名" };
  }

  return {
    ok: true,
    parsed: { taskName, roleCardName, episode, scene, shot, layer },
  };
}
