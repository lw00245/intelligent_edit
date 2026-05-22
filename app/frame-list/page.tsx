"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { statusClassName } from "@/lib/mock-data";

type RuntimeFrameTask = {
  id: string;
  name: string;
  createdAt: string;
  status: "已完成" | "训练中" | "失败";
  model: string;
  uploadPath: string;
  submittedTaskName: string;
  submittedBaseLora: string | null;
  submittedProjectPath: string;
};

function displayTaskName(name: string) {
  return name.replace(/^一键生成-/, "");
}

function mapStatus(dbStatus: string): RuntimeFrameTask["status"] {
  if (dbStatus === "succeeded") return "已完成";
  if (dbStatus === "running" || dbStatus === "queued" || dbStatus === "pending") return "训练中";
  if (dbStatus === "failed") return "失败";
  return "训练中";
}

function formatCreatedAt(value: string) {
  const v = (value || "").trim();
  if (!v) return "-";
  const parsed = new Date(v);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(parsed);
  }
  return v;
}

export default function FrameListPage() {
  const [runtimeTasks, setRuntimeTasks] = useState<RuntimeFrameTask[]>([]);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    fetch("/api/frame-task/list", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const raw = Array.isArray(data.items) ? data.items : [];
        const items: RuntimeFrameTask[] = raw.map((t: Record<string, unknown>) => {
          const params = (t.params_json as { params?: { base_lora?: string | null } } | null)?.params;
          const model = typeof params?.base_lora === "string" ? params.base_lora : "";
          return {
            id: String(t.id ?? ""),
            name: String(t.name ?? ""),
            createdAt: String(t.created_at ?? t.createdAt ?? ""),
            status: mapStatus(String(t.status ?? "pending")),
            model,
            uploadPath: String(t.input_path ?? ""),
            submittedTaskName: String(t.name ?? ""),
            submittedBaseLora: model || null,
            submittedProjectPath: String(t.input_path ?? ""),
          };
        });
        setRuntimeTasks(items);
      })
      .catch(() => {
        setRuntimeTasks([]);
      });
  }, []);

  const tasksToRender = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) {
      return runtimeTasks;
    }

    return runtimeTasks.filter((task) => {
      const displayName = displayTaskName(task.name);
      const haystack = [task.name, displayName, task.status, formatCreatedAt(task.createdAt)].join(" ").toLowerCase();
      return haystack.includes(keyword);
    });
  }, [runtimeTasks, searchText]);
  const total = tasksToRender.length;
  const done = tasksToRender.filter((item) => item.status === "已完成").length;
  const running = tasksToRender.filter((item) => item.status === "训练中").length;
  const successRate = total > 0 ? Math.round((done / total) * 1000) / 10 : 0;

  const totalLabel = useMemo(() => total.toLocaleString("zh-CN"), [total]);

  return (
    <DashboardShell
      active="frame"
      showSearch
      searchValue={searchText}
      onSearchChange={setSearchText}
      title="插帧任务列表"
      subtitle="左侧切换到此页后，可以点击新建任务进入插帧配置页，也可以从历史记录回填已有参数。"
      action={(
        <Link href="/frame-workspace" className="primary-button">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          新建任务
        </Link>
      )}
    >
      <section className="stats-grid">
        <article className="stat-card">
          <small>任务总数</small>
          <strong>{total}</strong>
        </article>
        <article className="stat-card">
          <small>已完成</small>
          <strong>{done}</strong>
        </article>
        <article className="stat-card">
          <small>训练中</small>
          <strong>{running}</strong>
        </article>
        <article className="stat-card">
          <small>成功率</small>
          <strong>{successRate}%</strong>
        </article>
      </section>

      <section className="table-panel">
        <div className="table-header" style={{ gridTemplateColumns: "1.4fr 0.9fr 0.7fr 0.8fr" }}>
          <div>任务名称</div>
          <div>创建日期</div>
          <div>状态</div>
          <div style={{ textAlign: "right" }}>操作</div>
        </div>
        <div className="table-body">
          {tasksToRender.map((task) => (
            <div key={task.id} className="table-row" style={{ gridTemplateColumns: "1.4fr 0.9fr 0.7fr 0.8fr" }}>
              <div className="stack">
                <strong>{displayTaskName(task.name)}</strong>
              </div>
              <div>{formatCreatedAt(task.createdAt)}</div>
              <div>
                <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
              </div>
              <div className="table-actions">
                <Link href={`/frame-train?task=${task.id}`} className="text-button">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.5-6 9.5-6s9.5 6 9.5 6s-3.5 6-9.5 6s-9.5-6-9.5-6Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  预览
                </Link>
              </div>
            </div>
          ))}
        </div>
        <div className="table-footer">
          <span>共 {totalLabel} 条插帧任务</span>
        </div>
      </section>
    </DashboardShell>
  );
}