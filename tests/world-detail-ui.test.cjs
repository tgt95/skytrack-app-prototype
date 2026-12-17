const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const Fragment = ({ children }) => React.createElement(React.Fragment, null, children);
const Button = ({ children, variant, ...props }) =>
  React.createElement("button", { "data-variant": variant, ...props }, children);

const loadModule = Module._load;
Module._load = function (request, ...args) {
  if (request === "@phosphor-icons/react") {
    const Icon = (props) => React.createElement("svg", { "data-icon": "phosphor", ...props });
    return new Proxy({ __esModule: true }, { get: (_, key) => (key === "__esModule" ? true : Icon) });
  }
  if (request === "@/ui/components/sky-tooltip") return { SkyTooltip: Fragment };
  if (request === "@/ui/components/account-menu") {
    return {
      AccountMenu: ({ profile }) => React.createElement("button", { "data-testid": "account-menu-stub" }, profile.name),
    };
  }
  if (request.endsWith(".svg")) return "logo.svg";
  if (request === "@/shared/dev-scenario-state") return { useDevRouteScenarioEnabled: () => false };
  if (request === "skytrack-ui/input") {
    return {
      Input: ({ startAdornment, endAdornment, ...props }) =>
        React.createElement(
          "span",
          null,
          startAdornment ? React.createElement("span", { "data-position": "start" }, startAdornment) : null,
          React.createElement("input", props),
          endAdornment ?? null,
        ),
    };
  }
  if (request === "skytrack-ui/switch") {
    return {
      Switch: ({ checked, children, ...props }) =>
        React.createElement("button", { role: "switch", "aria-checked": checked, ...props }, children),
      SwitchThumb: () => null,
    };
  }
  if (request === "skytrack-ui/button") return { Button };
  if (request === "skytrack-ui/alert") {
    return {
      Alert: ({ children, ...props }) => React.createElement("div", { role: "alert", ...props }, children),
      AlertDescription: ({ children }) => React.createElement("p", null, children),
      AlertTitle: ({ children }) => React.createElement("strong", null, children),
    };
  }
  if (request === "skytrack-ui/dialog") {
    return {
      Dialog: ({ open, children }) => (open ? React.createElement("div", { "data-slot": "dialog" }, children) : null),
      DialogBackdrop: () => null,
      DialogDescription: ({ children }) => React.createElement("p", null, children),
      DialogFooter: ({ children }) => React.createElement("footer", null, children),
      DialogHeader: ({ children }) => React.createElement("header", null, children),
      DialogPopup: ({ children, ...props }) => React.createElement("section", props, children),
      DialogPortal: Fragment,
      DialogTitle: ({ children }) => React.createElement("h2", null, children),
    };
  }
  if (request === "skytrack-ui/menu") {
    return {
      Menu: Fragment,
      MenuItem: ({ children, ...props }) => React.createElement("button", { role: "menuitem", ...props }, children),
      MenuPopup: Fragment,
      MenuPortal: Fragment,
      MenuPositioner: Fragment,
      MenuSeparator: () => React.createElement("hr"),
      MenuTrigger: ({ render, children, ...props }) =>
        render ? React.cloneElement(render, props, children) : React.createElement("button", props, children),
    };
  }
  if (request === "skytrack-ui/progress") {
    return {
      Progress: ({ children }) => React.createElement("div", null, children),
      ProgressIndicator: () => null,
      ProgressTrack: ({ children }) => React.createElement("div", null, children),
    };
  }
  if (request === "skytrack-ui/split-button") {
    return {
      SplitButton: Fragment,
      SplitButtonAction: ({ children, ...props }) => React.createElement("button", props, children),
      SplitButtonTrigger: (props) => React.createElement("button", props),
    };
  }
  if (request === "skytrack-ui/tabs") {
    return {
      TabsList: ({ children, ...props }) => React.createElement("div", { role: "tablist", ...props }, children),
      TabsTab: ({ children, ...props }) => React.createElement("button", { role: "tab", ...props }, children),
    };
  }
  if (request === "skytrack-ui/toolbar") {
    return {
      Toolbar: ({ children, orientation, ...props }) =>
        React.createElement("div", { role: "toolbar", "data-orientation": orientation, ...props }, children),
      ToolbarButton: ({ children, size, ...props }) =>
        React.createElement("button", { "data-size": size, ...props }, children),
      ToolbarGroup: Fragment,
      ToolbarSeparator: (props) => React.createElement("hr", { "data-slot": "toolbar-separator", ...props }),
    };
  }
  if (request === "skytrack-ui/badge") {
    return {
      Badge: ({ count, status, title }) =>
        React.createElement("span", { "data-slot": "badge", "data-status": status, title }, count),
    };
  }
  if (request === "skytrack-ui/avatar") {
    return {
      Avatar: ({ children, ...props }) => React.createElement("span", { "data-slot": "avatar", ...props }, children),
      AvatarFallback: ({ children }) => React.createElement("span", { "data-slot": "avatar-fallback" }, children),
    };
  }
  if (request === "skytrack-ui/separator") {
    return { Separator: (props) => React.createElement("hr", { "data-slot": "separator", ...props }) };
  }
  if (request === "skytrack-ui/breadcrumb") {
    return {
      Breadcrumb: ({ children }) => React.createElement("nav", null, children),
      BreadcrumbItem: ({ children }) => React.createElement("li", null, children),
      BreadcrumbLink: ({ render, children, ...props }) =>
        render ? React.cloneElement(render, props, children) : React.createElement("a", props, children),
      BreadcrumbList: ({ children }) => React.createElement("ol", null, children),
      BreadcrumbPage: ({ children }) => React.createElement("span", null, children),
      BreadcrumbSeparator: () => React.createElement("span", null, "/"),
    };
  }
  if (request === "skytrack-ui/card") {
    return {
      Card: ({ children }) => React.createElement("section", null, children),
      CardContent: ({ children }) => React.createElement("div", null, children),
      CardHeader: ({ children }) => React.createElement("header", null, children),
      CardHeading: ({ children }) => React.createElement("div", null, children),
      CardTitle: ({ children }) => React.createElement("h3", null, children),
      CardToolbar: ({ children }) => React.createElement("div", null, children),
    };
  }
  if (request === "skytrack-ui/data-table") {
    return {
      DataTable: ({ columns, data }) =>
        React.createElement(
          "table",
          { "data-testid": "missions-data-table" },
          React.createElement(
            "tbody",
            null,
            data.map((row) =>
              React.createElement(
                "tr",
                { key: row.id },
                columns.map((col, idx) =>
                  React.createElement(
                    "td",
                    { key: col.id ?? col.accessorKey ?? idx },
                    col.cell ? col.cell({ row: { original: row } }) : row[col.accessorKey],
                  ),
                ),
              ),
            ),
          ),
        ),
    };
  }
  if (request === "skytrack-ui/field") {
    return {
      FieldControl: (props) => React.createElement("input", props),
      FieldDescription: ({ children, ...props }) =>
        React.createElement("p", { "data-slot": "field-description", ...props }, children),
      FieldLabel: ({ children }) => React.createElement("label", null, children),
      FieldRoot: ({ children }) => React.createElement("div", null, children),
    };
  }
  if (request === "skytrack-ui/slider") {
    return {
      Slider: ({ children }) => React.createElement("div", null, children),
      SliderControl: ({ children }) => React.createElement("div", null, children),
      SliderIndicator: () => null,
      SliderThumb: () => null,
      SliderTrack: ({ children }) => React.createElement("div", null, children),
    };
  }
  return loadModule.call(this, request, ...args);
};

