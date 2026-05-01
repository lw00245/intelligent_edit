"use client";

import { useEffect, useState } from "react";
import type { RoleTask } from "@/lib/mock-data";

type RuntimeRoleTaskItem = {
  id: string;
  submittedTaskName: string;
  submittedDatasetPath: string;
};

export function RoleTrainForm({ task, taskId }: { task: RoleTask | null; taskId?: string }) {
  const [roleName, setRoleName] = useState(task?.name ?? "mofan");
  const [datasetPath, setDatasetPath] = useState(task?.datasetPath ?? "/OSS/Datasets/");
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!taskId) {
      return;
    }

    fetch(`/api/role-task/item/${encodeURIComponent(taskId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { item?: RuntimeRoleTaskItem } | null) => {
        const item = data?.item;
        if (!item) {
          return;
        }

        setRoleName(item.submittedTaskName || roleName);
        setDatasetPath(item.submittedDatasetPath || datasetPath);
      })
      .catch(() => {});
  }, [taskId]);

  const uploadFolder = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }

    setIsUploading(true);
    try {
      const taskName = roleName.trim();
      if (!taskName) {
        throw new Error("请先填写角色名称（任务名）");
      }

      const form = new FormData();
      let hasFolderStructure = false;
      form.append("task_name", taskName);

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

      const resp = await fetch("/api/role-task/upload", {
        method: "POST",
        body: form,
      });

      const data = (await resp.json()) as {
        dataset_path?: string;
        dataset_abs_path?: string;
        error?: string;
        detail?: string;
        saved_files?: number;
      };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "上传失败");
      }

      if (typeof data.dataset_path === "string" && data.dataset_path) {
        setDatasetPath(data.dataset_path);
        window.dispatchEvent(new CustomEvent("role-dataset-uploaded", { detail: data.dataset_path }));
      }

      window.alert(`上传成功，文件数: ${data.saved_files ?? files.length}`);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
    }
  };

  const submitTask = async () => {
    const taskName = roleName.trim();
    const path = datasetPath.trim();

    if (!taskName || !path) {
      window.alert("请填写项目名称和数据路径");
      return;
    }

    setIsSubmitting(true);
    try {
      const resp = await fetch("/api/role-task/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task_name: taskName,
          dataset_path: path,
          max_train_steps: 1,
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
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="field">
        <label htmlFor="role-name">角色名称</label>
        <input id="role-name" className="input" value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="请输入角色名称" />
      </div>

      <div className="field">
        <label htmlFor="role-path">上传角色数据路径</label>
        <input
          id="role-file-upload"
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
          <input
            id="role-path"
            className="input"
            style={{ flex: 1 }}
            value={datasetPath}
            onChange={(e) => setDatasetPath(e.target.value)}
          />
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <label htmlFor="role-file-upload" className="secondary-button">{isUploading ? "上传中..." : "上传数据"}</label>
            <button type="button" className="primary-button" onClick={submitTask} disabled={isSubmitting}>{isSubmitting ? "提交中..." : "开始角色训练"}</button>
          </div>
        </div>
      </div>

    </>
  );
}
