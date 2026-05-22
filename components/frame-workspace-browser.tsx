"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { parseFrameZipFileName } from "@/lib/frame-workspace/parse-zip-name";
import { saveFrameImportDraft } from "@/lib/frame-workspace/draft-client";
import { todayDateSegment } from "@/lib/frame-workspace/paths";
import type { FrameWorkspaceEntry, FrameWorkspaceManifest } from "@/lib/frame-workspace/types";
import {
  IconChevron,
  IconFolder,
  IconFolderSmall,
  IconNavBack,
  IconNavForward,
  IconNavRefresh,
  IconNavUp,
  IconViewGrid,
  IconViewList,
  IconZip,
} from "@/components/frame-workspace/explorer-icons";

type TreeResponse = {
  ok?: boolean;
  path?: string;
  logicalPath?: string;
  segments?: string[];
  entries?: FrameWorkspaceEntry[];
  manifest?: FrameWorkspaceManifest | null;
  error?: string;
  detail?: string;
};

type NavNode = {
  path: string;
  name: string;
  children: NavNode[];
  expanded: boolean;
  loaded: boolean;
  loading: boolean;
};

const ROOT_LABEL = "工作区";

function pathToSegments(path: string) {
  return path ? path.split("/").filter(Boolean) : [];
}

function joinPath(parent: string, name: string) {
  return parent ? `${parent}/${name}` : name;
}

async function fetchDirEntries(path: string) {
  const resp = await fetch(`/api/frame-workspace/tree?path=${encodeURIComponent(path)}`, {
    cache: "no-store",
  });
  const data = (await resp.json()) as TreeResponse;
  if (!resp.ok) {
    throw new Error(data.detail || data.error || "加载失败");
  }
  return data;
}

