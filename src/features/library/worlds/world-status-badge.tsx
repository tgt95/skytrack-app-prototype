import { Badge } from "skytrack-ui/badge";
import type { WorldReconstructionJob } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export type WorldStatusPresentation = {
  label: string;
  severity: "info" | "error" | "success" | "warning" | "processing";
  tip: string;
};

export function resolveWorldStatus(
  status: WorkspaceWorldRecord["status"],
  reconstructionJobStatus?: WorldReconstructionJob["status"],
): WorldStatusPresentation | null {
  if (reconstructionJobStatus === "running") {
    return { label: "Reconstructing", severity: "info", tip: "Reconstructing 3D world from media" };
  }
  if (reconstructionJobStatus === "failed") {
    return { label: "Failed", severity: "error", tip: "World reconstruction failed" };
  }
  if (status === "Registered" || status === "Sample" || reconstructionJobStatus === "ready") {
    return { label: "Ready", severity: "success", tip: "Ready to use" };
  }
  if (status === "Draft") return null;
  return { label: status, severity: "warning", tip: "Archived World" };
}

export function WorldStatusBadge({
  status,
  reconstructionJobStatus,
}: {
  status: WorkspaceWorldRecord["status"];
  reconstructionJobStatus?: WorldReconstructionJob["status"];
}) {
  const resolved = resolveWorldStatus(status, reconstructionJobStatus);
  if (!resolved) return null;

  return (
    <SkyTooltip>
      <Badge
        className="rounded-(--radius)"
        count={resolved.label}
        status={resolved.severity}
        variant="subtle"
        title={resolved.tip}
      />
    </SkyTooltip>
  );
}
