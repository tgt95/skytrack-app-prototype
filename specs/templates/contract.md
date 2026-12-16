# Feature ID and user action

Identify the user, problem, entry point, permissions, prerequisites, outcome and exclusions.
Give each section a unique ID heading. Replace these sample names before registering a contract.

## ENT-KEY

Define identity, fields, types, defaults, units, allowed values and lifecycle.
Specify ownership, cardinality, lookup order, compatibility and missing or stale data.

## REQ-KEY

Describe inputs, ordered decisions, outputs and side effects independently of code.
Cover cancellation, failure, empty states, persistence and recovery where relevant.
Cite the source and revision. Separate observed behavior from intended changes.

## AC-KEY

Given a concrete initial state, when one action occurs, specify exact results,
unchanged data and the expected state after reload. Add a separate negative case.

## TEST-KEY

Name the exact executable case, assertions and remaining gaps. For manual-only
scenarios, document steps under the acceptance case and omit this test node.

## DEC-KEY

For an approved change, record the dated decision, authority, scope and superseded IDs.
Omit this section until a decision exists.