require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const { WorldStatusBadge } = require("../src/features/library/worlds/world-status-badge.tsx");
const { WorkbenchLeftRail, WorkbenchTopBar } = require("../src/ui/layout/workbench-chrome.tsx");
const {
  WorldCalibrationOverviewPanel,
} = require("../src/features/library/worlds/world-calibration-overview-panel.tsx");
const { WorldCalibrationGroundPanel } = require("../src/features/library/worlds/world-calibration-ground-panel.tsx");
const {
  WorldCalibrationLocationPanel,
} = require("../src/features/library/worlds/world-calibration-location-panel.tsx");
const { WorldCalibrationScalePanel } = require("../src/features/library/worlds/world-calibration-scale-panel.tsx");
const { WorldOriginMapPicker } = require("../src/features/library/worlds/world-origin-map-picker.tsx");
const { WorldCalibrationSpawnPanel } = require("../src/features/library/worlds/world-calibration-spawn-panel.tsx");
const { parseWorldOriginQuery } = require("../src/features/library/worlds/world-origin-map-math.ts");
const { WorldCalibrationLeftRail } = require("../src/features/library/worlds/world-calibration-left-rail.tsx");
const {
  WorldCalibrationTopNavigation,
} = require("../src/features/library/worlds/world-calibration-top-navigation.tsx");
const { CompassDial } = require("../src/ui/components/compass-dial.tsx");
const { WorldEditorViewportOverlays } = require("../src/features/library/worlds/world-editor-viewport-overlays.tsx");
const { WorldSyncDialog } = require("../src/features/library/worlds/world-sync-dialog.tsx");

