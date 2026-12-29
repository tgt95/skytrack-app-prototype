# SkyTrack Mission Studio

Standalone Vite app for the Mission Studio route. This copy has its own app entry, package manifest, dependency installation, and Cesium asset serving; it does not use Prototype Hub routing or shell.

## Run

```bash
npm ci
npm run dev
```

`npm run dev` starts Vite and the local GEDTM30 terrain API together when it finds a Python
environment with the required packages. To enable terrain preparation, create a project-local
environment and install the pinned requirements once:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/terrain/requirements.txt
```

On Windows, use `.venv\Scripts\python.exe` in place of `.venv/bin/python`. Set
`GEDTM30_PYTHON` to select a different interpreter. If the terrain environment is missing or
incomplete, Vite still starts and the terminal shows the setup command. See
[`scripts/terrain/README.md`](./scripts/terrain/README.md) for service configuration and checks.

This is a public demo; no password or runtime environment variables are required. Select **Open public demo** to enter. Mission and project data stays in this browser and does not sync to a server. The prototype does not connect to or control a drone. The entry choice is stored in `localStorage` until you exit the demo or clear site data.

`npm run typecheck` runs the standard TypeScript checks, then checks all of `src/` with `noUncheckedIndexedAccess`. Only the second pass ignores diagnostics inside the pinned `vendor/3d-model-studio/` submodule. Errors in app code that imports the submodule still fail the check. CI runs the same command.

For a production build, run the following command.

```bash
npm run build
```

## GitHub Pages

Live prototype: the GitHub Pages site for this repository — the deployed URL is listed under **Pages** in the repository sidebar. Pushes to `main` build and deploy the site through [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml). The Pages build uses the repository name as its Vite base and emits a `404.html` fallback so direct mission and library URLs load correctly. When preparing an Owner-requested commit, push, or deploy for a release, add a concise dated reader-facing note to [`content/changelogs/`](./content/changelogs/) before publishing; the Library What's New menu reads those files. See the [changelog guide](./content/changelogs/README.md).

For a one-off manual deploy that bypasses the workflow, run `npm run deploy:pages`. It requires the GitHub CLI (`gh`) authenticated with Pages write access, a clean `main` checkout matching `origin/main`, and an existing `gh-pages` branch. The script builds the site, publishes `dist/` to `gh-pages`, temporarily switches Pages to that branch, waits for its build, then restores the saved Pages settings. It does not run `npm test`.

## Project map

- `src/` — standalone app source.
- `src/app/main.tsx` and `src/app/App.tsx` — browser bootstrap and host wrapper.
- `src/pages/mission-studio-page.tsx` — route entry and stage composition.
- `src/assets/` — browser app images, icons, and public demo illustration assets.
- `src/ui/components/` — reusable app-owned React controls and icons.
- `src/ui/layout/` — Studio page composition, header, and footer.
- `src/ui/styles/tailwind-utilities.css` — app Tailwind theme and utilities.
- `src/domain/` — pure mission types and deterministic rules.
- `vite.config.ts` — React, Tailwind, and Cesium worker/static asset setup.
- [`agents/`](./agents/README.md) — current agent instructions and architecture notes.

### Source organization

All source areas are direct children of `src/`; there is no extra `client/` wrapper. `domain/` stays pure, feature-owned screens stay in `features/`, app-owned reusable controls and page layout stay in `ui/`, and non-visual cross-feature helpers stay in `shared/`:

| Folder               | Responsibility                                                                                                                                                                                                                                                                                           | Examples                                                                                                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/`        | Mission types and deterministic rules such as geometry, validation, generation, and serialization. Keep it independent of React, Cesium, the DOM, and browser storage.                                                                                                                                   | `mission-generation.ts`, `mission-validation.ts`                                                                                                                                                               |
| `src/features/`      | Feature UI, state, and integrations. Subfolders group related responsibilities such as auth, Studio orchestration, Design inspectors, Cesium scene rendering, Library pages, address search, and development tools. Design modules are grouped into `controls/`, `drawing/`, `panels/`, and `sequence/`. | `auth/`, `studio/`, `design/{controls,drawing,panels,sequence}/`, `scene/`, `library/{account,cards,dialogs,workspace}/` plus `library/{pages,database,create-wizard,drone-profile}/`, `search/`, `dev-tools/` |
| `src/shared/`        | Feature-neutral state, storage keys, map data, and utilities. Keep React presentation and feature persistence out.                                                                                                                                                                                       | `theme-preference.ts`, `storage-keys.ts`                                                                                                                                                                       |
| `src/ui/components/` | Reusable app-owned React components and icons shared by features.                                                                                                                                                                                                                                        | `sky-tooltip.tsx`, `map-control-tooltip.tsx`, `icons.tsx`                                                                                                                                                      |
| `src/ui/layout/`     | Studio page composition and its header/footer layout components. Keep feature state owners in `features/studio/`.                                                                                                                                                                                        | `page-layout.tsx`, `header.tsx`, `footer.tsx`                                                                                                                                                                  |
| `src/ui/styles/`     | App Tailwind v4 theme and utilities.                                                                                                                                                                                                                                                                    | `tailwind-utilities.css`                                                                                                                                                                                      |

