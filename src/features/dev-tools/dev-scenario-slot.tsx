import {
  useDevRouteScenarioControls,
  useDevScenarioControls,
} from "@/shared/dev-scenario-state";
import { DEV_SCENARIOS } from "./scenario-registry";
import type { DevScenarioSlotId } from "./types";

export default function DevScenarioSlot({
  name,
  onAnnounce,
}: {
  name: DevScenarioSlotId;
  onAnnounce: (message: string) => void;
}) {
  const globalControls = useDevScenarioControls();
  const routeControls = useDevRouteScenarioControls();

  return DEV_SCENARIOS.map((scenario) => {
    const isEnabled =
      scenario.scope.kind === "global"
        ? globalControls.enabledScenarioIds.has(scenario.id)
        : scenario.scope.routeId === routeControls.routeId &&
          routeControls.enabledScenarioIds.has(scenario.id);
    if (scenario.slot !== name || !isEnabled || !scenario.action) {
      return null;
    }

    const ScenarioAction = scenario.action;
    return <ScenarioAction key={scenario.id} onAnnounce={onAnnounce} />;
  });
}
