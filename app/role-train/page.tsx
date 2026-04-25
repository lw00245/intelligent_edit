import Link from "next/link";
import { getTaskById } from "@/lib/server/task-repo";
import { DashboardShell } from "@/components/dashboard-shell";
import { getRoleTask } from "@/lib/mock-data";
import { TrainDataPreview } from "@/components/train-image-viewer";
import { RoleTrainForm } from "@/components/role-train-form";
import { RolePreviewRefreshButton } from "@/components/role-preview-refresh-button";

type RoleTrainPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RoleTrainPage({ searchParams }: RoleTrainPageProps) {
  const params = (await searchParams) ?? {};
  const taskId = typeof params.task === "string" ? params.task : undefined;
  const task = getRoleTask(taskId);
  const isHistoryMode = Boolean(taskId);

  let historyDatasetPath: string | undefined;
  if (isHistoryMode && taskId) {
    const dbTask = await getTaskById(taskId);
    historyDatasetPath = dbTask?.input_path ?? undefined;
  }

  return (
    <DashboardShell
      active="role"
      title={isHistoryMode ? `角色训练 · ${task?.name ?? taskId}` : "新建角色训练任务"}
      subtitle={
        isHistoryMode
          ? "当前为历史任务回填视图，已将任务名称和数据路径带入表单。"
          : "从列表页点击新建任务进入此页，用于录入角色名称和训练数据路径。"
      }
      action={(
        <Link href="/role-list" className="secondary-button">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回列表
        </Link>
      )}
    >
      <section className="panel panel-grid">
        <div>
          <p className="eyebrow">Training Setup</p>
          <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 24 }}>角色训练配置</h2>
        </div>

        <RoleTrainForm task={task} taskId={taskId} />
      </section>

      <section className="panel">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <p className="eyebrow">Preview</p>
            <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 22 }}>角色训练数据预览</h2>
          </div>
          <RolePreviewRefreshButton />
        </div>

        <TrainDataPreview datasetPath={historyDatasetPath} />
      </section>
    </DashboardShell>
  );
}
