const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const budget = JSON.parse(fs.readFileSync(path.join(root, "agents/file-size-baseline.json"), "utf8"));

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function sourceFiles() {
  return walk(path.join(root, "src"))
    .filter((file) => /\.(?:ts|tsx)$/.test(file) && !file.endsWith(".d.ts"))
    .map((file) => path.relative(root, file).split(path.sep).join("/"));
}

function extractModuleSpecifiers(filePath, sourceText) {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const specifiers = [];
  for (const statement of sourceFile.statements) {
    if (
      (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteralLike(statement.moduleSpecifier)
    ) {
      specifiers.push(statement.moduleSpecifier.text);
    }
  }
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.arguments.length > 0 && ts.isStringLiteralLike(node.arguments[0])) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if (isDynamicImport || isRequire) specifiers.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return specifiers;
}

function resolveRelativeModule(filePath, specifier) {
  if (specifier.startsWith("@/")) {
    return path.posix.normalize(path.posix.join("src", specifier.slice(2))).replace(/\.(?:ts|tsx|js|jsx|json)$/, "");
  }
  if (!specifier.startsWith(".")) return null;
  return path.posix
    .normalize(path.posix.join(path.posix.dirname(filePath), specifier))
    .replace(/\.(?:ts|tsx|js|jsx|json)$/, "");
}

