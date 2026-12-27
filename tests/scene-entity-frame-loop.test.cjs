const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../src/features/scene/scene-viewer-entities.ts"), "utf8");

test("scene entity frames run continuously only for active updates and wake on Cesium renders", () => {
  assert.match(
    source,
    /const needsContinuousFrames = \(\) =>[\s\S]*simActiveRef\.current[\s\S]*simulationRunningRef\.current/,
  );
  assert.match(source, /getDroneModelState\(\) === "loading"/);
  assert.match(source, /entry\.state === "loading"/);
  assert.match(source, /settleRef\.current > 0/);
  assert.match(source, /if \(needsContinuousFrames\(\)\) scheduleTick\(\)/);
  assert.match(source, /viewer\.scene\.preUpdate\.addEventListener\(wakeOnRender\)/);
  assert.match(source, /viewer\.scene\.preUpdate\.removeEventListener\(wakeOnRender\)/);
  assert.doesNotMatch(source, /const tick = \(\) => \{\s*raf = requestAnimationFrame\(tick\)/);
});
