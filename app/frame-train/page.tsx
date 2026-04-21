import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { getFrameTask } from "@/lib/mock-data";
import { FrameDataPreview } from "@/components/frame-image-viewer";
import { FrameTrainForm } from "@/components/frame-train-form";
import { FramePreviewRefreshButton } from "@/components/frame-preview-refresh-button";

type FrameTrainPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function FrameTrainPage({ searchParams }: FrameTrainPageProps) {
  const params = (await searchParams) ?? {};
  const taskId = typeof params.task === "string" ? params.task : undefined;
  const task = getFrameTask(taskId);
  const isHistoryMode = Boolean(taskId);

  return (
    <DashboardShell
      active="frame"
      title={isHistoryMode ? `插帧任务 · ${task?.name}` : "新建插帧任务"}
      subtitle={
        isHistoryMode
          ? "当前为历史插帧任务回填视图，项目名称、角色模型、分镜信息和上传路径均已带入。"
          : "从插帧任务列表点击新建任务进入此页，当前阶段先保持页面清爽并完成基本联动。"
      }
      action={(
        <Link href="/frame-list" className="secondary-button">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回列表
        </Link>
      )}
    >
      <section className="panel panel-grid">
        <div className="row-between">
          <div>
            <p className="eyebrow">Task Config</p>
            <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 24 }}>任务配置</h2>
          </div>
        </div>
        <FrameTrainForm task={task} taskId={taskId} />
      </section>

      <section className="panel">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <p className="eyebrow">Frame Preview</p>
            <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 22 }}>每帧数据预览</h2>
          </div>
          <FramePreviewRefreshButton />
        </div>

        <FrameDataPreview />
      </section>
    </DashboardShell>
  );
}
