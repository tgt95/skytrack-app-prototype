const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const componentPath = path.resolve(__dirname, "../src/features/design/drawing/drawing-altitude-ruler.tsx");
const componentModule = new Module(componentPath, module);
componentModule.filename = componentPath;
componentModule.paths = Module._nodeModulePaths(path.dirname(componentPath));
componentModule._compile(
  ts.transpileModule(fs.readFileSync(componentPath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: componentPath,
  }).outputText,
  componentPath,
);
const { DrawingAltitudeRuler } = componentModule.exports;

test("drawing altitude ruler renders labeled DOM ticks and keeps slider and input contracts in SSR", () => {
  const markup = renderToStaticMarkup(
    React.createElement(DrawingAltitudeRuler, {
      value: 2,
      min: -100,
      onCommit() {},
      onAnnounce() {},
    }),
  );

  for (const testId of [
    "ms-alt-body",
    "ms-alt-badge-slot",
    "ms-alt-badge",
    "ms-alt-ruler-input",
    "ms-alt-unit",
    "ms-alt-ruler-track",
    "ms-alt-gradient",
    "ms-alt-ticks",
    "ms-alt-active-line",
    "ms-alt-ruler-knob",
    "ms-alt-hint",
  ]) {
    assert.match(markup, new RegExp(`data-testid="${testId}"`));
  }

  assert.match(markup, /role="slider"/);
  assert.match(markup, /aria-orientation="vertical"/);
  assert.match(markup, /-100 to 500/);
  assert.match(markup, /writing-mode:vertical-rl/);
  assert.match(markup, /font-variant-numeric:tabular-nums/);
  assert.match(markup, /<span[^>]*>0<\/span>/);
  assert.match(markup, /<span[^>]*>50<\/span>/);
  const trackClass = markup.match(/<div class="([^"]*)" data-testid="ms-alt-ruler-track"/)?.[1];
  assert.ok(trackClass, "missing altitude ruler track");
  assert.match(trackClass, /(?:^|\s)w-9(?:\s|$)/);
  assert.match(trackClass, /(?:^|\s)bg-background(?:\s|$)/);
  assert.doesNotMatch(trackClass, /(?:^|\s)border-l(?:\s|$)/);
  assert.match(markup, /class="[^"]*translate-y-1\/2[^"]*justify-end[^"]*"[^>]*style="bottom:/);
  assert.match(markup, /<span[^>]*>0<\/span><span class="h-px w-2 shrink-0 bg-border"><\/span>/);
  assert.doesNotMatch(markup, /repeating-linear-gradient/);
});

test("drawing altitude ruler aligns badge, ticks, line, knob and gradient at endpoints and midrange", () => {
  for (const { value, min, pct, gradientHeight } of [
    { value: 0, min: 0, pct: "0", gradientHeight: "min(40px, 0%)" },
    {
      value: 15.1,
      min: -100,
      pct: `${((15.1 + 100) / 600) * 100}`,
      gradientHeight: `min(40px, ${((15.1 + 100) / 600) * 100}%)`,
    },
  ]) {
    const markup = renderToStaticMarkup(
      React.createElement(DrawingAltitudeRuler, { value, min, onCommit() {}, onAnnounce() {} }),
    );
    const badge = markup.match(/class="([^"]*)" style="bottom:([^"]*)" data-testid="ms-alt-badge"/);
    const ticks = markup.match(
      /class="absolute inset-0"[^>]*data-testid="ms-alt-ticks"><div class="([^"]*)" style="bottom:/,
    );
    const activeLine = markup.match(/class="([^"]*)" aria-hidden="true" data-testid="ms-alt-active-line"/);
    const knob = markup.match(/class="([^"]*)" data-testid="ms-alt-ruler-knob"/);
    assert.ok(badge && ticks && activeLine && knob, "all altitude ruler elements should render");
    assert.equal(badge[2], `${pct}%`);
    for (const className of [badge[1], ticks[1], activeLine[1], knob[1]]) {
      assert.match(className, /translate-y-1\/2/);
      const anchoredClasses = className.split(" ").filter((token) => !token.startsWith("after:"));
      assert.ok(!anchoredClasses.includes("-translate-y-1/2"));
    }
    assert.match(markup, new RegExp(`style="--ms-alt-percent:${pct}%`));
    assert.ok(markup.includes(`--ms-alt-gradient-height:${gradientHeight}`));
    const insetTrack = markup.indexOf('class="absolute inset-x-0 top-4 bottom-4 pointer-events-none"');
    const gradient = markup.indexOf('data-testid="ms-alt-gradient"');
    const tickContainer = markup.indexOf('data-testid="ms-alt-ticks"');
    assert.ok(insetTrack < gradient && gradient < tickContainer, "gradient should share the inset track with ticks");
  }
  const zeroMarkup = renderToStaticMarkup(
    React.createElement(DrawingAltitudeRuler, { value: 0, min: 0, onCommit() {}, onAnnounce() {} }),
  );
  assert.match(zeroMarkup, /after:-right-\[5px\][^"]*after:top-1\/2[^"]*after:-translate-y-1\/2/);
});

test("drawing altitude ruler retains pointer, keyboard, input commit, and Escape handlers", () => {
  const source = fs.readFileSync(componentPath, "utf8");

  for (const contract of [
    "const TRACK_INSET_PX = 16",
    "const usableHeight = Math.max(1, rect.height - TRACK_INSET_PX * 2)",
    "const t = Math.min(1, Math.max(0, 1 - (clientY - rect.top - TRACK_INSET_PX) / usableHeight))",
    "return clampValue(t * (RULER_MAX - min) + min)",
    "Math.max(1, (track.clientHeight || FALLBACK_TRACK_HEIGHT) - TRACK_INSET_PX * 2)",
    "onPointerDown={onTrackPointerDown}",
    "onPointerMove={onTrackPointerMove}",
    'e.key === "ArrowUp"',
    'e.key === "ArrowDown"',
    'e.key === "PageUp"',
    'e.key === "PageDown"',
    'e.key === "Home"',
    'e.key === "End"',
    'case "Enter"',
    'case "Escape"',
  ]) {
    assert.ok(source.includes(contract), `missing input contract: ${contract}`);
  }
  assert.ok(source.split("\n").length - 1 <= 250, "ruler source must remain within the architecture line ceiling");
});
