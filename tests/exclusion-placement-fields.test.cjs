const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");
const measurements = require("../src/shared/measurement-units.ts");

function loadComponent(unitSystem = "metric", capture) {
  const filename = path.resolve(__dirname, "../src/features/design/controls/exclusion-placement-fields.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "@/shared/measurement-units") return { ...measurements, useMeasurementSystem: () => unitSystem };
    if (request === "skytrack-ui/checkbox") {
      return {
        CheckboxRoot: (props) => {
          if (capture) capture.checkbox = props;
          return React.createElement("button", {
            type: "button",
            role: "checkbox",
            "aria-checked": props.indeterminate ? "mixed" : props.checked,
            disabled: props.disabled,
          });
        },
      };
    }
    if (request === "skytrack-ui/field") {
      return {
        FieldRoot: (props) => React.createElement("div", props, props.children),
        FieldLabel: (props) => React.createElement("label", props, props.children),
        FieldDescription: (props) => React.createElement("div", props, props.children),
      };
    }
    if (request === "./slider-field") {
      return (props) => {
        if (capture) capture.floor = props;
        return React.createElement("div", null, props.label);
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    loaded._compile(
      ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        fileName: filename,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      filename,
    );
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports.ExclusionPlacementFields;
}

function render(Component, props = {}) {
  return renderToStaticMarkup(
    React.createElement(Component, {
      mode: "surface",
      minimumGapM: 2,
      onModeChange() {},
      onMinimumGapChange() {},
      ...props,
    }),
  );
}

test("surface checkbox is checked and legacy checkbox is indeterminate", () => {
  const Component = loadComponent();
  const surface = render(Component);
  const offset = render(Component, { mode: "offset", floorAltitudeM: 7, onFloorAltitudeChange() {} });
  const legacy = render(Component, { mode: null });
  assert.match(surface, /Attach to surface/);
  assert.match(surface, /Base follows the ground surface\./);
  assert.match(surface, /aria-checked="true"/);
  assert.doesNotMatch(surface, /Floor altitude/);
  assert.match(offset, /aria-checked="false"/);
  assert.match(offset, /Floor altitude/);
  assert.match(offset, /Flat base at the floor altitude below or set on the ruler\./);
  assert.match(legacy, /aria-checked="mixed"/);
  assert.match(
    legacy,
    /Legacy zone\. Check to attach to the ground surface, or uncheck to set a flat floor altitude\./,
  );
  for (const markup of [surface, legacy]) {
    assert.doesNotMatch(markup, /Minimum gap|Pending waypoint|axis="[XYZ]"/);
  }
});

test("mode checkbox toggles between surface and offset", () => {
  const capture = {};
  const events = [];
  const Component = loadComponent("metric", capture);
  render(Component, { mode: null, onModeChange: (value) => events.push(value) });
  capture.checkbox.onCheckedChange(true);
  capture.checkbox.onCheckedChange(false);
  assert.deepEqual(events, ["surface", "offset"]);
});

test("Floor altitude accepts negative values in metric and imperial units", () => {
  const metricCapture = {};
  const metricUpdates = [];
  const Metric = loadComponent("metric", metricCapture);
  render(Metric, { mode: "offset", floorAltitudeM: 12.5, onFloorAltitudeChange: (value) => metricUpdates.push(value) });
  assert.equal(metricCapture.floor.value, 12.5);
  assert.equal(metricCapture.floor.min, -100);
  assert.equal(metricCapture.floor.step, 0.5);
  metricCapture.floor.onChange(-23.1);
  assert.deepEqual(metricUpdates, [-23.1]);

  const imperialCapture = {};
  const imperialUpdates = [];
  const Imperial = loadComponent("imperial", imperialCapture);
  render(Imperial, {
    mode: "offset",
    floorAltitudeM: 12.5,
    onFloorAltitudeChange: (value) => imperialUpdates.push(value),
  });
  assert.equal(imperialCapture.floor.unit, "ft");
  assert.ok(imperialCapture.floor.min < 0);
  assert.equal(imperialCapture.floor.step, 1);
  imperialCapture.floor.onChange(-75.8);
  assert.ok(imperialUpdates[0] < 0);
  assert.ok(Math.abs(imperialUpdates[0] + 23.1) < 0.1);
});

test("disabled state disables the checkbox and ignores floor updates", () => {
  const capture = {};
  const updates = [];
  const markup = render(loadComponent("metric", capture), {
    mode: "offset",
    disabled: true,
    onModeChange: (value) => updates.push(value),
    onFloorAltitudeChange: (value) => updates.push(value),
  });
  assert.match(markup, /disabled=""/);
  assert.equal(capture.checkbox.disabled, true);
  capture.checkbox.onCheckedChange(true);
  capture.floor.onChange(4);
  assert.deepEqual(updates, []);
});
