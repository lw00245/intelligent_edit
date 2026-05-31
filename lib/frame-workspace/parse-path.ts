/**
 * 从文件夹/路径名称中解析剧集、场景、镜头、图层。
 * 支持两种模式：
 * 1. 精确四段：{剧集}_{场景}_{镜头}_{图层}
 * 2. 带标准前缀：{剧集}_SC_{场景编号}_SH_{镜头编号}_{FG|BG|FX|MG|CH}_{图层编号}
 *
 * 若无法解析则返回 null，调用方应留白不自动填充。
 */
export function parseEpisodeSceneShotLayer(
  folderName: string
): { episode: string; scene: string; shot: string; layer: string } | null {
  // 去除花括号占位符，如 {剧集} -> 剧集
  const cleaned = folderName.replace(/[{}]/g, "").trim();
  const parts = cleaned.split("_").filter((p) => p.length > 0);
  if (parts.length < 4) {
    return null;
  }

  // 尝试识别标准前缀位置
  let sceneIdx = -1;
  let shotIdx = -1;
  let layerIdx = -1;

  for (let i = 0; i < parts.length; i++) {
    const upper = parts[i].toUpperCase();
    if (sceneIdx === -1 && upper === "SC") {
      sceneIdx = i;
    } else if (shotIdx === -1 && upper === "SH" && i > sceneIdx) {
      shotIdx = i;
    } else if (
      layerIdx === -1 &&
      ["FG", "BG", "FX", "MG", "CH"].includes(upper) &&
      i > shotIdx
    ) {
      layerIdx = i;
    }
  }

  // 若识别到标准前缀，按前缀分段提取
  if (sceneIdx !== -1 && shotIdx !== -1 && layerIdx !== -1) {
    const episode = parts.slice(0, sceneIdx).join("_");
    const scene = parts.slice(sceneIdx, shotIdx).join("_");
    const shot = parts.slice(shotIdx, layerIdx).join("_");
    const layer = parts.slice(layerIdx).join("_");

    if (episode && scene && shot && layer) {
      return { episode, scene, shot, layer };
    }
  }

  // 回退：若恰好 4 段，直接对应
  if (parts.length === 4) {
    return {
      episode: parts[0],
      scene: parts[1],
      shot: parts[2],
      layer: parts[3],
    };
  }

  return null;
}
