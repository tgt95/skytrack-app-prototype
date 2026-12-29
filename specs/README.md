# Mission Studio product contracts

Use this directory to answer three questions before changing behavior. What should happen? What else depends on it? How would we notice a regression? The F004 Drone deletion pilot is the first linked example; its lookup contract and limits are in [drone-deletion.md](drone-deletion.md).

## Where to start

1. Find the user action in [features.json](features.json), the only feature index. Follow `depends_on` for prerequisites. Look up reverse dependencies before changing a shared rule.
2. Find that feature ID in [ontology.json](ontology.json). Follow its requirements to their entities, scenarios and tests. Read each node's `source` section. Follow links in both directions to identify other consumers and open issues. For example, F004 requires REQ-SCOPE and REQ-MATCH; these concern ENT-WORKSPACE, ENT-PROJECT, ENT-MISSION and ENT-DRONE, and exercise acceptance cases such as AC-ID. AC-ID is verified by TEST-ID, which names the exact Node test.
3. Reproduce the behavior from the contract's inputs and examples. Compare the observed result with the intended outcome. A missing link is a coverage gap. Never assume an unlisted consumer is safe.

### Authority and scope

- **APPROVED** requires a dated Owner decision or an approved product requirement. Record the source, precise scope and any superseded rule.
- **OBSERVED** describes an inspected revision, test or runtime observation. Include its source and limitations. An existing bug can be observed.
- **UNRESOLVED** marks missing evidence, contradictions or pending decisions. Record alternatives, the affected IDs and who must decide. Escalate changes to product meaning to the Owner.

Keep an approved rule intact when behavior differs. Record the discrepancy separately. For conflicting approved sources, use an explicit superseding decision or flag the conflict. Approval to document a feature does not approve its behavior.

**Partial inventory.** F001–F003 preserve the behavior and work status from the earlier Projects, Worlds and AI models inventory. Treat them as unreconciled. The following records preserve the legacy validation metadata for provenance only:

| Feature | Historical `observed_at` (UTC) | Legacy verdict | Artifact revision recorded then | Historical validation locator |
| --- | --- | --- | --- | --- |
| F001 | `2026-10-20T13:44:00Z` | PASS | `standalone build 2026-10-20: index-Cjt0zWux.js; untracked source tree` | `2026-10-20` · `2026-10-20-mission-studio-workspace-resource-management/validation.md` |
| F002 | `2026-10-21T11:47:12Z` | CONCERNS | `standalone build 2026-10-21: index-CfbsYJfC.js; World-card visual check not run` | `2026-10-20` · `2026-10-20-mission-studio-workspace-resource-management/validation.md` |
| F003 | `2026-10-21T03:59:22Z` | CONCERNS | `standalone build 2026-10-21: index-CV1hgzws.js; source tree has unrelated workspace changes` | `2026-10-21` · `2026-10-21-mission-studio-ai-model-import/validation.md` |

These timestamps, verdicts and artifact revisions are historical and stale. F001–F003 current evidence remains `null`; the table does not establish current behavior or coverage. The F003 locator points to the AI model import validation record and does not establish validation of later model-card management behavior. Historical task identifiers are provenance locators, not links required by the standalone app. No check requires access to old conversations.

F004 remains IN_PROGRESS because browser dialog and system verification remain open. Owner-approved access and composite identity rules are distinct from runtime coverage. TEST-SCOPE proves project-reference Workspace filtering; TEST-IDENTITY proves deterministic synthetic profile lookup, warning, edit, delete, stale-key, persistence and reload behavior. See the partial mapping in [coverage.md](coverage.md).

## Change procedure

| Change | Before editing | Before handoff |
| --- | --- | --- |
| New feature or ad-hoc request | Identify the user problem, existing rules and neighboring features. Draft the affected contract and acceptance cases first. | Record decisions and update affected links. Include the failure path and the effects on stored data. Run `node scripts/check-product-contracts.cjs` and the focused product-contract tests after changing this map. |
| Bug | Trace the failing action to a requirement and reproduce the mismatch. | Keep the intended rule, add a regression case and record failure before the fix and success after it. |
| Intentional behavior change | Identify the decision owner, impacted scenarios, data compatibility and rollback. | Cite the new decision, retain previous IDs and history, and update examples and checks together. |
| Refactor or workaround | Pin expected behavior. Check incoming references. | Rerun impacted scenarios. Record any debt, responsible party and removal condition. |

Use the [contract template](templates/contract.md) and [issue template](templates/issue.md). Keep test inputs small and synthetic. Do not copy customer data, local machine paths or private logs into these files.

Keep work status separate from authority. Start at `NOT_STARTED`, move to `IN_PROGRESS` after prerequisites pass, and record the owner and next action for `BLOCKED`. Mark `COMPLETE` only after required checks and reviews pass on the stated revision. Record the verification procedure, expected result, applicable static, runtime and system checks, and dated evidence. If behavior changes, preserve earlier evidence as history, clear stale proof and reopen affected items. Keep coverage `UNRECONCILED` until all agreed scope is checked.