function resolveRelativeSourceModule(filePath, specifier) {
  if (!specifier.startsWith(".")) return null;
  const cleanSpecifier = specifier.split(/[?#]/, 1)[0];
  const explicitExtension = path.posix.extname(cleanSpecifier);
  const sourceExtensions = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);
  if (explicitExtension && !sourceExtensions.has(explicitExtension)) return null;

  const absoluteFile = path.resolve(root, filePath);
  const resolution = ts.resolveModuleName(
    specifier,
    absoluteFile,
    {
      allowImportingTsExtensions: true,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      resolveJsonModule: true,
    },
    ts.sys,
  ).resolvedModule;
  const target = resolution?.resolvedFileName
    ? path.relative(root, resolution.resolvedFileName).split(path.sep).join("/")
    : explicitExtension
      ? path.posix.normalize(path.posix.join(path.posix.dirname(filePath), cleanSpecifier))
      : null;
  if (!target?.startsWith("src/")) return null;
  const extension = path.posix.extname(target);
  return !extension || sourceExtensions.has(extension) ? target : null;
}

function resolveSourceTarget(filePath, specifier, availableFiles) {
  const cleanSpecifier = specifier.split(/[?#]/, 1)[0];
  const extension = path.posix.extname(cleanSpecifier);
  if (extension && ![".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"].includes(extension)) return null;
  const base = resolveRelativeModule(filePath, specifier);
  if (!base) return null;
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mts`,
    `${base}.cts`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
  ];
  return candidates.find((candidate) => availableFiles.has(candidate)) ?? null;
}

const layoutFeatureExceptions = new Map([
  [
    "src/ui/layout/header.tsx|@/features/library/library-types",
    "Header consumes the library entry type for its tab contract.",
  ],
  ["src/ui/layout/footer.tsx|@/features/studio/use-studio-ui-state", "Footer consumes the studio shell state type."],
  [
    "src/ui/layout/page-layout.tsx|@/features/simulation/wind-visualization",
    "Shell renders the simulation visualization mode.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/search/use-address-search",
    "Shell props carry the search feature hook contract.",
  ],
  ["src/ui/layout/page-layout.tsx|@/features/studio/studio-dialogs", "Shell owns studio dialog composition."],
  ["src/ui/layout/page-layout.tsx|@/features/studio/studio-left-rail", "Shell owns studio left-rail composition."],
  ["src/ui/layout/page-layout.tsx|@/features/studio/studio-map-overlays", "Shell owns studio map overlay composition."],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/studio-shell-inspector-host",
    "Shell composes the feature inspector host.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/studio-shell-scene-viewport",
    "Shell composes the feature scene viewport.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-dialog-focus-return",
    "Shell coordinates dialog focus restoration.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-document",
    "Shell props carry the studio document contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-ui-state",
    "Shell props carry the studio UI state contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-drawing-session",
    "Shell props carry the drawing session contract.",
  ],
  ["src/ui/layout/page-layout.tsx|@/features/studio/use-studio-routing", "Shell props carry the route state contract."],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-simulation-model",
    "Shell props carry the simulation model contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-scene-session",
    "Shell props carry the scene session contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-mission-commands",
    "Shell props carry the mission command contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-world-glb",
    "Shell provides world model actions to scene composition.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-actions",
    "Shell props carry the studio action contract.",
  ],
  [
    "src/ui/layout/page-layout.tsx|@/features/studio/use-studio-stage-actions",
    "Shell props carry the stage action contract.",
  ],
  ["src/ui/layout/page-layout.tsx|@/features/simulation/simulation", "Shell renders simulation event details."],
]);

function layerViolations(filePath, sourceText) {
  if (!filePath.startsWith("src/ui/layout/")) return [];
  return extractModuleSpecifiers(filePath, sourceText).flatMap((specifier) => {
    const target = resolveRelativeModule(filePath, specifier);
    if (!target?.startsWith("src/features/")) return [];
    const key = `${filePath}|${specifier}`;
    if (layoutFeatureExceptions.has(key)) return [];
    return [
      `${filePath}: layout import "${specifier}" reaches feature internals; compose feature entries from src/pages/`,
    ];
  });
}

const featureEdgeAllowlist = new Map([
  ["design -> library", "Design panels reuse library model and workspace contracts."],
  ["design -> simulation", "Design controls reuse simulation environment settings."],
  ["design -> studio", "Design sequence UI reuses studio mission presentation helpers."],
  ["library -> dev-tools", "Library scenarios expose developer scenario integration."],
  ["library -> map-data", "Library dataset flows reuse map data parsing and contracts."],
  ["mission-insights -> library", "Reports reuse library world and mission metadata."],
  ["scene -> simulation", "Scene overlays reuse simulation visualization data."],
  ["simulation -> design", "Simulation settings reuse design controls."],
  ["simulation -> scene", "Simulation overlays reuse the scene renderer."],
  ["studio -> design", "Studio shell composes design panels and controls."],
  ["studio -> library", "Studio routes and dialogs compose library surfaces."],
  ["studio -> mission-insights", "Studio report table composes Mission Insights."],
  ["studio -> scene", "Studio shell composes scene rendering and basemaps."],
  ["studio -> search", "Studio map controls compose address search."],
  ["studio -> simulation", "Studio shell composes simulation controls and overlays."],
]);

function featureImportViolations(files = sourceFiles(), sourceTexts = null) {
  const violations = [];
  for (const filePath of files) {
    const match = filePath.match(/^src\/features\/([^/]+)\//);
    if (!match) continue;
    const sourceText = sourceTexts?.[filePath] ?? fs.readFileSync(path.join(root, filePath), "utf8");
    for (const specifier of extractModuleSpecifiers(filePath, sourceText)) {
      const target = resolveRelativeModule(filePath, specifier);
      const targetFeature = target?.match(/^src\/features\/([^/]+)(?:\/|$)/)?.[1];
      if (!targetFeature || targetFeature === match[1]) continue;
      const edge = `${match[1]} -> ${targetFeature}`;
      if (!featureEdgeAllowlist.has(edge))
        violations.push(`${filePath}: cross-feature import "${specifier}" adds unreviewed edge ${edge}`);
    }
  }
  return violations;
}

function legacyComponentsViolations(files = sourceFiles(), sourceTexts = null) {
  const available = new Set(files);
  return files.flatMap((filePath) => {
    const violations = filePath.startsWith("src/components/")
      ? [`${filePath}: source files under src/components/ are forbidden; use src/ui/components/`]
      : [];
    const sourceText = sourceTexts?.[filePath] ?? fs.readFileSync(path.join(root, filePath), "utf8");
    for (const specifier of extractModuleSpecifiers(filePath, sourceText)) {
      const target = resolveSourceTarget(filePath, specifier, available);
      const aliased = specifier.startsWith("@/") ? `src/${specifier.slice(2)}` : null;
      if (
        (target?.startsWith("src/components/") || aliased?.startsWith("src/components/")) &&
        !violations.some((v) => v.includes(`import "${specifier}"`))
      ) {
        violations.push(`${filePath}: import "${specifier}" resolves into forbidden src/components/`);
      }
    }
    return violations;
  });
}

function runtimeImportSpecifiers(filePath, sourceText) {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const result = [];
  for (const statement of sourceFile.statements) {
    if (
      (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteralLike(statement.moduleSpecifier)
    ) {
      if (ts.isImportDeclaration(statement)) {
        const clause = statement.importClause;
        const onlyTypeNamedBindings =
          clause?.name === undefined &&
          clause?.namedBindings &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 &&
          clause.namedBindings.elements.every((e) => e.isTypeOnly);
        if (clause && !clause.isTypeOnly && !onlyTypeNamedBindings) result.push(statement.moduleSpecifier.text);
      } else {
        const clause = statement.exportClause;
        if (
          !statement.isTypeOnly &&
          !(
            clause &&
            ts.isNamedExports(clause) &&
            clause.elements.length > 0 &&
            clause.elements.every((e) => e.isTypeOnly)
          )
        )
          result.push(statement.moduleSpecifier.text);
      }
    }
  }
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.arguments.length && ts.isStringLiteralLike(node.arguments[0])) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")
      )
        result.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return result;
}

function cycleViolations(files = sourceFiles(), sourceTexts = null) {
  const available = new Set(files);
  const graph = new Map();
  for (const filePath of files.filter((file) => file.startsWith("src/"))) {
    const sourceText = sourceTexts?.[filePath] ?? fs.readFileSync(path.join(root, filePath), "utf8");
    graph.set(
      filePath,
      runtimeImportSpecifiers(filePath, sourceText)
        .map((specifier) => resolveSourceTarget(filePath, specifier, available))
        .filter(Boolean),
    );
  }
  const state = new Map();
  const stack = [];
  const cycles = new Set();
  const visit = (filePath) => {
    state.set(filePath, 1);
    stack.push(filePath);
    for (const target of graph.get(filePath) ?? []) {
      if (!graph.has(target)) continue;
      if (state.get(target) === 1) {
        const cycle = [...stack.slice(stack.indexOf(target)), target];
        cycles.add(cycle.join(" -> "));
      } else if (!state.has(target)) visit(target);
    }
    stack.pop();
    state.set(filePath, 2);
  };
  for (const filePath of graph.keys()) if (!state.has(filePath)) visit(filePath);
  return [...cycles].sort().map((cycle) => `source import cycle: ${cycle}`);
}

function importPathViolations(filePath, sourceText) {
  return extractModuleSpecifiers(filePath, sourceText).flatMap((specifier) => {
    const target = resolveRelativeSourceModule(filePath, specifier);
    if (!target || path.posix.dirname(filePath) === path.posix.dirname(target)) return [];
    return [
      `${filePath}: use "@/${target.slice("src/".length)}" for cross-directory source module imports; keep relative paths for same-directory modules and non-source resources`,
    ];
  });
}

function dependencyViolations(filePath, sourceText) {
  const violations = [];
  for (const specifier of extractModuleSpecifiers(filePath, sourceText)) {
    const localTarget = resolveRelativeModule(filePath, specifier);
    if (filePath.startsWith("src/domain/")) {
      if (!localTarget || !localTarget.startsWith("src/domain/")) {
        violations.push(`${filePath}: domain import "${specifier}" crosses the pure domain boundary`);
      }
    } else if (filePath.startsWith("src/shared/") || filePath.startsWith("src/ui/components/")) {
      const aliasedFeatureImport = /^(?:@\/|src\/)?features\//.test(specifier);
      if (localTarget?.startsWith("src/features/") || aliasedFeatureImport) {
        violations.push(`${filePath}: shared UI/helper import "${specifier}" depends on a feature module`);
      }
    }
  }
  return violations;
}

function collectDependencyViolations(files = sourceFiles()) {
  return files.flatMap((filePath) => {
    if (
      !filePath.startsWith("src/domain/") &&
      !filePath.startsWith("src/shared/") &&
      !filePath.startsWith("src/ui/components/")
    )
      return [];
    return dependencyViolations(filePath, fs.readFileSync(path.join(root, filePath), "utf8"));
  });
}

function budgetCategory(filePath) {
  if (filePath.startsWith("src/features/mission-insights/")) return "missionInsights";
  if (filePath.startsWith("src/features/scene/")) return "imperativeScene";
  if (filePath.startsWith("src/features/library/database/")) return "persistence";
  if (filePath.endsWith(".tsx")) return "uiComponent";
  if (filePath.endsWith(".ts")) return "domainAndHook";
  return null;
}

function lineBudgetViolations(lineCounts, config = budget) {
  const exceptions = new Map(config.exceptions.map((entry) => [entry.path, entry]));
  const violations = [];
  const knownPaths = new Set(Object.keys(lineCounts));
  for (const [filePath, lines] of Object.entries(lineCounts)) {
    const category = budgetCategory(filePath);
    if (!category) continue;
    const target = config.targets[category];
    const exception = exceptions.get(filePath);
    if (lines <= target) {
      if (exception) violations.push(`${filePath}: stale size exception; remove it after reaching ${target} lines`);
      continue;
    }
    if (!exception) {
      violations.push(
        `${filePath}: ${lines} lines exceeds ${category} target ${target}; add a reviewed baseline or reduce it`,
      );
      continue;
    }
    if (!exception.why || !Number.isInteger(exception.maxLines) || exception.maxLines < target) {
      violations.push(`${filePath}: size exception needs a rationale and a ceiling above ${target}`);
    } else if (lines > exception.maxLines) {
      violations.push(`${filePath}: ${lines} lines exceeds its reviewed ceiling ${exception.maxLines}`);
    }
  }
  for (const filePath of exceptions.keys()) {
    if (!knownPaths.has(filePath)) violations.push(`${filePath}: size exception references a missing source file`);
  }
  return violations;
}

function collectLineCounts(files = sourceFiles()) {
  return Object.fromEntries(
    files.map((filePath) => {
      const text = fs.readFileSync(path.join(root, filePath), "utf8");
      const count = text.split(/\r?\n/).length - (text.endsWith("\n") ? 1 : 0);
      return [filePath, count];
    }),
  );
}

function checkRepository() {
  const files = sourceFiles();
  const violations = [
    ...files.flatMap((filePath) => importPathViolations(filePath, fs.readFileSync(path.join(root, filePath), "utf8"))),
    ...collectDependencyViolations(files),
    ...files.flatMap((filePath) => layerViolations(filePath, fs.readFileSync(path.join(root, filePath), "utf8"))),
    ...featureImportViolations(files),
    ...legacyComponentsViolations(files),
    ...cycleViolations(files),
    ...lineBudgetViolations(collectLineCounts(files)),
  ];
  return { files, violations };
}

if (require.main === module) {
  const { files, violations } = checkRepository();
  if (violations.length) {
    process.stderr.write(`${violations.join("\n")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Architecture and size guardrails PASS (${files.length} TypeScript sources checked).\n`);
  }
}

module.exports = {
  budgetCategory,
  checkRepository,
  collectDependencyViolations,
  dependencyViolations,
  extractModuleSpecifiers,
  importPathViolations,
  layerViolations,
  featureImportViolations,
  legacyComponentsViolations,
  cycleViolations,
  lineBudgetViolations,
};
