const assert = require("node:assert/strict");
const test = require("node:test");
const { checkContracts } = require("../scripts/check-product-contracts.cjs");

test("Mission Studio contracts trace F004 to scenarios and executable tests", () => {
  assert.deepEqual(checkContracts(require("../specs/features.json"), require("../specs/ontology.json")), []);
});

function fixture(change = () => {}) {
  const features = [
    { id: "F001", depends_on: [] },
    { id: "F004", depends_on: ["F001"] },
  ];
  const entities = ["ENT-WORKSPACE", "ENT-PROJECT", "ENT-MISSION", "ENT-DRONE"];
  const nodes = [...entities, "REQ-ACCESS", "DEC-ACCESS", "AC-CHECK", "AC-MANUAL", "TEST-ACCESS"].map((id) => ({
    id,
    source: `specs/access.md#${id.toLowerCase()}`,
    title: id,
    authority: ["REQ-ACCESS", "DEC-ACCESS"].includes(id) ? "APPROVED" : "OBSERVED",
  }));
  const executable = nodes.at(-1);
  executable.test = "tests/access.test.cjs";
  executable.title = "access check";
  const links = [
    ["F004", "requires", "REQ-ACCESS"],
    ["DEC-ACCESS", "authorizes", "REQ-ACCESS"],
    ...entities.map((id) => ["REQ-ACCESS", "concerns", id]),
    ["AC-CHECK", "exercises", "REQ-ACCESS"],
    ["AC-MANUAL", "exercises", "REQ-ACCESS"],
    ["TEST-ACCESS", "verifies", "AC-CHECK"],
  ].map(([from, relation, to]) => ({ from, relation, to }));
  const files = {
    "specs/access.md":
      nodes.map(({ id, authority }) => `## ${id}\n\nAuthority: ${authority}\n`).join("\n") +
      "\nTest title: `access check`\n",
    "tests/access.test.cjs": 'test("access check", () => {});',
  };
  change({ features, nodes, links, files });
  return checkContracts({ features }, { version: 1, nodes, links }, (file) => {
    if (!Object.hasOwn(files, file)) throw new Error(`Missing file ${file}`);
    return files[file];
  });
}

test("manual scenarios and legacy features without mappings remain valid", () => {
  assert.deepEqual(fixture(), []);
});

test("catalog and graph reject missing dependencies, duplicate IDs and broken links", () => {
  const errors = fixture(({ features, nodes, links }) => {
    features[1].depends_on.push("F009");
    nodes.push(nodes[0], { ...nodes[1], id: "bad-id" });
    links.push(
      links[0],
      { ...links[0], from: "F007" },
      { ...links[0], relation: "owns" },
      { ...links[0], from: "ENT-MISSION" },
    );
  }).join("\n");
  for (const message of [
    /dependency F009/,
    /Duplicate ID ENT-WORKSPACE/,
    /Invalid node ID bad-id/,
    /Duplicate link F004/,
    /Dangling link F007/,
    /Invalid link F004 owns/,
    /Invalid link ENT-MISSION requires/,
  ])
    assert.match(errors, message);
});

test("approval needs a decision and consistent authority in the contract", () => {
  assert.match(fixture(({ links }) => links.splice(1, 1)).join("\n"), /REQ-ACCESS: missing decision/);
  const errors = fixture(({ nodes }) => {
    nodes[5].authority = "UNKNOWN";
  }).join("\n");
  assert.match(errors, /DEC-ACCESS: invalid authority/);
  assert.match(errors, /DEC-ACCESS: authority mismatch/);
  assert.match(errors, /Both endpoints must be APPROVED/);
});

test("pilot rejects missing entity, requirement, acceptance and executable coverage", () => {
  const errors = fixture(({ links }) => {
    links.length = 0;
  }).join("\n");
  assert.match(errors, /F004: no requirement covers ENT-DRONE/);
  assert.match(errors, /REQ-ACCESS: missing feature/);
  assert.match(errors, /REQ-ACCESS: missing acceptance scenario/);
  assert.match(errors, /TEST-ACCESS: missing acceptance scenario/);
  assert.match(errors, /F004: no mapped requirements/);
  assert.match(errors, /F004: no mapped executable test/);
});

test("missing anchors, stale titles and missing or disabled test cases fail", () => {
  const stale = fixture(({ files }) => {
    files["specs/access.md"] = files["specs/access.md"]
      .replace("## AC-CHECK", "## AC-OTHER")
      .replace("access check", "stale");
    files["tests/access.test.cjs"] = 'test.skip("access check", () => {});';
  }).join("\n");
  assert.match(stale, /AC-CHECK: expected one heading/);
  assert.match(stale, /TEST-ACCESS: test title mismatch/);
  assert.match(stale, /TEST-ACCESS: missing "access check"/);
  assert.match(
    fixture(({ files }) => {
      delete files["tests/access.test.cjs"];
    }).join("\n"),
    /Missing file tests\/access/,
  );
});

test("coverage gate rejects disconnected features and missing scenario procedures", () => {
  const { checkCoverage } = require("../scripts/check-product-contracts.cjs");
  const catalog = require("../specs/features.json");
  const graph = require("../specs/ontology.json");
  assert.deepEqual(checkCoverage(catalog, graph).errors, []);
  const links = graph.links.filter((link) => link.from !== "F001");
  const result = checkCoverage(
    catalog,
    { ...graph, links },
    () => "## AC-DIALOG\n\nAuthority: OBSERVED\n\n## AC-OTHER\nManual procedure: unrelated steps",
  );
  assert.ok(result.errors.includes("F001: missing requirement link"));
  assert.ok(result.errors.includes("AC-DIALOG: missing verification method"));
});
