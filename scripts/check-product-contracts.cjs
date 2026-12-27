const fs = require("node:fs");
const path = require("node:path");
const schema = require("../specs/ontology.schema.json");

const read = (file) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const matches = (field, value) => typeof value === "string" && new RegExp(field.pattern).test(value);
const kinds = {
  contains: ["ENT", "ENT"],
  references: ["ENT", "ENT"],
  requires: ["F", "REQ"],
  concerns: ["REQ", "ENT"],
  exercises: ["AC", "REQ"],
  verifies: ["TEST", "AC"],
  affects: ["BUG|DEBT", "REQ"],
  authorizes: ["DEC", "REQ"],
};
const kind = (id) => (/^F\d+$/.test(id) ? "F" : id.split("-")[0]);

function checkSource({ id, source, title, authority, test }, load, errors) {
  const fields = schema.$defs.node.properties;
  if (!matches(fields.source, source) || !source.endsWith("#" + id.toLowerCase())) {
    errors.push(`${id}: invalid source ${source}`);
    return;
  }
  const file = source.split("#")[0];
  const sections = load(file)
    .split(/^#{1,6} +/m)
    .slice(1)
    .map((section) => section.split(/\r?\n/))
    .filter(([heading]) => heading.trim() === id);
  if (sections.length !== 1) errors.push(`${id}: expected one heading in ${file}`);
  const lines = sections[0] ?? [];
  if (!lines.includes(`Authority: ${authority}`)) errors.push(`${id}: authority mismatch in ${file}`);
  if (kind(id) !== "TEST") {
    if (test !== undefined) errors.push(`${id}: only TEST nodes can specify a test file`);
    return;
  }
  if (!lines.includes("Test title: `" + title + "`")) errors.push(`${id}: test title mismatch in ${file}`);
  if (!matches(fields.test, test)) {
    errors.push(`${id}: invalid test path ${test}`);
    return;
  }
  // Inspect literal node:test declarations only. Never execute a command from a contract.
  const tests = load(test).matchAll(/^\s*test\(\s*(["'])(.*?)\1\s*,/gm);
  if (![...tests].some((match) => match[2] === title)) errors.push(`${id}: missing "${title}" in ${test}`);
}

function checkContracts({ features }, { version, nodes, links }, load = read) {
  const errors = [];
  if (version !== schema.properties.version.const) errors.push(`Unsupported ontology version ${version}`);
  const all = new Map();
  for (const item of [...features, ...nodes]) {
    if (all.has(item.id)) errors.push(`Duplicate ID ${item.id}`);
    all.set(item.id, item);
  }
  const featureIds = new Set(features.map(({ id }) => id));
  for (const { id, depends_on } of features) {
    if (!/^F\d{3,}$/.test(id)) errors.push(`Invalid feature ID ${id}`);
    for (const dependency of depends_on) {
      if (dependency === id || !featureIds.has(dependency)) errors.push(`${id}: invalid dependency ${dependency}`);
    }
  }

  const edges = new Set();
  for (const { from, relation, to } of links) {
    const key = `${from} ${relation} ${to}`;
    if (edges.has(key)) errors.push(`Duplicate link ${key}`);
    edges.add(key);
    if (!all.has(from) || !all.has(to)) {
      errors.push(`Dangling link ${key}`);
      continue;
    }
    const pair = Object.hasOwn(kinds, relation) && kinds[relation];
    if (!pair || !pair[0].split("|").includes(kind(from)) || pair[1] !== kind(to)) errors.push(`Invalid link ${key}`);
    if (relation === "authorizes" && [from, to].some((id) => all.get(id).authority !== "APPROVED")) {
      errors.push(`Both endpoints must be APPROVED for ${key}`);
    }
  }

  const targets = (id, rel) => links.filter(({ from, relation }) => from === id && relation === rel).map((l) => l.to);
  const sources = (id, rel) => links.filter(({ to, relation }) => to === id && relation === rel).map((l) => l.from);
  for (const node of nodes) {
    const { id, authority } = node;
    if (!matches(schema.$defs.id, id)) {
      errors.push(`Invalid node ID ${id}`);
      continue;
    }
    if (!schema.$defs.node.properties.authority.enum.includes(authority)) errors.push(`${id}: invalid authority`);
    if (!node.title?.trim()) errors.push(`${id}: missing title`);
    try {
      checkSource(node, load, errors);
    } catch (error) {
      errors.push(`${id}: ${error.message}`);
    }
    if (kind(id) === "REQ") {
      if (!sources(id, "requires").length) errors.push(`${id}: missing feature`);
      if (!targets(id, "concerns").length) errors.push(`${id}: missing entity`);
      if (!sources(id, "exercises").length) errors.push(`${id}: missing acceptance scenario`);
      if (authority === "APPROVED" && !sources(id, "authorizes").length) errors.push(`${id}: missing decision`);
    }
    if (kind(id) === "AC" && !targets(id, "exercises").length) errors.push(`${id}: missing requirement`);
    if (kind(id) === "TEST" && !targets(id, "verifies").length) errors.push(`${id}: missing acceptance scenario`);
  }

  const pilot = targets("F004", "requires");
  if (!pilot.length) errors.push("F004: no mapped requirements");
  const entities = pilot.flatMap((id) => targets(id, "concerns"));
  for (const entity of ["ENT-WORKSPACE", "ENT-PROJECT", "ENT-MISSION", "ENT-DRONE"]) {
    if (!entities.includes(entity)) errors.push(`F004: no requirement covers ${entity}`);
  }
  for (const requirement of pilot) {
    const cases = sources(requirement, "exercises");
    if (!cases.some((id) => sources(id, "verifies").length)) {
      errors.push(`F004: ${requirement} has no mapped executable test`);
    }
  }
  if (!pilot.some((requirement) => sources(requirement, "exercises").some((id) => sources(id, "verifies").length))) {
    errors.push("F004: no mapped executable test");
  }
  return errors;
}

// Run after graph integrity checks so every counted edge has valid endpoints.
function checkCoverage({ features }, { nodes, links }, load = read) {
  const errors = [];
  const required = new Set(links.filter((l) => l.relation === "requires").map((l) => l.from));
  const tested = new Set(links.filter((l) => l.relation === "verifies").map((l) => l.to));
  const scenarios = nodes.filter((n) => kind(n.id) === "AC");
  for (const { id, verification } of features) {
    if (!required.has(id)) errors.push(id + ": missing requirement link");
    if (!verification?.procedure?.trim() || !verification?.expected?.trim()) {
      errors.push(id + ": missing verification procedure or expected result");
    }
  }
  let manualOnly = 0;
  for (const { id, source } of scenarios) {
    if (tested.has(id)) continue;
    const section = load(source.split("#")[0])
      .split(/^#{1,6} +/m)
      .find((s) => s.split(/\r?\n/)[0].trim() === id);
    if (!/^Manual procedure:[ \t]+\S/m.test(section ?? "")) errors.push(id + ": missing verification method");
    else manualOnly++;
  }
  return {
    errors,
    linked: required.size,
    features: features.length,
    scenarios: scenarios.length,
    testLinked: tested.size,
    manualOnly,
  };
}

if (require.main === module) {
  try {
    const catalog = JSON.parse(read("specs/features.json"));
    const graph = JSON.parse(read("specs/ontology.json"));
    const errors = checkContracts(catalog, graph);
    if (errors.length) throw new Error(errors.join("\n"));
    const result = checkCoverage(catalog, graph);
    if (result.errors.length) throw new Error(result.errors.join("\n"));
    console.log("Product contract links PASS", catalog.coverage, result);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkContracts, checkCoverage };
