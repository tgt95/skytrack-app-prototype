const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");
const originalLoad = Module._load;

const createManager = () => {
  const listeners = new Set();
  return {
    add(options) {
      const id = `toast-${Date.now()}-${Math.random()}`;
      listeners.forEach((listener) => listener({ action: "add", options: { ...options, id } }));
      return id;
    },
    close(id) {
      listeners.forEach((listener) => listener({ action: "close", options: { id } }));
    },
    [" subscribe"](listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};
const passthrough = ({ children }) => React.createElement("div", null, children);
Module._load = function (request, parent, isMain) {
  if (request === "skytrack-ui/toast") {
    return {
      createToastManager: createManager,
      ToastClose: passthrough,
      ToastContent: passthrough,
      ToastDescription: passthrough,
      ToastPortal: passthrough,
      ToastProvider: passthrough,
      ToastRoot: passthrough,
      ToastTitle: passthrough,
      ToastViewport: passthrough,
      useToastManager: () => ({ toasts: [] }),
    };
  }
  if (request === "@phosphor-icons/react") {
    return { CheckCircleIcon: passthrough, WarningCircleIcon: passthrough, WarningIcon: passthrough };
  }
  return originalLoad.call(this, request, parent, isMain);
};

require("./register-typescript.cjs");
require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const {
  SceneActionAlert,
  isValidationAlertMessage,
  notifySceneValidation,
  sceneValidationToastManager,
} = require("../src/features/studio/scene-action-alert.tsx");

test("validation alert matching accepts conflicts and refuses neutral status", () => {
  assert.equal(isValidationAlertMessage("Exclusion overlaps Take-off for drone-1."), true);
  assert.equal(isValidationAlertMessage("Take-off is inside an Exclusion zone."), true);
  assert.equal(isValidationAlertMessage("Placement collision detected."), true);
  assert.equal(isValidationAlertMessage("Surface unavailable."), true);
  assert.equal(isValidationAlertMessage("Could not resolve this placement."), true);
  assert.equal(isValidationAlertMessage("Mission Studio ready."), false);
});

test("SceneActionAlert renders through skytrack-ui Toast composition without throwing", () => {
  const markup = renderToStaticMarkup(
    React.createElement(SceneActionAlert, { message: "Take-off is inside an Exclusion zone.", seq: 1 }),
  );
  assert.equal(typeof markup, "string");

  const source = fs.readFileSync(path.join(__dirname, "../src/ui/components/toast-host.tsx"), "utf8");
  for (const name of ["ToastRoot", "ToastContent", "ToastTitle", "ToastDescription", "ToastClose", "ToastViewport"]) {
    assert.match(source, new RegExp(name));
  }
});

test("repeated validation notifications replace the active toast and add again", () => {
  const events = [];
  const unsubscribe = sceneValidationToastManager[" subscribe"]((event) => events.push(event));
  try {
    notifySceneValidation("Take-off is inside an Exclusion zone.");
    notifySceneValidation("Take-off is inside an Exclusion zone.");
  } finally {
    unsubscribe();
  }

  assert.deepEqual(
    events.map(({ action }) => action),
    ["add", "close", "add"],
  );
  assert.equal(events[0].options.type, "error");
  assert.equal(events[0].options.title, "Take-off is inside an Exclusion zone.");
  assert.equal(events[0].options.timeout, 6500);
});
