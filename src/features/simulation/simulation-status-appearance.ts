import type { SimDroneStatus } from "./simulation-types";

export function droneStatusTextClass(status: SimDroneStatus): string {
  switch (status) {
    case "running":
      return "text-primary";
    case "paused":
    case "aborted":
      return "text-warning";
    case "landed":
      return "text-success";
    case "failed":
      return "text-destructive";
    default:
      return "text-muted-foreground";
  }
}
