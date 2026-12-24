import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DEV_SCENARIO_IDS } from "@/config/dev-scenarios";

export { DEV_SCENARIO_IDS, DEV_SCENARIO_TOOL_ENABLED } from "@/config/dev-scenarios";

export type WindPreviewVersion = "current" | "legacy";
export type AreaVisualVersion = "current" | "legacy";

type DevScenarioState = {
  windPreviewVersion: WindPreviewVersion;
  setWindPreviewVersion: (version: WindPreviewVersion) => void;
  areaVisualVersion: AreaVisualVersion;
  setAreaVisualVersion: (version: AreaVisualVersion) => void;
  enabled: boolean;
  enabledScenarioIds: ReadonlySet<string>;
  setScenarioEnabled: (scenarioId: string, enabled: boolean) => void;
  enabledRouteScenarioIds: Readonly<Record<string, ReadonlySet<string>>>;
  setRouteScenarioEnabled: (routeId: string, scenarioId: string, enabled: boolean) => void;
  activeRouteId: string | null;
  setActiveRouteId: (routeId: string | null) => void;
  showSimulationDebugControls: boolean;
  setShowSimulationDebugControls: (show: boolean) => void;
};

type DevScenarioGlobalControls = Pick<DevScenarioState, "enabled" | "enabledScenarioIds" | "setScenarioEnabled">;

const DevScenarioContext = createContext<DevScenarioState | null>(null);
const EMPTY_SCENARIO_IDS: ReadonlySet<string> = new Set();
const EMPTY_ROUTE_SCENARIO_IDS: Readonly<Record<string, ReadonlySet<string>>> = {};

export function DevScenarioProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [windPreviewVersion, setWindPreviewVersion] = useState<WindPreviewVersion>("current");
  const [areaVisualVersion, setAreaVisualVersion] = useState<AreaVisualVersion>("current");
  const [enabledScenarioIds, setEnabledScenarioIds] = useState<ReadonlySet<string>>(EMPTY_SCENARIO_IDS);
  const [enabledRouteScenarioIds, setEnabledRouteScenarioIds] =
    useState<Readonly<Record<string, ReadonlySet<string>>>>(EMPTY_ROUTE_SCENARIO_IDS);
  const [activeRouteId, setActiveRouteIdState] = useState<string | null>(null);
  const [showSimulationDebugControls, setShowSimulationDebugControls] = useState(false);

  const setScenarioEnabled = useCallback(
    (scenarioId: string, isEnabled: boolean) => {
      if (!enabled) return;

      setEnabledScenarioIds((currentIds) => {
        if (currentIds.has(scenarioId) === isEnabled) return currentIds;

        const nextIds = new Set(currentIds);
        if (isEnabled) {
          if (scenarioId === DEV_SCENARIO_IDS.restartToUpdate) {
            nextIds.delete(DEV_SCENARIO_IDS.restartToUpdateMajor);
          } else if (scenarioId === DEV_SCENARIO_IDS.restartToUpdateMajor) {
            nextIds.delete(DEV_SCENARIO_IDS.restartToUpdate);
          }
          nextIds.add(scenarioId);
        } else {
          nextIds.delete(scenarioId);
        }
        return nextIds;
      });
    },
    [enabled],
  );

  const setRouteScenarioEnabled = useCallback(
    (routeId: string, scenarioId: string, isEnabled: boolean) => {
      if (!enabled || !routeId) return;

      setEnabledRouteScenarioIds((currentByRoute) => {
        const currentIds = currentByRoute[routeId] ?? EMPTY_SCENARIO_IDS;
        if (currentIds.has(scenarioId) === isEnabled) return currentByRoute;

        const nextIds = new Set(currentIds);
        if (isEnabled) nextIds.add(scenarioId);
        else nextIds.delete(scenarioId);

        const nextByRoute = { ...currentByRoute };
        if (nextIds.size === 0) delete nextByRoute[routeId];
        else nextByRoute[routeId] = nextIds;
        return nextByRoute;
      });
    },
    [enabled],
  );

  const setActiveRouteId = useCallback(
    (routeId: string | null) => {
      if (!enabled) return;
      setActiveRouteIdState((currentRouteId) => (currentRouteId === routeId ? currentRouteId : routeId));
    },
    [enabled],
  );

  const value = useMemo(
    () => ({
      windPreviewVersion,
      setWindPreviewVersion,
      areaVisualVersion,
      setAreaVisualVersion,
      enabled,
      enabledScenarioIds,
      setScenarioEnabled,
      enabledRouteScenarioIds,
      setRouteScenarioEnabled,
      activeRouteId,
      setActiveRouteId,
      showSimulationDebugControls,
      setShowSimulationDebugControls,
    }),
    [
      windPreviewVersion,
      areaVisualVersion,
      enabled,
      enabledScenarioIds,
      setScenarioEnabled,
      enabledRouteScenarioIds,
      setRouteScenarioEnabled,
      activeRouteId,
      showSimulationDebugControls,
      setActiveRouteId,
    ],
  );

  return <DevScenarioContext.Provider value={value}>{children}</DevScenarioContext.Provider>;
}

