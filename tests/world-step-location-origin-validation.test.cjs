const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");
require("./register-typescript.cjs");

function loadLocationModule(hookReact) {
  const filename = path.resolve(__dirname, "../src/features/library/create-wizard/world-step-location.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "react" && hookReact) return hookReact;
    if (request === "skytrack-ui/button") {
      return { Button: ({ children, ...props }) => React.createElement("button", props, children) };
    }
    if (request === "skytrack-ui/field") {
      return {
        FieldRoot: ({ children, invalid, name }) =>
          React.createElement("div", { "data-field": name, "data-invalid": invalid ? "true" : "false" }, children),
        FieldLabel: ({ children }) => React.createElement("label", null, children),
        FieldDescription: ({ children }) => React.createElement("div", null, children),
        FieldError: ({ children }) => React.createElement("p", { role: "alert" }, children),
      };
    }
    if (request === "skytrack-ui/input") {
      return { Input: (props) => React.createElement("input", props) };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    loaded._compile(
      ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
        fileName: filename,
      }).outputText,
      filename,
    );
  } finally {
    Module._load = originalLoad;
  }

  return loaded.exports;
}

function createHookHarness() {
  const states = [];
  const dependencies = [];
  let cursor = 0;
  return {
    react: {
      useState(initialValue) {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initialValue === "function" ? initialValue() : initialValue;
        return [
          states[index],
          (nextValue) => {
            states[index] = typeof nextValue === "function" ? nextValue(states[index]) : nextValue;
          },
        ];
      },
      useRef(initialValue) {
        const index = cursor++;
        if (!(index in states)) states[index] = { current: initialValue };
        return states[index];
      },
      useEffect(effect, nextDependencies) {
        const index = cursor++;
        const previous = dependencies[index];
        const changed = !previous || nextDependencies.some((item, itemIndex) => !Object.is(item, previous[itemIndex]));
        dependencies[index] = nextDependencies;
        if (changed) effect();
      },
    },
    beginRender() {
      cursor = 0;
    },
  };
}

test("controlled origin synchronization uses World 2D coordinate bounds", () => {
  const { validateWorldStepLocationOrigin } = loadLocationModule();
  const clampedLatitude = validateWorldStepLocationOrigin({ lat: 85.051128, lng: 0 });
  const outOfRangeLatitude = validateWorldStepLocationOrigin({ lat: 86, lng: 0 });
  const boundaryLatitude = validateWorldStepLocationOrigin({ lat: 85, lng: 0 });
  const zeroOrigin = validateWorldStepLocationOrigin({ lat: 0, lng: 0 });
  const outOfRangeLongitude = validateWorldStepLocationOrigin({ lat: 0, lng: 180.000001 });

  assert.equal(clampedLatitude.valid, false);
  assert.equal(clampedLatitude.latitude, "85.051128");
  assert.equal(clampedLatitude.errors.lat, "Latitude must be between -85 and 85.");
  assert.equal(outOfRangeLatitude.valid, false);
  assert.equal(boundaryLatitude.valid, true);
  assert.equal(zeroOrigin.valid, true);
  assert.equal(outOfRangeLongitude.valid, false);
  assert.equal(outOfRangeLongitude.errors.lng, "Longitude must be between -180 and 180.");
});

test("invalid controlled latitude remains visible with its local field error", () => {
  const { WorldStepLocation } = loadLocationModule();
  const markup = renderToStaticMarkup(
    React.createElement(WorldStepLocation, {
      origin: { lat: 85.051128, lng: 0 },
      onOriginChange() {},
      onValidityChange() {},
    }),
  );

  assert.match(markup, /data-field="world-2d-latitude" data-invalid="true"/);
  assert.match(markup, /value="85\.051128"/);
  assert.match(markup, /Latitude must be between -85 and 85\./);
});

test("empty initial origin does not show coordinate errors or invalid fields", () => {
  const { WorldStepLocation } = loadLocationModule();
  const markup = renderToStaticMarkup(
    React.createElement(WorldStepLocation, {
      origin: null,
      onOriginChange() {},
      onValidityChange() {},
    }),
  );

  assert.doesNotMatch(markup, /Enter a decimal latitude\./);
  assert.doesNotMatch(markup, /Enter a decimal longitude\./);
  assert.doesNotMatch(markup, /data-invalid="true"/);
  assert.match(markup, /placeholder="e\.g\. 10\.762622"/);
  assert.match(markup, /placeholder="e\.g\. 106\.660172"/);
});

test("changed invalid controlled origin reports false and keeps the incoming latitude draft", () => {
  const hookHarness = createHookHarness();
  const { WorldStepLocation } = loadLocationModule(hookHarness.react);
  const validity = [];
  function renderLocation(origin) {
    function Harness() {
      hookHarness.beginRender();
      return React.createElement(WorldStepLocation, {
        origin,
        onOriginChange() {},
        onValidityChange: (valid) => validity.push(valid),
      });
    }
    return renderToStaticMarkup(React.createElement(Harness));
  }

  renderLocation({ lat: 85, lng: 0 });
  renderLocation({ lat: 85.051128, lng: 0 });
  const markup = renderLocation({ lat: 85.051128, lng: 0 });

  assert.deepEqual(validity, [true, false]);
  assert.match(markup, /value="85\.051128"/);
  assert.match(markup, /Latitude must be between -85 and 85\./);
});
