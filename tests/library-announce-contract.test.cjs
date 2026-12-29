const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");
require.extensions[".tsx"] = (module, filename) => {
  const fs = require("node:fs");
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
const LibraryAnnounceRegion = require("../src/features/library/library-announce-region.tsx").default;
const { templateSearchAnnouncement } = require("../src/features/library/use-template-search.ts");

function jsxElements(sourcePath, name) {
  const source = ts.createSourceFile(
    sourcePath,
    fs.readFileSync(sourcePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = [];
  const visit = (node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === name) found.push(node.openingElement);
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === name) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function jsxStatusElements(sourcePath) {
  const source = ts.createSourceFile(
    sourcePath,
    fs.readFileSync(sourcePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = [];
  const visit = (node) => {
    const attributes = ts.isJsxElement(node)
      ? node.openingElement.attributes.properties
      : ts.isJsxSelfClosingElement(node)
        ? node.attributes.properties
        : [];
    const isStatus = attributes.some(
      (attribute) =>
        ts.isJsxAttribute(attribute) &&
        attribute.name.getText(source) === "role" &&
        attribute.initializer &&
        ts.isStringLiteral(attribute.initializer) &&
        attribute.initializer.text === "status",
    );
    if (isStatus) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(entryPath);
    return entry.isFile() && /\.tsx?$/.test(entry.name) ? [entryPath] : [];
  });
}

test("Library announce region retains status semantics and exposes current message", () => {
  const markup = renderToStaticMarkup(
    React.createElement(LibraryAnnounceRegion, {
      announce: "Project has been created.",
    }),
  );

  assert.match(markup, /role="status"/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /data-testid="ms-lib-announce"/);
  assert.match(markup, /Project has been created\./);
});

test("Library route forwards its announce value into exactly one retained region", () => {
  const routePath = path.resolve(__dirname, "../src/features/studio/studio-library-route.tsx");
  const libraryPath = path.resolve(__dirname, "../src/features/library/library.tsx");
  const usages = jsxElements(routePath, "StudioLibrary");
  assert.equal(usages.length, 1);
  assert.ok(
    usages[0].attributes.properties.some(
      (attribute) =>
        ts.isJsxAttribute(attribute) &&
        attribute.name.getText() === "announce" &&
        ts.isJsxExpression(attribute.initializer) &&
        attribute.initializer.expression.getText() === "announce",
    ),
  );
  assert.equal(jsxElements(libraryPath, "LibraryAnnounceRegion").length, 1);
  assert.equal(jsxElements(routePath, "p").length, 0);
});

test("World origin tile failures use the library announcement adapter and retain inline feedback", () => {
  const sourceRoot = path.resolve(__dirname, "../src/features/library");
  const library = fs.readFileSync(path.join(sourceRoot, "library.tsx"), "utf8");
  const dialogs = fs.readFileSync(path.join(sourceRoot, "dialogs/library-mission-dialogs.tsx"), "utf8");
  const wizard = fs.readFileSync(path.join(sourceRoot, "create-wizard.tsx"), "utf8");
  const worldStep = fs.readFileSync(path.join(sourceRoot, "create-wizard/world-step.tsx"), "utf8");
  const world2DPanel = fs.readFileSync(path.join(sourceRoot, "create-wizard/world-2d-panel.tsx"), "utf8");
  const terrain = fs.readFileSync(path.join(sourceRoot, "create-wizard/world-step-terrain.tsx"), "utf8");
  const mapPicker = fs.readFileSync(path.join(sourceRoot, "worlds/world-origin-map-picker.tsx"), "utf8");

  assert.match(library, /missionSetup=\{\{[\s\S]*?\bonAnnounce,[\s\S]*?submitWizard,/);
  assert.match(dialogs, /interface LibraryMissionSetupDialogsProps[\s\S]*?onAnnounce: \(message: string\) => void;/);
  assert.match(dialogs, /<CreateMissionWizard[\s\S]*?onAnnounce=\{onAnnounce\}/);
  assert.match(wizard, /<WorldStep[\s\S]*?onAnnounce=\{onAnnounce\}/);
  assert.match(worldStep, /<World2DPanel[\s\S]*?onAnnounce=\{onAnnounce\}/);
  assert.match(world2DPanel, /<WorldOriginMapPicker[\s\S]*?onAnnounce=\{onAnnounce\}/);
  assert.match(world2DPanel, /<WorldStepTerrain[\s\S]*?onAnnounce=\{onAnnounce\}/);
  assert.match(terrain, /pendingCallbackRef\.current\(pending\)/);
  assert.match(terrain, /const activeInContext = active && !disabled/);
  assert.match(terrain, /selectedMapDem \? \([\s\S]*?<FieldError match=\{true\} role="alert">/);
  assert.match(mapPicker, /onError=\{\(\) => \{[\s\S]*?tileFailureAnnouncedRef\.current = true;[\s\S]*?onAnnounce\(/);
  assert.match(mapPicker, /tileLoadError\s*\?\s*"Map tiles failed to load\./);
  assert.equal(jsxStatusElements(path.join(sourceRoot, "worlds/world-origin-map-picker.tsx")).length, 0);
});

test("GEDTM30 restore and boundary warnings use existing visible toast hosts without adding live regions", () => {
  const studioDirectory = path.resolve(__dirname, "../src/features/studio");
  const routingPath = path.join(studioDirectory, "use-studio-routing.ts");
  const sceneSessionPath = path.join(studioDirectory, "use-studio-scene-session.ts");
  const missingCoveragePath = path.join(studioDirectory, "missing-coverage-feedback.ts");
  const viewportPath = path.join(studioDirectory, "studio-scene-viewport.tsx");
  const sceneAlertPath = path.join(studioDirectory, "scene-action-alert.tsx");
  const libraryTopbarPath = path.resolve(__dirname, "../src/features/library/library-topbar.tsx");
  const routing = fs.readFileSync(routingPath, "utf8");
  const sceneSession = fs.readFileSync(sceneSessionPath, "utf8");
  const missingCoverage = fs.readFileSync(missingCoveragePath, "utf8");
  const sceneAlert = fs.readFileSync(sceneAlertPath, "utf8");
  const libraryTopbar = fs.readFileSync(libraryTopbarPath, "utf8");

  assert.match(routing, /missingCoverageFeedback\.deliverPendingToast\(route\.kind === "mission"\)/);
  assert.match(routing, /missingCoverageFeedback\.reportMissingCoverage\(record\.mission\.id\)/);
  assert.match(missingCoverage, /announcedMissionIdsRef\s*=\s*useRef\(new Set<string>\(\)\)/);
  assert.match(
    missingCoverage,
    /pendingToastRef\.current = MISSING_COVERAGE_MESSAGE;[\s\S]*?say\(MISSING_COVERAGE_MESSAGE\)/,
  );
  assert.match(
    missingCoverage,
    /if \(stillInMission \|\| !pendingToastRef\.current\) return;[\s\S]*?libraryToastManager\.add\(\{\s*title: message, type: "error"\s*\}\)/,
  );
  assert.match(missingCoverage, /Terrain unavailable on this device\. Restore the mission’s site data and reopen\./);
  assert.match(libraryTopbar, /<ToastHost toastManager=\{libraryToastManager\} \/>/);

  assert.match(sceneSession, /outsideCoverageAnnouncementRef\s*=\s*useRef/);
  assert.match(
    sceneSession,
    /if \(!outsideCoverage \|\| !transitioned\) return;[\s\S]*?say\(message\);[\s\S]*?notifySceneValidation\(message, ["']warning["']\)/,
  );
  assert.match(sceneSession, /Part of the mission is outside GEDTM30 coverage\. Check the route and area boundaries\./);
  assert.equal(jsxStatusElements(routingPath).length, 0);
  assert.equal(jsxStatusElements(sceneSessionPath).length, 0);
  assert.equal(jsxElements(viewportPath, "SceneActionAlert").length, 1);
  assert.match(sceneAlert, /<ToastHost[\s\S]*?toastManager=\{sceneValidationToastManager\}/);
});

test("Library source has one status region and keeps account flow feedback", () => {
  const libraryDirectory = path.resolve(__dirname, "../src/features/library");
  const statusSources = sourceFiles(libraryDirectory).flatMap((sourcePath) =>
    jsxStatusElements(sourcePath).map(() => path.relative(libraryDirectory, sourcePath)),
  );

  // Loading states inside the World preview dialog stay scoped to that dialog.
  assert.deepEqual(
    statusSources.filter(
      (sourcePath) =>
        !sourcePath.startsWith("create-wizard/") &&
        !sourcePath.startsWith("drone-profile/") &&
        sourcePath !== "cards/world-model-viewer.tsx",
    ),
    ["library-announce-region.tsx", "pages/recent-page.tsx", "worlds/world-import-dialog.tsx"],
  );

  const worldStepStatusContracts = [
    {
      sourcePath: path.join(libraryDirectory, "create-wizard/world-step-world-3d.tsx"),
      count: 2,
      patterns: [
        /importingWorld \? \([\s\S]*?<FieldDescription role=["']status["']>/,
        /worldImportMessage\s*\?\s*\(?[\s\S]*?<FieldDescription role=["']status["']>/,
      ],
    },
    {
      sourcePath: path.join(libraryDirectory, "create-wizard/world-step-map-dataset.tsx"),
      count: 2,
      patterns: [
        /loadingMapDataset \? \(?[\s\S]*?<FieldDescription role=["']status["']>/,
        /mapSceneLayer \? \([\s\S]*?<FieldDescription role=["']status["']>/,
      ],
    },
    {
      sourcePath: path.join(libraryDirectory, "create-wizard/world-step-elevation.tsx"),
      count: 1,
      patterns: [/\{ready \? \([\s\S]*?<span role=["']status["'][^>]*>/],
    },
  ];
  for (const { sourcePath, count, patterns } of worldStepStatusContracts) {
    const source = fs.readFileSync(sourcePath, "utf8");
    assert.equal(jsxStatusElements(sourcePath).length, count, `${path.basename(sourcePath)} status count`);
    for (const pattern of patterns) assert.match(source, pattern);
  }

  const librarySource = fs.readFileSync(path.join(libraryDirectory, "library.tsx"), "utf8");
  const templatesSource = fs.readFileSync(path.join(libraryDirectory, "pages/templates-page.tsx"), "utf8");
  const accountsSource = fs.readFileSync(path.join(libraryDirectory, "dialogs/account-menu-dialogs.tsx"), "utf8");
  assert.match(
    librarySource,
    /onAnnounce\(\s*templateSearchAnnouncement\(filteredTemplates\.length,\s*searchTerm\),?\s*\)/,
  );
  assert.match(templatesSource, /\{visibleTemplates\.length\} result/);
  assert.match(accountsSource, /You’ll return to sign in/);
  assert.match(accountsSource, /Saved projects and missions stay in this browser/);
});

test("template search announcement handles zero, one, and multiple results", () => {
  assert.equal(templateSearchAnnouncement(0, "  no match  "), '0 results for "no match".');
  assert.equal(templateSearchAnnouncement(1, "inspection"), '1 result for "inspection".');
  assert.equal(templateSearchAnnouncement(3, "inspection"), '3 results for "inspection".');
});
