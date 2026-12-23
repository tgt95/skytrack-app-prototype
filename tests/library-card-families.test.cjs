const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolveFilename.call(this, request.replace(/\?(?:raw|url)$/, ""), ...args);
};

const Fragment = ({ children }) => React.createElement(React.Fragment, null, children);
const renderSlot = (props) => {
  const { render, children, ...rest } = props;
  return render ? React.cloneElement(render, rest, children) : React.createElement("span", rest, children);
};
const Button = ({ children, ...props }) => React.createElement("button", props, children);
const MenuItem = ({ children, ...props }) => React.createElement("button", props, children);

const loadModule = Module._load;
Module._load = function (request, ...args) {
  if (request === "@/shared/dev-scenario-state") {
    return {
      DEV_SCENARIO_IDS: { libraryEmptyState: "library-empty-state" },
      useDevRouteScenarioEnabled: () => false,
      useDevScenarioEnabled: () => false,
    };
  }
  if (request === "@/ui/components/sky-tooltip") {
    return { SkyTooltip: Fragment };
  }
  if (request === "@phosphor-icons/react") {
    const Icon = (props) => React.createElement("svg", props);
    return new Proxy(
      { __esModule: true },
      {
        get: (target, key) => (key === "__esModule" ? true : Icon),
      },
    );
  }
  if (request === "skytrack-ui/button") return { Button };
  if (request === "skytrack-ui/card") {
    return {
      Card: ({ as: Tag = "div", children, ...props }) => React.createElement(Tag, props, children),
    };
  }
  if (request === "skytrack-ui/context-menu") {
    return {
      ContextMenu: Fragment,
      ContextMenuItem: MenuItem,
      ContextMenuPopup: Fragment,
      ContextMenuPortal: Fragment,
      ContextMenuPositioner: Fragment,
      ContextMenuSeparator: () => React.createElement("hr"),
      ContextMenuTrigger: (props) => renderSlot({ ...props, "data-slot": "context-menu-trigger" }),
    };
  }
  if (request === "skytrack-ui/menu") {
    return {
      Menu: Fragment,
      MenuItem,
      MenuPopup: Fragment,
      MenuPortal: Fragment,
      MenuPositioner: Fragment,
      MenuSeparator: () => React.createElement("hr"),
      MenuTrigger: renderSlot,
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

for (const extension of [".svg", ".jpg", ".png", ".webp", ".glb"]) {
  require.extensions[extension] = (module) => {
    module.exports = extension === ".svg" ? "<svg />" : "test-thumbnail";
  };
}

const { emptyMission, snapshotOf } = require("../src/domain/mission-model.ts");
const { MissionCardSummary } = require("../src/features/library/cards/mission-card-summary.tsx");
const { LibraryCardFrame } = require("../src/features/library/cards/library-presentation.tsx");
const { WorldThumbnail } = require("../src/features/library/cards/world-thumbnail.tsx");
const { getMissionCardActions } = require("../src/features/library/cards/library-card-actions.ts");
const { getNameInitials } = require("../src/shared/name-initials.ts");

function missionCard(missionData, worldType = "2D") {
  return {
    id: "card-mission",
    name: "Card mission",
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    starred: true,
    shared: false,
    viewOnly: false,
    worldType,
    world: "Blank space",
    missionData,
  };
}

test("shared owner initials handle names and blank values", () => {
  assert.equal(getNameInitials("  Maya Nguyen "), "M");
  assert.equal(getNameInitials(""), "?");
});

test("LibraryCardFrame keeps Star, More, context-menu, and card content wiring", () => {
  const actions = [
    { id: "open", label: "Open", group: "primary", onSelect: () => {} },
    {
      id: "delete",
      label: "Delete",
      group: "destructive",
      destructive: true,
      onSelect: () => {},
    },
  ];
  const markup = renderToStaticMarkup(
    React.createElement(LibraryCardFrame, {
      label: "Card mission",
      testId: "ms-lib-mission-card-actions",
      title: "Card mission",
      metadata: React.createElement("span", null, "Mission details"),
      actions,
      starred: true,
      onToggleStar: () => {},
      onOpen: () => {},
    }),
  );

  assert.match(markup, /aria-pressed="true"/);
  assert.match(markup, /text-\(--favorite\)/);
  assert.match(markup, /data-testid="ms-lib-mission-card-actions-star"/);
  assert.match(markup, /data-testid="ms-lib-mission-card-actions-more"/);
  assert.match(markup, /aria-label="More actions for Card mission"/);
  assert.match(markup, /data-slot="context-menu-trigger"/);
  assert.match(markup, /Mission details/);
});

test("mission summaries use Area metrics when Area geometry exists", () => {
  const mission = emptyMission();
  mission.worldType = "2D";
  mission.areas = [
    {
      id: "area-1",
      label: "Area 1",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
    },
  ];
  mission.waypoints = [
    {
      id: "w1",
      x: 0,
      y: 0,
      z: 30,
      seq: 1,
      actions: [{ id: "a1", kind: "photo", label: "Photo capture" }],
    },
    { id: "w2", x: 100, y: 0, z: 30, seq: 2, actions: [] },
    { id: "w3", x: 100, y: 100, z: 30, seq: 3, actions: [] },
  ];

  const markup = renderToStaticMarkup(
    React.createElement(MissionCardSummary, {
      mission: {
        missionData: snapshotOf(mission),
        worldType: "2D",
      },
    }),
  );

  assert.match(markup, /data-testid="ms-lib-card-summary"/);
  assert.match(markup, /aria-label="1 ha"/);
  assert.match(markup, />1 ha</);
  assert.match(markup, /aria-label="3 waypoints"/);
  assert.match(markup, /aria-label="1 drone actions"/);
  assert.match(markup, /aria-label="1 total photos captured"/);
});

test("mission summaries use rounded route length without Area geometry", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.spawn = { x: 0, y: 0 };
  mission.takeoffAltM = 0;
  mission.returnHomeOnEnd = false;
  mission.waypoints = [
    { id: "w1", x: 0, y: 0, z: 0, seq: 1, actions: [] },
    { id: "w2", x: 100.4, y: 0, z: 0, seq: 2, actions: [] },
  ];

  const markup = renderToStaticMarkup(
    React.createElement(MissionCardSummary, {
      mission: {
        missionData: snapshotOf(mission),
        worldType: "3D",
      },
    }),
  );

  assert.match(markup, /aria-label="100 m"/);
  assert.match(markup, />100 m</);
  assert.doesNotMatch(markup, /square meters/);
});

test("mission card action definitions keep open first and omit edits for view-only cards", () => {
  const calls = [];
  const mission = {
    ...missionCard(undefined),
    id: "mission-1",
    viewOnly: false,
  };
  const handlers = {
    openMission: (...args) => calls.push(["open", ...args]),
    toggleStar: (...args) => calls.push(["star", ...args]),
    renameMission: (...args) => calls.push(["rename", ...args]),
    cloneMission: (...args) => calls.push(["clone", ...args]),
    shareMission: (...args) => calls.push(["share", ...args]),
    deleteMission: (...args) => calls.push(["delete", ...args]),
  };
  const actions = getMissionCardActions("project-1", "Project", mission, handlers);

  assert.deepEqual(
    actions.map(({ id, group }) => [id, group]),
    [
      ["open", "primary"],
      ["star", "common"],
      ["rename", "common"],
      ["clone", "common"],
      ["share", "common"],
      ["delete", "destructive"],
    ],
  );
  actions[0].onSelect();
  actions[1].onSelect();
  assert.deepEqual(calls, [
    ["open", "project-1", "Project", "mission-1"],
    ["star", "project-1", "mission-1"],
  ]);

  const readOnlyActions = getMissionCardActions("project-1", "Project", { ...mission, viewOnly: true }, handlers);
  assert.deepEqual(
    readOnlyActions.map(({ id }) => id),
    ["open"],
  );
});

test("WorldThumbnail renders on bg-muted surface with an accessible preview action", () => {
  const markup = renderToStaticMarkup(
    React.createElement(WorldThumbnail, {
      assetId: "bundled-world-750-railroad-ave",
      worldName: "750 Railroad Ave",
      onPreview: () => {},
    }),
  );

  assert.match(markup, /\bbg-muted\b/);
  assert.match(markup, /data-testid="ms-lib-world-thumbnail-bundled-world-750-railroad-ave"/);
  assert.match(markup, /Open 3D preview/);

  const reconstructingMarkup = renderToStaticMarkup(
    React.createElement(WorldThumbnail, {
      worldName: "Stonebridge Clubhouse · Reconstructing",
      status: { label: "Reconstructing", severity: "info", tip: "Reconstructing 3D world from media" },
      onPreview: () => {},
    }),
  );
  assert.match(reconstructingMarkup, /data-testid="ms-lib-world-status"/);
  assert.match(reconstructingMarkup, /\bbg-info-subtle\b/);
  assert.match(reconstructingMarkup, /\btext-info\b/);
  assert.match(reconstructingMarkup, /\babsolute top-2 left-2\b/);
  assert.match(reconstructingMarkup, />Reconstructing</);
});
