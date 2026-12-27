const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

for (const ext of [".ts", ".tsx"]) {
  if (!require.extensions[ext]) {
    require.extensions[ext] = (module, filename) => {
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
  }
}

const formPath = path.resolve(__dirname, "../src/features/design/panels/reconnaissance-settings-form.tsx");
const measurements = require("../src/shared/measurement-units.ts");

function resolveAlias(request) {
  if (!request.startsWith("@/")) return request;
  const base = path.resolve(__dirname, "../src", request.slice(2));
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return base;
}

function loadForm(unitSystem) {
  const loaded = new Module(formPath, module);
  loaded.filename = formPath;
  loaded.paths = Module._nodeModulePaths(path.dirname(formPath));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (unitSystem !== undefined && request === "@/shared/measurement-units") {
      return { ...measurements, useMeasurementSystem: () => unitSystem };
    }
    return originalLoad.call(this, resolveAlias(request), parent, isMain);
  };
  try {
    loaded._compile(
      ts.transpileModule(fs.readFileSync(formPath, "utf8"), {
        fileName: formPath,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      formPath,
    );
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports.ReconnaissanceSettingsForm;
}

const defaultSettings = {
  enabled: true,
  altitudeM: 80,
  frontOverlapPct: 75,
  sideOverlapPct: 70,
  gimbalPitchDeg: -90,
  flightSpeedMS: 8,
  flightPattern: "single",
  terrainAwareness: true,
};

function renderForm(FormComponent, props = {}) {
  return renderToStaticMarkup(
    React.createElement(FormComponent, {
      value: defaultSettings,
      onChange() {},
      ...props,
    }),
  );
}

function extractMarkLabels(markup) {
  return [...markup.matchAll(/<span[^>]*data-slot="slider-mark"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
}

function extractFieldTags(markup) {
  return markup.match(/<[^>]*data-slot="field"[^>]*>/g) ?? [];
}

test("source contract uses skytrack-ui Slider marks and vertical Field primitives without custom mark overrides", () => {
  const source = fs.readFileSync(formPath, "utf8");

  assert.match(source, /import\s*\{[^}]*\bSlider\b[^}]*\}\s*from\s*["']skytrack-ui\/slider["']/);
  assert.match(source, /<Slider\b[\s\S]*?\bvariant=/);
  assert.match(source, /<Slider\b[\s\S]*?\bmarks=\{marks\}/);

  for (const forbidden of ["ms-recon-mark-tick", "ms-recon-mark-labels", "--ms-recon-mark-position", "toPct"]) {
    assert.equal(source.includes(forbidden), false, `Forbidden custom mark override found: ${forbidden}`);
  }

  assert.match(source, /\bInspectorField\b/);
  assert.match(source, /<InspectorField\b[\s\S]*?\borientation="vertical"/);
  assert.match(source, /import\s*\{[^}]*\bFieldGroup\b[^}]*\}\s*from\s*["']skytrack-ui\/field["']/);
  assert.match(source, /import\s*\{[^}]*\bFieldRoot\b[^}]*\}\s*from\s*["']skytrack-ui\/field["']/);
  assert.match(source, /<FieldGroup\b/);
  assert.match(source, /<FieldRoot\b[\s\S]*?\borientation="vertical"/);
  assert.match(source, /<TabsList\b[\s\S]*?\bwidth="full"/);

  assert.doesNotMatch(source, /\bborder-t\b/, "Forbidden item divider (border-t) found");
  for (const forbidden of ["text-[0.6875rem]", "bg-muted px-2"]) {
    assert.equal(source.includes(forbidden), false, `Forbidden custom pill badge override found: ${forbidden}`);
  }
});

test("renders 5 vertical mark sliders, Flight pattern tabs, AGL hint, and Terrain awareness when showFlightPattern is true", () => {
  const Form = loadForm();
  const markup = renderForm(Form, { showFlightPattern: true, altitudeReference: "AGL" });

  assert.match(markup, /Flight altitude \(AGL\)/);
  assert.doesNotMatch(markup, /flat z=0 reference plane|terrain is not modeled|Configure capture settings/);

  assert.equal((markup.match(/data-slot="slider"/g) ?? []).length, 5);
  assert.equal((markup.match(/data-variant="marks"/g) ?? []).length, 5);
  assert.equal((markup.match(/data-slot="slider-marks"/g) ?? []).length, 5);
  assert.equal((markup.match(/data-slot="slider-mark-tick"/g) ?? []).length, 22);
  assert.equal((markup.match(/data-slot="slider-mark"/g) ?? []).length, 22);

  assert.deepEqual(extractMarkLabels(markup), [
    "30",
    "80",
    "130",
    "200",
    "50",
    "65",
    "75",
    "90",
    "95",
    "50",
    "65",
    "75",
    "90",
    "95",
    "-90",
    "-65",
    "-30",
    "2",
    "5",
    "8",
    "12",
    "15",
  ]);

  const fieldTags = extractFieldTags(markup);
  assert.match(markup, /data-slot="field-group"/);
  assert.doesNotMatch(markup, /\bborder-t\b/);
  assert.ok(fieldTags.length >= 7, `Expected at least 7 vertical fields, got ${fieldTags.length}`);
  for (const tag of fieldTags) {
    assert.match(tag, /data-orientation="vertical"/);
  }
  assert.ok((markup.match(/data-slot="field-label"/g) ?? []).length >= 7);
  assert.ok((markup.match(/data-slot="field-description"/g) ?? []).length >= 6);

  assert.match(markup, /Flight pattern/);
  assert.match(markup, /data-slot="tabs"/);
  assert.match(markup, /Single grid/);
  assert.match(markup, /Double grid/);

  assert.match(markup, /role="checkbox"/);
  assert.match(markup, /data-slot="checkbox"/);
  assert.match(markup, /aria-label="Terrain awareness"/);
  assert.match(markup, /aria-checked="true"/);
  assert.match(
    markup,
    /<[^>]*data-slot="field-description"[^>]*>\s*Adjust the route to follow changes in terrain elevation\.\s*</,
  );
});

test("omits Flight pattern and AGL hint when showFlightPattern is false", () => {
  const Form = loadForm();
  const withPattern = renderForm(Form, { showFlightPattern: true, altitudeReference: "AGL" });
  const withoutPattern = renderForm(Form, { showFlightPattern: false });

  assert.match(withoutPattern, /Flight altitude/);
  assert.doesNotMatch(withoutPattern, /Flight altitude \(AGL\)/);
  assert.doesNotMatch(withoutPattern, /flat z=0 reference plane/);
  assert.doesNotMatch(withoutPattern, /Flight pattern/);
  assert.doesNotMatch(withoutPattern, /Single grid/);
  assert.doesNotMatch(withoutPattern, /Double grid/);
  assert.doesNotMatch(withoutPattern, /data-slot="tabs"/);

  assert.equal((withoutPattern.match(/data-slot="slider"/g) ?? []).length, 5);
  assert.equal((withoutPattern.match(/data-variant="marks"/g) ?? []).length, 5);

  const fieldTags = extractFieldTags(withoutPattern);
  assert.match(withoutPattern, /data-slot="field-group"/);
  assert.doesNotMatch(withoutPattern, /\bborder-t\b/);
  assert.equal(fieldTags.length, 6);
  assert.equal(fieldTags.length, extractFieldTags(withPattern).length - 1);
  for (const tag of fieldTags) {
    assert.match(tag, /data-orientation="vertical"/);
  }
  assert.ok((withoutPattern.match(/data-slot="field-label"/g) ?? []).length >= 6);
  assert.ok((withoutPattern.match(/data-slot="field-description"/g) ?? []).length >= 6);

  assert.match(withoutPattern, /Terrain awareness/);
  assert.match(withoutPattern, /Adjust the route to follow changes in terrain elevation\./);
});

test("switches slider marks and units between metric and imperial measurement systems", () => {
  const MetricForm = loadForm("metric");
  const ImperialForm = loadForm("imperial");

  const metricMarkup = renderForm(MetricForm, { showFlightPattern: true, altitudeReference: "AGL" });
  const imperialMarkup = renderForm(ImperialForm, { showFlightPattern: true, altitudeReference: "AGL" });

  assert.match(metricMarkup, /data-slot="field-group"/);
  assert.doesNotMatch(metricMarkup, /\bborder-t\b/);
  assert.match(imperialMarkup, /data-slot="field-group"/);
  assert.doesNotMatch(imperialMarkup, /\bborder-t\b/);

  assert.match(metricMarkup, /m\/s/);
  assert.match(metricMarkup, /cm\/px/);

  assert.equal((imperialMarkup.match(/data-slot="slider"/g) ?? []).length, 5);
  assert.equal((imperialMarkup.match(/data-variant="marks"/g) ?? []).length, 5);
  assert.equal((imperialMarkup.match(/data-slot="slider-mark-tick"/g) ?? []).length, 22);
  assert.equal((imperialMarkup.match(/data-slot="slider-mark"/g) ?? []).length, 22);

  assert.match(imperialMarkup, /ft\b/);
  assert.match(imperialMarkup, /mph\b/);
  assert.match(imperialMarkup, /in\/px/);

  const expectedImperialAltitudeMarks = [30, 80, 130, 200].map((v) =>
    String(measurements.distanceToDisplay(v, "imperial")),
  );
  const expectedImperialSpeedMarks = [2, 5, 8, 12, 15].map((v) => String(measurements.speedToDisplay(v, "imperial")));

  assert.deepEqual(extractMarkLabels(imperialMarkup), [
    ...expectedImperialAltitudeMarks,
    "50",
    "65",
    "75",
    "90",
    "95",
    "50",
    "65",
    "75",
    "90",
    "95",
    "-90",
    "-65",
    "-30",
    ...expectedImperialSpeedMarks,
  ]);
});
