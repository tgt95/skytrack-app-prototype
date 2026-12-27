const test = require("node:test");
const assert = require("node:assert/strict");
const { createExclusionSurfaceClient } = require("../src/shared/exclusion-surface-client.ts");
class FakePort {
  messages = [];
  listeners = new Map();
  terminated = 0;
  postMessage(message) {
    this.messages.push(message);
  }
  addEventListener(type, listener) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }
  terminate() {
    this.terminated++;
  }
  emit(type, event) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  reply(request, kind, value = {}) {
    this.emit("message", { data: { requestId: request.requestId, generation: request.generation, kind, ...value } });
  }
}
const initialize = {
  blob: new Blob([]),
  identity: { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" },
  generation: 7,
};
const ray = { origin: { x: 0, y: 0, z: 3 }, direction: { x: 0, y: 0, z: -1 } };
const request = (key) => ({
  mode: "surface",
  minimumGapM: 2,
  heightM: 4,
  anchors: [],
  requestKey: key,
  generation: 100,
});
const tick = () => new Promise((accept) => queueMicrotask(accept));
async function readyClient() {
  const port = new FakePort();
  const client = createExclusionSurfaceClient(port, initialize);
  port.reply(port.messages[0], "ready");
  await client.ready;
  return { port, client };
}

test("client waits for init, routes request IDs, and preserves resolver payload identity", async () => {
  const port = new FakePort();
  const client = createExclusionSurfaceClient(port, initialize);
  const pending = client.queryRay(ray);
  await tick();
  assert.equal(port.messages.length, 1);
  assert.equal(port.messages[0].kind, "init");
  assert.equal(port.messages[0].generation, 7);
  port.reply(port.messages[0], "ready");
  await client.ready;
  await tick();
  const query = port.messages.at(-1);
  assert.equal(query.kind, "query");
  port.reply({ ...query, requestId: query.requestId + 100 }, "query", { result: { ok: true, hit: "wrong" } });
  port.reply(query, "query", { result: { ok: true, hit: null } });
  assert.deepEqual(await pending, { ok: true, hit: null });
  const solve = client.resolve(request("selected"));
  await tick();
  const message = port.messages.at(-1);
  assert.equal(message.request.requestKey, "selected");
  assert.equal(message.request.generation, 100);
  assert.equal(message.generation, 7);
  const result = {
    ok: false,
    diagnostic: { code: "COVERAGE_HOLE", message: "Hole" },
    requestKey: "selected",
    generation: 100,
  };
  port.reply(message, "resolve", { result });
  assert.deepEqual(await solve, result);
  client.dispose();
  assert.equal(port.terminated, 1);
});

test("only latest queued resolve is sent behind active geometry, without duplicate backlog", async () => {
  const { port, client } = await readyClient();
  const first = client.resolve(request("first"));
  await tick();
  const active = port.messages.at(-1);
  const second = client.resolve(request("second"));
  const secondRejected = assert.rejects(second, { code: "SUPERSEDED" });
  const third = client.resolve(request("third"));
  await tick();
  await secondRejected;
  assert.equal(port.messages.filter((m) => m.kind === "resolve").length, 1);
  port.reply(active, "resolve", { result: { ok: false, diagnostic: { code: "FIRST", message: "first" } } });
  await first;
  await tick();
  const latest = port.messages.at(-1);
  assert.equal(latest.request.requestKey, "third");
  port.reply(latest, "resolve", { result: { ok: false, diagnostic: { code: "THIRD", message: "third" } } });
  assert.equal((await third).diagnostic.code, "THIRD");
  client.dispose();
});

test("stale generation and wrong-kind responses reject rather than resolving as valid geometry", async () => {
  const { port, client } = await readyClient();
  const stale = client.queryRay(ray);
  const staleRejected = assert.rejects(stale, { code: "STALE_GENERATION" });
  await tick();
  const message = port.messages.at(-1);
  port.reply({ ...message, generation: 6 }, "query", { result: { ok: true, hit: null } });
  await staleRejected;
  const wrong = client.queryRay(ray);
  const wrongRejected = assert.rejects(wrong, { code: "INVALID_RESPONSE" });
  await tick();
  port.reply(port.messages.at(-1), "ready");
  await wrongRejected;
  client.dispose();
});

test("Worker errors and disposal reject active and queued work, terminate and clear listeners", async () => {
  for (const operation of ["error", "messageerror", "dispose"]) {
    const { port, client } = await readyClient();
    const query = client.queryRay(ray),
      active = client.resolve(request("active")),
      queued = client.resolve(request("queued"));
    const expected = operation === "dispose" ? "DISPOSED" : "WORKER_ERROR";
    const rejected = [query, active, queued].map((value) => assert.rejects(value, { code: expected }));
    await tick();
    if (operation === "dispose") client.dispose();
    else port.emit(operation, { message: "Renderer Worker unavailable" });
    await Promise.all(rejected);
    assert.equal(port.terminated, 1);
    assert.ok([...port.listeners.values()].every((set) => set.size === 0));
    client.dispose();
    assert.equal(port.terminated, 1);
    await assert.rejects(client.queryRay(ray), { code: "DISPOSED" });
    await assert.rejects(client.resolve(request("late")), { code: "DISPOSED" });
  }
});

test("init failure, transport throw and early disposal settle ready and future work", async () => {
  const port = new FakePort();
  const client = createExclusionSurfaceClient(port, initialize);
  const failed = assert.rejects(client.ready, { code: "DECODE_FAILED" });
  port.reply(port.messages[0], "error", { diagnostic: { code: "DECODE_FAILED", message: "bad asset" } });
  await failed;
  await assert.rejects(client.queryRay(ray), { code: "DECODE_FAILED" });
  client.dispose();
  const earlyPort = new FakePort();
  const early = createExclusionSurfaceClient(earlyPort, initialize);
  const disposed = assert.rejects(early.ready, { code: "DISPOSED" });
  early.dispose();
  await disposed;
  const throws = new FakePort();
  throws.postMessage = () => {
    throw new Error("detached");
  };
  const broken = createExclusionSurfaceClient(throws, initialize);
  await assert.rejects(broken.ready, { code: "WORKER_ERROR" });
  assert.equal(throws.terminated, 1);
});