test("WorldStatusBadge renders Ready, Failed, and Reconstructing states", () => {
  const ready = renderToStaticMarkup(React.createElement(WorldStatusBadge, { status: "Registered" }));
  assert.match(ready, />Ready</);
  assert.match(ready, /data-status="success"/);

  const reconstructing = renderToStaticMarkup(
    React.createElement(WorldStatusBadge, { status: "Draft", reconstructionJobStatus: "running" }),
  );
  assert.match(reconstructing, />Reconstructing</);
  assert.match(reconstructing, /data-status="processing"/);

  const failed = renderToStaticMarkup(
    React.createElement(WorldStatusBadge, { status: "Draft", reconstructionJobStatus: "failed" }),
  );
  assert.match(failed, />Failed</);
  assert.match(failed, /data-status="error"/);
});

test("WorkbenchTopBar includes a vertical separator and Avatar by default", () => {
  const markup = renderToStaticMarkup(
    React.createElement(WorkbenchTopBar, {
      actions: React.createElement("button", null, "Export"),
    }),
  );
  assert.match(markup, /data-slot="separator"/);
  assert.match(markup, /data-testid="workbench-topbar-avatar"/);
  assert.match(markup, />T</);

  const railMarkup = renderToStaticMarkup(
    React.createElement(WorkbenchLeftRail, { width: 68 }, React.createElement("div", null, "Overview")),
  );
  assert.match(railMarkup, /--workbench-left-rail-width:68px/);
  assert.match(railMarkup, /w-\[var\(--workbench-left-rail-width\)\]/);
});

