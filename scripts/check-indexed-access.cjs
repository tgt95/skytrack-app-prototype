const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const vendor = path.join(root, "vendor", "3d-model-studio") + path.sep;

function readProject() {
  const file = path.join(root, "tsconfig.indexed-access.json");
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
  if (error) return { errors: [error] };
  return ts.parseJsonConfigFileContent(config, ts.sys, root, {}, file);
}

// Imported vendor sources still enter the program even if excluded from the root files.
function filterDiagnostics(diagnostics) {
  return diagnostics.filter(({ file }) => !file || !path.resolve(root, file.fileName).startsWith(vendor));
}

function checkIndexedAccess() {
  const project = readProject();
  if (project.errors.length) return project.errors;
  const program = ts.createProgram(project.fileNames, project.options);
  return filterDiagnostics(ts.getPreEmitDiagnostics(program));
}

if (require.main === module) {
  const diagnostics = checkIndexedAccess();
  if (diagnostics.length) {
    process.stderr.write(ts.formatDiagnostics(diagnostics, ts.createCompilerHost({})));
    process.exitCode = 1;
  }
}

module.exports = { filterDiagnostics, readProject };
