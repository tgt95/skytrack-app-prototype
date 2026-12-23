const test = require("node:test");
const assert = require("node:assert/strict");
const {
  checkRepository,
  budgetCategory,
  cycleViolations,
  dependencyViolations,
  featureImportViolations,
  importPathViolations,
  layerViolations,
  legacyComponentsViolations,
  layoutOwnershipViolations,
  lineBudgetViolations,
} = require("../scripts/architecture-guardrails.cjs");

test("current repository passes AST dependency and size guardrails", () => {
  const { violations } = checkRepository();
  assert.deepEqual(violations, []);
});

test("dependency guard accepts pure domain and shared UI/helper-to-domain imports", () => {
  assert.deepEqual(dependencyViolations("src/domain/example.ts", "import { point } from './mission-types'\n"), []);
  assert.deepEqual(
    dependencyViolations(
      "src/shared/example.tsx",
      "import { type StudioMission } from '../domain/mission-model'\nimport React from 'react'\nimport { Button } from 'skytrack-ui/button'\n",
    ),
    [],
  );
  assert.deepEqual(
    dependencyViolations(
      "src/ui/components/example.tsx",
      "import { type StudioMission } from '../../domain/mission-model'\nimport React from 'react'\n",
    ),
    [],
  );
});

test("dependency guard rejects domain framework/feature imports and shared feature imports", () => {
  assert.equal(dependencyViolations("src/domain/example.ts", "import React from 'react'\n").length, 1);
  assert.equal(
    dependencyViolations("src/domain/example.ts", "import { feature } from '../features/studio/feature'\n").length,
    1,
  );
  assert.equal(
    dependencyViolations("src/shared/example.ts", "export { feature } from '../features/studio/feature'\n").length,
    1,
  );
  assert.equal(
    dependencyViolations("src/shared/example.ts", "const feature = import('src/features/studio/feature')\n").length,
    1,
  );
  assert.equal(
    dependencyViolations("src/ui/components/example.tsx", "export { feature } from '../../features/studio/feature'\n")
      .length,
    1,
  );
});

test("import-path guard requires aliases across source directories and preserves local resources", () => {
  assert.deepEqual(
    importPathViolations(
      "src/features/library/pages/worlds-page.tsx",
      'import { store } from "../database/store.ts"; export { helper } from "../cards/helpers.ts"; const lazy = () => import("../worlds/world-editor.ts");',
    ),
    [
      'src/features/library/pages/worlds-page.tsx: use "@/features/library/database/store.ts" for cross-directory source module imports; keep relative paths for same-directory modules and non-source resources',
      'src/features/library/pages/worlds-page.tsx: use "@/features/library/cards/helpers.ts" for cross-directory source module imports; keep relative paths for same-directory modules and non-source resources',
      'src/features/library/pages/worlds-page.tsx: use "@/features/library/worlds/world-editor.ts" for cross-directory source module imports; keep relative paths for same-directory modules and non-source resources',
    ],
  );
  assert.deepEqual(
    importPathViolations(
      "src/features/library/pages/worlds-page.tsx",
      'import { local } from "./local-helper.ts"; import icon from "../../assets/icon.svg?raw"; import fixture from "./fixtures/world.json"; import vendor from "../../../../vendor/model.ts";',
    ),
    [],
  );
  assert.deepEqual(
    importPathViolations(
      "src/features/library/pages/worlds-page.tsx",
      'import { store } from "@/features/library/database/store";',
    ),
    [],
  );
});

test("file-size guard blocks new crossings and growth, and requires stale exceptions to be removed", () => {
  const config = {
    targets: { uiComponent: 400, domainAndHook: 450, imperativeScene: 500, persistence: 500 },
    exceptions: [{ path: "src/features/scene/cohesive.ts", maxLines: 510, why: "One cohesive scene lifecycle." }],
  };
  assert.deepEqual(
    lineBudgetViolations(
      {
        "src/features/design/field.tsx": 400,
        "src/features/scene/cohesive.ts": 510,
      },
      config,
    ),
    [],
  );
  assert.match(
    lineBudgetViolations({ "src/features/design/new.tsx": 401 }, config)[0],
    /exceeds uiComponent target 400/,
  );
  assert.match(
    lineBudgetViolations({ "src/features/scene/cohesive.ts": 511 }, config)[0],
    /exceeds its reviewed ceiling 510/,
  );
  assert.match(lineBudgetViolations({ "src/features/scene/cohesive.ts": 500 }, config)[0], /stale size exception/);
});

