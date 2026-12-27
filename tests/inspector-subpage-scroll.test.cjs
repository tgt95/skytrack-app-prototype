const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

function loadTsxModule(relativePath) {
  const componentPath = path.resolve(__dirname, "..", relativePath);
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
  return componentModule.exports;
}

const source = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

function classTokens(className) {
  return new Set(className.trim().split(/\s+/).filter(Boolean));
}

function extractTagClass(markup, tagPattern) {
  const match = markup.match(tagPattern);
  assert.ok(match, `Expected markup to match ${tagPattern}`);
  return classTokens(match[1]);
}

const { InspectorSubpageLayout, InspectorSubpageFooter } = loadTsxModule("src/ui/layout/inspector-subpage-layout.tsx");

test("InspectorSubpageLayout renders flex-column scroll containment without sticky header or footer", () => {
  for (const variant of [
    { as: "div", tag: "section" },
    { as: "form", tag: "form", onSubmit() {} },
  ]) {
    const markup = renderToStaticMarkup(
      React.createElement(
        InspectorSubpageLayout,
        {
          as: variant.as,
          onSubmit: variant.onSubmit,
          title: "Edit target",
          dataTestId: "subpage-root",
          headerTestId: "subpage-header",
          footer: React.createElement(
            InspectorSubpageFooter,
            { dataTestId: "subpage-footer" },
            React.createElement("button", { type: "button" }, "Cancel"),
          ),
        },
        React.createElement("div", null, "Body content"),
      ),
    );

    assert.doesNotMatch(markup, /\bsticky\b/);
    assert.doesNotMatch(markup, /\btop-0\b/);
    assert.doesNotMatch(markup, /\bbottom-0\b/);

    const rootClasses = extractTagClass(
      markup,
      new RegExp(`<${variant.tag}\\s+class="([^"]+)"[^>]*data-testid="subpage-root"`),
    );
    assert.ok(rootClasses.has("h-full"), "root requires h-full");
    assert.ok(rootClasses.has("min-h-0"), "root requires min-h-0");
    assert.ok(rootClasses.has("overflow-hidden"), "root requires overflow-hidden");

    const headerClasses = extractTagClass(markup, /<header\s+class="([^"]+)"[^>]*data-testid="subpage-header"/);
    assert.ok(headerClasses.has("shrink-0"), "header requires shrink-0");
    assert.ok(!headerClasses.has("sticky") && !headerClasses.has("top-0"), "header must not be sticky top-0");

    const bodyClasses = extractTagClass(markup, /<\/header><div\s+class="([^"]+)"/);
    assert.ok(bodyClasses.has("min-h-0"), "body requires min-h-0");
    assert.ok(bodyClasses.has("flex-1"), "body requires flex-1");
    assert.ok(bodyClasses.has("overflow-x-hidden"), "body requires overflow-x-hidden");
    assert.ok(bodyClasses.has("overflow-y-auto"), "body requires overflow-y-auto");

    const footerClasses = extractTagClass(markup, /<footer\s+class="([^"]+)"[^>]*data-testid="subpage-footer"/);
    assert.ok(footerClasses.has("shrink-0"), "footer requires shrink-0");
    assert.ok(!footerClasses.has("sticky") && !footerClasses.has("bottom-0"), "footer must not be sticky bottom-0");
  }
});

test("mission-workbench passes overflow-hidden bodyClassName to WorkbenchInspectorFrame without competing overflow-y-auto", () => {
  const workbench = source("src/features/studio/mission-workbench.tsx");
  const frameMatch = workbench.match(/<WorkbenchInspectorFrame([\s\S]*?)body=\{/);

  assert.ok(frameMatch, "Expected <WorkbenchInspectorFrame> in mission-workbench.tsx");
  assert.match(frameMatch[1], /bodyClassName="overflow-hidden"/);
  assert.doesNotMatch(frameMatch[1], /overflow-y-auto/);
});

test("studio-inspector keeps ms-inspector-wrap flex-column overflow-hidden without overflow-visible", () => {
  const inspector = source("src/features/studio/studio-inspector.tsx");
  const wrapMatch = inspector.match(/className=\{`ms-inspector-wrap[^`]*`\}/);

  assert.ok(wrapMatch, "Expected .ms-inspector-wrap className in studio-inspector.tsx");
  const wrapSource = wrapMatch[0];
  for (const token of ["flex", "h-full", "min-h-0", "min-w-0", "flex-1", "flex-col", "overflow-hidden"]) {
    assert.match(wrapSource, new RegExp(`(^|[\\s}])${token}(?=[\\s\`])`), `Expected ${token} on .ms-inspector-wrap`);
  }
  assert.doesNotMatch(wrapSource, /overflow-visible/);
});

test("design-panel main view locks outer height and keeps pane head shrink-0 with scrollable non-code body", () => {
  const designPanel = source("src/features/design/design-panel.tsx");

  const rootMatch = designPanel.match(/<div\s+className=\{`ms-inspector[^`]*`\}\s+data-testid="ms-design-panel"/);
  assert.ok(rootMatch, "Expected ms-design-panel root in design-panel.tsx");
  assert.match(rootMatch[0], /\bh-full\b/);
  assert.match(rootMatch[0], /\bmin-h-0\b/);
  assert.match(rootMatch[0], /\boverflow-hidden\b/);

  const headMatch = designPanel.match(/className="([^"]*ms-pane-head[^"]*)"/);
  assert.ok(headMatch, "Expected .ms-pane-head in design-panel.tsx");
  assert.ok(classTokens(headMatch[1]).has("shrink-0"), ".ms-pane-head requires shrink-0");

  const bodyMatch = designPanel.match(
    /className=\{`\$\{codeView \? "([^"]+)" : previewView \? "([^"]+)" : "([^"]+)"\} min-h-0`\}/,
  );
  assert.ok(bodyMatch, "Expected conditional content container in design-panel.tsx");
  assert.ok(classTokens(bodyMatch[1]).has("overflow-hidden"), "codeView content area requires overflow-hidden");
  assert.ok(classTokens(bodyMatch[2]).has("overflow-y-auto"), "previewView content area requires overflow-y-auto");
  assert.ok(classTokens(bodyMatch[3]).has("overflow-y-auto"), "default design content area requires overflow-y-auto");
});
