import { Badge } from "skytrack-ui/badge";
import type { WorldReconstructionJob } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function WorldStatusBadge({
  status,
  reconstructionJobStatus,
}: {
  status: WorkspaceWorldRecord["status"];
  reconstructionJobStatus?: WorldReconstructionJob["status"];
}) {
  const resolved =
    reconstructionJobStatus === "running"
      ? { label: "Reconstructing", severity: "processing" as const, tip: "Reconstructing 3D world from media" }
      : reconstructionJobStatus === "failed"
        ? { label: "Failed", severity: "error" as const, tip: "World reconstruction failed" }
        : status === "Registered" || status === "Sample" || reconstructionJobStatus === "ready"
          ? { label: "Ready", severity: "success" as const, tip: "Ready to use" }
          : { label: status, severity: "warning" as const, tip: "Draft world" };

  return (
    <SkyTooltip>
      <Badge
        className="rounded-(--radius)"
        count={resolved.label}
        status={resolved.severity}
        variant="subtle"
        size="sm"
        title={resolved.tip}
      />
    </SkyTooltip>
  );
}
