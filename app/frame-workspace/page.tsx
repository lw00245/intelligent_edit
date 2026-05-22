import { DashboardShell } from "@/components/dashboard-shell";
import { FrameWorkspaceBrowser } from "@/components/frame-workspace-browser";

export default function FrameWorkspacePage() {
  return (
    <DashboardShell active="frame" fillHeight contentOnly>
      <FrameWorkspaceBrowser />
    </DashboardShell>
  );
}
