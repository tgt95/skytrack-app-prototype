# Drone action color taxonomy

**Authority:** UNRESOLVED proposal  
**Scope:** Mission Studio action badges and action insertion menu  
**Goal:** Keep action colors stable as drone, payload, sensor, and workflow capabilities expand.

## Classification rule

Assign each action to one group by its primary effect. Keep the group color stable across action labels, menus, badges, and future feature additions. Use icon and label to identify the specific action. Color does not encode execution, readiness, success, warning, or failure.

## Proposed category mapping

| Category | `<Badge>` | Candidate action | Design rationale + evidence |
| --- | --- | --- | --- |
| Flight & navigation | `<Badge status="success" variant="subtle" />` | Takeoff; land; hover/hold; fly to waypoint; set altitude, speed, or heading; orbit; return to Home; pause/resume route | Green distinguishes airframe movement and route commands from payload and sensing actions. PX4 documents takeoff, land, hold, return, and route mission behaviors [1]; DJI waypoint missions support route, altitude, heading, speed, and mission pause/resume [2].<br><br>![DJI FlightHub 2 preflight controls: route planning, RTH altitude, flight limits, and execute](evidence/action-taxonomy/dji-flighthub-preflight-check.webp)<br><br>![DJI FlightHub 2 cockpit overview: flight controls, map, camera, gimbal, and operations area](evidence/action-taxonomy/dji-flighthub-virtual-cockpit.webp) |
| Payload operation | `<Badge status="warning" variant="subtle" />` | Set gimbal angle; set camera zoom/focus; start/stop spray; set spray rate; spread material; operate spotlight/speaker; release payload | Orange separates commands that point, configure, or actuate carried equipment. DJI documents gimbal attitude control [3], camera focus/zoom waypoint actions [2], Agras spray/spreading operations [4], and speaker/spotlight payloads [5]. Since orange can imply caution, use it as a restrained category accent; reserve warning surfaces and icons for actual warnings.<br><br>![DJI FlightHub 2 spotlight controls: brightness, mode, and gimbal linkage](evidence/action-taxonomy/dji-flighthub-spotlight-controls.webp) |
| Sensing & data | `<Badge status="info" variant="subtle" />` | Capture photo; start/stop video; burst/interval photo; LiDAR scan; thermal/multispectral capture; range measurement; record telemetry | Blue groups commands that observe or record the environment. DJI camera payload docs cover photo, video, burst, and interval modes [6]; DJI Zenmuse L3 is a LiDAR payload [7].<br><br>![DJI FlightHub 2 camera controls: focus, resolution, storage, and camera modes](evidence/action-taxonomy/dji-flighthub-camera-settings.webp) |
| Mission logic & automation | `<Badge status="processing" variant="subtle" />` | AI detection trigger; set detection threshold; trigger at waypoint/time; repeat action/route; run conditional sequence; pause/resume automation | Purple separates orchestration from direct aircraft and payload commands. DJI waypoint missions support repeated tasks and automated route actions [2]; FlightHub 2 supports object recognition and target-triggered alerts [8]. IF/ELSE and thresholds here are product-level workflow candidates, not a claim that every drone exposes the same API.<br><br>![DJI FlightHub 2 AI detection controls: model, confidence level, and target thresholds](evidence/action-taxonomy/dji-flighthub-ai-detection.webp) |

These Badge variants serve as category colors in Mission Studio action surfaces. Here, they identify action family and do not encode execution state. Keep this scope explicit in code and design docs. The color-to-category assignment is a stable product convention, not a drone-industry standard or a claim that each hue has a universal meaning.

## Why these groups and colors

The groups follow the main capability boundaries found in drone systems: aircraft flight control, mission payload, sensing/data, and mission automation. DJI documents waypoint planning and speed/altitude/direction controls as flight mission functions, while its Payload SDK treats gimbal attitude and rotation as payload control. UAV payload references also cover sensing payloads (RGB, thermal, LiDAR) and task payloads (spraying, release/drop, speaker, spotlight). These examples support the group boundaries; they do not prescribe UI colors.

The colors are **a product palette choice, not an established drone-industry convention**. This mapping reuses four existing Badge status variants: green (`success`), orange (`warning`), blue (`info`), and purple (`processing`). IBM Carbon provides curated categorical palettes for discrete groups without inherent order, and recommends selecting a palette sized to the number of categories. This is a useful reference for stable category differentiation, not a standard requiring these exact hue-to-action assignments.

Human-factors guidance for aviation displays supports consistent color use for grouping and warns against color as the only cue. It also notes that amber/yellow and red have established caution/warning associations in aircraft displays. Using the orange categorical token for Payload operation could still carry that association, so apply it as a restrained category accent and keep warning surfaces/icons reserved for real cautions. Validate contrast in both themes. If the orange still reads as warning in the product context, move Payload to another categorical token and update every occurrence together.

| Mapping decision | Rationale | Evidence and limit |
| --- | --- | --- |
| Four capability groups | Flight control and payload control have different system effects; data acquisition and automation have different user intents. | PX4 and DJI documentation distinguishes flight/route commands, payload/gimbal functions, sensor capture, and automated mission behaviors [1–8]. This supports the taxonomy, not the color assignment. |
| One stable color per group | Consistent color can help users find and relate controls across a dense interface. | FAA human-factors guidance recommends consistent color coding and says meaning should be unambiguous. More colors can add learning and memory load. |
| Icon and text stay visible | Color must not carry category meaning alone. | NASA human-integration guidance recommends redundant cues such as labels and icons because color perception varies by user and viewing condition. |
| Four Badge status variants | Uses an existing component API and gives each category a stable hue. | Badge provides `success`, `warning`, `info`, and `processing`. NASA/FAA guidance supports consistent coding, but does not establish this category mapping. |
| Orange for Payload operation | Uses a distinct hue for payload commands. | FAA guidance associates amber/yellow with caution in aviation displays. Keep this as a subtle category accent and test whether it is mistaken for warning. |

