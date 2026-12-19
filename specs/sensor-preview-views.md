# Feature and user action

## F007

In Simulation, users can inspect a sensor preview with one or more stacked views. Every view has an independent feed selector with LiDAR, enabled camera, and thermal options. **Add camera view** inserts another camera view above the existing views and defaults it to a camera feed; the added view can then be switched to LiDAR. Users can remove added camera views, while the original view remains as the one-view minimum. The base row has **Add camera view** and expand/collapse buttons; each added camera row has a remove and expand/collapse button. Every expand/collapse button controls the same panel state. When the active drone has no camera-capable sensor, adding a camera view is disabled.

The LiDAR feed renders green point returns from the current Cesium scene depth, using the sensor field of view and near/far range. It follows the simulated sensor position and orientation as the simulation clock advances. An enabled Rangefinder profile supplies the LiDAR mount and range; if none is enabled, the preferred enabled camera profile supplies its pose, follows the active mission gimbal angle, and uses a 1 km minimum preview range so the camera's shorter clipping distance does not blank elevated or forward-facing scene views.

Preview selection and added views are transient component state. They do not change the mission or persist to browser storage. The sensor preview sits above the wind visualization overlay and below the map context cards and map controls. When the panel reaches the available map height, it remains anchored to the bottom and its view list scrolls.

**Authority:** APPROVED for adding a camera view above the current view, providing view deletion with a minimum of one, and standardizing the add button's accessible label by the Owner's direct request on 2026-12-19. The Owner also requested a scene-derived, simulation-following LiDAR view on 2026-12-19. Transient view state, the disabled-add behavior when no camera exists, and the camera-pose/gimbal/range fallback when no Rangefinder is enabled are reversible implementation assumptions that preserve the current preview's component-local state and feed availability.

**Entry point:** Mission Studio → Simulation → sensor preview.

**Prerequisites:** Simulation is active and the sensor preview is visible. Camera views require an enabled RGB or Depth camera sensor; Rangefinder is not a camera feed.

**Exclusions:** Persisting view layout; changing sensor profiles, mission data, or the simulation plan; adding multiple LiDAR views; using recorded video or real sensor telemetry as LiDAR input.

## DEC-SENSOR-PREVIEW-VIEWS

Authority: APPROVED

On 2026-12-19, the Owner requested that the existing sensor preview add a camera view above the current view, allow users to remove added views with a minimum of one, and standardize the add button including its `aria-label`. The Owner clarified the two-button row treatment: the original row uses RowsPlusTop and expand/collapse; each added camera row uses row-minus and expand/collapse, with every corner button sharing the panel behavior. The Owner also asked to reassess the file name because the component now supports more than LiDAR, and later requested that the camera preview layer above the wind flight path. The Owner then clarified that the LiDAR option should render a dynamic scene-derived view, not a static mock, using the existing selector, and that the added camera view's selector should also offer LiDAR. This authorizes the multi-view interaction, a general `sensor-preview.tsx` module name, preview stacking over wind visualization, and dynamic LiDAR preview behavior in every row. It does not request persistent view configuration or a mission-data change.

## ENT-SENSOR-PREVIEW-VIEW

Authority: OBSERVED

A sensor preview view is a transient panel row showing one selected source: scene-depth LiDAR, an enabled camera sensor, or the existing thermal camera rendering. Each row owns an independent selected feed. The sensor preview is mounted only while the Simulation sensor overlay is visible.

Source: `src/features/scene/sensor-preview.tsx` and `src/features/studio/studio-scene-viewport.tsx`, inspected 2026-12-19.

## REQ-SENSOR-PREVIEW-VIEWS

Authority: APPROVED

In Simulation, the sensor preview can show one original view and zero or more independent camera views. Every view selector includes LiDAR, a camera feed, and the thermal view. LiDAR samples the active Cesium scene depth into green point returns, applies the sensor field of view and near/far range, and follows the simulated sensor pose as the clock advances. An enabled Rangefinder profile supplies its mount and range; if none is enabled, the preferred enabled camera profile supplies the LiDAR view pose and active mission gimbal angle, with a 1 km minimum preview range. Adding a camera view inserts it above the existing views and supplies an available camera feed by default; users can independently switch any row to LiDAR. The original view stays in place and cannot be removed; each added camera view has a remove control. Add is disabled if no enabled camera sensor is available. The original row has an add control and a shared expand/collapse control; each added camera row has a remove control and a shared expand/collapse control. The panel grows upward from its bottom anchor and scrolls its view list when it reaches the map's available height. View state is local to the mounted preview and has no mission or browser-storage side effects.

Source: Owner request, 2026-12-19. Default camera selection, transient lifetime, and no-camera disabled state are reversible implementation assumptions.

## AC-SIM-SENSOR-PREVIEW-VIEWS

Authority: APPROVED

Given the Simulation sensor preview is open with an enabled camera sensor, when the user adds camera views, then each new view appears above the current stack, has its own selector for LiDAR and available camera/thermal feeds, and shows row-minus and expand/collapse controls. The original view remains below them with RowsPlusTop and expand/collapse controls. Each expand/collapse button changes the same panel state. Removing an added view leaves the original and any other views intact; the original view has no remove button. The sensor preview renders above the wind visualization overlay and below map context cards and map controls. Given there is no enabled camera sensor, Add camera view is disabled. When LiDAR is selected on any row, green points are sampled from current scene depth, filtered by the sensor range, and follow the simulated sensor pose as the clock advances. The LiDAR pose and range come from an enabled Rangefinder profile when present; otherwise pose comes from the preferred enabled camera profile and active mission gimbal angle, with a 1 km minimum preview range. When the panel fills the available map height, the list remains bottom anchored and scrollable. Changing view count or feed selection does not alter the mission or browser storage.

Manual procedure: Open Simulation with a drone profile that has an enabled RGB or Depth camera and route altitude above 100 m. Select LiDAR on the original row and confirm its point cloud matches scene geometry and advances with the simulated sensor position across a heading change. Then add at least two views, select LiDAR on an added view and other feeds on the rest, remove each added view, and inspect the unchanged original view. Toggle expand/collapse from both the original and added rows. Repeat with a drone that has no enabled camera. Inspect the panel within a short map viewport and confirm it remains usable. Reload and verify the view stack resets without mission or browser-storage changes.
