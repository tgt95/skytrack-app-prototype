const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("Mission workbench composes scene and inspector through shared shell", () => {
  const shell = source("src/features/studio/mission-workbench.tsx");
  const inspectorHost = source("src/features/studio/studio-shell-inspector-host.tsx");

  assert.match(shell, /<StudioShellSceneViewport\s/);
  assert.match(shell, /<StudioShellInspectorHost\s/);
  assert.match(shell, /<WorkbenchInspectorFrame/);
  assert.match(shell, /<WorkbenchShell\s/);
  assert.match(inspectorHost, /<StudioInspectorContainer\s/);
  assert.doesNotMatch(shell, /<StudioInspectorContainer\s/);
});

test("inspector adapter accepts focused hook slices and retains draft commit rules", () => {
  const inspector = source("src/features/studio/studio-inspector-container.tsx");

  assert.match(inspector, /type InspectorUiState = Pick</);
  assert.match(inspector, /type InspectorDrawingState = Pick</);
  assert.match(inspector, /type InspectorCommands = Pick</);
  assert.doesNotMatch(inspector, /StudioShellProps/);
  assert.match(inspector, /Math\.round\(Math\.max\(drawing\.drawingAltM, mission\.takeoffAltM\) \* 10\) \/ 10/);
  assert.match(inspector, /drawing\.pending\.length >= 3 && isValidRing\(drawing\.pending\)/);
  assert.match(inspector, /\)\s*>=\s*0\.5/);
  assert.match(inspector, /visible=\{ui\.appTab === "plan" && ui\.rightOpen\}/);
});

test("status footer keeps accessible actions without the removed status summary", () => {
  const footer = source("src/features/studio/mission-status-bar.tsx");
  const sharedFooter = source("src/ui/layout/workbench-chrome.tsx");

  assert.match(footer, /dataTestId="ms-status"/);
  assert.match(footer, /data-testid="ms-status-actions"/);
  assert.match(footer, /shortcutsAriaLabel="Keyboard shortcuts"/);
  assert.match(footer, /panelToggleAriaLabel="Toggle inspector panel"/);
  assert.doesNotMatch(sharedFooter, /ms-status-line|formatDistance\(/);
});
