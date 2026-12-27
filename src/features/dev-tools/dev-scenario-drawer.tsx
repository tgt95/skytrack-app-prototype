import { useMemo, useState } from "react";
import { DownloadSimpleIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle,
} from "skytrack-ui/alert-dialog";
import { Button } from "skytrack-ui/button";
import { DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "skytrack-ui/drawer";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Search } from "skytrack-ui/search";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import type { StudioMission } from "@/domain/mission-model";
import {
  useDevRouteScenarioControls,
  useDevScenarioControls,
  useSimulationDebugControls,
} from "@/shared/dev-scenario-state";
import { GLOBAL_DEV_SCENARIOS, getRouteDevScenarios } from "./scenario-registry";
import type { DevScenarioDefinition } from "./types";
import { AreaVisualVersionControl } from "./area-visual-version-control";
import { WindPreviewVersionControl } from "./wind-preview-version-control";

function downloadMissionJson(mission: StudioMission) {
  const blob = new Blob([JSON.stringify(mission, null, 2)], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeName = Array.from(mission.name, (character) => ('<>:"/\\|?*'.includes(character) ? "-" : character))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

  link.href = objectUrl;
  link.download = `mission-${safeName || mission.id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function scenarioMatchesSearch(scenario: DevScenarioDefinition, query: string) {
  const searchableText = [scenario.name, scenario.description, ...(scenario.keywords ?? [])].join(" ").toLowerCase();

  return searchableText.includes(query);
}

function ScenarioRows({
  scenarios,
  enabledScenarioIds,
  setScenarioEnabled,
  emptyMessage,
  ariaLabel,
}: {
  scenarios: readonly DevScenarioDefinition[];
  enabledScenarioIds: ReadonlySet<string>;
  setScenarioEnabled: (scenarioId: string, enabled: boolean) => void;
  emptyMessage: string | null;
  ariaLabel: string;
}) {
  if (scenarios.length === 0) {
    if (!emptyMessage) return null;

    return (
      <p className="text-muted-foreground py-4" role="status">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div
      className="flex flex-col overflow-hidden rounded-(--radius) bg-card-nested text-foreground"
      role="list"
      aria-label={ariaLabel}
    >
      {scenarios.map((scenario) => {
        const checked = enabledScenarioIds.has(scenario.id);

        return (
          <div
            className="not-last:border-b border-solid border-border"
            key={scenario.id}
            role="listitem"
            data-testid={`dev-scenario-${scenario.id}`}
          >
            <FieldRoot
              name={`dev-scenario-${scenario.id}`}
              orientation="horizontal"
              className="min-h-14 grid-cols-[minmax(0,1fr)_auto] px-3.5 py-3"
            >
              <FieldLabel htmlFor={`dev-scenario-toggle-${scenario.id}`} className="min-w-0 cursor-pointer">
                <span className="block">{scenario.name}</span>
                <span className="mt-1 block font-normal text-muted-foreground">{scenario.description}</span>
              </FieldLabel>
              <Switch
                id={`dev-scenario-toggle-${scenario.id}`}
                checked={checked}
                onCheckedChange={(nextChecked) => setScenarioEnabled(scenario.id, nextChecked)}
                aria-label={scenario.name}
                className="justify-self-end"
                data-testid={`dev-scenario-toggle-${scenario.id}`}
              >
                <SwitchThumb />
              </Switch>
            </FieldRoot>
          </div>
        );
      })}
    </div>
  );
}

export default function DevScenarioDrawer({ mission }: { mission: StudioMission }) {
  const [query, setQuery] = useState("");
  const [clearStorageOpen, setClearStorageOpen] = useState(false);
  const [clearStorageError, setClearStorageError] = useState<string | null>(null);
  const globalControls = useDevScenarioControls();
  const routeControls = useDevRouteScenarioControls();
  const simulationDebugControls = useSimulationDebugControls();
  const normalizedQuery = query.trim().toLowerCase();

  const routeDefinitions = useMemo(() => getRouteDevScenarios(routeControls.routeId), [routeControls.routeId]);
  const currentRouteGlobalScenarios = useMemo(
    () =>
      GLOBAL_DEV_SCENARIOS.filter((scenario) => {
        if (scenario.currentRouteScope === "library") return routeControls.routeId?.startsWith("library.");
        if (scenario.currentRouteScope === "worlds") {
          return routeControls.routeId === "library.worlds" || routeControls.routeId?.startsWith("library.worlds.");
        }
        return false;
      }),
    [routeControls.routeId],
  );
  const globalScenarios = useMemo(
    () =>
      GLOBAL_DEV_SCENARIOS.filter(
        (scenario) => !scenario.currentRouteScope && scenarioMatchesSearch(scenario, normalizedQuery),
      ),
    [normalizedQuery],
  );
  const routeScenarios = useMemo(
    () =>
      [
        ...currentRouteGlobalScenarios,
        ...routeDefinitions.filter(
          (scenario) =>
            !scenario.requiresGlobalScenarioId ||
            globalControls.enabledScenarioIds.has(scenario.requiresGlobalScenarioId),
        ),
      ].filter((scenario) => scenarioMatchesSearch(scenario, normalizedQuery)),
    [currentRouteGlobalScenarios, globalControls.enabledScenarioIds, normalizedQuery, routeDefinitions],
  );
  const visibleScenarioCount = globalScenarios.length + routeScenarios.length;

  const clearLocalStorage = () => {
    setClearStorageError(null);
    try {
      window.localStorage.clear();
    } catch {
      setClearStorageError("Could not clear localStorage in this browser. Check browser storage access and try again.");
      return;
    }

    window.location.reload();
  };

  return (
    <DrawerContent>
      <header className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <DrawerTitle className="heading">Dev Tool</DrawerTitle>
          <DrawerDescription>Search and toggle test scenarios.</DrawerDescription>
        </div>
        <div className="flex min-w-0 flex-row gap-2">
          <Button
            variant="destructive"
            onClick={() => {
              setClearStorageError(null);
              setClearStorageOpen(true);
            }}
          >
            <TrashIcon aria-hidden="true" />
            Clear localStorage
          </Button>
          <DrawerClose size="icon" variant="ghost" className="flex-none" aria-label="Close Dev Tool">
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>
      </header>

      <label className="block flex-none">
        <span className="sr-only">Search scenarios</span>
        <Search value={query} onValueChange={setQuery} placeholder="Search scenarios" aria-label="Search scenarios" />
      </label>

      <div className="text-muted-foreground flex-none text-sm" aria-live="polite">
        {visibleScenarioCount} {visibleScenarioCount === 1 ? "scenario" : "scenarios"}
        {` · ${globalScenarios.length} global · ${routeScenarios.length} for this route`}
      </div>

      <div className="flex flex-col gap-8">
        <section aria-labelledby="dev-tool-global-scenarios">
          <div id="dev-tool-global-scenarios" className="h4 mb-2">
            Global
          </div>
          <ScenarioRows
            scenarios={globalScenarios}
            enabledScenarioIds={globalControls.enabledScenarioIds}
            setScenarioEnabled={globalControls.setScenarioEnabled}
            emptyMessage={
              GLOBAL_DEV_SCENARIOS.length === 0 ? "No global scenarios registered." : "No matching global scenarios."
            }
            ariaLabel="Global scenarios"
          />
        </section>

        <section aria-labelledby="dev-tool-route-scenarios">
          <div id="dev-tool-route-scenarios" className="h4 mb-2">
            Current route · {routeControls.routeId ?? "Unknown route"}
          </div>
          {routeControls.routeId === "mission.design" ? (
            <div className="border-b border-solid border-border pb-4">
              <section aria-labelledby="dev-tool-mission-data">
                <div id="dev-tool-mission-data" className="h5 mb-1">
                  Mission data
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <span className="text-foreground text-base font-medium">Export current mission as JSON</span>
                  <Button
                    variant="outline"
                    onClick={() => downloadMissionJson(mission)}
                    data-testid="dev-export-mission-json"
                  >
                    <DownloadSimpleIcon aria-hidden="true" />
                    Export JSON
                  </Button>
                </div>
              </section>
              <section aria-labelledby="dev-tool-simulation-controls">
                <div id="dev-tool-simulation-controls" className="h5 mb-1">
                  Simulation
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <span className="text-foreground text-base font-medium">Show simulation debug controls</span>
                  <Switch
                    checked={simulationDebugControls.showSimulationDebugControls}
                    onCheckedChange={simulationDebugControls.setShowSimulationDebugControls}
                    aria-label="Show simulation debug controls"
                    data-testid="dev-simulation-controls-toggle"
                  >
                    <SwitchThumb />
                  </Switch>
                </div>
                <AreaVisualVersionControl query={normalizedQuery} />
                <WindPreviewVersionControl query={normalizedQuery} />
              </section>
            </div>
          ) : null}
          <ScenarioRows
            scenarios={routeScenarios}
            enabledScenarioIds={new Set([...routeControls.enabledScenarioIds, ...globalControls.enabledScenarioIds])}
            setScenarioEnabled={(scenarioId, enabled) => {
              const scenario = routeScenarios.find((candidate) => candidate.id === scenarioId);
              if (scenario?.scope.kind === "global") {
                globalControls.setScenarioEnabled(scenarioId, enabled);
                return;
              }
              routeControls.setScenarioEnabled(scenarioId, enabled);
            }}
            emptyMessage={
              routeDefinitions.length === 0 && currentRouteGlobalScenarios.length === 0
                ? null
                : "No matching scenarios for this route."
            }
            ariaLabel={`Scenarios for ${routeControls.routeId ?? "unknown route"}`}
          />
        </section>
      </div>

      {/* <section className="flex flex-none flex-col gap-2 border-t border-solid border-border pt-4">
        <p className="text-muted-foreground m-0">
          Reset app data saved in this browser.
        </p>
        <Button
          variant="destructive"
          className="w-full"
          onClick={() => {
            setClearStorageError(null);
            setClearStorageOpen(true);
          }}
        >
          <TrashIcon aria-hidden="true" />
          Clear localStorage
        </Button>
      </section> */}

      <AlertDialog
        open={clearStorageOpen}
        onOpenChange={(open) => {
          setClearStorageOpen(open);
          if (open) setClearStorageError(null);
        }}
      >
        <AlertDialogPortal container={document.body} className="relative z-[2147483647]">
          <AlertDialogBackdrop className="z-40" />
          <AlertDialogPopup variant="destructive">
            <AlertDialogHeader>
              <AlertDialogTitle>Clear this browser&apos;s app data?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes all localStorage data for this app, including saved projects, missions, drone profiles,
                preferences, and sign-in state. This cannot be undone. IndexedDB data is not affected.
              </AlertDialogDescription>
              {clearStorageError ? (
                <p className="text-destructive m-0" role="alert">
                  {clearStorageError}
                </p>
              ) : null}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" size="default" />}>Cancel</AlertDialogClose>
              <Button variant="destructive" size="default" onClick={clearLocalStorage}>
                Clear localStorage
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </DrawerContent>
  );
}
