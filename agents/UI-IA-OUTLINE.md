# Report tab IA outline

## Report list

- **Audience / task:** Mission Studio user locating and comparing run records.
- **Pattern:** SkyTrack UI `PageHeader` titled Mission Reports with the short sample-data introduction in its lower content slot, followed by a searchable run list with sortable columns and row report actions.
- **Existing content:** Run name, type, status, start time, duration, and report actions.
- **Main landmark:** Existing application `<main>` in `src/App.tsx`; the Report tab remains inside it.

## Mission Insights for Simulation, Real, and HITL

- **Audience / task:** Mission operator or reviewer checks run outcome, identifies issues, verifies deliverables, then inspects flight or validation detail.
- **Traceability:** operator → locate run → understand result → resolve or investigate attention items → verify evidence → inspect relevant detail → return to report list.
- **Navigation:** Report list includes Simulation, Real, and HITL rows. Simulation and Real open Mission Insights tabs; successful HITL opens the HITL validation report. URL-backed row identity and breadcrumb/back behavior remain unchanged.
- **Page pattern:** Keep current PageHeader and report subpage behavior. Do not add another route or `main` landmark.
- **Shared Simulation/Real overview order:**
  1. Persistent prototype-data disclosure.
  2. Mission result: outcome headline and source-backed supporting facts. Run status, type, start time, and duration remain in the page header; do not repeat them in this section.
  3. Needs attention: highest-priority issue and replay action when a timestamp exists.
  4. Outputs: result deliverables and source links.
  5. Evidence: completeness, availability, and signature/verification state.
  6. Run distributions. Flight path, replay, timeline, and other detail remain in dedicated report tabs.
- **HITL report order:** prototype-data disclosure; mission result; needs-attention summary; readiness verdicts; flight metrics and MQTT action trace; evidence and checksum integrity; simulation comparison with explicit note that parity is not computed by the current collector; versions and hardware/software configuration.
- **Mode-specific meaning:** Simulation and Real report task outcomes and mission evidence. HITL reports bench validation, readiness, hardware trace, configuration, and evidence integrity. Share hierarchy; retain mode-specific content.
- **Timeline Actions structure:** Show a selected-run action interval chart first, scaled to `run.duration_ms` and `actions[].t0_s`/`t1_s`; put status and action labels on the chart axis. Keep exact action inputs, outputs, errors, IDs, and UTC timestamps in a collapsed `Action details` table below it.
- **Timeline Events structure:** Read stream count/range/gaps from the selected report's `event_streams[0]`; display only the documented prototype event sample rows for that run, with Type and Component filters, Sequence/Time/Type/Component columns, and an inline gap row when applicable. Keep shared Flight replay events in the Flight path tab and out of this report stream.
- **Responsive priority:** Single column on narrow screens; content sections may use two columns on wide screens. Keep metric strips readable and comparison tables horizontally usable.
- **Preview scope:** Existing sample states only: Simulation success/failure, Real success, and HITL PASS. Values remain illustrative, not live telemetry or operational results. No backend, hardware control, or parity calculation.
- **Assumptions:** A missing sample state remains unavailable and must not be inferred from another mode's data.

## Heading inventory

| Heading                     | Parent                           | Semantic element/level | Visual hierarchy role    | Required class                              |
| --------------------------- | -------------------------------- | ---------------------- | ------------------------ | ------------------------------------------- |
| Mission Reports             | Report list PageHeader           | `h1`                   | Page title               | `.h3` via PageHeader                        |
| Mission Insights            | Detail PageHeader                | `h1`                   | Page title               | `.h3` via PageHeader                        |
| Mission result              | Mission Insights / HITL report   | `h2`                   | Level 1 card title       | `.h4`                                       |
| Needs attention             | Mission Insights / HITL report   | `h2`                   | Level 1 card title       | `.h4`                                       |
| Readiness                   | HITL report / readiness card     | `h2`                   | Level 1 card title       | `.h4`                                       |
| Flight                      | Mission Insights / flight card   | `h2`                   | Level 1 card title       | `.h4`                                       |
| MQTT command & action trace | Flight card / trace group        | `h3`                   | Level 3 subgroup heading | `text-base font-medium text-(--foreground)` |
| Comparison with simulation  | HITL report / comparison card    | `h2`                   | Level 1 card title       | `.h4`                                       |
| Versions                    | Mission Insights / versions card | `h2`                   | Level 1 card title       | `.h4`                                       |
| Evidence                    | Mission Insights / evidence card | `h2`                   | Level 1 card title       | `.h4`                                       |

