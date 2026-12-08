import { Badge } from "skytrack-ui/badge";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";

export function WorldStatusBadge({
  status,
}: {
  status: WorkspaceWorldRecord["status"];
}) {
  const severity =
    status === "Registered"
      ? "success"
      : status === "Draft"
        ? "warning"
        : status === "Archived"
          ? "secondary"
          : "outline";
  return (
    <Badge
      count={status === "Registered" ? "Ready" : status}
      status={severity}
      size="sm"
    />
  );
}
