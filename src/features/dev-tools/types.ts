import type { ComponentType } from "react";

export interface DevScenarioActionProps {
  onAnnounce: (message: string) => void;
}

export type DevScenarioSlotId = string;

export type DevScenarioScope =
  { kind: "global" } | { kind: "route"; routeId: string };

export interface DevScenarioDefinition {
  id: string;
  name: string;
  description: string;
  scope: DevScenarioScope;
  requiresGlobalScenarioId?: string;
  showInCurrentRoute?: boolean;
  keywords?: readonly string[];
  slot?: DevScenarioSlotId;
  action?: ComponentType<DevScenarioActionProps>;
}
