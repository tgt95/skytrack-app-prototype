const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
require("./register-typescript.cjs");

const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (
    request === "./gimbal-blueprint-canvas" ||
    request === "@/features/design/components/gimbal/gimbal-blueprint-canvas"
  ) {
    return {
      GimbalBlueprintCanvas: () => React.createElement("div", { "data-testid": "mock-canvas" }),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

require.extensions[".tsx"] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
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

const { GimbalAngleCard } = require("../src/features/design/components/gimbal/gimbal-angle-card.tsx");

function extractAttr(attrs, name) {
  const match = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : "";
}

test("GimbalAngleCard renders 3 vertical InspectorFields with non-collapsing sliders and expected values", () => {
  const markup = renderToStaticMarkup(
    React.createElement(GimbalAngleCard, {
      angles: { roll: 0, pitch: -90, yaw: 0 },
      onPreview() {},
      onCommit() {},
    }),
  );

  assert.match(markup, /data-testid="mock-canvas"/);

  const verticalFieldMatches = [
    ...markup.matchAll(
      /<div\b([^>]*\bdata-slot="field"[^>]*)\bdata-orientation="vertical"([^>]*)><label\b[^>]*\bdata-slot="field-label"[^>]*>([^<]+)<\/label><div\b([^>]*)><div\b([^>]*\bdata-slot="slider"[^>]*)>/g,
    ),
  ];
  assert.equal(verticalFieldMatches.length, 3);
  assert.deepEqual(
    verticalFieldMatches.map((match) => match[3]),
    ["Roll", "Pitch", "Yaw"],
  );

  for (const match of verticalFieldMatches) {
    const rowClasses = extractAttr(match[4], "class").split(/\s+/);
    assert.ok(rowClasses.includes("w-full"), `Expected axis row container to include w-full, got: ${match[4]}`);
    assert.ok(rowClasses.includes("min-w-0"), `Expected axis row container to include min-w-0, got: ${match[4]}`);

    const sliderClasses = extractAttr(match[5], "class").split(/\s+/);
    assert.ok(sliderClasses.includes("flex-1"), `Expected Slider to include flex-1, got: ${match[5]}`);
    assert.ok(sliderClasses.includes("min-w-0"), `Expected Slider to include min-w-0, got: ${match[5]}`);
  }

  const sliderElements = [...markup.matchAll(/<div\b[^>]*\bdata-slot="slider"[^>]*>/g)];
  assert.equal(sliderElements.length, 3);

  const numberInputs = [...markup.matchAll(/<input\b[^>]*\bdata-slot="number-field-input"[^>]*>/g)];
  assert.equal(numberInputs.length, 3);
  assert.deepEqual(
    numberInputs.map((match) => extractAttr(match[0], "value")),
    ["0", "-90", "0"],
  );
});

test("gimbal-angle-card.tsx source does not contain stale col-span-2", () => {
  const sourcePath = path.resolve(__dirname, "../src/features/design/components/gimbal/gimbal-angle-card.tsx");
  const source = fs.readFileSync(sourcePath, "utf8");
  assert.doesNotMatch(source, /\bcol-span-2\b/);
});