The detail cards use `.h4` for their Level 1 card titles. `text-lg` is reserved for Level 2 group headings; it must not replace the `.h4` role on these card titles. PageHeader supplies the page-level `<h1 class="h3">`.

## Browser preflight

- **Surface:** Orca embedded browser.
- **Control tool:** `orca` CLI via the `orca-cli` skill, as required by workspace `AGENTS.md`.
- **Starting URL:** `http://localhost:5173/mission/m-local-mvrqcly0-101?tab=report`.
- **Required observation:** Open a Simulation, Real, and HITL report from the report list. Verify each report puts its result before attention and supporting detail, keeps type-specific content distinct, and labels illustrative/unavailable data. Use the report-list breadcrumb/back path and confirm the list returns.

## Workspace creation IA — T-596

- **Entry:** PlusIcon Button beside the WORKSPACES sidebar label.
- **Action:** Open Create workspace modal; collect only Workspace name; Create adds a local workspace and activates it. Cancel and Escape close the modal without changing workspace data.
- **Scope:** Existing Library shell and one `main` landmark; no new route or page section. New workspace defaults to Admin and starts without resource records.

### Heading inventory

| Heading          | Parent       | Semantic element/level | Visual hierarchy role | Required class                      |
| ---------------- | ------------ | ---------------------- | --------------------- | ----------------------------------- |
| Create workspace | Dialog popup | `h2`                   | Modal title           | Package `DialogTitle` default `.h5` |

The WORKSPACES label is the existing sidebar group label, not a document heading. Workspace name is a field label, not a heading.

### Browser preflight

- **Surface:** Orca embedded browser.
- **Control tool:** `/Users/tuan.tg/.local/bin/orca` CLI, per workspace `AGENTS.md`.
- **Starting URL:** `http://localhost:5173/home` in the existing Mission Studio tab.
- **Required observation:** Open the modal, verify name-only controls and empty-submit state, create a workspace, reload, and verify the workspace remains active. Restore original local storage and route after verification.

## Workspace actions IA — T-599

- **Entry:** Admin workspace row. The role Badge remains visible at rest; GearIcon overlays the Badge on row hover/focus while a subtle semantic-token gradient spans the row. On touch, Badge and GearIcon sit side by side.
- **Active indicator:** The left rule spans the full active workspace group, including its expanded navigation list.
- **Active surface:** Extend `bg-(--canvas)` behind the full active workspace group and bleed it past both wrapper edges so it includes the expanded navigation list.
- **Member row:** Keep GearIcon hidden at rest; overlay it on the Member Badge during hover/focus. The Gear remains disabled, and its tooltip explains that only workspace Admins can manage settings.
- **Menu:** Admin GearIcon opens text-only `Edit` and destructive `Delete workspace` items. A disabled Delete item shows a tooltip with its reason, including seed workspaces.
- **Edit:** Open a focused Dialog with one required Workspace name field. Save persists the name and keeps the workspace slug stable; Cancel/Escape leave the registry unchanged.
- **Delete:** Open an AlertDialog confirmation. Cancel/Escape preserve the workspace. Confirm permanently removes the custom workspace, its projects/missions, drone profiles, worlds, map datasets, AI models, and uploaded IndexedDB files; if active, switch to a remaining workspace. Seed workspaces have Delete disabled, and the last workspace remains protected.
- **Scope:** Existing Library shell and one `main` landmark; no new route or page heading. No invitation, role, or workspace resource-transfer flows.

### Heading inventory

| Heading           | Parent            | Semantic element/level | Visual hierarchy role | Required class                     |
| ----------------- | ----------------- | ---------------------- | --------------------- | ---------------------------------- |
| Edit workspace    | Dialog popup      | `h2`                   | Modal title           | Package `DialogTitle` default      |
| Delete workspace? | AlertDialog popup | `h2`                   | Confirmation title    | Package `AlertDialogTitle` default |

Workspace names, Menu labels, and field labels are not headings.

### Browser preflight

- **Surface:** Orca embedded browser.
- **Control tool:** `/Users/tuan.tg/.local/bin/orca` CLI, as required by workspace `AGENTS.md`.
- **Starting URL:** `http://localhost:5173/home` in the existing Mission Studio tab.
- **Required observation:** Verify hidden/rest and hover/focus GearIcon states with the light gradient, open Menu, persist a rename, cancel and confirm delete on disposable workspaces, confirm active-workspace fallback and last-workspace protection, then restore original localStorage and route.
