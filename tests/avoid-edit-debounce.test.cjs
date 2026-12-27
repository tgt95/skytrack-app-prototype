const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const source = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("AvoidEditPanel keeps placement status below active height and clearance controls", () => {
  const panel = source("src/features/design/panels/avoid-edit-panel.tsx");
  const height = panel.indexOf('label="Zone height"');
  const clearance = panel.indexOf('label="Flight clearance"');
  const status = panel.indexOf('data-testid="ms-exclusion-placement-status"');
  assert.ok(height >= 0 && clearance > height && status > clearance);

  const draftPanel = source("src/features/design/drawing/zone-draft-panel.tsx");
  const draftFields = source("src/features/design/controls/exclusion-zone-fields.tsx");
  assert.ok(
    draftPanel.indexOf("<ExclusionZoneFields") <
      draftPanel.indexOf('data-testid={kind === "area" ? undefined : "ms-exclusion-placement-status"}'),
  );
  assert.ok(draftFields.indexOf('label="Zone height"') < draftFields.indexOf('label="Flight clearance"'));
});

test("SliderField commits on slider release and numeric blur", () => {
  const slider = source("src/features/design/controls/slider-field.tsx");
  assert.match(slider, /onValueCommitted=\{onCommit\}/);
  assert.match(slider, /onBlur=\{onCommit\}/);
  assert.match(slider, /tabular-nums/);
});

test("avoid height previews immediately, debounces placement, flushes on commit, and cancels timers", async () => {
  const panelState = source("src/features/design/use-design-panel-state.ts");
  const sync = panelState.slice(
    panelState.indexOf("const syncAvoidDraftChange"),
    panelState.indexOf("const avoidEditPlacementProps"),
  );
  assert.ok(sync.indexOf("previewAvoidDraft(nextDraft)") < sync.indexOf("heightResolve.schedule("));
  assert.match(sync, /heightResolve\.schedule\(nextDraft/);
  assert.match(sync, /editPlacementSeqRef\.current \+= 1/);
  assert.match(panelState, /onHeightCommit: heightResolve\.flush/);
  assert.match(panelState, /await heightResolve\.flush\(\)/);
  assert.match(panelState, /heightResolve\.cancel\(\)/);

  const debounce = source("src/features/design/use-debounced-task.ts");
  assert.match(debounce, /setTimeout\(/);
  assert.match(debounce, /clearTimeout\(timerRef\.current\)/);
  assert.match(debounce, /return args \? Promise\.resolve\(taskRef\.current\(\.\.\.args\)\)/);

  const filename = path.join(__dirname, "../src/features/design/use-debounced-task.ts");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "react" && parent?.filename === filename) {
      return { useRef: (current) => ({ current }), useCallback: (callback) => callback, useEffect() {} };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    loaded._compile(
      ts.transpileModule(debounce, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
      filename,
    );
  } finally {
    Module._load = originalLoad;
  }
  const calls = [];
  const task = loaded.exports.useDebouncedTask((value) => calls.push(value), 35);
  task.schedule("superseded");
  task.schedule("latest");
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(calls, []);
  await task.flush();
  assert.deepEqual(calls, ["latest"]);
  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.deepEqual(calls, ["latest"]);
  task.schedule("cancelled");
  task.cancel();
  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.deepEqual(calls, ["latest"]);
});
