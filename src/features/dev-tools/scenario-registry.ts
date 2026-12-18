import restartToUpdateScenario from "@/features/dev-tools/scenarios/restart-to-update/definition";
import restartToUpdateMajorScenario from "@/features/dev-tools/scenarios/restart-to-update-major/definition";
import cloudSimAccessScenario from "@/features/dev-tools/scenarios/cloud-sim-access/definition";
import partnershipBrandingScenario from "@/features/dev-tools/scenarios/partnership-branding/definition";
import libraryEmptyStateScenario from "@/features/dev-tools/scenarios/library-empty-state/definition";
import libraryDefaultThumbnailScenario from "@/features/dev-tools/scenarios/library-default-thumbnail/definition";
import dronesNoSearchResultsScenario from "@/features/dev-tools/scenarios/drones-no-search-results/definition";
import recentNoFilterResultsScenario from "@/features/dev-tools/scenarios/recent-no-filter-results/definition";
import templatesNoSearchResultsScenario from "@/features/dev-tools/scenarios/templates-no-search-results/definition";
import worldsNoSearchResultsScenario from "@/features/dev-tools/scenarios/worlds-no-search-results/definition";
import aiModelsNoCategoryResultsScenario from "@/features/dev-tools/scenarios/ai-models-no-category-results/definition";
import worldReconstructNoEntitlement from "@/features/dev-tools/scenarios/world-reconstruct-no-entitlement/definition";
import worldReconstructSignedOut from "@/features/dev-tools/scenarios/world-reconstruct-signed-out/definition";
import worldReconstructVideoTooLong from "@/features/dev-tools/scenarios/world-reconstruct-video-too-long/definition";
import worldReconstructFailed from "@/features/dev-tools/scenarios/world-reconstruct-failed/definition";
import worldReconstructEndless from "@/features/dev-tools/scenarios/world-reconstruct-endless/definition";
import worldSyncWafBlocked from "@/features/dev-tools/scenarios/world-sync-waf-blocked/definition";
import worldSyncStorageFull from "@/features/dev-tools/scenarios/world-sync-storage-full/definition";
import worldSyncCommunityPlan from "@/features/dev-tools/scenarios/world-sync-community-plan/definition";
import worldSyncFailed from "@/features/dev-tools/scenarios/world-sync-failed/definition";
import worldEditBadSpawn from "@/features/dev-tools/scenarios/world-edit-bad-spawn/definition";
import type { DevScenarioDefinition } from "./types";

function registerScenarios(scenarios: readonly DevScenarioDefinition[]): readonly DevScenarioDefinition[] {
  const ids = new Set<string>();

  for (const scenario of scenarios) {
    if (ids.has(scenario.id)) {
      throw new Error(`Duplicate Dev Tool scenario ID: ${scenario.id}`);
    }
    if (scenario.scope.kind === "route" && !scenario.scope.routeId.trim()) {
      throw new Error(`Route Dev Tool scenario "${scenario.id}" must name a route ID.`);
    }
    ids.add(scenario.id);
  }

  return Object.freeze([...scenarios]);
}

export const GLOBAL_DEV_SCENARIOS = registerScenarios([
  restartToUpdateScenario,
  restartToUpdateMajorScenario,
  cloudSimAccessScenario,
  partnershipBrandingScenario,
  libraryEmptyStateScenario,
  libraryDefaultThumbnailScenario,
  worldReconstructEndless,
]);

export const ROUTE_DEV_SCENARIOS = registerScenarios([
  worldReconstructNoEntitlement,
  worldReconstructSignedOut,
  worldReconstructVideoTooLong,
  worldReconstructFailed,
  worldSyncWafBlocked,
  worldSyncStorageFull,
  worldSyncCommunityPlan,
  worldSyncFailed,
  worldEditBadSpawn,
  dronesNoSearchResultsScenario,
  recentNoFilterResultsScenario,
  templatesNoSearchResultsScenario,
  worldsNoSearchResultsScenario,
  aiModelsNoCategoryResultsScenario,
]);

export const DEV_SCENARIOS = registerScenarios([...GLOBAL_DEV_SCENARIOS, ...ROUTE_DEV_SCENARIOS]);

export function getRouteDevScenarios(routeId: string | null): readonly DevScenarioDefinition[] {
  if (!routeId) return [];
  return ROUTE_DEV_SCENARIOS.filter(
    (scenario) => scenario.scope.kind === "route" && scenario.scope.routeId === routeId,
  );
}