## References

- [DJI Payload SDK: Waypoint mission](https://developer.dji.com/doc/payload-sdk-tutorial/en/advanced-function/waypoint-mission.html) describes waypoint planning, speed, altitude, direction, and mission control.
- [DJI Payload SDK: Gimbal function](https://developer.dji.com/doc/payload-sdk-tutorial/en/function-set/basic-function/gimbal-function.html) describes gimbal attitude, rotation, and control.
- [UAVET Handbook: Payloads (cameras, sensors, etc.)](https://uavet.org/web/wp-content/uploads/2026/01/HANDBOOK-UAVET_EN_FINAL-1.pdf) describes mission-specific UAV payloads, including RGB cameras and LiDAR.
- [FAA Human Factors Considerations, Section 3.7: Color](https://hfcc.dot.gov/publications/docs/GeneralGuidance/zz_FAA_GeneralGuidanceDoc_Chapter_03_Section_07.html) discusses consistent coding, learned color meanings, and aviation caution/warning conventions.
- [NASA Human Integration Design Handbook, Revision 1](https://www.nasa.gov/wp-content/uploads/2023/03/human-integration-design-handbook-revision-1.pdf) recommends redundant cues and consistent grouping when color supports display use.
- [IBM Carbon Design System: Color palettes](https://carbondesignsystem.com/data-visualization/color-palettes/) recommends categorical palettes for discrete categories without inherent order and provides palette sizes for a known number of groups.
- [PX4 Flight Modes](https://docs.px4.io/v1.12/en/flight_modes/) lists takeoff, land, mission, return and related flight behaviors.
- [DJI Payload SDK: Waypoint mission](https://developer.dji.com/doc/payload-sdk-tutorial/en/advanced-function/waypoint-mission.html) describes route, altitude, heading, speed, repeat, camera focus/zoom, and mission controls.
- [DJI Payload SDK: Gimbal function](https://developer.dji.com/doc/payload-sdk-tutorial/en/function-set/basic-function/gimbal-function.html) describes gimbal attitude and rotation control.
- [DJI Agras T50](https://ag.dji.com/t50) describes spraying and spreading payload operations.
- [DJI Dock 2 manual](https://dl.djicdn.com/downloads/DJI_Dock_2/User_Manual/20240718ISM/DJI_Dock_2_Installation_And_Setup_Manual_v2.0_EN.pdf) describes third-party payload support including speakers and spotlights.
- [DJI Payload SDK: Camera basic functions](https://developer.dji.com/doc/payload-sdk-tutorial/en/function-overview/basic-function/basic-camera-function/camera-basic.html) documents photo, recording, burst, and interval modes.
- [DJI Zenmuse L3 User Manual](https://dl.djicdn.com/downloads/Zenmuse_L3/20251104/Zenmuse_L3_User_Manual_v1.0_en.pdf) documents a LiDAR payload.
- [DJI FlightHub 2: Virtual cockpit](https://fh.dji.com/user-manual/en/real-time-project-information/virtual-cockpit.html) documents AI target recognition and alert behavior.
- Local implementation evidence: `skytrack-ui/src/components/ui/badge.tsx` and `skytrack-ui/src/index.css` define current Badge status styling and tokens.

Screenshot evidence comes from the [DJI FlightHub 2 Virtual Cockpit manual](https://fh.dji.com/user-manual/en/real-time-project-information/virtual-cockpit.html). Images substantiate real product controls and action candidates; they do not substantiate the proposed SkyTrack color assignment.

## Current action mapping

| Current action | Category | `<Badge>` |
| --- | --- | --- |
| Photo capture | Sensing & data | `<Badge status="info" variant="subtle" />` |
| Camera Start recording | Sensing & data | `<Badge status="info" variant="subtle" />` |
| Camera Stop recording | Sensing & data | `<Badge status="info" variant="subtle" />` |
| LiDAR scan | Sensing & data | `<Badge status="info" variant="subtle" />` |
| Gimbal angle | Payload operation | `<Badge status="warning" variant="subtle" />` |
| AI Workflow | Mission logic & automation | `<Badge status="processing" variant="subtle" />` |

## Badge usage

Use the listed `Badge.status` variant with `variant="subtle"` for each action category. Keep the icon and action label visible so color is not the only category signal. Use the same mapping for menu and sequence-row badges. This proposal dedicates these four status variants to category in the action surfaces; do not also use the same badge color to indicate execution state there.

## Evidence and limits

- `skytrack-ui/src/components/ui/badge.tsx` currently supports `default`, `success`, `warning`, `error`, `info`, and `processing` statuses. The `subtle` variant supplies status-tinted backgrounds and matching text colors. It has no category prop.
- Mission Studio currently defines photo, video start/stop, LiDAR, and gimbal actions in `src/features/design/sequence/sequence-action-controls.tsx`; AI Workflow is inserted there as a separate option.
- This is a proposed taxonomy, not a usability-tested or Owner-approved visual standard. The action surfaces use `Badge.status` variants as category colors, so do not use these badges to communicate runtime state. Review orange's aviation caution association before adopting the mapping across the product.
