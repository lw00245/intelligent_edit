"use client";

import { useEffect, useState } from "react";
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

export function FrameDataPreview() {
  const [images, setImages] = useState<FrameImage[]>([]);
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [currentProjectPath, setCurrentProjectPath] = useState<string>("");
  const [previewSource, setPreviewSource] = useState<"original" | "quantized">("original");
  const [taskStatus, setTaskStatus] = useState<string>("");

  const sourceLabel = previewSource === "original" ? "原始数据" : "结果量化数据";

  const deleteImage = async (name: string, index: number) => {
    if (!currentProjectPath) {
      window.alert("当前没有可用项目路径，无法删除");
      return;
    }

    try {
      const resp = await fetch("/api/frame-task/delete-preview-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_path: currentProjectPath,
          name,
        }),
      });

      const data = (await resp.json()) as { ok?: boolean; error?: string; detail?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.detail || data.error || "删除失败");
      }

      setImages((prev) => prev.filter((_, j) => j !== index));
      setViewerIdx((prev) => {
        if (prev === null) return prev;
        if (images.length <= 1) return null;
        if (prev > index) return prev - 1;
        if (prev === index) return Math.max(0, prev - 1);
        return prev;
      });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  };

  const loadByProjectPath = async (projectPath: string, source: "original" | "quantized") => {
    if (source === "quantized" && taskStatus === "failed") {
      setImages([]);
      return;
    }

    if (source === "original") {
      const resp = await fetch(`/api/frame-task/images?project_path=${encodeURIComponent(projectPath)}`, {
        cache: "no-store",
      });
      const data = (await resp.json()) as { images?: string[] };
      const rawItems = Array.isArray(data.images) ? data.images : [];
      const names = rawItems
        .map((item) => {
          const seg = String(item).split("/");
          return seg[seg.length - 1] || "";
        })
        .filter((name) => Boolean(name));

      setImages(
        names.map((name) => ({
          name,
          url: `/api/frame-task/original-preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
          downloadUrl: `/api/frame-task/original-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
          source: "original",
        }))
      );
      return;
    }

    const resp = await fetch(`/api/frame-task/preview-images?project_path=${encodeURIComponent(projectPath)}`, {
      cache: "no-store",
    });
    const data = (await resp.json()) as { images?: string[] };
    const names = Array.isArray(data.images) ? data.images : [];
    setImages(
      names.map((name) => ({
        name,
        url: `/api/frame-task/preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        downloadUrl: `/api/frame-task/preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        source: "quantized",
      }))
    );
  };

  useEffect(() => {
    const clearHandler = () => {
      setImages([]);
      setViewerIdx(null);
    };

    const setProjectHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ projectPath?: string }>;
      const projectPath = customEvt.detail?.projectPath;
      if (!projectPath) {
        return;
      }

      // After uploading or changing project path, default back to original images preview.
      setPreviewSource("original");
      setViewerIdx(null);
      setCurrentProjectPath(projectPath);

      void loadByProjectPath(projectPath, "original").catch(() => {
        setImages([]);
      });
    };

    const setStatusHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ status?: string }>;
      const status = customEvt.detail?.status;
      setTaskStatus(typeof status === "string" ? status : "");
    };

    const loadHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ projectPath?: string }>;
      const projectPath = customEvt.detail?.projectPath;
      if (!projectPath) {
        return;
      }

      void loadByProjectPath(projectPath, previewSource).catch(() => {
        setImages([]);
      });
    };

    const refreshHandler = () => {
      if (!currentProjectPath) {
        return;
      }

      void loadByProjectPath(currentProjectPath, previewSource).catch(() => {
        setImages([]);
      });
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
  }, [currentProjectPath, previewSource, taskStatus]);

  const switchSource = (source: "original" | "quantized") => {
    if (source === previewSource) {
      return;
    }

    if (source === "quantized" && taskStatus === "failed") {
      setPreviewSource(source);
      setViewerIdx(null);
      setImages([]);
      return;
    }

    setPreviewSource(source);
    setViewerIdx(null);

    if (!currentProjectPath) {
      setImages([]);
      return;
    }

    void loadByProjectPath(currentProjectPath, source).catch(() => {
      setImages([]);
    });
  };

  return (
    <>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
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
          <button
            type="button"
            onClick={() => switchSource("original")}
            style={{
              border: "none",
              borderRadius: 9,
              padding: "8px 14px",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 700,
              color: previewSource === "original" ? "#fff" : "#37527a",
              background: previewSource === "original" ? "linear-gradient(135deg, #2f6ed6, #1b4ca0)" : "transparent",
              boxShadow: previewSource === "original" ? "0 8px 16px rgba(26, 82, 176, 0.35)" : "none",
            }}
          >
            原始数据
          </button>
          <button
            type="button"
            onClick={() => switchSource("quantized")}
            style={{
              border: "none",
              borderRadius: 9,
              padding: "8px 14px",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 700,
              color: previewSource === "quantized" ? "#fff" : "#37527a",
              background: previewSource === "quantized" ? "linear-gradient(135deg, #2f6ed6, #1b4ca0)" : "transparent",
              boxShadow: previewSource === "quantized" ? "0 8px 16px rgba(26, 82, 176, 0.35)" : "none",
            }}
          >
            结果量化数据
          </button>
        </div>
      </div>

      <div className="table-panel" style={{ boxShadow: "none", background: "rgba(255,255,255,0.54)" }}>
        <div className="table-header" style={{ gridTemplateColumns: "100px 1.2fr 0.8fr 1fr" }}>
          <div>缩略图</div>
          <div>帧名称</div>
          <div>状态</div>
          <div style={{ textAlign: "right" }}>操作</div>
        </div>
        <div className="table-body">
          {images.map((img, i) => (
            <div key={img.name} className="table-row" style={{ gridTemplateColumns: "100px 1.2fr 0.8fr 1fr" }}>
              <div style={{ width: 80, height: 50, borderRadius: 4, overflow: "hidden", background: "#eee" }}>
                <img src={img.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
              <div className="stack">
                <strong>{img.name}</strong>
                <span className="muted">{sourceLabel}</span>
              </div>
              <div>
                <span className="badge success">{previewSource === "original" ? "原始" : "已量化"}</span>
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
                {previewSource === "quantized" && (
                  <button className="text-button" type="button" style={{ color: "var(--danger)" }} onClick={() => { void deleteImage(img.name, i); }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
          {images.length === 0 && <div style={{ padding: 24, textAlign: "center", color: "#999" }}>暂无预览数据</div>}
        </div>
      </div>

      {viewerIdx !== null && (
        <FrameImageViewer images={images} initialIndex={viewerIdx} onClose={() => setViewerIdx(null)} />
      )}
    </>
  );
}
