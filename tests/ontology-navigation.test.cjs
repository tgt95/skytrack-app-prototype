const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const projectRoot = path.resolve(__dirname, "..");
const sourceRoot = path.join(projectRoot, "src");
const originalLoad = Module._load;
const originalResolveFilename = Module._resolveFilename;

Module._load = function (request, parent, isMain) {
  if (request === "skytrack-ui/accordion") {
    const pass = ({ children }) => React.createElement(React.Fragment, null, children);
    return { AccordionContent: pass, AccordionItem: pass, AccordionTrigger: pass };
  }
  if (request === "@phosphor-icons/react") {
    const Icon = (props) => React.createElement("svg", props);
    return new Proxy({}, { get: () => Icon });
  }
  if (request === "@/config/dev-scenarios") {
    return { DEV_SCENARIO_IDS: { libraryEmptyState: "library-empty-state" }, DEV_SCENARIO_TOOL_ENABLED: false };
  }
  if (request === "./report-table" && parent?.filename.endsWith("/studio-map-overlays.tsx")) {
    return { __esModule: true, default: () => null };
  }
  if (request.endsWith("?raw")) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>';
  if (request === "@content/download/platforms.json") {
    return require(path.join(projectRoot, "content/download/platforms.json"));
  }
  return originalLoad.call(this, request, parent, isMain);
};

Module._resolveFilename = function (request, parent, isMain, options) {
  const resolved = request.startsWith("@/") ? path.resolve(sourceRoot, request.slice(2)) : request;
  return originalResolveFilename.call(this, resolved, parent, isMain, options);
};

function transpile(source, filename, jsx = false) {
  const viteCompatibleSource = source.replace(/import\.meta\.glob<string>\([\s\S]*?\);/, "({});");
  return ts.transpileModule(viteCompatibleSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: jsx ? ts.JsxEmit.ReactJSX : undefined,
    },
    fileName: filename,
  }).outputText;
}

for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) => {
    module._compile(transpile(fs.readFileSync(filename, "utf8"), filename, extension === ".tsx"), filename);
  };
}
for (const extension of [".svg", ".png", ".jpg", ".jpeg", ".webp"]) {
  require.extensions[extension] = (module, filename) => {
    module.exports = filename;
  };
}

const { parseMissionStudioRoute } = require("../src/features/library/router.ts");
const StudioMapOverlays = require("../src/features/studio/studio-map-overlays.tsx").default;
const LearnPage = require("../src/features/library/pages/learn-page.tsx").default;
const { LogAnalysisPageContent } = require("../src/features/library/pages/log-analysis-page-content.tsx");
const DownloadPlatformOptions = require("../src/features/library/pages/download-platform-options.tsx").default;
const { SKYTRACK_OS_TARGETS } = require("../src/features/library/pages/download-page-data.ts");

Module._load = originalLoad;
Module._resolveFilename = originalResolveFilename;

test("navigation routes resolve Logs, Learn, Download, and both Docs aliases", () => {
  assert.deepEqual(parseMissionStudioRoute("/logs"), { kind: "library", section: "logs" });
  assert.deepEqual(parseMissionStudioRoute("/learn"), { kind: "library", section: "learn" });
  assert.deepEqual(parseMissionStudioRoute("/download"), { kind: "library", section: "download" });
  assert.deepEqual(parseMissionStudioRoute("/docs"), { kind: "library", section: "docs" });
  assert.deepEqual(parseMissionStudioRoute("/documentation"), { kind: "library", section: "docs" });
});

test("Fly renders the in-development state without live telemetry controls", () => {
  const markup = renderToStaticMarkup(
    React.createElement(StudioMapOverlays, {
      appTab: "fly",
      reportSubpageOpen: false,
      onReportSubpageChange: () => {},
      onOpenMissionDesign: () => {},
      stage: "design",
      gate: { ok: false, reason: "Mission is not valid." },
      drawing: false,
      tool: "select",
      pendingCount: 0,
      pendingShape: "area",
      onStageChange: () => {},
      onPendingShapeChange: () => {},
      onAnnounce: () => {},
      children: null,
    }),
  );
  assert.match(markup, /Flight monitoring is in development/);
  assert.match(markup, /Live flight status and telemetry will appear here/);
  assert.doesNotMatch(markup, /aria-label="Start flight|aria-label="Pause flight|Telemetry controls/);
});

test("Learn renders both configured resources as new-tab links", () => {
  const markup = renderToStaticMarkup(React.createElement(LearnPage));
  const links = [...markup.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)];
  assert.equal(links.length, 2);
  assert.ok(links.every(([tag]) => tag.includes('target="_blank"')));
  assert.ok(links.some(([, href]) => href === "https://getskytrack.com/help/category/get-builders-insights"));
  assert.ok(links.some(([, href]) => href.startsWith("https://getskytrack.com/en/resources/")));
});

test("Logs renders its upload analysis content", () => {
  const markup = renderToStaticMarkup(React.createElement(LogAnalysisPageContent));
  assert.match(markup, /aria-label="Flight log upload"/);
  assert.match(markup, /Upload a flight log file \(\.ulg\)\./);
  assert.match(markup, /Choose file/);
});

test("Download target buttons preserve enabled and disabled target states", () => {
  const enabled = SKYTRACK_OS_TARGETS.find((target) => !target.disabled);
  const disabled = SKYTRACK_OS_TARGETS.find((target) => target.disabled);
  assert.ok(enabled);
  assert.ok(disabled);
  const renderTarget = (target) =>
    renderToStaticMarkup(
      React.createElement(DownloadPlatformOptions, {
        platformId: "os",
        hostOs: "macOS",
        onHostOsChange: () => {},
        selectedTargetId: target.id,
        onSelectedTargetChange: () => {},
      }),
    );
  const enabledMarkup = renderTarget(enabled);
  const disabledMarkup = renderTarget(disabled);
  const enabledButton = enabledMarkup
    .match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
    .find((button) => button.includes(enabled.label));
  const disabledButton = disabledMarkup
    .match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
    .find((button) => button.includes(disabled.label));
  assert.ok(enabledButton);
  assert.ok(disabledButton);
  assert.match(enabledButton, /aria-pressed="true"/);
  assert.doesNotMatch(enabledButton, /disabled=""/);
  assert.match(disabledButton, /disabled=""/);
});
