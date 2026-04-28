"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { statusClassName } from "@/lib/mock-data";

type RuntimeRoleTask = {
  id: string;
  name: string;
  createdAt: string;
  status: "已完成" | "训练中" | "失败";
  engine: string;
  datasetPath: string;
};

function formatTrainingDate(value: string) {
  const v = (value || "").trim();
  if (!v) {
    return "-";
  }

  // Convert ISO-like timestamp to a cleaner table label.
  if (v.includes("T")) {
    const compact = v.replace("T", " ").replace(/\.\d+Z?$/, "").replace(/Z$/, "");
    return compact;
  }

  return v;
}

export default function RoleListPage() {
  const [runtimeTasks, setRuntimeTasks] = useState<RuntimeRoleTask[]>([]);
  const [refreshingTaskId, setRefreshingTaskId] = useState<string | null>(null);

  const mapStatus = (dbStatus: string): RuntimeRoleTask["status"] => {
    if (dbStatus === "succeeded") return "已完成";
    if (dbStatus === "running" || dbStatus === "queued") return "训练中";
    if (dbStatus === "failed") return "失败";
    return "训练中";
  };

  useEffect(() => {
    fetch("/api/role-task/list", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const raw = Array.isArray(data.items) ? data.items : [];
        const items: RuntimeRoleTask[] = raw.map((t: Record<string, unknown>) => ({
          id: t.id as string,
          name: (t.name as string) ?? "",
          createdAt: t.created_at ?? t.createdAt ?? "",
          status: mapStatus((t.status as string) ?? "pending"),
          engine: "",
          datasetPath: (t.input_path as string) ?? "",
        }));
        setRuntimeTasks(items);
      })
      .catch(() => {
        setRuntimeTasks([]);
      });
  }, []);

  const refreshTaskStatus = async (taskId: string) => {
    if (!taskId || refreshingTaskId === taskId) {
      return;
    }

    setRefreshingTaskId(taskId);
    try {
      const resp = await fetch(`/api/role-task/item/${encodeURIComponent(taskId)}`, {
        cache: "no-store",
      });
      const data = (await resp.json()) as { item?: { id: string; status: string }; error?: string };
      if (!resp.ok || !data.item) {
        throw new Error(data.error || "更新状态失败");
      }

      setRuntimeTasks((prev) =>
        prev.map((item) => (item.id === taskId ? { ...item, status: mapStatus(data.item!.status) } : item))
      );
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshingTaskId(null);
    }
  };

  const tasksToRender = runtimeTasks;
  const total = tasksToRender.length;
  const done = tasksToRender.filter((item) => item.status === "已完成").length;
  const running = tasksToRender.filter((item) => item.status === "训练中").length;
  const successRate = total > 0 ? Math.round((done / total) * 1000) / 10 : 0;
  const totalLabel = useMemo(() => total.toLocaleString("zh-CN"), [total]);

  return (
    <DashboardShell
      active="role"
      title="角色训练任务"
      subtitle="登录后默认进入此页。点击新建任务进入训练页，点击历史任务则带入已有参数进入同一个训练页。"
      action={(
        <Link href="/role-train" className="primary-button">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          新建任务
        </Link>
      )}
    >
      <section className="stats-grid">
        <article className="stat-card">
          <small>角色总数</small>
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
          <div>角色名称</div>
          <div>训练日期</div>
          <div>状态</div>
          <div style={{ textAlign: "right" }}>操作</div>
        </div>
        <div className="table-body">
          {tasksToRender.map((task) => (
            <div key={task.id} className="table-row" style={{ gridTemplateColumns: "1.4fr 0.9fr 0.7fr 0.8fr" }}>
              <div className="stack">
                <strong>{task.name}</strong>
                <span className="muted">{task.engine}</span>
              </div>
              <div>{formatTrainingDate(task.createdAt)}</div>
              <div>
                <span className={`badge ${statusClassName(task.status)}`}>{task.status}</span>
              </div>
              <div className="table-actions">
                <Link href={`/role-train?task=${task.id}`} className="text-button">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.5-6 9.5-6s9.5 6 9.5 6s-3.5 6-9.5 6s-9.5-6-9.5-6Z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  预览
                </Link>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    void refreshTaskStatus(task.id);
                  }}
                  disabled={refreshingTaskId === task.id}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M20 4v6h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {refreshingTaskId === task.id ? "更新中..." : "更新状态"}
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="table-footer">
          <span>显示 1-{Math.min(4, total)} 条，共 {totalLabel} 条角色训练任务</span>
          <div className="row-between" style={{ gap: 10 }}>
            <span className="secondary-button">1</span>
            <span className="secondary-button">2</span>
            <span className="secondary-button">3</span>
          </div>
        </div>
      </section>
    </DashboardShell>
  );
}