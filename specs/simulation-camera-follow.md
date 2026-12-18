# Feature and user action

## F006

In the Simulation stage, a mission planner can open camera settings from the bottom of the map's vertical control rail and optionally switch to a third-person chase view. When enabled, the camera starts behind and above the active drone, tracks its simulated position, and aligns its heading with the drone's Yaw (the Drone heading shown in Mission Insights). Camera heading eases along the shortest angular path as the drone turns. A manual pan or orbit releases camera control and turns Follow drone off; the drone model stays proportionate and points along its current route leg.

**Authority:** APPROVED for the Simulation-only settings entry and drone-follow option by the Owner's direct requests and clarification on 2026-12-19. Default-off and non-persistent state are reversible implementation assumptions, not separately approved product policy.

**Entry point:** Mission Studio → Simulation → map camera controls.

**Prerequisites:** A ready scene. Camera follows only while simulation is running and a plan can be sampled.

**Exclusions:** Design stage settings; saving the preference; changing mission Yaw or route data; multi-drone selection.

## DEC-SIM-CAMERA-FOLLOW

Authority: APPROVED

On 2026-12-19, the Owner requested a Settings button at the bottom of the map controls in Simulation and an optional setting that makes the camera follow the drone. The Owner clarified that this means a third-person drone view like Mission Insights `Chase`, and that “Follow drone Yaw” is unclear and inconsistent with Mission Insights terminology. This authorizes an initial camera offset behind and above the drone, then position tracking and Yaw alignment during playback. The term `Yaw` remains in use, with “drone heading” as its Mission Insights label. It does not specify the default or persistence; the task records those as reversible implementation assumptions. The Owner later requested that manual pan/orbit disable Follow drone, that the drone be smaller and align to the route, and that the switch return to its default size.

## ENT-SIM-CAMERA

Authority: OBSERVED

Camera view state is owned by the active Cesium Viewer. The setting is a transient boolean that starts disabled for a newly mounted Studio control surface. When enabled during playback, the camera enters a third-person chase view with an initial offset of 3.4 m behind and 1.7 m above the drone, matching Mission Insights `Chase`. It then follows the current simulated vehicle position and Yaw; heading eases toward turns along the shortest angular path. After entry, camera pitch and range remain user-adjustable and follow updates preserve them. A manual camera pan or orbit turns the setting off and retains the user's resulting view. The drone model uses a 1:1 scale and its nose aligns with the sampled route heading. Turning the option off stops position and heading updates while retaining the current view. No setting or mission data is persisted.

Source: Owner requests and clarifications, 2026-12-19; Mission Insights replay terminology and `Chase` camera in `src/features/mission-insights/mission-insights-flight-replay.tsx` and `src/features/mission-insights/mission-insights-flight-scene.tsx`; camera and pose implementation in `src/features/scene/scene-camera-gestures.ts`, `src/features/scene/scene-viewer-entities.ts`, and `src/features/simulation/simulation-sampling.ts`.

## REQ-SIM-CAMERA-YAW

Authority: APPROVED

When the user enables Follow drone in Simulation, the active scene starts a third-person chase view, placing the camera 3.4 m behind and 1.7 m above the drone, then tracks its sampled position and aligns camera heading with the sampled Yaw. Heading changes ease along the shortest angular path so a route turn does not snap the camera around. The drone stays centered and its nose points along the current route leg. After entry, camera pitch and range remain user-adjustable and follow updates preserve their current values. When the user drags to pan or orbit, Follow drone turns off and the camera remains under manual control. If the scene is not ready, the plan is absent, Simulation is paused/stopped, the user leaves Simulation, or the setting is disabled, no follow update is applied. Leaving Simulation also clears the transient setting. Disabling the setting preserves the current camera pose. The setting is local UI state only and has no storage or mission-document side effects.

Source: Owner request, 2026-12-19. Default-off and transient lifetime are implementation assumptions recorded above.

## AC-SIM-CAMERA-SETTING

Authority: APPROVED

Given the Design stage is open, when the user inspects the map control rail, then the existing Design controls remain unchanged and no Simulation settings button is shown. Given Simulation is open, when the user inspects the same rail, then a Settings button appears below the camera controls, opens a popover, and exposes a default-off, default-size Follow drone switch with a description that names its third-person view, Yaw (drone heading), and position tracking.

Manual procedure: Open one mission in Design and Simulation in a desktop browser. Inspect the bottom of the vertical camera rail in each stage, open Settings in Simulation, and verify keyboard focus and checkbox operation.

## AC-SIM-CAMERA-FOLLOW

Authority: APPROVED

Given a ready scene with an active simulation plan and Follow drone enabled, when playback starts or the setting is enabled, then the camera enters third-person chase view 3.4 m behind and 1.7 m above the drone. As the drone moves or changes direction, the camera tracks its position and eases its heading toward sampled Yaw along the shortest angular path, keeping the drone centered; the drone nose points along the current route leg. After entry, user-adjusted pitch and range remain stable. Turning the option on does not change mission data or stored preferences.

Manual procedure: Start a plan with at least two legs with different headings, enable Follow drone, and verify the camera moves behind and above the drone into the third-person view. Observe the camera track position and Yaw as the drone moves and turns. Verify the drone remains centered; adjust pitch/range and confirm follow updates preserve those adjustments.

## AC-SIM-CAMERA-OFF

Authority: APPROVED

Given Follow drone is disabled, when the simulated plan advances, then camera position and heading remain under user control and no follow update is applied. Given the setting was enabled and the user then disables it, the current camera pose is retained and subsequent drone movement or turns do not move or rotate the camera. Given follow is active and the user drags the map to pan/orbit, Follow drone turns off and manual camera control continues from the resulting view. Leaving Simulation clears the setting and stops camera-follow updates.

Manual procedure: Enable the setting during an active plan, verify the drone stays centered while moving and turning, disable it, then wait for further movement and verify camera position and heading no longer follow. Pause/stopped Simulation also must not issue follow updates.