At handoff list IDs touched, related features checked, changed paths, decisions, actual results, untested paths and outstanding risks. A passing test for one rule cannot establish completion for a whole feature.

## How to read and extend the map

The [schema](ontology.schema.json) defines a small vocabulary. IDs are stable and unique. Never recycle them. Use the next free `Fnnn` in the feature index. All other IDs start with a type and a hyphenated uppercase key. Use a Markdown heading containing only the ID, with the lowercase ID as its anchor. Paths start at the app root. Store each rule once in the contract. Node titles summarize it.

| From | Relation | To | Meaning |
| --- | --- | --- | --- |
| ENT | contains | ENT | Membership or ownership, with scope and multiplicity in the contract |
| ENT | references | ENT | A lookup across objects, with identity and fallback rules |
| F | requires | REQ | A feature depends on a behavioral requirement |
| REQ | concerns | ENT | A rule applies to an entity |
| AC | exercises | REQ | A scenario supplies observable acceptance criteria |
| TEST | verifies | AC | An executable check covers the stated scenario |
| BUG or DEBT | affects | REQ | A discrepancy or deferred risk affects a rule |
| DEC | authorizes | REQ | An Owner decision establishes a rule |

Links index the statements at their source nodes. Trace a proposed change in reverse from entity to requirement to feature, then to scenarios, tests and issues. Check the stated scope of each link. For a TEST, include the exact test title and covered assertions in its section. For a scenario without a test, state the manual procedure and remaining gap. Never execute commands copied from an untrusted record.

Run `node scripts/check-product-contracts.cjs` to validate catalog dependencies, graph links, source anchors, authority and mapped test titles. Run `npm test` to execute the standalone app's registered Node test suite; during a focused contract edit, the targeted test files may be run directly first.

## Working-tree inventory, 2026-12-26

Scope includes public entry, Workspace resources, planning, navigation, playback and reports. Developer scenarios, test bridges and vendor internals are excluded. The 2026-12-26 inventory indexed 110 features. T-804 adds F166 for Create Mission → World → 2D; the current catalog has 111 features and 177 acceptance scenarios. See the durable [coverage index](coverage.md) for the fixed 116 R13 action-level rows, supplementary F165/F166 behaviors, source-to-feature-to-REQ/ENT/AC/verification traces and explicit exclusions. G2 checks complete reachable-action reconciliation and structural traceability for the inventory scope. Owner decisions dated 2026-12-26 close the per-drone Home and Workspace Drone identity policy questions. Runtime evidence remains incomplete (2 PASS, 30 PARTIAL, 137 NOT_RUN). T-771 synthetic implementation assertions for approved `(workspaceId, droneId)` profile identity pass; `DEBT-ID` remains unresolved pending independent review of the corrected handoff. Browser dialog and route timing checks remain open. These limits do not alter the earlier G2 catalog verdict. F001–F003 link to inspected branches. Earlier evidence is historical.

Legacy evidence paths below lacked the structured timestamp and revision required for a current PASS. F008–F010 are reopened for verification. This does not revoke earlier results.

| Feature | Historical status | Evidence locator |
| --- | --- | --- |
| F008 | COMPLETE | `agents/task-work/T-698/completion-checks.md` |
| F009 | COMPLETE | `agents/task-work/T-698/completion-checks.md` |
| F010 | COMPLETE | `agents/task-work/T-699/completion-checks.md` |
| F011 | IN_PROGRESS | `agents/task-work/T-700/completion-checks.md` |
| F012 | IN_PROGRESS | `agents/task-work/T-700/completion-checks.md` |
| F013 | BLOCKED | `agents/task-work/T-709/completion-checks.md` |
| F014 | BLOCKED | `agents/task-work/T-709/completion-checks.md` |
| F015 | IN_PROGRESS | `agents/task-work/T-767/` |

### Coverage gate

Run `node scripts/check-product-contracts.cjs` whenever a behavior changes. Count a feature only when it links to a requirement with an entity and an acceptance scenario. Every scenario needs a named test assertion or a nonempty `Manual procedure:` in its own section. Keep manual checks for branches outside the mapped assertions. The CLI reports test-linked and manual-only scenarios separately. A passing graph check establishes traceability within this index. It cannot detect features omitted from the index or prove a runtime result.

For new surfaces, compare the UI entry point, source, persistence and error branches with the index before extending it. Preserve existing IDs. F048 and F049 were folded into F035 during inventory reconciliation. See [surface reconciliation](surface-reconciliation.md) for F061–F064 and updated library, fleet and sensor rules. See [library and navigation](library-and-navigation.md) for source-backed F065–F072 and F076–F079 route behaviors, the unallocated F073–F075 IDs, and remaining static/runtime limits. DEBT-HOME-SCOPE and DEBT-ID now track implementation compliance only; their policy decisions are recorded in [DEC-DRONE-HOME-AND-IDENTITY](decision-per-drone-home-and-identity.md#dec-drone-home-and-identity).
