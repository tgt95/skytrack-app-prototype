# Source-text test taxonomy

Counts below are source-contract assertions in each owning test file. They include assertions over inspected source, source-derived JSX structure, or markup rendered from the source component; they exclude unrelated runtime/model assertions in mixed test files.

## Architecture invariants

| Owning test file | Assertions | Contract |
| --- | ---: | --- |
| `tests/sequence-drag-contract.test.cjs` | 7 | Design rows import leaf modules instead of the compatibility barrel. |
| `tests/library-dialog-families.test.cjs` | 20 | Library dialog host composition and family ownership stay explicit. |
| `tests/mission-map-2d-layers-contract.test.cjs` | 15 | Map lifecycle, layer clearing, and selection callbacks remain owned by the map host/layer boundary. |
| `tests/scene-basemap-contract.test.cjs` | 12 | Basemap setup, cancellation, viewer cleanup, and render requests remain coordinated. |
| `tests/studio-composition-contracts.test.cjs` | 18 | Studio shell, inspector, and footer retain their component and state boundaries. |
| `tests/studio-context-cards.test.cjs` | 4 | Context card composition and its public re-export remain in the intended modules. |
| `tests/library-announce-contract.test.cjs` | 4 | The Library route forwards one announcement into one retained region without a duplicate paragraph. |
| `tests/mission-compass-model.test.cjs` | 1 | The compass model stays independent of React and Cesium imports. |

## UI behavior contracts

| Owning test file | Assertions | Contract |
| --- | ---: | --- |
| `tests/create-wizard-views.test.cjs` | 20 | Wizard steps retain their entry, file selection, import, and feedback affordances. |
| `tests/library-announce-contract.test.cjs` | 16 | Announcement/status feedback remains accessible and reflects import, search, and account outcomes. |
| `tests/library-card-families.test.cjs` | 21 | Library cards retain accessible actions, summaries, and metadata. |
| `tests/library-resource-empty-state-views.test.cjs` | 7 | Empty resource views retain their explanatory copy and add actions. |
| `tests/mission-compass-model.test.cjs` | 6 | Compass controls retain keyboard snap identifiers and pointer-capture cleanup. |
| `tests/mission-insights-disclosure.test.cjs` | 7 | Mission Insights disclosure and report actions retain their selected-run context. |
| `tests/mission-preview-views.test.cjs` | 25 | Preview playback, map, controls, and waypoint selection retain their rendered behavior. |
| `tests/mission-scene-status.test.cjs` | 11 | Scene loading, error, fallback, and retry states retain their status and accessible labels. |
| `tests/public-demo-auth-contract.test.cjs` | 9 | Public demo entry and exit retain their visible actions and authentication cleanup. |
| `tests/simulation-panel-views.test.cjs` | 20 | Simulation controls, tabs, telemetry, and settings retain their rendered interaction contracts. |
| `tests/studio-context-cards.test.cjs` | 6 | Context cards retain world/drone selection labels and the world-picker action. |
| `tests/studio-dialog-views.test.cjs` | 27 | Mission dialogs retain focus restoration, labels, selection callbacks, and save actions. |
