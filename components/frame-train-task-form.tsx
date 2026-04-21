"use client";

import { useEffect, useMemo, useState } from "react";
import type { FrameTask } from "@/lib/mock-data";

type SubmitResponse = {
  task_id?: string;
  images_count?: number;
  status?: {
    label?: string;
    progress?: number | null;
    message?: string | null;
    phase?: string;
  };
  upstream?: unknown;
  detail?: string;
  error?: string;
};

type StatusResponse = {
  task_id: string;
  source: string;
  updated_at: number;
  stale?: boolean;
  warning?: string;
  status?: {
    label?: string;
    progress?: number | null;
    message?: string | null;
    phase?: string;
    isFinal?: boolean;
  };
  upstream?: unknown;
};

function normalizeProjectPath(pathValue: string) {
  return pathValue.replace(/^\/+/, "").trim();
}

export function FrameTrainTaskForm({ task }: { task: FrameTask | null }) {
  const [taskName, setTaskName] = useState(task?.name ?? "一键生成-活泉_lw");
  const [projectPath, setProjectPath] = useState(normalizeProjectPath(task?.uploadPath ?? "OSS/Projects/活泉_lw"));
  const [frameNumbersText, setFrameNumbersText] = useState("1,4,7,10");
  const [baseLora, setBaseLora] = useState("");
  const [inferenceDemand, setInferenceDemand] = useState("加载");
  const [quantilizerDemand, setQuantilizerDemand] = useState("加载");
  const [priority, setPriority] = useState(1);

  const [images, setImages] = useState<string[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [taskId, setTaskId] = useState("");
  const [statusResp, setStatusResp] = useState<StatusResponse | null>(null);
  const [upstreamResp, setUpstreamResp] = useState<unknown>(null);
  const [notice, setNotice] = useState<string>("");
  const [error, setError] = useState<string>("");

  const frameNumbers = useMemo(
    () => frameNumbersText.split(/[，,\s]+/g).map((item) => Number(item)).filter((num) => Number.isFinite(num)),
    [frameNumbersText]
  );

  const scanImages = async () => {
    setIsScanning(true);
    setError("");
    setNotice("");

    try {
      const resp = await fetch(`/api/frame-task/images?project_path=${encodeURIComponent(normalizeProjectPath(projectPath))}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = (await resp.json()) as { images?: string[]; count?: number; error?: string; detail?: string };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "扫描失败");
      }

      const imageList = Array.isArray(data.images) ? data.images : [];
      setImages(imageList);
      setNotice(`扫描完成：${data.count ?? imageList.length} 张`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setImages([]);
    } finally {
      setIsScanning(false);
    }
  };

  const submitTask = async () => {
    if (!taskName.trim()) {
      setError("请填写任务名称");
      return;
    }

    if (!normalizeProjectPath(projectPath)) {
      setError("请填写项目路径，例如 OSS/Projects/活泉_lw");
      return;
    }

    if (frameNumbers.length === 0) {
      setError("请填写帧号，例如 1,4,7,10");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");

    try {
      const resp = await fetch("/api/frame-task/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task_name: taskName.trim(),
          project_path: normalizeProjectPath(projectPath),
          frame_numbers: frameNumbers,
          base_lora: baseLora.trim() || null,
          inference_demand: inferenceDemand,
          quantilizer_demand: quantilizerDemand,
          priority,
        }),
      });

      const data = (await resp.json()) as SubmitResponse;
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "提交失败");
      }

      setUpstreamResp(data.upstream ?? null);
      if (typeof data.task_id === "string" && data.task_id) {
        setTaskId(data.task_id);
      }

      setNotice(`提交成功，图片数 ${data.images_count ?? 0}`);
      await scanImages();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const refreshStatus = async (currentTaskId: string, force = false) => {
    if (!currentTaskId) return;

    try {
      const resp = await fetch(`/api/frame-task/${encodeURIComponent(currentTaskId)}${force ? "?refresh=1" : ""}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = (await resp.json()) as StatusResponse & { error?: string; detail?: string };
      if (!resp.ok) {
        throw new Error(data.detail || data.error || "查询状态失败");
      }
      setStatusResp(data);
      setUpstreamResp(data.upstream ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    if (!taskId) return;

    void refreshStatus(taskId, true);
    const timer = setInterval(() => {
      void refreshStatus(taskId, false);
    }, 4000);

    return () => clearInterval(timer);
  }, [taskId]);

  return (
    <div className="panel-grid">
      <div className="fields-grid">
        <div className="field">
          <label htmlFor="project-name">任务名称</label>
          <input id="project-name" className="input" value={taskName} onChange={(e) => setTaskName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="frame-model">角色模型（可选）</label>
          <input
            id="frame-model"
            className="input"
            placeholder="例如 mofan，不填则传 null"
            value={baseLora}
            onChange={(e) => setBaseLora(e.target.value)}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="upload-path">项目路径（相对 animate 根目录）</label>
        <div className="row-between" style={{ alignItems: "stretch" }}>
          <input
            id="upload-path"
            className="input"
            style={{ flex: 1 }}
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            placeholder="OSS/Projects/活泉_lw"
          />
          <button type="button" className="secondary-button" onClick={scanImages} disabled={isScanning}>
            {isScanning ? "扫描中..." : "扫描图片"}
          </button>
        </div>
      </div>

      <div className="fields-grid compact" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr auto", alignItems: "flex-end" }}>
        <div className="field">
          <label htmlFor="frame-numbers">帧号</label>
          <input
            id="frame-numbers"
            className="input"
            value={frameNumbersText}
            onChange={(e) => setFrameNumbersText(e.target.value)}
            placeholder="1,4,7,10"
          />
        </div>

        <div className="field">
          <label htmlFor="inference-demand">inference_config</label>
          <select id="inference-demand" className="select" value={inferenceDemand} onChange={(e) => setInferenceDemand(e.target.value)}>
            <option value="加载">加载</option>
            <option value="跳过">跳过</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="quantilizer-demand">quantilizer_config</label>
          <select id="quantilizer-demand" className="select" value={quantilizerDemand} onChange={(e) => setQuantilizerDemand(e.target.value)}>
            <option value="加载">加载</option>
            <option value="跳过">跳过</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="priority">优先级</label>
          <input
            id="priority"
            className="input"
            type="number"
            min={1}
            max={10}
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value) || 1)}
          />
        </div>

        <button type="button" className="primary-button" style={{ height: "fit-content", whiteSpace: "nowrap" }} onClick={submitTask} disabled={isSubmitting}>
          {isSubmitting ? "提交中..." : "开始插帧"}
        </button>
      </div>

      <div className="inline-note" style={{ display: "grid", gap: 8 }}>
        <strong>扫描结果</strong>
        <span className="muted">已发现 {images.length} 张图片</span>
        {images.length > 0 && <span className="muted">示例：{images.slice(0, 3).join(" | ")}</span>}
      </div>

      <div className="inline-note" style={{ display: "grid", gap: 8 }}>
        <div className="row-between">
          <strong>任务状态</strong>
          <button className="secondary-button" type="button" onClick={() => void refreshStatus(taskId, true)} disabled={!taskId}>
            手动刷新
          </button>
        </div>
        <span className="muted">任务 ID：{taskId || "尚未提交"}</span>
        <span className="muted">
          当前状态：{statusResp?.status?.label ?? "-"}
          {typeof statusResp?.status?.progress === "number" ? ` / ${statusResp.status.progress}%` : ""}
        </span>
        {statusResp?.source && <span className="muted">数据来源：{statusResp.source}</span>}
        {statusResp?.warning && <span style={{ color: "var(--warning)" }}>{statusResp.warning}</span>}
      </div>

      {!!notice && <div className="badge success" style={{ width: "fit-content" }}>{notice}</div>}
      {!!error && <div className="badge failed" style={{ width: "fit-content" }}>{error}</div>}

      <div className="inline-note" style={{ display: "grid", gap: 8 }}>
        <strong>上游接口原始返回</strong>
        <pre
          style={{
            margin: 0,
            maxHeight: 240,
            overflow: "auto",
            borderRadius: 12,
            background: "rgba(255,255,255,0.7)",
            border: "1px solid rgba(185, 198, 239, 0.5)",
            padding: 12,
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {JSON.stringify(upstreamResp ?? {}, null, 2)}
        </pre>
      </div>
    </div>
  );
}
