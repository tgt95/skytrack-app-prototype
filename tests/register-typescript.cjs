const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const originalResolveFilename = Module._resolveFilename;
const originalLoad = Module._load;
const sourceRoot = path.resolve(__dirname, "../src");

Module._load = function (request, parent, isMain) {
  const assetImport = request.match(/^(.*)\?(url|inline)$/);
  if (!assetImport) {
    return originalLoad.call(this, request, parent, isMain);
  }

  const [, requestPath, mode] = assetImport;
  const resolvedRequest = requestPath.startsWith("@/") ? path.resolve(sourceRoot, requestPath.slice(2)) : requestPath;
  const filename = originalResolveFilename.call(this, resolvedRequest, parent, isMain);

  if (mode === "inline") {
    const mimeType =
      {
        ".gif": "image/gif",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
      }[path.extname(filename)] ?? "application/octet-stream";
    const contents = fs.readFileSync(filename).toString("base64");
    return `data:${mimeType};base64,${contents}`;
  }

  return `/__test_assets/${path.basename(filename)}`;
};

Module._resolveFilename = function (request, parent, isMain, options) {
  const resolvedRequest = request.startsWith("@/") ? path.resolve(__dirname, "../src", request.slice(2)) : request;
  return originalResolveFilename.call(this, resolvedRequest, parent, isMain, options);
};

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};
