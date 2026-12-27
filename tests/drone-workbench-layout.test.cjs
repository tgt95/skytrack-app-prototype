const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = (relativePath) => fs.readFileSync(path.resolve(__dirname, "../src", relativePath), "utf8");

test("drone profile page stays available and uses the workbench shell", () => {
  const page = source("features/library/drone-profile/drone-profile-editor-page.tsx");
  const layout = source("features/library/drone-profile/drone-profile-editor-layout.tsx");
  assert.match(page, /export default function DroneProfileEditorPage/);
  assert.match(layout, /<WorkbenchShell/);
  assert.match(layout, /leftRail=\{null\}/);
});

test("drone stage minibar has three freely selectable, unnumbered stages", () => {
  const preview = source("features/library/drone-profile/drone-preview-panel.tsx");
  assert.match(preview, /data-testid="ms-stage-minibar"/);
  for (const stage of ["geometry", "payloads", "appearance"]) assert.match(preview, new RegExp(`value="${stage}"`));
  assert.doesNotMatch(preview, /stageNumberClassName|disabled=|aria-disabled=|>\s*[123]\s*</);
});

test("read-only drone top navigation omits form actions", () => {
  const navigation = source("features/library/drone-profile/drone-workbench-top-navigation.tsx");
  assert.match(navigation, /readOnly \? null : \(/);
  assert.match(navigation, /<Button[^>]*>\s*Cancel/);
  assert.match(navigation, /<Button[^>]*>\s*Save/);
});

test("workbench shell omits the rail element when no rail is supplied", () => {
  const shell = source("ui/layout/workbench-shell.tsx");
  assert.match(shell, /leftRail\?: ReactNode/);
  assert.match(shell, /leftRail != null \? \(/);
  assert.match(shell, /data-testid="workbench-rail"/);
});
