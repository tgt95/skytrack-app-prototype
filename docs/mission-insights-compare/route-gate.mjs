// Read-only receipt check for the Compare implementation plan. Run from the Studio root.
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const routes = {
  P0: [[], "12345678", ""],
  C1: [["P0"], "12345", ""],
  A2: [["C1"], "1245", ""],
  F2: [["C1"], "135", ""],
  C3: [["A2", "F2"], "12345678", "27"],
  C4: [["C3"], "12345678", "128"],
  A5: [["C4"], "1245678", "34578"],
  F5: [["C4"], "1345678", "678"],
  I6: [["A5", "F5"], "12345678", "12345678"],
};
const names = ["integration", "assets", "fleet", "acceptance", "governance", "ui-design", "ui-components", "ui-review"];
const args = process.argv.slice(2);
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function present(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function hash(path) {
  const bytes = readFileSync(path);
  requireThat(bytes.length > 0, "Empty file: " + path);
  return createHash("sha256").update(bytes).digest("hex");
}
function proof(item, label) {
  requireThat(present(item?.path) && present(item?.sha256), "Missing proof: " + label);
  requireThat(statSync(item.path).isFile() && hash(item.path) === item.sha256, "Stale proof: " + label);
}
const links = {
  H01: ["brain", "coordinator", "scope"],
  H02: ["brain", "reviewer", "scope"],
  H03: ["coordinator", "reviewer", "contract"],
  H04: ["coordinator", "maker", "contract"],
  H05: ["maker", "coordinator", "diff"],
  H06: ["maker", "reviewer", "diff"],
  H07: ["reviewer", "coordinator", "review"],
  H08: ["coordinator", "brain", "validation"],
  H09: ["brain", "coordinator", "brainAcceptance"],
};
function checkHandoffs(r, closing) {
  const seen = new Set();
  let previous = null;
  for (const [id, [from, to, subject]] of Object.entries(links)) {
    const pre = id <= "H04";
    if (!pre && !closing) break;
    const item = (pre ? r.handoffs : r.returns)?.[id];
    const scope = {
      id,
      task: r.task,
      wi: r.wi,
      revision: r.revision,
      attempt: r.attempt,
      contractRev: r.contractRev,
      configRev: r.configRev,
      subject: r[subject].sha256,
      snapshot: pre ? r.scope.sha256 : r.snapshot,
    };
    for (const side of ["offer", "accept"]) {
      const ref = item?.[side];
      proof(ref, id + " " + side);
      requireThat(!seen.has(ref.sha256), "Reused handoff: " + id);
      seen.add(ref.sha256);
      const record = JSON.parse(readFileSync(ref.path, "utf8"));
      const offer = side === "offer";
      const expected = {
        ...scope,
        actor: r[offer ? from : to],
        peer: r[offer ? to : from],
        decision: offer ? "SUBMITTED" : "ACCEPTED",
        previous,
      };
      for (const [key, value] of Object.entries(expected)) {
        requireThat(record[key] === value, id + " " + side + " mismatch: " + key);
      }
      requireThat(present(record.observation) && present(record.origin), id + " missing evidence or provenance");
      previous = ref.sha256;
    }
  }
}
function check(phase, wi, receiptPath, task = null) {
  requireThat(
    ["route", "open", "close"].includes(phase) && Object.hasOwn(routes, wi),
    "Expected route|open|close WI [receipt.json]",
  );
  const [deps, ids, reviews] = routes[wi];
  const docs = [
    "../mission-insights-compare-plan.md",
    "route-gate.mjs",
    ...[...ids].map((i) => "0" + i + "-" + names[Number(i) - 1] + ".md"),
  ];
  const hashes = {};
  for (const name of docs) {
    const path = resolve(here, name);
    requireThat(readFileSync(path, "utf8").trimEnd().split("\n").length <= 500, "Split file: " + name);
    hashes[name] = hash(path);
  }
  const checks = [...reviews].map((n) => "R0" + n);
  if (phase === "route") {
    console.log(JSON.stringify({ wi, revision: "R4", deps, checks, links, hashes }, null, 2));
    return;
  }
  const r = JSON.parse(readFileSync(receiptPath, "utf8"));
  if (task !== null) {
    requireThat(r.task === task && r.status === "COMPLETE" && r.closed === true, "Missing accepted dependency: " + wi);
  }
  requireThat(r.wi === wi && r.revision === "R4" && r.readiness === "PASS", "Wrong scope, revision or readiness");
  for (const field of ["task", "attempt", "contractRev", "configRev", "maker", "reviewer", "coordinator", "brain"]) {
    requireThat(present(r[field]), "Missing " + field);
  }
  requireThat(
    new Set([r.maker, r.reviewer, r.coordinator, r.brain].map((x) => x.trim().toLowerCase())).size === 4,
    "Role conflict",
  );
  for (const [name, digest] of Object.entries(hashes)) {
    requireThat(r.hashes?.[name] === digest, "Route changed: " + name);
  }
  for (const field of ["contract", "scope", "makerRoute", "reviewerRoute"]) proof(r[field], field);
  for (const dep of deps) {
    const ref = r.dependencies?.[dep];
    proof(ref, dep);
    check("close", dep, ref.path, r.task);
  }
  if (checks.length) {
    for (const field of ["ia", "coverage", "uiBrief", "themeEvidence"]) proof(r[field], field);
    requireThat(r.uiA === "PASS", "UI-A closed");
    if (r.stage7 === "PASS") proof(r.preflight, "preflight");
    else requireThat(r.stage7 === "NOT_REQUIRED" && present(r.stage7Reason), "Stage 7 unresolved");
  }
  if (phase === "close") {
    for (const field of ["openedReceipt", "diff", "validation", "review", "dispositions"]) proof(r[field], field);
    const opened = JSON.parse(readFileSync(r.openedReceipt.path, "utf8"));
    for (const field of [
      "wi",
      "task",
      "revision",
      "attempt",
      "contractRev",
      "configRev",
      "hashes",
      "maker",
      "reviewer",
      "coordinator",
      "brain",
      "readiness",
      "contract",
      "scope",
      "makerRoute",
      "reviewerRoute",
      "dependencies",
      ...(checks.length
        ? [
            "uiA",
            "ia",
            "coverage",
            "uiBrief",
            "themeEvidence",
            "stage7",
            r.stage7 === "PASS" ? "preflight" : "stage7Reason",
          ]
        : []),
    ]) {
      requireThat(Object.hasOwn(opened, field), "Incomplete opening receipt: " + field);
    }
    for (const key of Object.keys(opened)) {
      requireThat(JSON.stringify(opened[key]) === JSON.stringify(r[key]), "Changed open receipt: " + key);
    }
    requireThat(
      opened.wi === wi && opened.attempt === r.attempt && opened.task === r.task && opened.readiness === "PASS",
      "Wrong opening receipt",
    );
    requireThat(
      present(r.snapshot) && r.snapshot === r.reviewedSnapshot && r.snapshot === r.checkedSnapshot,
      "Snapshot mismatch",
    );
    requireThat(
      r.verdict === "PASS" && r.scopeVerified === true && r.criteriaPassed === true && r.unresolved === 0,
      "Gate closed",
    );
    if (checks.length) {
      requireThat(r.uiB === "PASS", "UI-B closed");
      proof(r.reconciliation, "reconciliation");
      for (const id of checks) {
        requireThat(r.results?.[id]?.verdict === "PASS", "Missing UI check: " + id);
        proof(r.results[id], id);
      }
    }
    if (wi === "I6") {
      proof(r.audit, "final audit");
      requireThat(r.uiC === "PASS" && r.auditExit === 0, "UI-C closed");
    }
    requireThat(Object.hasOwn(opened, "handoffs") && !Object.hasOwn(opened, "returns"), "Invalid opening handoffs");
    proof(r.brainAcceptance, "Brain decision");
  }
  if (phase === "open") requireThat(!Object.hasOwn(r, "returns"), "Premature closing handoffs");
  checkHandoffs(r, phase === "close");
  if (task === null) console.log("RECEIPT CHECK PASS", phase, wi, hash(receiptPath));
}
try {
  check(args[0], args[1], args[2]);
} catch (error) {
  console.error("STOP", error.message);
  process.exitCode = 1;
}
