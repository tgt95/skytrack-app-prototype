const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const { filterDiagnostics, readProject } = require("../scripts/check-indexed-access.cjs");

const root = path.resolve(__dirname, "..");
const diagnostic = (fileName) => ({ file: { fileName }, code: 2532 });

test("indexed access skips only files inside the pinned submodule after resolving paths", () => {
  const retained = [
    diagnostic("vendor/3d-model-studio-copy/src/a.ts"),
    diagnostic("vendor/3d-model-studio/../other/a.ts"),
    diagnostic("src/vendor/3d-model-studio/a.ts"),
    diagnostic("vendor/3d-model-studio"),
  ];
  assert.deepEqual(
    filterDiagnostics([
      diagnostic(path.join(root, "vendor/3d-model-studio/src/a.ts")),
      diagnostic("./vendor/3d-model-studio/src/../b.ts"),
      ...retained,
    ]),
    retained,
  );
});

test("mixed diagnostics retain app and global errors even when they mention vendor files", () => {
  const vendor = diagnostic("vendor/3d-model-studio/src/a.ts");
  const app = { ...diagnostic("src/features/example.tsx"), relatedInformation: [vendor] };
  const global = { code: 2688, messageText: "Missing types in vendor/3d-model-studio/" };
  assert.deepEqual(filterDiagnostics([vendor, app, global]), [app, global]);
});

test("the typecheck gate runs strict indexed access over every app TypeScript source", () => {
  const { scripts } = require("../package.json");
  assert.equal(scripts.typecheck, "tsc -b --pretty false && node scripts/check-indexed-access.cjs");
  const project = readProject();
  assert.deepEqual(project.errors, []);
  assert.equal(project.options.strict, true);
  assert.equal(project.options.noUncheckedIndexedAccess, true);
  assert.equal(project.options.noEmit, true);
  const sources = ts.sys.readDirectory(path.join(root, "src"), [".ts", ".tsx"]);
  assert.deepEqual(new Set(project.fileNames), new Set(sources));
});
