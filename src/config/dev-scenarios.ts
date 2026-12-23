// Dev scenario feature flags and IDs (app-level config).

export const DEV_SCENARIO_IDS = {
  restartToUpdate: "restart-to-update",
  restartToUpdateMajor: "restart-to-update-major",
  cloudSimAccessNotGranted: "cloud-sim-access-not-granted",
  partnershipBranding: "partnership-branding",
  libraryEmptyState: "library-empty-state",
  libraryDefaultThumbnail: "library-default-thumbnail",
  dronesNoSearchResults: "drones-no-search-results",
  recentNoFilterResults: "recent-no-filter-results",
  templatesNoSearchResults: "templates-no-search-results",
  worldsNoSearchResults: "worlds-no-search-results",
  aiModelsNoCategoryResults: "ai-models-no-category-results",
  worldReconstructEndless: "world-reconstruct-endless",
} as const;

export const DEV_SCENARIO_TOOL_ENABLED = import.meta.env.DEV || import.meta.env.BASE_URL !== "/";
