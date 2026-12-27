const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sourceRoot = path.join(__dirname, "..", "src");
const expectedByTitle = new Map([
  ["Apply mission logic to Mission Design?", "info"],
  ["Replace the current draft?", "warning"],
  ["Spawn point has no collision surface", "warning"],
  ["Cancel reconstruction?", "warning"],
  ["Unsaved changes", "warning"],
  ["No collision surface at takeoff point", "warning"],
  ["Remove member?", "destructive"],
  ["Clear this browser's app data?", "destructive"],
]);

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(fullPath) : /\.[jt]sx?$/.test(entry.name) ? [fullPath] : [];
  });
}

test("every AlertDialogPopup has an explicit semantic variant and complete header/footer composition", () => {
  const popups = [];
  for (const filePath of sourceFiles(sourceRoot)) {
    const relativePath = path.relative(sourceRoot, filePath);
    const source = fs.readFileSync(filePath, "utf8");
    const popupPattern = /<AlertDialogPopup\b([^>]*)>([\s\S]*?)<\/AlertDialogPopup>/g;
    for (const match of source.matchAll(popupPattern)) {
      const [, attributes, body] = match;
      const variant = attributes.match(/\bvariant=["'](default|info|success|warning|destructive)["']/)?.[1];
      const title = body
        .match(/<AlertDialogTitle\b[^>]*>([\s\S]*?)<\/AlertDialogTitle>/)?.[1]
        ?.replace(/<[^>]+>/g, "")
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&")
        .replace(/\s+/g, " ")
        .trim();
      assert.ok(variant, `${relativePath}: popup needs an explicit semantic variant`);
      assert.ok(title, `${relativePath}: popup needs a title`);
      assert.match(body, /<AlertDialogHeader\b/, `${relativePath}: ${title} needs an AlertDialogHeader`);
      assert.match(body, /<AlertDialogFooter\b/, `${relativePath}: ${title} needs an AlertDialogFooter`);
      assert.equal(expectedByTitle.get(title), variant, `${relativePath}: incorrect variant for “${title}”`);
      popups.push({ relativePath, title, variant });
    }
  }

  assert.equal(popups.length, 10, "update this contract when an AlertDialogPopup is added or removed");
  assert.deepEqual(
    new Set(popups.map(({ title }) => title)),
    new Set(expectedByTitle.keys()),
    "all expected AlertDialog titles must be covered",
  );
});

test("skytrack-ui 0.1.9 renders semantic leading media and fixed popup positioning", () => {
  const packageSource = fs.readFileSync(
    path.join(__dirname, "..", "node_modules", "skytrack-ui", "dist-lib", "alert-dialog.js"),
    "utf8",
  );
  assert.match(packageSource, /function AlertDialogPopup\(\{ className, variant, icon/);
  assert.match(packageSource, /"data-variant": resolvedVariant/);
  assert.match(packageSource, /shouldPrependMedia/);
  assert.match(packageSource, /fixed top-1\/2 left-1\/2/);
});
