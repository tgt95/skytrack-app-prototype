# Mission Studio agent instructions

Read this file before changing this standalone project. Also read
[`coding-practices.md`](./coding-practices.md) and
[`reference/architecture.md`](./reference/architecture.md).

## Mission Insights Compare

For implementation, coordination or review of Mission Insights Compare, start with
[the Compare plan router](../docs/mission-insights-compare-plan.md). Follow the assigned
work item's document route, including the UI design, package and review contracts for UI
work. A child document or a worker's self-report cannot authorize implementation or
acceptance. The Coordinator must verify the current opening and closing receipts and
independent review before advancing dependent work. This rule is scoped to Compare.

## Source of truth and protected copy

- The active standalone source is `../src/`; this app has no nested prototype source directory.
- The independent app shell, package, and Cesium setup live at the project root and under `../src/`.
- The Prototype Hub copy lives outside this repository. Keep all standalone changes here; do not add a second parent-workspace source tree.
- Treat this project as a prototype. Do not claim production parity or full feature coverage without current evidence.
- Root workspace `_tasks/T-…` is the sole source of truth for task contract and status; never create a second task contract/status record here.
- Keep task-specific checks, audit reports, logs, screenshots, and source snapshots under `agents/task-work/T-###/`. This local evidence is ignored by this project repository and is linked from the root task record.
- Keep reusable project documentation, references, and agent guidance outside `task-work/`; task evidence is not a reusable product asset by default.

## Work and checks

- Keep `src/ui/layout/` feature-neutral. `workbench-shell.tsx` owns shared workbench
  geometry through opaque slots; `workbench-chrome.tsx` owns shared top bar/breadcrumb,
  left rail frame, and status bar presentation consumed by Mission and World adapters;
  `content-page-layout.tsx` owns the ordinary Library
  content-page archetype. Neither may import feature, page, or domain modules. Mission
  adapters (`MissionWorkbench`, `MissionTopbar`, and `MissionStatusBar`) belong in
  `src/features/studio/`; the World adapter and panels belong in
  `src/features/library/worlds/`. Normal Library routes keep their existing frame,
  and `library -> studio` is forbidden.
- Before changing behavior or refactoring, read the [product contracts](../specs/README.md). Trace the affected feature IDs, dependencies and scenarios. Record gaps and verification results at handoff.
- Keep user-visible behavior and UI stable unless the Owner approves a feature change.
- Keep mission calculations in `../src/domain/`, Viewer lifecycle and picking in `../src/features/scene/mission-scene.tsx`, coordinate/entity helpers in `../src/features/scene/mission-scene-helpers.ts`, inspector and leaf controls in `../src/features/design/`, library flow in `../src/features/library/`, and playback in `../src/features/simulation/`.
- Before implementing or changing Front/Side overlap behavior, Area lane spacing, or photo capture spacing, read the [Front and Side overlap knowledge](../docs/front-side-overlap.md) and follow its links to the current domain/UI source.
- Use `skytrack-ui` components and semantic tokens for controls.
- For actionable library cards, show supported Star and More (`DotsThreeIcon`) actions in an overlay on hover and keyboard focus; keep actions visible on touch devices. Use `skytrack-ui` Button variants and sizes without card-specific visual overrides.
- Use the `skytrack-ui` semantic `--favorite` token for the active Star icon; do not reuse the warning color for favorite state.
- Use one supported action list for the More menu and right-click `skytrack-ui` ContextMenu. Order primary actions first, common actions next, and destructive actions last, with dividers between groups. Do not add inert actions or controls.
- Keep library menu items text-only; do not add leading icons.
- During active development, do not run `npm run build` by default. Run focused typecheck, lint, and runtime/system checks for affected behavior. Run `npm run build` only when the Owner asks or the task explicitly enters release/package validation. See `qc-test-cases.md` for the full planned regression suite; a planned case is not a claim that it passed.
- Keep durable agent documentation in this `agents/` tree. Update architecture references when source boundaries change.
- This app has separate storage under its own browser origin and does not sync with Prototype Hub.

## Release notes

- When the Owner asks to commit, push, or deploy Mission Studio to GitHub Pages, first add a concise reader-facing dated Markdown release note in [`content/changelogs/`](../content/changelogs/). Include the user-visible changes in that release, focusing on new features, UX/UI, behavior, and source improvements; omit internal task and implementation chatter.
- Follow [`content/changelogs/README.md`](../content/changelogs/README.md) for the file format. Include the release note with the code changes so the Library What's New menu publishes the same update as the site.
