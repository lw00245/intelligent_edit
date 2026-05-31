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
import { saveFrameImportDraft } from "@/lib/frame-workspace/draft-client";
import { parseEpisodeSceneShotLayer } from "@/lib/frame-workspace/parse-path";
import type { FrameWorkspaceEntry, FrameWorkspaceManifest } from "@/lib/frame-workspace/types";
import {
  IconActionDelete,
  IconActionNewFolder,
  IconActionNewProject,
  IconActionUploadFolder,
  IconChevron,
  IconFile,
  IconFolder,
  IconFolderSmall,
  IconProject,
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
  const folderInputRef = useRef<HTMLInputElement>(null);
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
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedFolderFiles, setSelectedFolderFiles] = useState<File[]>([]);
  const [selectedFolderRootName, setSelectedFolderRootName] = useState("");
  const [uploadedOssPath, setUploadedOssPath] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{
    name: string;
    type: FrameWorkspaceEntry["type"];
    path: string;
    project?: { projectName?: string; projectPath?: string; originalImagesCount?: number } | null;
  }>>([]);
  const [isSearching, setIsSearching] = useState(false);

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

  const dirs = useMemo(() => entries.filter((e) => e.type === "dir" || e.type === "project"), [entries]);
  const zips = useMemo(() => entries.filter((e) => e.type === "zip"), [entries]);
  const files = useMemo(() => entries.filter((e) => e.type === "file"), [entries]);

  const currentFolderName = segments[segments.length - 1] ?? "";
  const currentParentPath = segments.slice(0, -1).join("/");

  const isCurrentProject = manifest?.projectType === "frame-interpolation";
  const currentProjectName = manifest?.projectName || currentFolderName;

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
    const keyword = searchKeyword.trim();
    if (!keyword) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    const timer = setTimeout(() => {
      setIsSearching(true);
      fetch(`/api/frame-workspace/search?q=${encodeURIComponent(keyword)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((data) => {
          setSearchResults(Array.isArray(data.results) ? data.results : []);
        })
        .catch(() => {
          setSearchResults([]);
        })
        .finally(() => {
          setIsSearching(false);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchKeyword]);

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
      const names = (data.entries ?? []).filter((e) => e.type === "dir" || e.type === "project").map((e) => e.name);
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

  const createFrameProject = async () => {
    const defaultName = `插帧项目-${new Date().toISOString().slice(0, 10)}`;
    const rawName = window.prompt("请输入插帧项目名称", defaultName);
    const name = rawName?.trim();
    if (!name) return;

    setIsCreating(true);
    setError("");
    try {
      const resp = await fetch("/api/frame-workspace/create-project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parent_path: currentPath, name }),
      });
      const data = (await resp.json()) as { path?: string; error?: string; detail?: string };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "创建插帧项目失败");
      }
      await loadTree(currentPath);
      await loadNavNode(currentPath);
      if (typeof data.path === "string") {
        setSelectedKey(`project:${name}`);
        navigateTo(data.path);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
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

  const deleteCurrentFolder = async () => {
    if (!currentPath) {
      setError("不能删除工作区根目录");
      return;
    }

    const ok = window.confirm(`确定删除文件夹「${currentFolderName}」吗？该操作会删除当前路径及其所有子路径。`);
    if (!ok) return;

    setIsDeleting(true);
    setError("");
    try {
      const resp = await fetch("/api/frame-workspace/delete-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: currentPath }),
      });
      const data = (await resp.json()) as { parentPath?: string; error?: string; detail?: string };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "删除失败");
      }
      setSelectedKey(null);
      navigateTo(data.parentPath ?? currentParentPath);
      await loadNavNode(data.parentPath ?? currentParentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const onFolderSelected = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    setSelectedFolderFiles(files);
    setUploadedOssPath("");
    setImportOpen(files.length > 0);

    const firstPath = files[0]?.webkitRelativePath || files[0]?.name || "";
    setSelectedFolderRootName(firstPath.split("/")[0] || "");
  };

  const getUploadRelativePath = (file: File) => {
    const rawPath = file.webkitRelativePath || file.name;
    const parts = rawPath.split("/").filter(Boolean);
    return parts.length > 1 ? parts.slice(1).join("/") : file.name;
  };

  const uploadFolder = async () => {
    if (selectedFolderFiles.length === 0) {
      setError("请先选择要上传的文件夹");
      return;
    }

    if (!isCurrentProject) {
      setError("请先进入一个插帧项目，再导入文件夹");
      return;
    }

    setIsUploading(true);
    setError("");
    setUploadedOssPath("");
    try {
      const form = new FormData();
      form.append("workspace_path", currentPath);
      for (const file of selectedFolderFiles) {
        form.append("files", file);
        form.append("relative_paths", getUploadRelativePath(file));
      }

      const resp = await fetch("/api/frame-workspace/upload-folder", {
        method: "POST",
        body: form,
      });
      const data = (await resp.json()) as {
        import_id?: string;
        workspace_path?: string;
        logical_workspace_path?: string;
        project_path?: string;
        oss_path?: string;
        saved_files?: number;
        manifest?: FrameWorkspaceManifest;
        error?: string;
        detail?: string;
      };

      if (!resp.ok) {
        throw new Error(data.detail || data.error || "上传失败");
      }

      setUploadedOssPath(data.oss_path ?? "");
      setSelectedFolderFiles([]);
      setSelectedFolderRootName("");
      await loadTree(currentPath);

      const importId = data.import_id ?? `${Date.now()}`;
      const projectPath = data.project_path ?? manifest?.projectPath ?? "";
      const parsed = selectedFolderRootName
        ? parseEpisodeSceneShotLayer(selectedFolderRootName)
        : null;
      saveFrameImportDraft({
        importId,
        workspacePath: data.logical_workspace_path ?? data.workspace_path ?? currentPath,
        projectPath,
        taskName: currentProjectName || selectedFolderRootName || "插帧项目",
        roleCardName: "",
        episode: parsed?.episode ?? "",
        scene: parsed?.scene ?? "",
        shot: parsed?.shot ?? "",
        layer: parsed?.layer ?? "",
        savedFiles: data.saved_files ?? selectedFolderFiles.length,
        importedAt: new Date().toISOString(),
        source: "folder-upload",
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
      savedFiles: manifest.savedFiles ?? 0,
      importedAt: manifest.importedAt ?? new Date().toISOString(),
      source: manifest.source ?? "zip-import",
    });
    router.push(`/frame-train?draft=${encodeURIComponent(manifest.importId)}`);
  };

  const enterTrainingFromProject = (entry: FrameWorkspaceEntry) => {
    if (entry.type !== "project" || !entry.project?.projectPath) {
      setError("当前项目信息不完整，请先进入项目或刷新后重试");
      return;
    }

    const importId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `project-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    saveFrameImportDraft({
      importId,
      workspacePath: entry.project.workspacePath || joinPath(currentPath, entry.name),
      projectPath: entry.project.projectPath,
      taskName: entry.project.projectName || entry.name,
      roleCardName: "",
      episode: "",
      scene: "",
      shot: "",
      layer: "",
      savedFiles: entry.project.originalImagesCount ?? 0,
      importedAt: new Date().toISOString(),
      source: "project",
    });
    router.push(`/frame-train?draft=${encodeURIComponent(importId)}`);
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
    disabled?: boolean,
    action?: ReactNode
  ) => {
    const isSelected = selectedKey === key;
    const isProjectItem = key.startsWith("project:");
    const itemClassName = isProjectItem ? " is-project-item" : "";
    const disabledClassName = disabled ? " is-disabled" : "";
    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      if (disabled || e.key !== "Enter") return;
      e.preventDefault();
      onOpen();
    };

    if (viewMode === "icons") {
      return (
        <div
          key={key}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          className={`fe-icon-item${itemClassName}${disabledClassName} ${isSelected ? "is-selected" : ""}`}
          onClick={() => setSelectedKey(key)}
          onDoubleClick={() => {
            if (!disabled) onOpen();
          }}
          onKeyDown={handleKeyDown}
        >
          <div className="fe-icon-thumb">{icon}</div>
          <span className="fe-icon-label" title={name}>
            {name}
          </span>
          {action && <div className="fe-item-actions">{action}</div>}
        </div>
      );
    }

    return (
      <div
        key={key}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        className={`fe-details-row${itemClassName}${disabledClassName} ${isSelected ? "is-selected" : ""}`}
        onClick={() => setSelectedKey(key)}
        onDoubleClick={() => {
          if (!disabled) onOpen();
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="fe-col-name">
          <span className="fe-row-icon">{icon}</span>
          {name}
        </span>
        <span className="fe-col-type">{typeLabel}</span>
        <span className="fe-col-date">{action ?? "—"}</span>
      </div>
    );
  };

  return (
    <div className="fe-shell" onClick={() => setSelectedKey(null)}>
      <div className="fe-chrome" onClick={(e) => e.stopPropagation()}>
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
            <Link href="/frame-list" className="secondary-button fe-action-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 6l-6 6l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              返回列表
            </Link>
            <button
              type="button"
              className="secondary-button fe-action-btn"
              onClick={startInlineNewFolder}
              disabled={isCreating || inlineNewFolder}
            >
              <IconActionNewFolder />
              新建文件夹
            </button>
            <button
              type="button"
              className="secondary-button fe-action-btn fe-project-action-btn"
              onClick={() => void createFrameProject()}
              disabled={isCreating}
            >
              <IconActionNewProject />
              新建插帧项目
            </button>
            <button
              type="button"
              className="secondary-button danger-button fe-action-btn"
              onClick={() => void deleteCurrentFolder()}
              disabled={!currentPath || isDeleting}
              title={currentPath ? `删除文件夹「${currentFolderName}」` : "不能删除工作区根目录"}
            >
              <IconActionDelete />
              删除文件夹
            </button>
            <button
              type="button"
              className="primary-button fe-action-btn"
              onClick={() => folderInputRef.current?.click()}
              disabled={!isCurrentProject}
              title={isCurrentProject ? "导入素材到 original_images" : "请先进入一个插帧项目"}
            >
              <IconActionUploadFolder />
              导入文件夹
            </button>
          </div>
          <div className="fe-toolbar-search">
            <span className="fe-toolbar-search-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16">
                <circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M20 20l-4.2-4.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            <input
              className="fe-toolbar-search-input"
              placeholder="搜索项目 / 文件夹"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
            />
            {searchKeyword && (
              <button
                type="button"
                className="fe-toolbar-search-clear"
                aria-label="清空搜索"
                onClick={() => setSearchKeyword("")}
              >
                ×
              </button>
            )}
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

        <div className={`fe-project-strip ${isCurrentProject ? "is-project" : ""}`}>
          <div>
            <strong>{isCurrentProject ? `当前插帧项目：${currentProjectName}` : "当前为普通文件夹"}</strong>
            <span>{isCurrentProject ? `素材会覆盖写入 original_images · ${manifest?.originalImagesCount ?? 0} 张图片` : "用于整理路径；请点击「新建插帧项目」后再导入素材。"}</span>
          </div>
          <span className={`fe-project-pill ${isCurrentProject ? "ready" : "plain"}`}>{isCurrentProject ? "Project Ready" : "Folder"}</span>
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
            if (e.target === e.currentTarget && !inlineNewFolder && !searchKeyword.trim()) {
              startInlineNewFolder();
            }
          }}
        >
          {searchKeyword.trim() ? (
            <>
              <div className="fe-search-header">
                <span>名称</span>
                <span>类型</span>
                <span>所在路径</span>
                <span style={{ textAlign: "right" }}>操作</span>
              </div>
              <div className="fe-search-list">
                {isSearching && <p className="fe-empty">正在搜索…</p>}
                {!isSearching && searchResults.length === 0 && (
                  <div className="fe-empty-hint">
                    <p>未找到与「{searchKeyword.trim()}」匹配的项目。</p>
                    <p className="fe-muted">请尝试其他关键词，或清空搜索查看全部内容。</p>
                  </div>
                )}
                {!isSearching &&
                  searchResults.map((item) => {
                    const parentPath = item.path.split("/").slice(0, -1).join("/");
                    const typeLabel =
                      item.type === "project"
                        ? "插帧项目"
                        : item.type === "dir"
                          ? "文件夹"
                          : item.type === "zip"
                            ? "ZIP 压缩文件"
                            : "文件";
                    const icon =
                      item.type === "project"
                        ? <IconProject size={20} />
                        : item.type === "dir"
                          ? <IconFolder size={20} />
                          : item.type === "zip"
                            ? <IconZip size={20} />
                            : <IconFile size={20} />;
                    return (
                      <div
                        key={`${item.type}:${item.path}`}
                        role="button"
                        tabIndex={0}
                        className="fe-search-row"
                        onClick={() => {
                          setSearchKeyword("");
                          navigateTo(parentPath);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            setSearchKeyword("");
                            navigateTo(parentPath);
                          }
                        }}
                      >
                        <span className="fe-search-name">
                          <span className="fe-row-icon">{icon}</span>
                          <span className="fe-search-name-text" title={item.name}>{item.name}</span>
                        </span>
                        <span className="fe-search-type">{typeLabel}</span>
                        <span className="fe-search-path" title={item.path}>{item.path}</span>
                        <span className="fe-search-action">
                          {item.type === "project" && (
                            <button
                              type="button"
                              className="fe-enter-train-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (item.project) {
                                  const importId =
                                    typeof crypto !== "undefined" && "randomUUID" in crypto
                                      ? crypto.randomUUID()
                                      : `project-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                                  saveFrameImportDraft({
                                    importId,
                                    workspacePath: item.project.projectName || item.path,
                                    projectPath: item.project.projectPath || item.path,
                                    taskName: item.project.projectName || item.name,
                                    roleCardName: "",
                                    episode: "",
                                    scene: "",
                                    shot: "",
                                    layer: "",
                                    savedFiles: item.project.originalImagesCount ?? 0,
                                    importedAt: new Date().toISOString(),
                                    source: "project",
                                  });
                                  router.push(`/frame-train?draft=${encodeURIComponent(importId)}`);
                                }
                              }}
                              title={`进入「${item.project?.projectName || item.name}」训练页`}
                            >
                              进入训练
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </>
          ) : (
            <>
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
                      `${entry.type}:${entry.name}`,
                      entry.name,
                      entry.type === "project" ? "插帧项目" : "文件夹",
                      entry.type === "project"
                        ? (viewMode === "icons" ? <IconProject size={48} /> : <IconProject size={20} />)
                        : (viewMode === "icons" ? <IconFolder size={48} /> : <IconFolder size={20} />),
                      () => openFolder(entry.name),
                      false,
                      entry.type === "project" ? (
                        <button
                          type="button"
                          className="fe-enter-train-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            enterTrainingFromProject(entry);
                          }}
                          title={`进入「${entry.project?.projectName || entry.name}」训练页`}
                        >
                          进入训练
                        </button>
                      ) : undefined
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

                {!loading &&
                  files.map((entry) =>
                    renderItemRow(
                      `file:${entry.name}`,
                      entry.name,
                      "文件（不支持预览）",
                      viewMode === "icons" ? <IconFile size={48} /> : <IconFile size={20} />,
                      () => {},
                      true
                    )
                  )}

                {!loading && !inlineNewFolder && dirs.length === 0 && zips.length === 0 && files.length === 0 && (
                  <div className="fe-empty-hint">
                    <p>此文件夹为空。</p>
                    <p className="fe-muted">双击空白处，或点击「新建文件夹」开始创建目录。</p>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <footer className="fe-statusbar">
        <span>
          {dirs.length + zips.length + files.length + (inlineNewFolder ? 1 : 0)} 个项目
          {isCurrentProject ? " · 插帧项目" : manifest?.importId ? " · 已导入素材" : ""}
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

      {manifest?.importId && manifest.parsed && (
        <div className="fe-notice-bar" onClick={(e) => e.stopPropagation()}>
          <span className="badge success">
            已导入「{manifest.parsed.taskName}」· {manifest.savedFiles ?? 0} 张图
          </span>
          <button type="button" className="text-button" onClick={goToDetailFromManifest}>
            打开插帧详情页
          </button>
        </div>
      )}

      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        {...{ webkitdirectory: "", directory: "" }}
        onChange={(e) => onFolderSelected(e.target.files)}
      />

      {importOpen && (
        <div className="fe-import-pane" onClick={(e) => e.stopPropagation()}>
          <div className="fe-import-head">
            <div>
              <p className="eyebrow" style={{ margin: 0 }}>Import</p>
              <h3 className="card-title" style={{ margin: "6px 0 0", fontSize: 18 }}>导入文件夹</h3>
            </div>
            <button
              type="button"
              className="fe-icon-btn"
              aria-label="关闭"
              onClick={() => { setImportOpen(false); setSelectedFolderFiles([]); setSelectedFolderRootName(""); setUploadedOssPath(""); }}
            >
              ×
            </button>
          </div>
          <p className="supporting-text fe-import-hint">
            文件会覆盖上传到当前插帧项目下默认建立的 <code className="fe-code">original_images</code> 路径；你可以进入该路径查看最终文件名，但不支持预览。
          </p>
          {selectedFolderRootName && (
            <p className="fe-import-file">
              已选文件夹：<strong>{selectedFolderRootName}</strong>（{selectedFolderFiles.length} 个文件）
            </p>
          )}
          {uploadedOssPath && (
            <div className="fe-import-preview">
              <span>上传完成：{uploadedOssPath}</span>
            </div>
          )}
          <div className="fe-import-actions">
            <button type="button" className="secondary-button" onClick={() => folderInputRef.current?.click()}>
              重新选择
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={isUploading || selectedFolderFiles.length === 0}
              onClick={() => void uploadFolder()}
            >
              {isUploading ? "上传中…" : "上传并进入训练页"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
