"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

function useBody() {
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => { setBody(document.body); }, []);
  return body;
}

export type FrameImage = {
  name: string;
  url: string;
  downloadUrl: string;
  source: "original" | "quantized";
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function parseFrameNumber(name: string, source: "original" | "quantized"): number | null {
  if (source === "quantized") {
    const m = name.match(/^frame_(\d+)_/i);
    if (m) return Number(m[1]);
  }
  const m = name.match(/^(\d+)/);
  if (m) return Number(m[1]);
  return null;
}

function sortFrameFiles(a: FrameImage, b: FrameImage): number {
  const na = parseFrameNumber(a.name, a.source);
  const nb = parseFrameNumber(b.name, b.source);
  if (na !== null && nb !== null && na !== nb) return na - nb;
  if (na !== null && nb === null) return -1;
  if (na === null && nb !== null) return 1;
  if (a.source === "original" && b.source === "quantized") return -1;
  if (a.source === "quantized" && b.source === "original") return 1;
  return a.name.localeCompare(b.name, "zh-CN");
}

/* ------------------------------------------------------------------ */
/*  FrameImageViewer (full-screen lightbox)                            */
/* ------------------------------------------------------------------ */

export function FrameImageViewer({
  images,
  initialIndex,
  onClose,
}: {
  images: FrameImage[];
  initialIndex: number;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(initialIndex);
  const body = useBody();

  const prev = () => setIdx((i) => (i > 0 ? i - 1 : images.length - 1));
  const next = () => setIdx((i) => (i < images.length - 1 ? i + 1 : 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!body) return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,0.88)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "16px 24px",
          color: "#fff",
          fontSize: 14,
        }}
      >
        <span>
          {images[idx].name} ({idx + 1} / {images.length})
        </span>
        <button
          onClick={onClose}
          style={{ background: "none", border: "none", color: "#fff", fontSize: 24, cursor: "pointer", lineHeight: 1 }}
          aria-label="关闭"
        >
          &#10005;
        </button>
      </div>

      <img
        src={images[idx].url}
        alt={images[idx].name}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "90vw", maxHeight: "80vh", objectFit: "contain", borderRadius: 4, userSelect: "none" }}
      />

      <div
        style={{ position: "absolute", bottom: 24, display: "flex", gap: 16, alignItems: "center" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={prev}
          style={{ background: "rgba(255,255,255,0.35)", border: "2px solid rgba(255,255,255,0.7)", borderRadius: 8, padding: "10px 28px", color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}
        >
          &#9664; 上一张
        </button>
        <span style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: 600, minWidth: 80, textAlign: "center", textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}>
          {idx + 1} / {images.length}
        </span>
        <button
          onClick={next}
          style={{ background: "rgba(255,255,255,0.35)", border: "2px solid rgba(255,255,255,0.7)", borderRadius: 8, padding: "10px 28px", color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}
        >
          下一张 &#9654;
        </button>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/*  FrameDataPreview (inline table with scroll)                        */
/* ------------------------------------------------------------------ */

type FilterType = "all" | "original" | "quantized";

export function FrameDataPreview() {
  const [allFiles, setAllFiles] = useState<FrameImage[]>([]);
  const [filter, setFilter] = useState<FilterType>("all");
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [currentProjectPath, setCurrentProjectPath] = useState<string>("");
  const [taskStatus, setTaskStatus] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  const filteredFiles = useMemo(() => {
    if (filter === "all") return allFiles;
    return allFiles.filter((f) => f.source === filter);
  }, [allFiles, filter]);

  const loadAll = async (projectPath: string) => {
    setIsLoading(true);
    try {
      const [origResp, quantResp] = await Promise.all([
        fetch(`/api/frame-task/images?project_path=${encodeURIComponent(projectPath)}`, { cache: "no-store" }),
        fetch(`/api/frame-task/preview-images?project_path=${encodeURIComponent(projectPath)}`, { cache: "no-store" }),
      ]);

      const origData = (await origResp.json()) as { images?: string[] };
      const quantData = (await quantResp.json()) as { images?: string[] };

      const origNames = Array.isArray(origData.images)
        ? origData.images
            .map((item) => {
              const seg = String(item).split("/");
              return seg[seg.length - 1] || "";
            })
            .filter(Boolean)
        : [];

      const quantNames = Array.isArray(quantData.images) ? quantData.images : [];

      const origFiles: FrameImage[] = origNames.map((name) => ({
        name,
        url: `/api/frame-task/original-preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        downloadUrl: `/api/frame-task/original-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        source: "original",
      }));

      const quantFiles: FrameImage[] = quantNames.map((name) => ({
        name,
        url: `/api/frame-task/preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        downloadUrl: `/api/frame-task/preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        source: "quantized",
      }));

      const merged = [...origFiles, ...quantFiles].sort(sortFrameFiles);
      setAllFiles(merged);
    } catch {
      setAllFiles([]);
    } finally {
      setIsLoading(false);
    }
  };

  const deleteImage = async (name: string) => {
    if (!currentProjectPath) {
      window.alert("当前没有可用项目路径，无法删除");
      return;
    }
    try {
      const resp = await fetch("/api/frame-task/delete-preview-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_path: currentProjectPath, name }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; detail?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.detail || data.error || "删除失败");
      }
      setAllFiles((prev) => prev.filter((f) => f.name !== name || f.source !== "quantized"));
      setViewerIdx(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    const clearHandler = () => {
      setAllFiles([]);
      setViewerIdx(null);
      setCurrentProjectPath("");
    };

    const setProjectHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ projectPath?: string }>;
      const projectPath = customEvt.detail?.projectPath;
      if (!projectPath) return;
      setCurrentProjectPath(projectPath);
      setFilter("all");
      setViewerIdx(null);
      void loadAll(projectPath);
    };

    const setStatusHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ status?: string }>;
      setTaskStatus(typeof customEvt.detail?.status === "string" ? customEvt.detail.status : "");
    };

    const loadHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ projectPath?: string }>;
      const projectPath = customEvt.detail?.projectPath;
      if (!projectPath) return;
      void loadAll(projectPath);
    };

    const refreshHandler = () => {
      if (!currentProjectPath) return;
      void loadAll(currentProjectPath);
    };

    window.addEventListener("frame-preview-clear", clearHandler as EventListener);
    window.addEventListener("frame-preview-set-project", setProjectHandler as EventListener);
    window.addEventListener("frame-preview-set-status", setStatusHandler as EventListener);
    window.addEventListener("frame-preview-load", loadHandler as EventListener);
    window.addEventListener("frame-preview-refresh", refreshHandler as EventListener);

    return () => {
      window.removeEventListener("frame-preview-clear", clearHandler as EventListener);
      window.removeEventListener("frame-preview-set-project", setProjectHandler as EventListener);
      window.removeEventListener("frame-preview-set-status", setStatusHandler as EventListener);
      window.removeEventListener("frame-preview-load", loadHandler as EventListener);
      window.removeEventListener("frame-preview-refresh", refreshHandler as EventListener);
    };
  }, [currentProjectPath]);

  useEffect(() => {
    setViewerIdx(null);
  }, [filter]);

  const sourceLabel = (source: "original" | "quantized") =>
    source === "original" ? "原始" : "量化";

  const sourceBadgeClass = (source: "original" | "quantized") =>
    source === "original" ? "badge" : "badge success";

  return (
    <>
      {/* 标题 + 刷新/筛选 同一行 */}
      <div className="row-between" style={{ marginBottom: 12 }}>
        <div>
          <p className="eyebrow">Frame Preview</p>
          <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 22 }}>每帧数据预览</h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            className="secondary-button"
            type="button"
            aria-label="刷新进度"
            onClick={() => {
              window.dispatchEvent(new CustomEvent("frame-preview-refresh"));
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M20 4v6h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div
            style={{
              display: "inline-flex",
              gap: 6,
              padding: 4,
              borderRadius: 12,
              border: "1px solid rgba(12, 41, 86, 0.12)",
              background: "linear-gradient(180deg, rgba(255,255,255,0.9), rgba(245,249,255,0.9))",
              boxShadow: "0 8px 20px rgba(20, 62, 128, 0.08)",
            }}
          >
          {([
            { key: "all", label: "全部" },
            { key: "original", label: "原始" },
            { key: "quantized", label: "量化" },
          ] as { key: FilterType; label: string }[]).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              style={{
                border: "none",
                borderRadius: 9,
                padding: "8px 14px",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 700,
                color: filter === item.key ? "#fff" : "#37527a",
                background: filter === item.key ? "linear-gradient(135deg, #2f6ed6, #1b4ca0)" : "transparent",
                boxShadow: filter === item.key ? "0 8px 16px rgba(26, 82, 176, 0.35)" : "none",
              }}
            >
              {item.label}
            </button>
          ))}
          </div>
        </div>
      </div>

      <div className="table-panel" style={{ boxShadow: "none", background: "rgba(255,255,255,0.54)" }}>
        <div className="table-header" style={{ gridTemplateColumns: "100px 1.2fr 0.8fr 1fr" }}>
          <div>缩略图</div>
          <div>帧名称</div>
          <div>文件来源</div>
          <div style={{ textAlign: "right" }}>操作</div>
        </div>
        <div className="table-body" style={{ maxHeight: 600, overflowY: "auto" }}>
          {isLoading && filteredFiles.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", color: "#999" }}>加载中...</div>
          )}
          {!isLoading && filteredFiles.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", color: "#999" }}>暂无预览数据</div>
          )}
          {filteredFiles.map((img, i) => (
            <div
              key={`${img.source}-${img.name}`}
              className="table-row"
              style={{ gridTemplateColumns: "100px 1.2fr 0.8fr 1fr" }}
            >
              <div style={{ width: 80, height: 50, borderRadius: 4, overflow: "hidden", background: "#eee" }}>
                <img src={img.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
              <div className="stack">
                <strong>{img.name}</strong>
              </div>
              <div>
                <span className={sourceBadgeClass(img.source)}>{sourceLabel(img.source)}</span>
              </div>
              <div className="table-actions">
                <button className="text-button" type="button" onClick={() => setViewerIdx(i)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.5-6 9.5-6s9.5 6 9.5 6s-3.5 6-9.5 6s-9.5-6-9.5-6Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  预览
                </button>
                <a className="text-button" href={img.downloadUrl} download style={{ textDecoration: "none" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  下载
                </a>
                {img.source === "original" ? (
                  <span
                    className="text-button"
                    style={{ color: "#aaa", cursor: "not-allowed", opacity: 0.6 }}
                    title="原始文件不支持删除"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    删除
                  </span>
                ) : (
                  <button
                    className="text-button"
                    type="button"
                    style={{ color: "var(--danger)" }}
                    onClick={() => { void deleteImage(img.name); }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {viewerIdx !== null && (
        <FrameImageViewer images={filteredFiles} initialIndex={viewerIdx} onClose={() => setViewerIdx(null)} />
      )}
    </>
  );
}
