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

  const loadByProjectPath = async (projectPath: string) => {
    const resp = await fetch(`/api/frame-task/preview-images?project_path=${encodeURIComponent(projectPath)}`, {
      cache: "no-store",
    });
    const data = (await resp.json()) as { images?: string[] };
    const names = Array.isArray(data.images) ? data.images : [];
    setImages(
      names.map((name) => ({
        name,
        url: `/api/frame-task/preview-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
        downloadUrl: `/api/frame-task/original-image?project_path=${encodeURIComponent(projectPath)}&name=${encodeURIComponent(name)}`,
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
      setCurrentProjectPath(projectPath);
    };

    const loadHandler = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ projectPath?: string }>;
      const projectPath = customEvt.detail?.projectPath;
      if (!projectPath) {
        return;
      }

      void loadByProjectPath(projectPath).catch(() => {
        setImages([]);
      });
    };

    const refreshHandler = () => {
      if (!currentProjectPath) {
        return;
      }

      void loadByProjectPath(currentProjectPath).catch(() => {
        setImages([]);
      });
    };

    window.addEventListener("frame-preview-clear", clearHandler as EventListener);
    window.addEventListener("frame-preview-set-project", setProjectHandler as EventListener);
    window.addEventListener("frame-preview-load", loadHandler as EventListener);
    window.addEventListener("frame-preview-refresh", refreshHandler as EventListener);

    return () => {
      window.removeEventListener("frame-preview-clear", clearHandler as EventListener);
      window.removeEventListener("frame-preview-set-project", setProjectHandler as EventListener);
      window.removeEventListener("frame-preview-load", loadHandler as EventListener);
      window.removeEventListener("frame-preview-refresh", refreshHandler as EventListener);
    };
  }, [currentProjectPath]);

  return (
    <>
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
                <span className="muted">量化帧数据</span>
              </div>
              <div>
                <span className="badge success">已完成</span>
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
                <button className="text-button" type="button" style={{ color: "var(--danger)" }} onClick={() => { void deleteImage(img.name, i); }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  删除
                </button>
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
