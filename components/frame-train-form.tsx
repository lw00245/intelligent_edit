"use client";

import { useEffect, useState } from "react";
import type { FrameTask } from "@/lib/mock-data";
import { loadFrameImportDraft } from "@/lib/frame-workspace/draft-client";
import { parseEpisodeSceneShotLayer } from "@/lib/frame-workspace/parse-path";

function normalizeProjectPath(v: string) {
  return v.replace(/^\/+/, "").trim();
}

function extractFolderName(pathLike: string) {
  const normalized = normalizeProjectPath(pathLike).replace(/\\/g, "/");
  if (!normalized) {
    return "";
  }
  const parts = normalized.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function toProjectPath(pathOrFolder: string) {
  const normalized = normalizeProjectPath(pathOrFolder);
  if (!normalized) {
    return "";
  }
  if (
    normalized.startsWith("OSS/frame-projects/") ||
    normalized.startsWith("OSS/Projects/") ||
    normalized.startsWith("OSS/test_data/Projects/")
  ) {
    return `/${normalized}`;
  }
  if (normalized.includes("/")) {
    return `/${normalized}`;
  }
  return `/OSS/test_data/Projects/${normalized}`;
}

function stripTaskPrefix(name: string) {
  return name.replace(/^一键生成-/, "");
}

type RuntimeFrameTaskItem = {
  id: string;
  submittedTaskName: string;
  submittedProjectName?: string;
  submittedEpisode?: string;
  submittedScene?: string;
  submittedShot?: string;
  submittedLayer?: string;
  submittedBaseLoraRef?: string | null;
  submittedBaseLora: string | null;
  submittedProjectPath: string;
  status?: string;
};

type RuntimeRoleTaskItem = {
  id: string;
  name: string;
  status: "已完成" | "训练中" | "失败" | "succeeded" | "running" | "queued" | "pending" | "failed";
  output_path?: string | null;
};

type RoleModelOption = {
  label: string;
  value: string;
  outputPath: string;
};

function labelFromModelPath(pathLike: string) {
  const normalized = (pathLike || "").trim().replace(/\\/g, "/");
  if (!normalized) {
    return "已选角色模型";
  }
  const parts = normalized.split("/").filter(Boolean);
  return parts[parts.length - 1] || normalized;
}

export function FrameTrainForm({
  task,
  taskId,
  draftId,
}: {
  task: FrameTask | null;
  taskId?: string;
  draftId?: string;
}) {
  const [taskName, setTaskName] = useState(task?.name ?? "");
  const [baseLora, setBaseLora] = useState(task?.model ?? "");
  const [uploadPath, setUploadPath] = useState(task?.uploadPath ?? "");
  const [episode, setEpisode] = useState(task?.episode ?? "");
  const [scene, setScene] = useState(task?.scene ?? "");
  const [shot, setShot] = useState(task?.shot ?? "");
  const [layer, setLayer] = useState(task?.layer ?? "");
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [roleModelOptions, setRoleModelOptions] = useState<RoleModelOption[]>([]);

  useEffect(() => {
    if (!draftId) {
      return;
    }

    const draft = loadFrameImportDraft(draftId);
    if (!draft) {
      return;
    }

    setTaskName(draft.taskName);
    setEpisode(draft.episode);
    setScene(draft.scene);
    setShot(draft.shot);
    setLayer(draft.layer);
    setUploadPath(draft.projectPath);
    window.dispatchEvent(new CustomEvent("frame-preview-set-project", {
      detail: { projectPath: normalizeProjectPath(toProjectPath(draft.projectPath)) },
    }));
  }, [draftId]);

  useEffect(() => {
    if (!taskId || draftId) {
      return;
    }

    fetch(`/api/frame-task/item/${encodeURIComponent(taskId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { item?: RuntimeFrameTaskItem } | null) => {
        const item = data?.item;
        if (!item) {
          return;
        }

        const folderName = extractFolderName(item.submittedProjectPath || "");
        setTaskName(stripTaskPrefix(item.submittedProjectName || item.submittedTaskName || folderName || taskName));
        setEpisode((item.submittedEpisode || "").trim());
        setScene((item.submittedScene || "").trim());
        setShot((item.submittedShot || "").trim());
        setLayer((item.submittedLayer || "").trim());
        setBaseLora((item.submittedBaseLoraRef || item.submittedBaseLora || "").trim());
        setUploadPath(item.submittedProjectPath || uploadPath);
        window.dispatchEvent(new CustomEvent("frame-preview-set-status", { detail: { status: item.status || "" } }));
        window.dispatchEvent(new CustomEvent("frame-preview-set-project", { detail: { projectPath: normalizeProjectPath(toProjectPath(item.submittedProjectPath)) } }));
      })
      .catch(() => {});
  }, [taskId]);

  useEffect(() => {
    const normalized = normalizeProjectPath(toProjectPath(uploadPath));
    if (!normalized) {
      return;
    }
    window.dispatchEvent(new CustomEvent("frame-preview-set-project", { detail: { projectPath: normalized } }));
  }, [uploadPath]);

  useEffect(() => {
    fetch("/api/role-task/list", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { items?: RuntimeRoleTaskItem[] }) => {
        const items = Array.isArray(data.items) ? data.items : [];
        const isCompleted = (status: RuntimeRoleTaskItem["status"]) =>
          status === "已完成" || status === "succeeded";
        const options = items
          .filter((item) => isCompleted(item.status))
          .map((item) => {
            const modelPath = (item.output_path || "").trim();
            const modelName = (item.name || "").trim();
            const roleTaskId = (item.id || "").trim();
            if (!modelPath || !modelName || !roleTaskId) {
              return null;
            }
            return {
              label: modelName,
              value: roleTaskId,
              outputPath: modelPath,
            };
          })
          .filter((item): item is RoleModelOption => Boolean(item));

        const deduped = Array.from(new Map(options.map((item) => [item.value, item])).values());
        setRoleModelOptions(deduped);
      })
      .catch(() => {
        setRoleModelOptions([]);
      });
  }, []);

  const hasSelectedModelOption = roleModelOptions.some((option) => option.value === baseLora);

  const uploadFolder = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }

    const firstPath = ((files[0] as unknown as { webkitRelativePath?: string }).webkitRelativePath || files[0].name).replace(/\\/g, "/");
    const rootFolderName = firstPath.split("/")[0] || "";

    // 尝试从文件夹名解析 episode / scene / shot / layer
    let effectiveTaskName = taskName.trim();
    let effectiveEpisode = episode.trim();
    let effectiveScene = scene.trim();
    let effectiveShot = shot.trim();
    let effectiveLayer = layer.trim();

    if (rootFolderName) {
      const parsed = parseEpisodeSceneShotLayer(rootFolderName);
      if (parsed) {
        effectiveTaskName = rootFolderName;
        effectiveEpisode = parsed.episode;
        effectiveScene = parsed.scene;
        effectiveShot = parsed.shot;
        effectiveLayer = parsed.layer;
        // 同步更新 UI，让用户看到自动填充结果
        setTaskName(rootFolderName);
        setEpisode(parsed.episode);
        setScene(parsed.scene);
        setShot(parsed.shot);
        setLayer(parsed.layer);
      } else {
        effectiveTaskName = rootFolderName;
        setTaskName(rootFolderName);
      }
    }

    setIsUploading(true);
    try {
      const form = new FormData();
      let hasFolderStructure = false;

      form.append("task_name", effectiveTaskName);
      form.append("episode", effectiveEpisode);
      form.append("scene", effectiveScene);
      form.append("shot", effectiveShot);
      form.append("layer", effectiveLayer);

      Array.from(files).forEach((file) => {
        const relativePath = ((file as unknown as { webkitRelativePath?: string }).webkitRelativePath || file.name).replace(/\\/g, "/");
        if (relativePath.includes("/")) {
          hasFolderStructure = true;
        }
        form.append("files", file);
        form.append("relative_paths", relativePath);
      });

      if (!hasFolderStructure) {
        throw new Error("请使用文件夹上传，不要单独选择文件");
      }

      if (!effectiveTaskName || !effectiveEpisode || !effectiveScene || !effectiveShot || !effectiveLayer) {
        throw new Error("任务名称、剧集、场景、镜头、图层不能为空");
      }

      const resp = await fetch("/api/frame-task/upload", {
        method: "POST",
        body: form,
      });

      const data = (await resp.json()) as { project_path?: string; error?: string; detail?: string; saved_files?: number };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "上传失败");
      }

      const uploadedFolderName = extractFolderName(data.project_path || "");
      if (uploadedFolderName) {
        setTaskName(uploadedFolderName);
      }
      if (typeof data.project_path === "string" && data.project_path) {
        setUploadPath(data.project_path);
      }

      window.alert(`上传成功，文件数: ${data.saved_files ?? files.length}`);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
    }
  };

  const submitTask = async () => {
    const projectPath = normalizeProjectPath(toProjectPath(uploadPath));
    const name = taskName.trim() || extractFolderName(uploadPath);

    if (!name || !projectPath) {
      window.alert("请填写项目名称和文件上传路径");
      return;
    }

    window.dispatchEvent(new CustomEvent("frame-preview-clear"));

    setIsSubmitting(true);
    try {
      const resp = await fetch("/api/frame-task/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task_name: name,
          project_path: projectPath,
          base_lora: baseLora.trim() || null,
        }),
      });

      const rawText = await resp.text();
      let data: { task_id?: string; error?: string; detail?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { task_id?: string; error?: string; detail?: string }) : {};
      } catch {
        data = { detail: rawText || `HTTP ${resp.status}` };
      }
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "提交失败");
      }

      window.alert(`任务已提交，task_id: ${data.task_id ?? "未知"}`);

      if (data.task_id) {
        const taskId = data.task_id;
        const poll = async () => {
          for (let i = 0; i < 180; i += 1) {
            const statusResp = await fetch(`/api/frame-task/${encodeURIComponent(taskId)}?refresh=1`, {
              cache: "no-store",
            });
            const statusData = (await statusResp.json()) as { status?: { phase?: string } };
            const phase = statusData.status?.phase;
            if (phase === "success") return;
            if (phase === "failed") {
              return;
            }

            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        };

        void poll();
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fields-grid">
        <div className="field">
          <label htmlFor="project-name">项目名称</label>
          <input id="project-name" className="input" value={taskName} placeholder="请输入项目名称" onChange={(e) => setTaskName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="frame-model">角色模型</label>
          <select
            id="frame-model"
            className="select"
            value={baseLora}
            onChange={(e) => setBaseLora(e.target.value)}
            style={{ appearance: "none", paddingRight: 40, backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236982b8' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center" }}
          >
            <option value="">-- 不使用角色模型 --</option>
            {hasSelectedModelOption ? null : baseLora ? (
              <option value={baseLora}>{labelFromModelPath(baseLora)}</option>
            ) : null}
            {roleModelOptions.map((option) => (
              <option key={`role-model-${option.value}`} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      </div>

      {!draftId && !taskId && (
        <div className="field">
          <label htmlFor="upload-path">文件上传路径</label>
          <input
            id="frame-file-upload"
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              void uploadFolder(e.target.files);
              e.currentTarget.value = "";
            }}
            {...({ webkitdirectory: "true", directory: "true" } as Record<string, string>)}
          />
          <div className="row-between" style={{ alignItems: "stretch" }}>
            <input id="upload-path" className="input" style={{ flex: 1 }} value="" readOnly />
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <label htmlFor="frame-file-upload" className="secondary-button">{isUploading ? "上传中..." : "上传文件"}</label>
            </div>
          </div>
        </div>
      )}

      <div className="fields-grid compact" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr auto", alignItems: "flex-end" }}>
        <div className="field">
          <label htmlFor="episode">剧集</label>
          <input id="episode" className="input" value={episode} placeholder="请输入剧集" onChange={(e) => setEpisode(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="scene">场景</label>
          <input id="scene" className="input" value={scene} placeholder="请输入场景" onChange={(e) => setScene(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="shot">镜头</label>
          <input id="shot" className="input" value={shot} placeholder="请输入镜头" onChange={(e) => setShot(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="layer">图层</label>
          <input id="layer" className="input" value={layer} placeholder="请输入图层" onChange={(e) => setLayer(e.target.value)} />
        </div>
        <button
          type="button"
          className="primary-button"
          style={{ height: "fit-content", whiteSpace: "nowrap" }}
          onClick={submitTask}
          disabled={isSubmitting}
        >
          {isSubmitting ? "提交中..." : "开始插帧"}
        </button>
      </div>
    </>
  );
}