`src/app/main.tsx` imports `skytrack-ui/styles.css` for package styles and fonts, then the app Tailwind v4 theme and utilities from `src/ui/styles/tailwind-utilities.css`. Cross-directory source imports use the `@/` alias for `src/`; same-directory imports stay relative. Run `npm run check:architecture`, `npm run typecheck`, and `npm run format:check` for the architecture, TypeScript, and formatting guardrails.

Features may use domain rules, shared helpers, and UI components. Domain, shared, and UI component code must not depend on feature modules. Design-system controls come from `skytrack-ui`.

The app supports direct URLs for its pages:

| Page                                          | URL                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Home                                          | `/home`                                                                                          |
| Recent                                        | `/recent`                                                                                        |
| Projects                                      | `/projects`                                                                                      |
| Project detail                                | `/projects/:projectId`                                                                           |
| Worlds                                        | `/worlds`                                                                                        |
| Drones                                        | `/drones`                                                                                        |
| Starred missions                              | `/starred-missions`                                                                              |
| Shared with me                                | `/shared-with-me`                                                                                |
| Shared project detail                         | `/shared-projects/:projectId`                                                                    |
| Shared accounts                               | `/shared-accounts/:missionId`                                                                    |
| Learn                                         | `/learn`                                                                                         |
| Download                                      | `/download`                                                                                      |
| Templates                                     | `/templates`                                                                                     |
| Template detail                               | `/template/:templateId`                                                                          |
| Documentation, AI models, Logs, Notifications | `/docs`, `/ai-models`, `/logs`, `/notifications`                                                 |
| Mission detail                                | `/mission/:missionId` (`/detail/:missionId` and `/mission-studio/:missionId` are legacy aliases) |

The browser title follows the active page, project, template, or mission name. The favicon uses the SkyTrack brand mark.

Projects and missions are stored as JSON in browser `localStorage`; each project belongs to a Workspace, and the selected Workspace is also remembered locally. The Design **Save** action stores the full mission snapshot. Drone profiles and World/AI model records use separate versioned local stores scoped to their Workspace. Drone hardware and performance values are descriptive; profiles do not connect to a drone or configure real flight. World and Workspace AI model fixtures are labeled **Sample**. `Blank space` remains the system 2D World. A registered World stores a source 2D mission or user-entered flight reference plus a reconstruction reference. References are text only: this prototype does not upload or process assets. The AI model import preview saves model name and package metadata locally; it does not upload, store, or validate the selected ZIP. Models are not run or deployed. Data stays in this browser and does not sync to Prototype Hub or a server.

Mission AI Workflows store Start/Stop waypoint references, a selected model reference, detection threshold, and IF/ELSE drone action configuration in the mission snapshot. This is authoring metadata only: model inference and drone actions are not executed.

The Mini-Pro and Mini-Base reference profiles use owner-provided hardware inventory. Their PX4 firmware and Pixhawk 6C Mini flight controller are recorded; firmware versions, fit dimensions, payload, and performance values remain unspecified unless confirmed. Profiles support mission use case, frame fit, payload/performance values, and component-level model, part, revision, installation, source, and flexible specification details. Version-1 Drone records migrate to version 2 without changing project or mission storage. These values are descriptive; compatibility is not checked and no flight hardware is connected.

Library mission cards show the mission mode (`2D` or `3D`) and its World. The Shared with me page demonstrates read-only projects from other owners and Workspaces; it does not send invitations or provide live sharing.

The standalone app installs from its own checkout. Its pinned `skytrack-ui` build package is stored under `vendor/`. This is a prototype; it does not sync data to a server or control a drone.

Workspace Projects, Worlds, and AI model records are stored locally. A World asset reference is descriptive only: this prototype does not upload, validate, or render reconstruction files.
