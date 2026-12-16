import { Badge } from "skytrack-ui/badge";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export function WorldStatusBadge({ status }: { status: WorkspaceWorldRecord["status"] }) {
  const severity = status === "Registered" ? "success" : status === "Draft" ? "warning" : "default";
  return <Badge className="rounded-(--radius)" count={status === "Registered" ? "Ready" : status} status={severity} variant="subtle" size="sm" />;
}