test("layout layer stays neutral from features, pages, and domain modules", () => {
  assert.deepEqual(layerViolations("src/pages/example.tsx", 'import { thing } from "@/features/studio/internal";'), []);
  assert.deepEqual(
    layerViolations("src/ui/layout/workbench-shell.tsx", 'import { thing } from "@/features/library/database/store";'),
    [
      'src/ui/layout/workbench-shell.tsx: layout import "@/features/library/database/store" reaches feature internals; compose feature entries from src/pages/',
    ],
  );
  assert.match(
    layerViolations("src/ui/layout/content-page-layout.tsx", 'export { thing } from "@/features/library/internal";')[0],
    /layout import .* reaches feature internals/,
  );
  assert.match(
    layerViolations("src/ui/layout/workbench-shell.tsx", 'import { thing } from "../../pages/mission-studio-page";')[0],
    /reaches forbidden src\/pages\//,
  );
  assert.match(
    layerViolations("src/ui/layout/content-page-layout.tsx", 'export { thing } from "@/pages/example";')[0],
    /reaches forbidden src\/pages\//,
  );
  assert.match(
    layerViolations("src/ui/layout/workbench-shell.tsx", 'const thing = import("../../domain/mission-model");')[0],
    /reaches forbidden src\/domain\//,
  );
  assert.match(
    layerViolations("src/ui/layout/content-page-layout.tsx", 'export { thing } from "@/domain/mission-model";')[0],
    /reaches forbidden src\/domain\//,
  );
  assert.deepEqual(layerViolations("src/ui/layout/workbench-shell.tsx", 'import type { ReactNode } from "react";'), []);
  assert.deepEqual(
    layerViolations("src/ui/layout/content-page-layout.tsx", 'import type { ReactNode } from "react";'),
    [],
  );
});

test("cross-feature guard accepts frozen edges and rejects a new feature edge", () => {
  assert.deepEqual(
    featureImportViolations(["src/features/studio/example.tsx"], {
      "src/features/studio/example.tsx": 'import { Library } from "@/features/library/library";',
    }),
    [],
  );
  assert.match(
    featureImportViolations(["src/features/search/example.ts"], {
      "src/features/search/example.ts": 'export { store } from "@/features/library/database/store";',
    })[0],
    /unreviewed edge search -> library/,
  );
  assert.match(
    featureImportViolations(["src/features/library/example.tsx"], {
      "src/features/library/example.tsx": 'import { MissionWorkbench } from "@/features/studio/mission-workbench";',
    })[0],
    /unreviewed edge library -> studio/,
  );
});

test("cycle guard ignores type-only cycles and reports runtime cycle paths", () => {
  assert.deepEqual(
    cycleViolations(["src/a.ts", "src/b.ts", "src/c.ts"], {
      "src/a.ts": 'import type { B } from "./b"; export type A = B;',
      "src/b.ts": 'import { type A } from "./a"; export type { C } from "./c"; export type B = A;',
      "src/c.ts": 'export type { A } from "./a";',
    }),
    [],
  );
  const violations = cycleViolations(["src/a.ts", "src/b.ts", "src/c.ts"], {
    "src/a.ts": 'import { b } from "./b"; export const a = b;',
    "src/b.ts": 'import { a } from "./a"; import type { C } from "./c"; export const b = a;',
    "src/c.ts": "export type C = string;",
  });
  assert.deepEqual(violations, ["source import cycle: src/a.ts -> src/b.ts -> src/a.ts"]);
});

test("Mission Insights uses the uiComponent target and rejects excess lines", () => {
  assert.equal(budgetCategory("src/features/mission-insights/example.tsx"), "missionInsights");
  const config = { targets: { uiComponent: 400, missionInsights: 400 }, exceptions: [] };
  assert.deepEqual(lineBudgetViolations({ "src/features/mission-insights/example.tsx": 400 }, config), []);
  assert.match(
    lineBudgetViolations({ "src/features/mission-insights/example.tsx": 401 }, config)[0],
    /exceeds missionInsights target 400/,
  );
});

test("legacy src/components files and resolved imports are rejected", () => {
  assert.match(
    legacyComponentsViolations(["src/components/old.tsx"], { "src/components/old.tsx": "export {};" })[0],
    /under src\/components\/ are forbidden/,
  );
  assert.match(
    legacyComponentsViolations(["src/features/demo/example.ts", "src/components/old.tsx"], {
      "src/features/demo/example.ts": 'import Old from "@/components/old";',
      "src/components/old.tsx": "export default {};",
    })[0],
    /resolves into forbidden src\/components\//,
  );
  assert.deepEqual(
    legacyComponentsViolations(["src/features/demo/example.ts"], {
      "src/features/demo/example.ts": 'import Button from "@/ui/components/button";',
    }),
    [],
  );
});

test("layout ownership rejects hand-rolled sticky chrome outside ui/layout", () => {
  assert.deepEqual(
    layoutOwnershipViolations("src/ui/layout/workbench-shell.tsx", '<header className="sticky top-0">'),
    [],
  );
  assert.deepEqual(
    layoutOwnershipViolations(
      "src/features/library/library-topbar.tsx",
      '<header className="sticky top-0 z-20 border-b border-b-border bg-card">',
    ),
    [],
  );
  assert.match(
    layoutOwnershipViolations(
      "src/features/demo/example.tsx",
      '<header className="sticky top-0 z-20 border-b bg-card">',
    )[0],
    /hand-rolled sticky chrome <header>/,
  );
  assert.deepEqual(layoutOwnershipViolations("src/pages/example.tsx", '<aside className="sticky top-0">'), []);
  assert.deepEqual(
    layoutOwnershipViolations("src/features/design/example.tsx", '<header className="flex h-16 border-b bg-card">'),
    [],
  );
});
