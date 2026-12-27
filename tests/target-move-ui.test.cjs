const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(__dirname, "../src");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");
const originalLoad = Module._load;
const Fragment = ({ children }) => React.createElement(React.Fragment, null, children);
const Button = ({ children, ...props }) => React.createElement("button", props, children);
const Icon = (props) => React.createElement("svg", props);
let numberFieldProps = [];
let sliderProps = [];
let sliderFieldProps = [];
let measurementSystem = "metric";
let panelProps;
Module._load = function (request, ...args) {
  if (request === "@phosphor-icons/react") return new Proxy({}, { get: () => Icon });
  if (request === "skytrack-ui/button") return { Button };
  if (request === "skytrack-ui/badge") return { Badge: ({ count }) => React.createElement("span", null, count) };
  if (request === "skytrack-ui/menu")
    return {
      Menu: Fragment,
      MenuItem: Button,
      MenuPopup: Fragment,
      MenuPortal: Fragment,
      MenuPositioner: Fragment,
      MenuSeparator: () => null,
      MenuSubmenuRoot: Fragment,
      MenuSubmenuTrigger: Button,
      MenuTrigger: Button,
    };
  if (request === "skytrack-ui/alert")
    return {
      Alert: ({ children }) => React.createElement("div", null, children),
      AlertDescription: ({ children }) => React.createElement("p", null, children),
    };
  if (request === "skytrack-ui/field")
    return {
      FieldRoot: ({ children, orientation, ...props }) =>
        React.createElement("div", { ...props, "data-orientation": orientation }, children),
      FieldLabel: ({ children, ...props }) => React.createElement("label", props, children),
    };
  if (request === "skytrack-ui/number-field")
    return {
      NumberField: ({ children, ...props }) => {
        numberFieldProps.push(props);
        return React.createElement("div", props, children);
      },
      NumberFieldGroup: ({ children, showSteppers: _showSteppers, ...props }) =>
        React.createElement("div", props, children),
      NumberFieldInput: (props) => React.createElement("input", props),
    };
  if (request === "skytrack-ui/slider")
    return {
      Slider: (props) => {
        sliderProps.push(props);
        return React.createElement("div", { "data-slider-value": props.value });
      },
      SliderControl: Fragment,
      SliderIndicator: () => null,
      SliderThumb: (props) => React.createElement("span", props),
      SliderTrack: Fragment,
    };
  if (request === "@/ui/components/sky-tooltip") return { SkyTooltip: Fragment };
  if (request === "@/ui/components/custom-icons")
    return { ExclusionIcon: Icon, InclusionIcon: Icon, AirplaneLandingSplashIcon: Icon };
  if (request === "@/ui/components/icons") return { AreaIcon: Icon };
  if (request === "@/domain/mission-model")
    return { getAreaScanSpacingM: () => 6, zoneKindOf: (zone) => zone.zoneKind };
  if (request === "@/shared/measurement-units")
    return {
      useMeasurementSystem: () => measurementSystem,
      formatDistance: (value) => `${value} m`,
      distanceToDisplay: (value, units) => (units === "imperial" ? value * 3.28084 : value),
      distanceFromDisplay: (value, units) => (units === "imperial" ? value / 3.28084 : value),
      distanceUnit: (units) => (units === "imperial" ? "ft" : "m"),
    };
  if (request === "@/features/design/controls/inspector-field")
    return {
      InspectorField: ({ label, orientation, children }) =>
        React.createElement(
          "div",
          { "data-orientation": orientation },
          React.createElement("label", null, label),
          children,
        ),
    };
  if (request === "@/ui/layout/inspector-subpage-layout")
    return {
      InspectorSubpageLayout: (props) => {
        panelProps = props;
        const { title, headerExtra, footer, children, onSubmit, onCancel, ...formProps } = props;
        return React.createElement("form", { ...formProps, onSubmit, onCancel }, title, headerExtra, children, footer);
      },
      InspectorSubpageFooter: ({ children }) => React.createElement("footer", null, children),
    };
  if (request.startsWith("@/")) return originalLoad.call(this, path.join(root, request.slice(2)), ...args);
  return originalLoad.call(this, request, ...args);
};
require.extensions[".tsx"] = (module, filename) => {
  const ts = require("typescript");
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};
require.extensions[".ts"] = require.extensions[".tsx"];
const SliderField = require("../src/features/design/controls/slider-field.tsx").default;
const originalLoadWithSliderField = Module._load;
Module._load = function (request, ...args) {
  if (request === "@/features/design/controls/slider-field")
    return {
      __esModule: true,
      default: (props) => {
        sliderFieldProps.push(props);
        return React.createElement(SliderField, props);
      },
    };
  return originalLoadWithSliderField.call(this, request, ...args);
};
const AreaEditPanel = require("../src/features/design/panels/area-edit-panel.tsx").AreaEditPanel;
const { RouteSequenceCardHeader } = require("../src/features/design/sequence/route-sequence-card-header.tsx");
const AvoidInspectorCard = require("../src/features/design/panels/avoid-inspector-card.tsx").default;
const { FlightZoneCard } = require("../src/features/design/panels/flight-zone-card.tsx");
const { MoveTargetPanel } = require("../src/features/design/panels/move-target-panel.tsx");