test("WorldCalibrationOverviewPanel displays shared status, source sync icon, open folder, and mission open action", () => {
  const baseWorld = {
    id: "w-1",
    workspaceId: "ws-1",
    name: "Test World",
    location: "Shelbyville, TN",
    status: "Registered",
    sourceType: "none",
    sourceMissionId: "",
    sourceMissionLabel: "",
    sourceFlightReference: "",
    reconstructionReference: "",
    note: "",
    glbFileName: "site.glb",
    glbFileSize: 1000000,
    syncStatus: "synced",
    sharedToWorkspace: true,
    ownerName: "Tuan Trinh",
  };
  const params = {
    groundOffsetZ: 0,
    groundTiltDeg: 0,
    spawnM: { x: 0, y: 0, z: 0 },
    spawnHasCollision: true,
    scale: 1,
    bboxM: { x: 10, y: 10, z: 5 },
    flatGroundCollisionOnly: false,
    geo: { lat: 10.8231, lon: 106.6297, altM: 4, northDeg: 0 },
  };
  const markup = renderToStaticMarkup(
    React.createElement(WorldCalibrationOverviewPanel, {
      step: "overview",
      world: { ...baseWorld, ownerName: "You" },
      currentUserName: "Tuan Trinh",
      params,
      baseline: params,
      revisions: [],
      missions: [{ id: "m-1", name: "Roof Flight", project: "Inspection", projectId: "p-1" }],
      collision: true,
      scalePoints: [],
      scalePointTarget: 0,
      realDistance: 10,
      manualScaleFactor: false,
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onOpenMission: () => {},
      onOpenProject: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );

  assert.match(markup, /Shared to workspace/);
  assert.match(markup, /Synced to SkyTrack Cloud/);
  assert.match(markup, /Tuan Trinh \(Me\)/);
  assert.match(markup, />T</);
  assert.match(markup, /data-testid="world-open-folder"/);
  assert.match(markup, /ENU · Heading 0°/);
  assert.match(markup, /10\.8231, 106\.6297 · 4\.0 m/);
  assert.match(markup, /data-testid="world-mission-open-project-m-1"/);
});

test("WorldCalibrationTopNavigation and WorldSyncDialog unify workspace sync UX", () => {
  const localWorld = {
    id: "w-local",
    workspaceId: "ws-1",
    name: "Local World",
    location: "",
    status: "Registered",
    sourceType: "none",
    sourceMissionId: "",
    sourceMissionLabel: "",
    sourceFlightReference: "",
    reconstructionReference: "",
    note: "",
    glbFileName: "site.glb",
    glbFileSize: 1024,
    syncStatus: "local",
    sharedToWorkspace: false,
  };
  const topNavMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationTopNavigation, {
      world: localWorld,
      dirty: false,
      saving: false,
      onBackToWorlds: () => {},
      onEditName: () => {},
      onDeleteWorld: () => {},
      onExportModel: () => {},
      onExportSdf: () => {},
      onSync: () => {},
    }),
  );
  assert.match(topNavMarkup, /data-variant="outline"[^>]*data-testid="world-topbar-sync"/);
  assert.match(topNavMarkup, /Sync to Workspace/);
  assert.doesNotMatch(topNavMarkup, /Sync to Cloud/);
  assert.doesNotMatch(topNavMarkup, /Share to workspace/);
  assert.doesNotMatch(topNavMarkup, /aria-label="Undo"/);
  assert.doesNotMatch(topNavMarkup, />Save</);

  const dialogMarkup = renderToStaticMarkup(
    React.createElement(WorldSyncDialog, {
      open: true,
      world: localWorld,
      worlds: [localWorld],
      persist: () => true,
      onClose: () => {},
    }),
  );
  assert.match(dialogMarkup, /Sync to Workspace/);
  assert.match(dialogMarkup, /Visible to workspace members/);
  assert.match(dialogMarkup, /<div role="alert"><svg data-icon="phosphor"[^>]*><\/svg><div class="grid gap-1">/);

  const railParams = {
    groundOffsetZ: 0,
    groundTiltDeg: 0,
    spawnM: { x: 0, y: 0, z: 0 },
    spawnHasCollision: true,
    scale: 1,
    bboxM: { x: 10, y: 10, z: 5 },
    flatGroundCollisionOnly: false,
  };
  const leftRailMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationLeftRail, {
      step: "ground",
      params: railParams,
      baseline: railParams,
      canUndo: true,
      canRedo: false,
      onUndo: () => {},
      onRedo: () => {},
    }),
  );
  assert.match(leftRailMarkup, /data-testid="world-step-ground"/);
  assert.match(leftRailMarkup, /data-testid="world-step-location"/);
  assert.match(leftRailMarkup, />Take off</);
  assert.match(
    leftRailMarkup,
    /role="toolbar"[^>]*data-orientation="vertical"[^>]*class="border-0 bg-transparent p-0"/,
  );
  assert.match(leftRailMarkup, /data-size="icon"[^>]*aria-label="Undo"/);
  assert.match(leftRailMarkup, /data-size="icon"[^>]*aria-label="Redo"/);

  const idleLeftRailMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationLeftRail, {
      step: "location",
      params: railParams,
      baseline: railParams,
      canUndo: false,
      canRedo: false,
      onUndo: () => {},
      onRedo: () => {},
    }),
  );
  assert.doesNotMatch(idleLeftRailMarkup, /role="toolbar"/);

  const overviewLeftRailMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationLeftRail, {
      step: "overview",
      params: railParams,
      baseline: railParams,
      canUndo: true,
      canRedo: false,
      onUndo: () => {},
      onRedo: () => {},
    }),
  );
  assert.doesNotMatch(overviewLeftRailMarkup, /role="toolbar"/);

  const dialMarkup = renderToStaticMarkup(
    React.createElement(CompassDial, {
      heading: 0,
      interactive: true,
      onOrbitBy: () => {},
      onOrbitEnd: () => {},
      onResetNorth: () => {},
    }),
  );
  assert.match(dialMarkup, /data-testid="world-compass-dial"/);
  assert.match(dialMarkup, />N</);
  assert.match(dialMarkup, />000°</);

  const southDialMarkup = renderToStaticMarkup(
    React.createElement(CompassDial, {
      heading: Math.PI,
      interactive: true,
      onOrbitBy: () => {},
      onOrbitEnd: () => {},
      onResetNorth: () => {},
    }),
  );
  assert.match(southDialMarkup, />S</);
  assert.match(southDialMarkup, />180°</);

  const locationMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationLocationPanel, {
      step: "location",
      world: {
        id: "w-1",
        workspaceId: "ws-1",
        name: "Test",
        location: "",
        status: "Registered",
        sourceType: "none",
        sourceMissionId: "",
        sourceMissionLabel: "",
        sourceFlightReference: "",
        reconstructionReference: "",
        note: "",
      },
      params: railParams,
      baseline: railParams,
      revisions: [],
      missions: [],
      collision: true,
      scalePoints: [],
      scalePointTarget: 0,
      realDistance: 10,
      manualScaleFactor: false,
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );
  assert.match(locationMarkup, /Latitude/);
  assert.match(locationMarkup, /Longitude/);
  assert.match(locationMarkup, /Altitude \(AMSL\)/);
  assert.match(locationMarkup, /Locate on 2D map/);
  assert.match(locationMarkup, /data-testid="world-origin-map-toggle"/);
  assert.match(locationMarkup, /North alignment/);
  assert.match(
    locationMarkup,
    /data-slot="field-description"[^>]*>Rotates the 3D World around the vertical axis to align true north\.</,
  );
  assert.doesNotMatch(locationMarkup, /Scale factor/);
  assert.doesNotMatch(locationMarkup, /Model offset/);

  const scaleMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationScalePanel, {
      step: "scale",
      params: railParams,
      baseline: railParams,
      revision: 1,
      world: {
        id: "w-1",
        code: "W-1",
        name: "World 1",
        sourceType: "glb",
        sourceLabel: "world.glb",
        filePath: "/tmp/world.glb",
        status: "Registered",
        updatedAt: "",
        activeRevision: 1,
        revisions: [],
      },
      missions: [],
      collision: true,
      scalePoints: [],
      scalePointTarget: 0,
      realDistance: 10,
      manualScaleFactor: false,
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );
  assert.match(scaleMarkup, /Measure on 3D model/);
  assert.match(scaleMarkup, /Not calculated/);
  assert.match(scaleMarkup, /data-testid="world-scale-pick"/);
  assert.match(scaleMarkup, /Real distance \(optional\)/);
  assert.match(scaleMarkup, /Scale factor/);
  assert.match(scaleMarkup, /Uniform scale/);
  assert.match(scaleMarkup, /min="0\.01"[^>]*max="100"/);
  assert.match(scaleMarkup, /aria-label="Uniform scale \(×\)"/);
  assert.match(
    scaleMarkup,
    /data-slot="field-description"[^>]*>Applied uniformly to X, Y and Z axes in the SDF pose\/scale parameters\.</,
  );

  const groundMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationGroundPanel, {
      step: "ground",
      params: railParams,
      baseline: railParams,
      revision: 1,
      world: {
        id: "w-1",
        code: "W-1",
        name: "World 1",
        sourceType: "glb",
        sourceLabel: "world.glb",
        filePath: "/tmp/world.glb",
        status: "Registered",
        updatedAt: "",
        activeRevision: 1,
        revisions: [],
      },
      missions: [],
      collision: true,
      scalePoints: [],
      scalePointTarget: 0,
      realDistance: 10,
      manualScaleFactor: false,
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );
  assert.match(groundMarkup, /Position/);
  assert.match(groundMarkup, /Height \(Z\)/);
  assert.match(groundMarkup, /Rotation/);
  assert.match(groundMarkup, /Tilt X/);
  assert.match(groundMarkup, /Tilt Y/);
  assert.match(groundMarkup, /Heading \(Z\)/);
  assert.match(groundMarkup, /Flatten to ground/);
  assert.match(groundMarkup, /Center on grid/);
  assert.match(groundMarkup, /data-testid="world-ground-center-grid"/);

  const appliedCollapsedMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationLocationPanel, {
      step: "location",
      params: railParams,
      baseline: railParams,
      revision: 1,
      world: {
        id: "w-1",
        code: "W-1",
        name: "World 1",
        sourceType: "glb",
        sourceLabel: "world.glb",
        filePath: "/tmp/world.glb",
        status: "Registered",
        updatedAt: "",
        activeRevision: 1,
        revisions: [],
      },
      appliedBasemapGeo: { lat: 36.19847, lon: -86.31224 },
      onApplyBasemap: () => {},
      missions: [],
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );
  assert.match(appliedCollapsedMarkup, /aria-checked="true"/);
  assert.doesNotMatch(appliedCollapsedMarkup, /2D map applied beneath 3D World/);

  const spawnMarkup = renderToStaticMarkup(
    React.createElement(WorldCalibrationSpawnPanel, {
      step: "spawn",
      params: railParams,
      baseline: railParams,
      revision: 1,
      world: {
        id: "w-1",
        code: "W-1",
        name: "World 1",
        sourceType: "glb",
        sourceLabel: "world.glb",
        filePath: "/tmp/world.glb",
        status: "Registered",
        updatedAt: "",
        activeRevision: 1,
        revisions: [],
      },
      missions: [],
      collision: false,
      scalePoints: [],
      scalePointTarget: 0,
      realDistance: 10,
      manualScaleFactor: false,
      onChange: () => {},
      onStep: () => {},
      onPickScalePoint: () => {},
      onRealDistanceChange: () => {},
      onManualScaleFactorChange: () => {},
      onOpenRevision: () => {},
      onCopyPath: () => {},
      onOpenFolder: () => {},
      onSave: () => {},
      onResetScale: () => {},
      dirty: false,
      saved: false,
      saving: false,
      saveError: "",
    }),
  );
  assert.match(spawnMarkup, /class="grid gap-1"/);
  assert.match(spawnMarkup, /No collision surface below takeoff/);
  assert.doesNotMatch(spawnMarkup, /Default spawn|Collision status/);

  assert.deepEqual(parseWorldOriginQuery("https://www.google.com/maps?q=36.19847,-86.31224"), {
    kind: "coords",
    lat: 36.19847,
    lon: -86.31224,
    zoom: undefined,
    source: "google-maps",
  });
  assert.deepEqual(
    parseWorldOriginQuery(
      "https://www.google.com/maps/place/Test/@36.19,-86.31,17z/data=!3m1!1e3!4m5!3m4!1s0x0:0x0!8m2!3d36.19847!4d-86.31224",
    ),
    {
      kind: "coords",
      lat: 36.19847,
      lon: -86.31224,
      zoom: 17,
      source: "google-maps",
    },
  );
  assert.deepEqual(parseWorldOriginQuery("https://www.openstreetmap.org/#map=16/36.19847/-86.31224"), {
    kind: "coords",
    lat: 36.19847,
    lon: -86.31224,
    zoom: 16,
    source: "osm",
  });
  assert.deepEqual(parseWorldOriginQuery("36.19847, -86.31224"), {
    kind: "coords",
    lat: 36.19847,
    lon: -86.31224,
    source: "coordinates",
  });
  assert.deepEqual(parseWorldOriginQuery("https://maps.app.goo.gl/abc123"), {
    kind: "short-google-link",
  });
  assert.equal(parseWorldOriginQuery("123 Main St, Lebanon"), null);

  const mapPickerMarkup = renderToStaticMarkup(
    React.createElement(WorldOriginMapPicker, {
      lat: 10.762622,
      lon: 106.660172,
      appliedGeo: null,
      onSelect: () => {},
      onApply: () => {},
    }),
  );
  assert.match(mapPickerMarkup, /data-position="start"/);
  assert.doesNotMatch(mapPickerMarkup, /data-testid="world-origin-search-submit"/);
  assert.match(mapPickerMarkup, /data-testid="world-origin-apply-map"/);
  assert.match(mapPickerMarkup, />Apply</);

  const overlaysMarkup = renderToStaticMarkup(
    React.createElement(WorldEditorViewportOverlays, {
      orientation: { heading: Math.PI, pitch: -0.5 },
      showCompassDial: true,
      scaleReading: { meters: 2, width: 96 },
      unitSystem: "metric",
      spawnPinRef: { current: null },
      onSnap: () => {},
      onOrbitBy: () => {},
      onOrbitEnd: () => {},
      onResetNorth: () => {},
      onZoomIn: () => {},
      onZoomOut: () => {},
      onReset: () => {},
      onTopDown: () => {},
    }),
  );
  assert.match(overlaysMarkup, /data-testid="world-compass-dial"/);
  assert.match(overlaysMarkup, /data-testid="world-viewport-scale"/);
  assert.match(overlaysMarkup, />2 m</);
});
