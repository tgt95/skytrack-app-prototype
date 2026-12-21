const test = require("node:test");
const assert = require("node:assert/strict");
const { buildZoneContactMesh } = require("../src/features/scene/zone-contact-surface.ts");

function ringArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area / 2);
}

function meshArea(mesh) {
  let area = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.vertices[mesh.indices[i]];
    const b = mesh.vertices[mesh.indices[i + 1]];
    const c = mesh.vertices[mesh.indices[i + 2]];
    assert.ok(a && b && c, "each triangle index resolves to a sampled point");
    area += Math.abs((a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)) / 2);
  }
  return area;
}

test("zone contact mesh covers a concave footprint without filling its notch", () => {
  const polygon = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 6, y: 10 },
    { x: 6, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 10 },
    { x: 0, y: 10 },
  ];
  const mesh = buildZoneContactMesh(polygon);

  assert.ok(mesh.vertices.length > polygon.length, "interior sample vertices are included");
  assert.equal(mesh.indices.length % 3, 0);
  assert.ok(Math.abs(meshArea(mesh) - ringArea(polygon)) < 1e-4, "triangles cover the footprint area exactly");
  assert.ok(
    mesh.indices.every((_, index) => {
      if (index % 3 !== 0) return true;
      const a = mesh.vertices[mesh.indices[index]];
      const b = mesh.vertices[mesh.indices[index + 1]];
      const c = mesh.vertices[mesh.indices[index + 2]];
      const x = (a.x + b.x + c.x) / 3;
      const y = (a.y + b.y + c.y) / 3;
      return !(x > 4 && x < 6 && y > 4);
    }),
    "no triangle crosses the concave notch",
  );
});

test("zone contact mesh rejects degenerate or too-small rings", () => {
  assert.deepEqual(buildZoneContactMesh([]), { vertices: [], indices: [] });
  assert.deepEqual(
    buildZoneContactMesh([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]),
    { vertices: [], indices: [] },
  );
});