const zone = {
  id: "z1",
  label: "North zone",
  points: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ],
  heightM: 10,
  clearanceM: 2,
  type: "obstacle",
};
test("route menu exposes Move route", () => {
  const markup = renderToStaticMarkup(
    React.createElement(RouteSequenceCardHeader, {
      route: { id: "r1", label: "Survey" },
      routeIndex: 0,
      routeLength: 0,
      collapsed: false,
      onToggleCollapsed() {},
      onDeleteRoute() {},
      onEditRoute() {},
      onMoveRoute() {},
      onInsertActionAt() {},
    }),
  );
  assert.match(markup, /Move route/);
});
test("area menu exposes Move area and area card forwards optional handler", () => {
  const area = source("features/design/sequence/area-inspector-card.tsx");
  assert.match(area, /Move area/);
  assert.match(area, /onMove \? <MenuItem onClick=\{onMove\}>Move area/);
});
test("avoid and flight zone cards render Move buttons only when onMove is passed", () => {
  for (const [Component, props] of [
    [AvoidInspectorCard, { zone, onEdit() {}, onDelete() {} }],
    [FlightZoneCard, { zone: { ...zone, zoneKind: "inclusion" }, onDelete() {} }],
    [FlightZoneCard, { zone: { ...zone, zoneKind: "noLanding" }, onDelete() {} }],
  ]) {
    const without = renderToStaticMarkup(React.createElement(Component, props));
    assert.doesNotMatch(without, /aria-label="Move/);
    const withMove = renderToStaticMarkup(React.createElement(Component, { ...props, onMove() {} }));
    assert.match(withMove, /aria-label="Move/);
  }
});
test("design panel dispatches semantic kinds from Route, Area, Exclusion, Inclusion, and No Landing cards", () => {
  const panel = source("features/design/design-panel.tsx");
  const actions = source("features/design/use-target-move-actions.ts");
  assert.match(panel, /onMoveRoute=\{\(route\) => startMoveTarget\(\{ kind: "route", id: route\.id \}\)\}/);
  assert.match(panel, /onMoveArea=\{\(area\) => startMoveTarget\(\{ kind: "area", id: area\.id \}\)\}/);
  assert.match(panel, /onMove=\{\(\) => startMoveTarget\(\{ kind: "avoid", id: zone\.id \}\)\}/);
  assert.match(
    panel,
    /const startMoveZone = \(zone:[\s\S]*?startMoveTarget\(\{ kind: zoneKindOf\(zone\) === "noLanding" \? "noLanding" : "inclusion", id: zone\.id \}\)/,
  );
  assert.match(panel, /onMove=\{\(\) => startMoveZone\(zone\)\}/);
  assert.match(
    actions,
    /movingTarget\?\.kind === "avoid"\s*\? "zone"[\s\S]*?movingTarget\?\.kind === "inclusion"\s*\? "inclusion zone"[\s\S]*?movingTarget\?\.kind === "noLanding"\s*\? "no-landing zone"/,
  );
});
test("starting Move clears active Route edit state and Move completion cannot reopen it", () => {
  const routeEdit = source("features/design/use-route-edit-actions.ts");
  const panel = source("features/design/design-panel.tsx");
  const moveActions = source("features/design/use-target-move-actions.ts");
  assert.match(routeEdit, /const clearRouteEditState = \(\) => setEditingRouteId\(null\)/);
  assert.doesNotMatch(
    routeEdit.match(/const clearRouteEditState = \(\) => ([^;]+);/)[1],
    /onCancelPreview|onDetailEditStateChange/,
  );
  assert.match(panel, /routeEdit\.clearRouteEditState\(\);[\s\S]*?move\.startMoveTarget\(target\)/);
  assert.match(moveActions, /const finish = \(\) => \([\s\S]*?setMovingTarget\(null\)/);
  assert.match(moveActions, /const cancelMoveTarget = \(\) => \([\s\S]*?finish\(\)\)/);
  assert.match(moveActions, /input\.onCommitPreview\(resolved\.mission[\s\S]*?finish\(\)/);
});
test("MoveTargetPanel renders offset sliders in metric and imperial units and forwards changes", () => {
  for (const [units, displayUnit, factor, expectedStep] of [
    ["metric", "m", 1, 0.1],
    ["imperial", "ft", 3.28084, 0.5],
  ]) {
    measurementSystem = units;
    numberFieldProps = [];
    sliderProps = [];
    sliderFieldProps = [];
    const calls = [];
    const move = {
      movingTarget: { kind: "route", id: "r1" },
      kindLabel: "route",
      moveOffset: { x: 275, y: -40 },
      moveError: null,
      setMoveOffset: (offset) => calls.push(["offset", offset]),
      applyMoveOffset: (offset) => calls.push(["apply", offset]),
      cancelMoveTarget: () => calls.push(["cancel"]),
      commitMoveTarget: () => calls.push(["commit"]),
    };
    const element = React.createElement(MoveTargetPanel, {
      mission: { routes: [{ id: "r1", label: "Survey" }] },
      move,
    });
    const markup = renderToStaticMarkup(element);
    for (const label of ["Offset X", "Offset Y", "Cancel", "Save changes"]) assert.match(markup, new RegExp(label));
    assert.match(
      markup,
      /Drag the highlighted item to move horizontally, drag empty space to orbit, right-drag to pan, or adjust the X \/ Y sliders\./,
    );
    assert.equal((markup.match(/data-orientation="vertical"/g) || []).length, 2);
    assert.equal(sliderProps.length, 2);
    assert.deepEqual(
      sliderFieldProps.map(({ label, min, max, step, unit }) => ({ label, min, max, step, unit })),
      [
        { label: "Offset X", min: -300 * factor, max: 300 * factor, step: expectedStep, unit: displayUnit },
        { label: "Offset Y", min: -100 * factor, max: 100 * factor, step: expectedStep, unit: displayUnit },
      ],
    );
    assert.equal(sliderProps[0].min, -300 * factor);
    assert.equal(sliderProps[0].max, 300 * factor);
    assert.equal(sliderProps[1].min, -100 * factor);
    assert.equal(sliderProps[1].max, 100 * factor);
    assert.equal(sliderProps[0].step, expectedStep);
    assert.equal(sliderProps[1].step, expectedStep);
    assert.equal((markup.match(new RegExp(`>${displayUnit}<\\/span>`, "g")) || []).length, 2);

    sliderProps[0].onValueChange(280 * factor);
    sliderProps[1].onValueChange(-45 * factor);
    assert.deepEqual(calls, [
      ["offset", { x: 280, y: -40 }],
      ["offset", { x: 275, y: -45 }],
    ]);
    panelProps.onSubmit({ preventDefault() {} });
    assert.equal(calls.at(-1)[0], "commit");
    const footerRendered = panelProps.footer.type(panelProps.footer.props);
    const footerButton = find(footerRendered, (node) => node.type === Button && node.props.children === "Cancel");
    footerButton.props.onClick();
    assert.equal(calls.at(-1)[0], "cancel");
  }
});
test("AreaEditPanel renders Orientation with the degree symbol", () => {
  measurementSystem = "metric";
  sliderProps = [];
  sliderFieldProps = [];
  const markup = renderToStaticMarkup(
    React.createElement(AreaEditPanel, {
      draft: { id: "a1", label: "Survey area", points: [], orientationDeg: 45, lineSpacingM: 6, paddingM: 0 },
      onDraftChange() {},
      onCancel() {},
      onCommit() {},
    }),
  );
  const orientation = sliderFieldProps.find((props) => props.label === "Orientation");
  assert.equal(orientation?.unit, "°");
  assert.match(markup, />°<\/span>/);
  assert.doesNotMatch(markup, /degrees/);
});

function find(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = find(child, predicate);
    if (found) return found;
  }
  return null;
}
test("design panel removes bg-background and stays within 420 lines", () => {
  const panel = source("features/design/design-panel.tsx");
  assert.doesNotMatch(panel, /min-h-0 bg-background/);
  assert.ok(panel.split("\n").length - 1 <= 420);
});
test("useTargetMoveActions reads latest ref in move/flush/resolve and invalidates stale async resolutions", () => {
  const actions = source("features/design/use-target-move-actions.ts");
  assert.match(actions, /const \{ movingTarget: target, mission, worldType, onPreviewMission \} = currentRef\.current/);
  assert.match(
    actions,
    /translateMissionTargetXY\(baseMissionRef\.current, target, currentOffset\.x, currentOffset\.y\)/,
  );
  assert.match(actions, /onDragStart = \(\) => \(\s*resolveSeqRef\.current\+\+/);
  assert.match(actions, /setMoveOffset = [\s\S]*?resolveSeqRef\.current\+\+/);
});
