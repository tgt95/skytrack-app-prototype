const test = require("node:test");
const assert = require("node:assert/strict");
const { createDraftHoverScheduler } = require("../src/features/studio/draft-hover-scheduler.ts");

function createFrameQueue() {
  let nextId = 1;
  const callbacks = new Map();
  const canceled = new Set();

  return {
    callbacks,
    canceled,
    request(callback) {
      const id = nextId++;
      callbacks.set(id, callback);
      return id;
    },
    cancel(id) {
      canceled.add(id);
    },
    run(id) {
      callbacks.get(id)?.(0);
    },
  };
}

test("draft hover publishes latest point once per frame", () => {
  const frames = createFrameQueue();
  const published = [];
  const scheduler = createDraftHoverScheduler((value) => published.push(value), frames.request, frames.cancel);

  scheduler.schedule({ point: { x: 1, y: 2 }, nearStart: false });
  scheduler.schedule({ point: { x: 1.034, y: 2.067 }, nearStart: false });
  scheduler.schedule({ point: { x: 1.039, y: 2.071 }, nearStart: true });
  assert.equal(frames.callbacks.size, 1);
  assert.deepEqual(published, []);

  frames.run(1);
  assert.deepEqual(published, [{ point: { x: 1.039, y: 2.071 }, nearStart: true }]);
});

test("cancel drops queued hover and ignores a callback already in the frame queue", () => {
  const frames = createFrameQueue();
  const published = [];
  const scheduler = createDraftHoverScheduler((value) => published.push(value), frames.request, frames.cancel);

  scheduler.schedule({ point: { x: 3.1, y: 4.2 }, nearStart: true });
  scheduler.cancel();
  scheduler.schedule({ point: null, nearStart: false });

  frames.run(1);
  assert.deepEqual(published, []);
  scheduler.schedule({ point: { x: 5, y: 6 }, nearStart: false });
  assert.equal(frames.callbacks.size, 2);
  frames.run(2);
  assert.deepEqual(published, [{ point: { x: 5, y: 6 }, nearStart: false }]);
  assert.deepEqual([...frames.canceled], [1]);
});

test("dispose cancels queued work and blocks later schedules", () => {
  const frames = createFrameQueue();
  const published = [];
  const scheduler = createDraftHoverScheduler((value) => published.push(value), frames.request, frames.cancel);

  scheduler.schedule({ point: { x: 8, y: 9 }, nearStart: false });
  scheduler.dispose();
  scheduler.schedule({ point: { x: 10, y: 11 }, nearStart: false });
  frames.run(1);

  assert.deepEqual(published, []);
  assert.deepEqual([...frames.canceled], [1]);
  assert.equal(frames.callbacks.size, 1);
});

test("effect cleanup and setup replay reactivates scheduler without reviving stale work", () => {
  const frames = createFrameQueue();
  const published = [];
  const scheduler = createDraftHoverScheduler((value) => published.push(value), frames.request, frames.cancel);

  scheduler.schedule({ point: { x: 1, y: 1 }, nearStart: false });
  scheduler.dispose();
  scheduler.activate();
  scheduler.schedule({ point: { x: 2.5, y: 3.5 }, nearStart: true });

  frames.run(1);
  assert.deepEqual(published, []);
  frames.run(2);
  assert.deepEqual(published, [{ point: { x: 2.5, y: 3.5 }, nearStart: true }]);
  assert.deepEqual([...frames.canceled], [1]);
});
