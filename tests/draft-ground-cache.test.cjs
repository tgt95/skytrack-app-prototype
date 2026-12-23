const test = require("node:test");
const assert = require("node:assert/strict");
const { createDraftGroundCache } = require("../src/features/scene/draft-ground-cache.ts");

const point = (x, y) => Object.freeze({ x, y });

test("reuses samples for unchanged geometry and context without mutating caller arrays", () => {
  const cache = createDraftGroundCache();
  const viewer = {};
  const points = Object.freeze([point(0, 0), point(2, 1), point(2, 4)]);
  const calls = [];
  const sampler = (missing) => {
    calls.push(missing);
    return missing.map(({ x, y }) => x + y);
  };

  assert.deepEqual(cache.sample(viewer, "surface-a:origin-1:ready", points, sampler, 1), [0, 3, 6]);
  assert.deepEqual(cache.sample(viewer, "surface-a:origin-1:ready", points, sampler, 2), [0, 3, 6]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], points);
  assert.equal(Object.isFrozen(points), true);
});

test("changed geometry, origin, surface, and readiness use separate samples", () => {
  const cache = createDraftGroundCache();
  const viewer = {};
  const ring = Object.freeze([point(0, 0), point(1, 0), point(0, 1)]);
  let calls = 0;
  const sampler = () => {
    calls += 1;
    return [calls, calls, calls];
  };

  cache.sample(viewer, "surface-a:origin-1:ready", ring, sampler, 1);
  cache.sample(
    viewer,
    "surface-a:origin-1:ready",
    Object.freeze([point(0, 0), point(1.1, 0), point(0, 1)]),
    sampler,
    2,
  );
  cache.sample(viewer, "surface-a:origin-2:ready", ring, sampler, 3);
  cache.sample(viewer, "surface-b:origin-1:ready", ring, sampler, 4);
  cache.sample(viewer, "surface-a:origin-1:unready", ring, sampler, 5);
  assert.equal(calls, 5);
});

test("null and invalid callback values can recover on a later call", () => {
  const cache = createDraftGroundCache({ unavailableRetryMs: 10 });
  const viewer = {};
  const points = Object.freeze([point(1, 2), point(3, 4)]);
  let calls = 0;
  const sampler = () => {
    calls += 1;
    return calls === 1 ? [null, Number.NaN] : [5, 6];
  };

  assert.deepEqual(cache.sample(viewer, "unready", points, sampler, 100), [null, null]);
  assert.deepEqual(cache.sample(viewer, "unready", points, sampler, 105), [null, null]);
  assert.equal(calls, 1);
  assert.deepEqual(cache.sample(viewer, "unready", points, sampler, 110), [5, 6]);
  assert.equal(calls, 2);
});

test("mismatched callback output maps all misses to retryable nulls", () => {
  const cache = createDraftGroundCache({ unavailableRetryMs: 0 });
  const viewer = {};
  const points = Object.freeze([point(0, 0), point(1, 1)]);
  let calls = 0;
  const sampler = () => {
    calls += 1;
    return calls === 1 ? [42] : [7, 8];
  };

  assert.deepEqual(cache.sample(viewer, "ready", points, sampler, 1), [null, null]);
  assert.deepEqual(cache.sample(viewer, "ready", points, sampler, 2), [7, 8]);
});

test("isolates viewers, clears one viewer, and bounds recent geometry batches", () => {
  const cache = createDraftGroundCache({ maxEntries: 2, unavailableRetryMs: 0 });
  const firstViewer = {};
  const secondViewer = {};
  const firstPoints = Object.freeze([point(0, 0), point(1, 0)]);
  let firstCalls = 0;
  let secondCalls = 0;
  const firstSampler = () => {
    firstCalls += 1;
    return [10, 11];
  };
  const secondSampler = () => {
    secondCalls += 1;
    return [20, 21];
  };

  assert.deepEqual(cache.sample(firstViewer, "same", firstPoints, firstSampler, 1), [10, 11]);
  assert.deepEqual(cache.sample(secondViewer, "same", firstPoints, secondSampler, 1), [20, 21]);
  assert.deepEqual(cache.sample(firstViewer, "same", firstPoints, firstSampler, 2), [10, 11]);
  cache.sample(firstViewer, "new-ring", Object.freeze([point(0, 0), point(2, 0)]), firstSampler, 3);
  cache.sample(firstViewer, "third-ring", Object.freeze([point(0, 0), point(3, 0)]), firstSampler, 4);
  cache.sample(firstViewer, "same", firstPoints, firstSampler, 5);
  assert.equal(firstCalls, 4, "oldest geometry batch was evicted at the sample bound");
  assert.equal(secondCalls, 1);

  cache.clear(firstViewer);
  cache.sample(firstViewer, "same", firstPoints, firstSampler, 6);
  assert.equal(firstCalls, 5);
  cache.sample(secondViewer, "same", firstPoints, secondSampler, 6);
  assert.equal(secondCalls, 1, "clearing another viewer does not remove this viewer cache");
});

test("empty and wholly invalid geometry do not sample or displace cached ground values", () => {
  const cache = createDraftGroundCache({ maxEntries: 2 });
  const viewer = {};
  const validRing = Object.freeze([point(0, 0), point(1, 0)]);
  let calls = 0;
  const sampler = () => {
    calls += 1;
    return [10, 11];
  };

  assert.deepEqual(cache.sample(viewer, "surface:ready", validRing, sampler, 1), [10, 11]);
  for (let index = 0; index < 1000; index += 1) {
    assert.deepEqual(cache.sample(viewer, `empty:${index}`, Object.freeze([]), sampler, 2 + index), []);
    assert.deepEqual(
      cache.sample(viewer, `invalid:${index}`, Object.freeze([point(Number.NaN, index)]), sampler, 2 + index),
      [null],
    );
  }
  assert.deepEqual(cache.sample(viewer, "surface:ready", validRing, sampler, 2000), [10, 11]);
  assert.equal(calls, 1, "invalid batches neither invoke the sampler nor displace the valid cache entry");
});