export function useDevRouteScenarioControls() {
  const state = useContext(DevScenarioContext);
  const routeId = state?.activeRouteId ?? null;
  const enabledScenarioIds = routeId
    ? (state?.enabledRouteScenarioIds[routeId] ?? EMPTY_SCENARIO_IDS)
    : EMPTY_SCENARIO_IDS;

  const setScenarioEnabled = useCallback(
    (scenarioId: string, enabled: boolean) => {
      if (!routeId) return;
      state?.setRouteScenarioEnabled(routeId, scenarioId, enabled);
    },
    [routeId, state],
  );

  return {
    enabled: Boolean(state?.enabled && routeId),
    routeId,
    enabledScenarioIds,
    setScenarioEnabled,
  };
}

export function useDevScenarioRouteScope(routeId: string | null) {
  const state = useContext(DevScenarioContext);
  const setActiveRouteId = state?.setActiveRouteId;

  useLayoutEffect(() => {
    setActiveRouteId?.(routeId);
  }, [routeId, setActiveRouteId]);
}

export function useDevRouteScenarioEnabled(scenarioId: string): boolean {
  const { enabled, enabledScenarioIds } = useDevRouteScenarioControls();
  return Boolean(enabled && enabledScenarioIds.has(scenarioId));
}

export function useDevScenarioEnabled(scenarioId: string): boolean {
  const state = useContext(DevScenarioContext);
  return Boolean(state?.enabled && state.enabledScenarioIds.has(scenarioId));
}

export function useDevScenarioControls(): DevScenarioGlobalControls {
  const state = useContext(DevScenarioContext);
  if (state) {
    return {
      enabled: state.enabled,
      enabledScenarioIds: state.enabledScenarioIds,
      setScenarioEnabled: state.setScenarioEnabled,
    };
  }

  return {
    enabled: false,
    enabledScenarioIds: EMPTY_SCENARIO_IDS,
    setScenarioEnabled: () => undefined,
  };
}

export function useWindPreviewVersion() {
  const state = useContext(DevScenarioContext);
  const enabled = state?.enabled;
  const setWindPreviewVersion = state?.setWindPreviewVersion;
  const setVersion = useCallback(
    (version: WindPreviewVersion) => {
      if (enabled) setWindPreviewVersion?.(version);
    },
    [enabled, setWindPreviewVersion],
  );
  return { version: enabled ? state.windPreviewVersion : "current", setVersion };
}

export function useAreaVisualVersion() {
  const state = useContext(DevScenarioContext);
  const enabled = state?.enabled;
  const setAreaVisualVersion = state?.setAreaVisualVersion;
  const setVersion = useCallback(
    (version: AreaVisualVersion) => {
      if (enabled) setAreaVisualVersion?.(version);
    },
    [enabled, setAreaVisualVersion],
  );
  return { version: enabled ? state.areaVisualVersion : "current", setVersion };
}

export function useSimulationDebugControls() {
  const state = useContext(DevScenarioContext);
  return {
    enabled: Boolean(state?.enabled && state.showSimulationDebugControls),
    showSimulationDebugControls: Boolean(state?.showSimulationDebugControls),
    setShowSimulationDebugControls: state?.setShowSimulationDebugControls ?? (() => undefined),
  };
}