export function FrameWorkspaceBrowser() {
  const router = useRouter();
  const zipInputRef = useRef<HTMLInputElement>(null);
  const newFolderInputRef = useRef<HTMLInputElement>(null);

  const [currentPath, setCurrentPath] = useState("");
  const [entries, setEntries] = useState<FrameWorkspaceEntry[]>([]);
  const [manifest, setManifest] = useState<FrameWorkspaceManifest | null>(null);
  const [logicalPath, setLogicalPath] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pathHistory, setPathHistory] = useState<string[]>([""]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const historyIndexRef = useRef(0);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"details" | "icons">("details");

  const [navRoot, setNavRoot] = useState<NavNode>({
    path: "",
    name: ROOT_LABEL,
    children: [],
    expanded: true,
    loaded: false,
    loading: false,
  });

  const [inlineNewFolder, setInlineNewFolder] = useState(false);
  const [inlineFolderName, setInlineFolderName] = useState("新建文件夹");
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [zipPreview, setZipPreview] = useState<ReturnType<typeof parseFrameZipFileName> | null>(null);
  const [selectedZip, setSelectedZip] = useState<File | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const segments = useMemo(() => pathToSegments(currentPath), [currentPath]);

  const breadcrumbItems = useMemo(() => {
    if (segments.length <= 5) {
      return segments.map((seg, idx) => ({
        key: segments.slice(0, idx + 1).join("/"),
        label: seg,
        target: segments.slice(0, idx + 1).join("/"),
        isEllipsis: false,
      }));
    }
    const last = segments.length - 1;
    const items: { key: string; label: string; target: string; isEllipsis: boolean }[] = [
      {
        key: segments[0],
        label: segments[0],
        target: segments[0],
        isEllipsis: false,
      },
      { key: "__ellipsis__", label: "…", target: "", isEllipsis: true },
      {
        key: segments.slice(-2).join("/"),
        label: segments[last - 1],
        target: segments.slice(0, last).join("/"),
        isEllipsis: false,
      },
      {
        key: segments.join("/"),
        label: segments[last],
        target: segments.join("/"),
        isEllipsis: false,
      },
    ];
    return items;
  }, [segments]);

  const dirs = useMemo(() => entries.filter((e) => e.type === "dir"), [entries]);
  const zips = useMemo(() => entries.filter((e) => e.type === "zip"), [entries]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < pathHistory.length - 1;
  const canGoUp = segments.length > 0;

  const navigateTo = useCallback((path: string) => {
    setCurrentPath(path);
    setSelectedKey(null);
    setPathHistory((prev) => {
      const cut = prev.slice(0, historyIndexRef.current + 1);
      if (cut[cut.length - 1] === path) {
        return prev;
      }
      const next = [...cut, path];
      historyIndexRef.current = next.length - 1;
      setHistoryIndex(historyIndexRef.current);
      return next;
    });
  }, []);

  const loadTree = useCallback(async (path: string) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchDirEntries(path);
      setCurrentPath(data.path ?? path);
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setManifest(data.manifest ?? null);
      setLogicalPath(data.logicalPath ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTree(currentPath);
  }, [currentPath, loadTree]);

  useEffect(() => {
    void loadNavNode("");
  }, []);

  useEffect(() => {
    if (inlineNewFolder) {
      newFolderInputRef.current?.focus();
      newFolderInputRef.current?.select();
    }
  }, [inlineNewFolder]);

  const syncNavChildren = useCallback((nodePath: string, dirNames: string[]) => {
    setNavRoot((root) => {
      const patch = (node: NavNode): NavNode => {
        if (node.path !== nodePath) {
          return {
            ...node,
            children: node.children.map(patch),
          };
        }
        const existing = new Map(node.children.map((c) => [c.name, c]));
        const children = dirNames.map((name) => {
          const childPath = joinPath(nodePath, name);
          const prev = existing.get(name);
          return (
            prev ?? {
              path: childPath,
              name,
              children: [],
              expanded: false,
              loaded: false,
              loading: false,
            }
          );
        });
        return { ...node, children, loaded: true, loading: false };
      };
      return patch(root);
    });
  }, []);

  useEffect(() => {
    syncNavChildren(currentPath, dirs.map((d) => d.name));
  }, [currentPath, dirs, syncNavChildren]);

  const loadNavNode = async (nodePath: string) => {
    setNavRoot((root) => {
      const mark = (node: NavNode): NavNode => {
        if (node.path === nodePath) return { ...node, loading: true };
        return { ...node, children: node.children.map(mark) };
      };
      return mark(root);
    });
    try {
      const data = await fetchDirEntries(nodePath);
      const names = (data.entries ?? []).filter((e) => e.type === "dir").map((e) => e.name);
      syncNavChildren(nodePath, names);
    } catch {
      setNavRoot((root) => {
        const mark = (node: NavNode): NavNode => {
          if (node.path === nodePath) return { ...node, loading: false, loaded: true };
          return { ...node, children: node.children.map(mark) };
        };
        return mark(root);
      });
    }
  };

  const toggleNavNode = async (node: NavNode) => {
    const willExpand = !node.expanded;
    setNavRoot((root) => {
      const mark = (n: NavNode): NavNode => {
        if (n.path === node.path) return { ...n, expanded: willExpand };
        return { ...n, children: n.children.map(mark) };
      };
      return mark(root);
    });
    if (willExpand && !node.loaded) {
      await loadNavNode(node.path);
    }
  };

  const goBack = () => {
    if (!canGoBack) return;
    const nextIdx = historyIndex - 1;
    historyIndexRef.current = nextIdx;
    setHistoryIndex(nextIdx);
    setCurrentPath(pathHistory[nextIdx] ?? "");
    setSelectedKey(null);
  };

  const goForward = () => {
    if (!canGoForward) return;
    const nextIdx = historyIndex + 1;
    historyIndexRef.current = nextIdx;
    setHistoryIndex(nextIdx);
    setCurrentPath(pathHistory[nextIdx] ?? "");
    setSelectedKey(null);
  };

  const goUp = () => {
    if (!canGoUp) return;
    navigateTo(segments.slice(0, -1).join("/"));
  };

  const openFolder = (name: string) => {
    navigateTo(joinPath(currentPath, name));
  };

  const commitNewFolder = async (nameRaw: string) => {
    const name = nameRaw.trim();
    setInlineNewFolder(false);
    if (!name) return;

    setIsCreating(true);
    setError("");
    try {
      const resp = await fetch("/api/frame-workspace/mkdir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parent_path: currentPath, name }),
      });
      const data = (await resp.json()) as { path?: string; error?: string; detail?: string };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "创建失败");
      }
      await loadTree(currentPath);
      if (typeof data.path === "string") {
        setSelectedKey(`dir:${name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
  };

  const startInlineNewFolder = () => {
    setInlineFolderName("新建文件夹");
    setInlineNewFolder(true);
    setSelectedKey(null);
  };

  const onNewFolderKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void commitNewFolder(inlineFolderName);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setInlineNewFolder(false);
    }
  };

  const onZipSelected = (file: File | null) => {
    setSelectedZip(file);
    setImportOpen(Boolean(file));
    if (!file) {
      setZipPreview(null);
      return;
    }
    setZipPreview(parseFrameZipFileName(file.name));
  };

  const uploadZip = async () => {
    if (!selectedZip) {
      setError("请先选择 ZIP 文件");
      return;
    }
    const preview = parseFrameZipFileName(selectedZip.name);
    if (!preview.ok) {
      setError(preview.error);
      return;
    }

    setIsUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("workspace_path", currentPath);
      form.append("file", selectedZip);

      const resp = await fetch("/api/frame-workspace/upload-zip", {
        method: "POST",
        body: form,
      });
      const data = (await resp.json()) as {
        import_id?: string;
        project_path?: string;
        parsed?: {
          taskName: string;
          roleCardName: string;
          episode: string;
          scene: string;
          shot: string;
          layer: string;
        };
        saved_files?: number;
        error?: string;
        detail?: string;
      };

      if (!resp.ok) {
        throw new Error(data.detail || data.error || "上传失败");
      }

      const importId = data.import_id ?? "";
      const projectPath = data.project_path ?? "";
      const parsed = data.parsed;
      if (!importId || !projectPath || !parsed) {
        throw new Error("导入响应不完整");
      }

      saveFrameImportDraft({
        importId,
        workspacePath: logicalPath,
        projectPath,
        taskName: parsed.taskName,
        roleCardName: parsed.roleCardName,
        episode: parsed.episode,
        scene: parsed.scene,
        shot: parsed.shot,
        layer: parsed.layer,
        savedFiles: data.saved_files ?? 0,
        importedAt: new Date().toISOString(),
      });

      router.push(`/frame-train?draft=${encodeURIComponent(importId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
    }
  };

  const goToDetailFromManifest = () => {
    if (!manifest?.importId || !manifest.parsed) return;
    saveFrameImportDraft({
      importId: manifest.importId,
      workspacePath: manifest.workspacePath,
      projectPath: manifest.projectPath,
      taskName: manifest.parsed.taskName,
      roleCardName: manifest.parsed.roleCardName,
      episode: manifest.parsed.episode,
      scene: manifest.parsed.scene,
      shot: manifest.parsed.shot,
      layer: manifest.parsed.layer,
      savedFiles: manifest.savedFiles,
      importedAt: manifest.importedAt,
    });
    router.push(`/frame-train?draft=${encodeURIComponent(manifest.importId)}`);
  };

  const renderNavNode = (node: NavNode, depth: number) => {
    const isActive = node.path === currentPath;
    const hasChildren = node.children.length > 0 || !node.loaded;

    return (
      <div key={node.path || "root"} className="fe-tree-node">
        <div
          className={`fe-tree-row ${isActive ? "is-active" : ""}`}
          style={{ paddingLeft: 8 + depth * 16 }}
        >
          <button
            type="button"
            className="fe-tree-toggle"
            aria-label={node.expanded ? "折叠" : "展开"}
            onClick={() => void toggleNavNode(node)}
            disabled={node.path !== "" && !hasChildren && node.loaded}
          >
            {node.path === "" || hasChildren ? <IconChevron open={node.expanded} /> : <span className="fe-tree-spacer" />}
          </button>
          <button
            type="button"
            className="fe-tree-label"
            onClick={() => {
              navigateTo(node.path);
              if (!node.expanded && node.path !== "") void toggleNavNode({ ...node, expanded: false });
            }}
          >
            <IconFolderSmall />
            <span>{node.name}</span>
            {node.loading && <span className="fe-muted">…</span>}
          </button>
        </div>
        {node.expanded &&
          node.children.map((child) => renderNavNode(child, depth + 1))}
      </div>
    );
  };

  const addressLabel = currentPath || ROOT_LABEL;

  const renderItemRow = (
    key: string,
    name: string,
    typeLabel: string,
    icon: ReactNode,
    onOpen: () => void,
    disabled?: boolean
  ) => {
    const isSelected = selectedKey === key;
    if (viewMode === "icons") {
      return (
        <button
          key={key}
          type="button"
          className={`fe-icon-item ${isSelected ? "is-selected" : ""}`}
          onClick={() => setSelectedKey(key)}
          onDoubleClick={() => {
            if (!disabled) onOpen();
          }}
          disabled={disabled}
        >
          <div className="fe-icon-thumb">{icon}</div>
          <span className="fe-icon-label" title={name}>
            {name}
          </span>
        </button>
      );
    }

    return (
      <button
        key={key}
        type="button"
        className={`fe-details-row ${isSelected ? "is-selected" : ""}`}
        onClick={() => setSelectedKey(key)}
        onDoubleClick={() => {
          if (!disabled) onOpen();
        }}
        disabled={disabled}
      >
        <span className="fe-col-name">
          <span className="fe-row-icon">{icon}</span>
          {name}
        </span>
        <span className="fe-col-type">{typeLabel}</span>
        <span className="fe-col-date">—</span>
      </button>
    );
  };

  return (
    <div className="fe-shell" onClick={() => setSelectedKey(null)}>
      <div className="fe-chrome" onClick={(e) => e.stopPropagation()}>
        <header className="fe-page-head">
          <Link href="/frame-list" className="fe-back-link">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 6l-6 6l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            插帧任务列表
          </Link>
          <div className="fe-page-head-copy">
            <h1 className="fe-page-title">新建插帧工作区</h1>
            <p className="fe-page-desc">创建目录并导入 ZIP，完成后进入插帧详情页配置任务</p>
          </div>
        </header>

        <div className="fe-toolbar">
        <div className="fe-toolbar-nav">
          <button type="button" className="fe-icon-btn" title="后退" disabled={!canGoBack} onClick={goBack}>
            <IconNavBack />
          </button>
          <button type="button" className="fe-icon-btn" title="前进" disabled={!canGoForward} onClick={goForward}>
            <IconNavForward />
          </button>
          <button type="button" className="fe-icon-btn" title="向上" disabled={!canGoUp} onClick={goUp}>
            <IconNavUp />
          </button>
          <button type="button" className="fe-icon-btn" title="刷新" onClick={() => void loadTree(currentPath)}>
            <IconNavRefresh />
          </button>
        </div>
        <span className="fe-toolbar-divider" aria-hidden="true" />
        <div className="fe-toolbar-actions">
          <button
            type="button"
            className="secondary-button fe-action-btn"
            onClick={startInlineNewFolder}
            disabled={isCreating || inlineNewFolder}
          >
            新建文件夹
          </button>
          <button
            type="button"
            className="secondary-button fe-action-btn"
            onClick={() => {
              const today = todayDateSegment();
              void commitNewFolder(today);
            }}
            disabled={isCreating}
          >
            今日日期
          </button>
          <button
            type="button"
            className="primary-button fe-action-btn"
            onClick={() => zipInputRef.current?.click()}
          >
            导入 ZIP
          </button>
        </div>
        <div className="fe-view-toggle" role="group" aria-label="视图">
          <button
            type="button"
            className={`fe-icon-btn ${viewMode === "icons" ? "is-active" : ""}`}
            title="大图标"
            onClick={() => setViewMode("icons")}
          >
            <IconViewGrid />
          </button>
          <button
            type="button"
            className={`fe-icon-btn ${viewMode === "details" ? "is-active" : ""}`}
            title="详细信息"
            onClick={() => setViewMode("details")}
          >
            <IconViewList />
          </button>
        </div>
        </div>

        <div className="fe-address">
          <nav className="fe-address-bar" aria-label="当前路径">
            <button type="button" className="fe-address-seg fe-address-root" onClick={() => navigateTo("")}>
              {ROOT_LABEL}
            </button>
            {breadcrumbItems.map((item) =>
              item.isEllipsis ? (
                <span key={item.key} className="fe-address-part">
                  <span className="fe-address-sep">›</span>
                  <span className="fe-address-ellipsis">{item.label}</span>
                </span>
              ) : (
                <span key={item.key} className="fe-address-part">
                  <span className="fe-address-sep">›</span>
                  <button type="button" className="fe-address-seg" onClick={() => navigateTo(item.target)} title={item.label}>
                    {item.label}
                  </button>
                </span>
              )
            )}
          </nav>
        </div>
      </div>

      <div className="fe-frame" onClick={(e) => e.stopPropagation()}>
      <div className="fe-body">
        <aside className="fe-nav-pane">
          <p className="eyebrow fe-pane-title">文件夹</p>
          <div className="fe-tree">{renderNavNode(navRoot, 0)}</div>
        </aside>

        <main
          className="fe-content"
          onDoubleClick={(e) => {
            if (e.target === e.currentTarget && !inlineNewFolder) {
              startInlineNewFolder();
            }
          }}
        >
          {viewMode === "details" && (
            <div className="fe-details-header">
              <span>名称</span>
              <span>类型</span>
              <span>修改日期</span>
            </div>
          )}

          <div className={viewMode === "icons" ? "fe-icon-grid" : "fe-details-list"}>
            {loading && <p className="fe-empty">正在加载…</p>}

            {!loading && inlineNewFolder && (
              viewMode === "icons" ? (
                <div className="fe-icon-item is-creating is-selected">
                  <div className="fe-icon-thumb">
                    <IconFolder size={48} />
                  </div>
                  <input
                    ref={newFolderInputRef}
                    className="fe-inline-rename"
                    value={inlineFolderName}
                    onChange={(e) => setInlineFolderName(e.target.value)}
                    onKeyDown={onNewFolderKeyDown}
                    onBlur={() => void commitNewFolder(inlineFolderName)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              ) : (
                <div className="fe-details-row is-creating is-selected">
                  <span className="fe-col-name">
                    <span className="fe-row-icon">
                      <IconFolder size={20} />
                    </span>
                    <input
                      ref={newFolderInputRef}
                      className="fe-inline-rename fe-inline-rename-wide"
                      value={inlineFolderName}
                      onChange={(e) => setInlineFolderName(e.target.value)}
                      onKeyDown={onNewFolderKeyDown}
                      onBlur={() => void commitNewFolder(inlineFolderName)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </span>
                  <span className="fe-col-type">文件夹</span>
                  <span className="fe-col-date">正在创建</span>
                </div>
              )
            )}

            {!loading &&
              dirs.map((entry) =>
                renderItemRow(
                  `dir:${entry.name}`,
                  entry.name,
                  "文件夹",
                  viewMode === "icons" ? <IconFolder size={48} /> : <IconFolder size={20} />,
                  () => openFolder(entry.name)
                )
              )}

            {!loading &&
              zips.map((entry) =>
                renderItemRow(
                  `zip:${entry.name}`,
                  entry.name,
                  entry.parseError ? `ZIP（${entry.parseError}）` : "ZIP 压缩文件",
                  viewMode === "icons" ? <IconZip size={48} /> : <IconZip size={20} />,
                  () => {},
                  true
                )
              )}

            {!loading && !inlineNewFolder && dirs.length === 0 && zips.length === 0 && (
              <div className="fe-empty-hint">
                <p>此文件夹为空。</p>
                <p className="fe-muted">双击空白处，或点击「新建文件夹」开始创建目录。</p>
              </div>
            )}
          </div>
        </main>
      </div>

      <footer className="fe-statusbar">
        <span>
          {dirs.length + zips.length + (inlineNewFolder ? 1 : 0)} 个项目
          {manifest ? " · 已导入素材" : ""}
        </span>
        <span className="fe-status-path" title={addressLabel}>
          {addressLabel}
        </span>
      </footer>
      </div>

      {!!error && (
        <div className="fe-notice-bar" onClick={(e) => e.stopPropagation()}>
          <span className="badge failed">{error}</span>
          <button type="button" className="text-button" onClick={() => setError("")}>
            关闭
          </button>
        </div>
      )}

      {manifest && (
        <div className="fe-notice-bar" onClick={(e) => e.stopPropagation()}>
          <span className="badge success">
            已导入「{manifest.parsed.taskName}」· {manifest.savedFiles} 张图
          </span>
          <button type="button" className="text-button" onClick={goToDetailFromManifest}>
            打开插帧详情页
          </button>
        </div>
      )}

      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => onZipSelected(e.target.files?.[0] ?? null)}
      />

      {importOpen && (
        <div className="fe-import-pane" onClick={(e) => e.stopPropagation()}>
          <div className="fe-import-head">
            <div>
              <p className="eyebrow" style={{ margin: 0 }}>Import</p>
              <h3 className="card-title" style={{ margin: "6px 0 0", fontSize: 18 }}>导入 ZIP</h3>
            </div>
            <button
              type="button"
              className="fe-icon-btn"
              aria-label="关闭"
              onClick={() => { setImportOpen(false); setSelectedZip(null); setZipPreview(null); }}
            >
              ×
            </button>
          </div>
          <p className="supporting-text fe-import-hint">
            命名规范：<code className="fe-code">任务名称_角色卡_剧集_场景_镜头_图层.zip</code>
          </p>
          {selectedZip && (
            <p className="fe-import-file">
              已选：<strong>{selectedZip.name}</strong>
            </p>
          )}
          {zipPreview && (
            <div className="fe-import-preview">
              {zipPreview.ok ? (
                <ul>
                  <li>任务：{zipPreview.parsed.taskName}</li>
                  <li>角色卡：{zipPreview.parsed.roleCardName}</li>
                  <li>剧集 / 场景 / 镜头 / 图层：{zipPreview.parsed.episode} / {zipPreview.parsed.scene} / {zipPreview.parsed.shot} / {zipPreview.parsed.layer}</li>
                </ul>
              ) : (
                <span className="fe-error-text">{zipPreview.error}</span>
              )}
            </div>
          )}
          <div className="fe-import-actions">
            <button type="button" className="secondary-button" onClick={() => zipInputRef.current?.click()}>
              重新选择
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={isUploading || !selectedZip || (zipPreview !== null && !zipPreview.ok)}
              onClick={() => void uploadZip()}
            >
              {isUploading ? "导入中…" : "上传并打开详情页"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
