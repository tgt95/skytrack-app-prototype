const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const read = (path) => fs.readFileSync(path, "utf8");
const parent = read("src/features/studio/studio-dialogs.tsx");
const world = read("src/features/studio/mission-world-picker-dialog.tsx");
const edit = read("src/features/studio/edit-mission-dialog.tsx");
const shortcuts = read("src/features/studio/shortcuts-dialog.tsx");
const focusReturn = read("src/features/studio/use-dialog-focus-return.ts");

test("studio dialog parent retains edit draft and reset effect", () => {
  assert.match(parent, /useEffect\(\(\) => \{/);
  assert.match(parent, /if \(!editOpen\) return/);
  assert.match(parent, /\[droneProfiles, editOpen, mission, worldOptions\]/);
  assert.match(parent, /<MissionWorldPickerDialog/);
  assert.match(parent, /<EditMissionDialog/);
  assert.match(parent, /<ShortcutsDialog/);
  assert.doesNotMatch(parent, /<Dialog /);
});

test("world picker and mission editor remain controlled leaf views", () => {
  assert.match(parent, /restoreDialogFocus/);
  assert.match(focusReturn, /activeElement instanceof HTMLElement/);
  assert.match(focusReturn, /openWithFocusReturn/);
  assert.match(world, /data-testid=["']ms-world-picker["']/);
  assert.match(world, /data-testid=["']ms-world-type-tabs["']/);
  assert.match(world, /onSelectWorldType/);
  assert.match(world, /finalFocus=\{restoreDialogFocus\}/);
  assert.match(edit, /aria-label=["']Edit mission["']/);
  assert.match(edit, /initialFocus=\{missionNameRef\}/);
  assert.match(edit, /finalFocus=\{restoreDialogFocus\}/);
  assert.match(edit, /onNameChange\(String\(value\)\)/);
  assert.match(edit, /onValueChange=\{onWorldChange\}/);
  assert.match(edit, /onValueChange=\{onDroneChange\}/);
  assert.match(edit, /onClick=\{onSave\}/);
  assert.match(shortcuts, /finalFocus=\{restoreDialogFocus\}/);
  for (const source of [world, edit]) assert.doesNotMatch(source, /from ["']\.\/studio-dialogs["']/);
});

test("world picker reuses the 2D wizard panel and locks the dialog during map import", () => {
  const wizardHook = read("src/features/library/create-wizard/use-world-2d-wizard.ts");
  const world2DPanel = read("src/features/library/create-wizard/world-2d-panel.tsx");

  assert.match(
    world,
    /import\s+\{\s*World2DPanel[\s\S]*?from ["']@\/features\/library\/create-wizard\/world-2d-panel["']/,
  );
  assert.match(
    world,
    /import\s+\{\s*useWorld2DWizard\s*\}[\s\S]*?from ["']@\/features\/library\/create-wizard\/use-world-2d-wizard["']/,
  );
  assert.match(world, /world2D\.hydrateDraft\(/);
  assert.match(wizardHook, /hydrateDraft/);
  assert.match(world, /<World2DPanel[\s\S]*?active=\{worldPickerOpen && stagedWorldType === "2D"\}/);
  assert.match(world, /if \(!open && world2D\.draft\.importMode\) return/);
  assert.equal((world.match(/<TabsTab[\s\S]*?disabled=\{world2D\.draft\.importMode\}/g) ?? []).length, 2);
  assert.match(world2DPanel, /disabled=\{draft\.datasetPending \|\| importOpen\}/);
});

test("mission snapshot storage clears omitted 2D layers when layer updates are supplied", () => {
  const store = read("src/features/library/database/store.ts");

  assert.match(store, /const \{ world2DLayers, \.\.\.baseMetadata \} = metadata/);
  assert.match(
    store,
    /\.\.\.\(world2DLayers[\s\S]*?coverageTerrainId: undefined[\s\S]*?terrainLayer: undefined[\s\S]*?mapSceneLayer: undefined[\s\S]*?\)/,
  );
});

test("shortcuts dialog preserves its accessible labels and groups", () => {
  assert.match(shortcuts, /aria-label="Keyboard shortcuts"/);
  assert.match(shortcuts, /data-testid="ms-shortcut-groups"/);
  assert.match(shortcuts, /data-testid="ms-shortcut-group"/);
  assert.match(shortcuts, /data-testid="ms-shortcut-row"/);
});
