# MarketNexa Codex Task Board

**Last verified:** 17 November 2026 (Australia/Perth); PR heads and CI refreshed for this publication.
**Repository:** [aaronpalmer1978-dev/aamaz-erp](https://github.com/aaronpalmer1978-dev/aamaz-erp) — verified private
**Board source:** [`codex/marketnexa-coordination-baseline`](https://github.com/aaronpalmer1978-dev/aamaz-erp/tree/codex/marketnexa-coordination-baseline), draft PR [#35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35)
**Use:** Coordination snapshot for the separate authoritative GitHub issues and PRs. This board does not authorize work, change business rules, or make unpublished local changes available to other sessions.

## Workstream ownership

| Workstream | Ownership | Coordination boundary |
|---|---|---|
| Codex 1 | Core Platform, Architecture, Administration, Security, shared contracts and integration | Owns shared contracts and integration review; does not take ownership of module implementation. |
| Codex 2 | Products, Services, Customers and Suppliers | Owns master data; coordinate before changing inventory identity, UOM, consumable, POS or accounting contracts. |
| Codex 3 | Help & Support / Support & Operations | Remains focused on support, diagnostics, monitoring and recovery; exclude Inventory-owned files. |
| Codex 4 | Market POS, checkout, tenders, receipts and reconciliation | May proceed with source review and non-posting work; stock and financial posting remain gated by approved contracts. |
| Codex 5 | Inventory & Stock Control | Designated Inventory owner; current work is readiness/source review only until a separate implementation authorization is recorded. |
| Codex 6 | Independent QA, testing, security and release readiness | Selects eligible reviews independently, owns QA findings, and retests changed commits. Codex 1 cannot mark work QA-passed or suppress a finding. |

## Status definitions

Use the lifecycle in `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`: Ready, Claimed, In Progress, Development Complete — Awaiting QA, QA In Progress, Corrections Required, QA Passed — Awaiting Integration, Integration Review, Integrated — Pending Acceptance, Accepted, or Blocked. A status applies only to the exact linked issue/PR and source commit. “Accepted” must name its scope (local, connected, hosted or production). Unmerged work is never Integrated; local test success alone is never Accepted.

Each queue row identifies its owner, scope/acceptance, source baseline and dependencies, and authoritative issue/PR. The linked record is authoritative for the active worktree/branch, full current SHA, authorization boundary, test plan/results and latest progress. If any of these are absent or stale, mark the task Blocked or unready until the responsible stream updates its record; do not infer a claim or approval from this snapshot.

## Queue A — Development (Codex 1–5)

Snapshot reflects published GitHub records and the separately inspected local C1 worktree. “No claim recorded” means no active claim was visible in the linked GitHub record at this snapshot; it does not imply that a Codex session is running.

| Task ID | Owner | Priority / status | Scope and acceptance | Baseline / dependencies | Authoritative record |
|---|---|---|---|---|---|
| C1-COORD-01 | Codex 1 | High — **Corrections published; QA-07 retest pending** | Keep the board/handover/register aligned with authoritative PR heads, claims, dependencies and QA; request independent QA-07 retest on the exact published head. | QA-07 findings reviewed PR #35 at `7e3920c023e4f19923c543237aa4088f7ea0213a` and retested it at `cea6b2d15f36296daafa5ad38a05b48cb459b60f`. Corrections were published at `8746dc1f377bcaae97f0535c206e9fd6c9f58840`, then extended by `e98506a302ef06581a9b3914aadba5515c5bbaa8`; this publication refreshes the migration package and exact QA requests. QA-07 remains Corrections Required — Medium until Codex 6 retests the resulting head. | [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| C1-MIG-01 | Codex 1 | High — **Migration package published; independent review pending** | Review/package migrations 033–036 and 038–048 around 037; identify 049 provenance; validate legacy history and preserve migration history. | PR #40 head `ba978b8486d4979a4a5e5c064649b9a7fd150f75` is a 29-file, path-limited draft package stacked on PR #32 head `d63fff023518d22fc915bd96974d6c54f7ae76e8`; it adds 033–036 and 038–048 while inheriting 037 unchanged. Package `npm test`: 706 assertions / 21 scripts through 048 in synthetic sequential PGlite; both GitHub validation events passed database, backend and frontend jobs (6/6). Independent review and real-PostgreSQL concurrency remain pending. Dirty source worktree `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e` remains preserved (31 modified tracked, 66 untracked at last read-only check). No replayable 049 SQL was found. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |
| C1-CONTRACT-01 | Codex 1 | High — Ready; no active claim visible | Coordinate reviewed Inventory API/location posting, UOM, service-consumable, POS tender/payment and operational-to-accounting event contracts with affected owners. Keep unresolved tax, valuation and accounting policies in the decision register. | Issue #34; review by C1 and affected domain owners. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C2-MASTER-01 | Codex 2 (implementation); Codex 1 (shared schema coordination) | High — **QA Passed — scoped QA-01/02; integration review pending** | PR #33 fixes its undeclared product projection dependency for the declared base and stabilizes customer/supplier pagination. Continue independent master-data work; keep combined integration pending review of PR #38 and the full migration baseline. | PR #33 head `fee5811446b4d89b4b1a8b205eb02c10399d0233`, base `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`; QA-01/02 are scoped passes. Stacked PR #38 head `9af44240f5363214e6b500c80258bedb58d8b23b` awaits Codex 2/Codex 6 review. | [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33), [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C3-SUPPORT-01 | Codex 3 | High — **QA-05 Corrections Required — Medium; CI correction published, independent retest pending** | Preserve the path-limited Support package and synthetic-auth boundary. The backend CI dependency correction is published; Codex 6 must retest the exact corrected head before disposition changes. | PR #37 head `59a279c9dd78df5648d1caec2ff98132e83621c0`, base `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`; GitHub Actions reports 6/6 checks passed. QA-05 found the issue at prior head `f41ce4a9fe0fb4c1484b35c0ce7bb3da16bff29f`; independent retest remains requested. | [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) |
| C4-POS-01 | Codex 4 | High — Ready for source review/non-posting work | Inspect reusable POS functionality and document gaps; continue only non-posting UI/contracts/tests until stock, tender, refund and accounting semantics are approved. | PR #32 is the reviewed 037 baseline; PR #40 makes 033–036/038–048 inspectable as a draft package, not an accepted integration. Read Issue #34 and coordinate with C5 before relying on inventory interfaces. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |
| C5-INV-01 | Codex 5 | High — Ready for read-only readiness/source review only | Review canonical inventory identity and available stocktake source; assess Opening Stock requirements and prepare a scoped package for Owner approval. Do not begin gated Inventory implementation or posting. | PR #32 remains the scoped reviewed 037 baseline. PR #40 exposes 033–036/038–048 for read-only review but is still a draft, independently unreviewed package; it does not authorize Inventory implementation. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) |

### Blocked development

- **C1-MIG-01 integration:** PR #40 now publishes migrations 033–036 and 038–048, stacked on PR #32's QA-03-passed 037 correction. Its local PGlite chain through 048 passed 706 assertions / 21 scripts. Independent package review, real PostgreSQL concurrency and hosted acceptance remain outstanding. Migration 049 has no replayable source.
- **C2-MASTER-01 integration:** PR #33 `fee5811` has scoped QA-01/02 passes. Combined integration remains pending Codex 2/Codex 6 review of PR #38 `9af4424` and a compatible ordered migration source.
- **C3-SUPPORT-01 QA:** CI correction is published on PR #37 `59a279c`; both workflow event sets report 6/6 checks. QA-05 remains Corrections Required until Codex 6 independently retests this exact head.
- **C4/C5 posting work:** blocked on the relevant reviewed shared contracts and existing Owner authorization gates.

### Next authorized workstream tasks

These are existing authorization boundaries and safe next tasks, not new feature grants. Before claiming, each stream must refresh the linked issue/PR and check that it has no active claim.

| Workstream | Next safe task | Boundaries / dependency |
|---|---|---|
| Codex 2 | Continue independent Products, Customers and Suppliers CRUD, validation, search and pagination regression work; optionally prepare non-posting Services catalog CRUD only if it does not introduce consumable/accounting contracts. | Keep PR #33 `fee5811` as reviewed baseline; retain QA-01/02 scoped passes. No stock posting, unit conversion, service consumption or accounting interface without contract review. Track on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). |
| Codex 3 | Follow up on QA-05 at PR #37 `59a279c`; run local validation if needed and address any independent QA finding in Codex 3's own branch. | Current CI correction is workflow-only and GitHub checks are 6/6. Do not self-mark independent QA passed; keep Support synthetic/local and separate from Core auth. Coordinate on [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36). |
| Codex 4 | Continue read-only POS source assessment and non-posting catalog/event UI or contract tests against the reviewed source; document reuse and gaps. | No checkout posting, tenders, refunds, stock deductions or accounting events until reviewed contracts are approved. Coordinate stock availability with C5 through [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34); PR #38 is review-only. |
| Codex 5 | Continue read-only Inventory/Opening Stock readiness review using PR #32 `d63fff0` and document requirements/dependencies for Owner review. | Inventory implementation and posting remain gated by separate Owner approval. Migrations 038–048 are not in PR #32; do not treat PR #38 as an accepted Inventory baseline. Coordinate through [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). |

### Verified claim snapshot

Claims are read from existing GitHub comments; the table does not imply a session is currently running.

| Workstream / task | Latest recorded claim or progress | Current claim state |
|---|---|---|
| Codex 1 / C1-MIG-01 | Issue #34 records source branch `codex/complete-inventory-source-handover`, HEAD `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`; package branch `codex/migration-chain-033-048`, HEAD `ba978b8486d4979a4a5e5c064649b9a7fd150f75`, PR #40. | Package published for independent review; source worktree remains dirty and preserved. Continue migration provenance and shared-contract work without editing the source checkout. |
| Codex 1 / C1-COORD-01 | PR #35's prior published head was `e98506a302ef06581a9b3914aadba5515c5bbaa8`; this follow-up refreshes the records after PR #40 publication. | Request Codex 6's independent QA-07 retest on the exact resulting PR #35 head after publication; no new application implementation claim is made. |
| Codex 2 / C2-MASTER-01 | PR #33 progress completed at `fee5811446b4d89b4b1a8b205eb02c10399d0233`; QA-01/02 pass on that exact head. | Prior claim is complete for this package; no next-task claim is recorded in this snapshot. |
| Codex 3 / C3-SUPPORT-01 | PR #37 correction commit `59a279c9dd78df5648d1caec2ff98132e83621c0`; 6/6 GitHub checks. | CI correction published; QA-05 retest requested, disposition pending. |
| Codex 4 / C4-POS-01 | No current implementation claim was visible in Issue #34/PR #38 during this refresh. | Safe source-review/non-posting task available; checkout/tender/stock/accounting posting remains gated. |
| Codex 5 / C5-INV-01 | No implementation claim was visible; Owner authorization for Inventory implementation remains outstanding. | Read-only readiness task only; no implementation or stock-posting claim permitted. |
| Codex 6 / QA-05, QA-07 | QA-05 finding is on PR #37 `f41ce4a`; QA-07 findings are on PR #35 `7e3920c` and retest `cea6b2d`. | Independent retests are requested for PR #37 `59a279c` and the exact PR #35 head produced by this publication. No retest disposition on either correction head is recorded in the inspected snapshot. |

### Lifecycle buckets with no current item

- **QA In Progress:** QA-05 retest of PR #37 `59a279c`, QA-07 retest of PR #35 after this documentation follow-up, and independent review of migration package PR #40 `ba978b8` are requested/pending; completion is not inferred.
- **QA Passed — Awaiting Integration:** QA-01/02 on PR #33 `fee5811` and QA-03 on PR #32 `d63fff0`, each limited to the stated scope. Neither is full integration or hosted acceptance.
- **Integration Review:** None. PRs #32, #33 and #35 remain drafts; no package has been integrated.
- **Integrated — Pending Acceptance:** None.
- **Accepted:** No source package is accepted by this Task Board. A1/A2 local acceptance is separately recorded in the Test & Acceptance Register.

### C1 migration audit and current local regression — 17 November 2026

The dirty C1 source worktree remains at `codex/complete-inventory-source-handover` / `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`; read-only status confirms its existing modified and untracked files were preserved. Its filenames order migrations 033–036 before 037 and 038–048 after 037. The replayable 049 SQL file remains absent.

| Layer | Exact run and result | Scope / limitation |
|---|---|---|
| Database regression | `npm test` from `tests/database` — **PASS, exit 0; 701 PASS assertions across 21 scripts.** Test scripts replay the sorted migration files through 048 in disposable PGlite. | Synthetic PostgreSQL WASM; sequential only. No 049 SQL is available. |
| Backend | `py -3.14 -m pytest -q` — **PASS, 345 passed.** | Current dirty source snapshot; 345 tests collected. The older 397-test register entry is from a different snapshot; establish a new comparable baseline when the migration package is assembled. |
| Frontend | `npm run lint` — **PASS, exit 0, 13 warnings**; `npm run test:demo` — **16/16**; `npm run test:barcode` — **7/7**; `npm run build -- --outDir $env:TEMP\marketnexa-frontend-build-c1-20261117` — **PASS, 2,206 modules.** | Build used a new absent temp path to avoid overwriting the existing `frontend/dist` output; lint warnings remain documented. |
| Existing local PostgreSQL | Read-only `psql -w` identity query confirmed `127.0.0.1:5432/marketnexa_stage2_test`, PostgreSQL 17.12. The database already contains application schema objects and was not changed. | A new clean database was not created: the local `postgres` maintenance database connection returned “no password supplied”. Prior Stage 2 Register evidence records migration validation through 048 and 43 independent-connection concurrency passes; it was not rerun in this audit. |

The current regression checks do not replace independent QA. PR #40 publishes the exact 033–048 source package stacked over PR #32, but it remains pending independent review; PR #32 itself still contains only migration 037. Migration 049 is not part of any reproducible-chain claim.

**Migration 037 legacy-history reproduction — 17 November 2026:** In an isolated temporary PGlite copy, the test harness used migrations 001–036 plus the exact committed 037 SQL from the source branch, seeded a synthetic legacy stock movement, then ran the existing `physical-inventory-identity.test.mjs`. The first 28 checks passed; the legacy movement metadata backfill then failed with `Stock movements are immutable; record a linked correction`. The current dirty source copy includes a 10-line drop/recreate of the immutable trigger around the locked metadata-only backfill, and the full local chain test passes against that candidate. This is a real package compatibility defect, not independent PostgreSQL evidence. No migration was applied to a PostgreSQL service.

## Queue B — Independent QA (Codex 6)

Only Codex 6 records QA Passed/Failed/Blocked. A changed source commit invalidates the earlier result until applicability is assessed and the changed package is retested.

| QA ID | Package / exact version | Current status | Required independent evidence | Record |
|---|---|---|---|---|
| QA-01 | PR #33; head `fee5811446b4d89b4b1a8b205eb02c10399d0233` | **PASS — scoped to declared PR base and product projection** | Independent checks validated migration-through-032 schema compatibility and removal of the undeclared product projection. Not hosted PostgREST or combined integration. | [PR #33 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-02 | PR #33; head `fee5811446b4d89b4b1a8b205eb02c10399d0233` | **PASS — scoped deterministic pagination** | Independent Python, PGlite and frontend helper tests verify stable name+ID ordering, duplicate-name page boundaries, complete pages and synthetic tenant isolation. No browser viewport or hosted PostgREST acceptance. | [PR #33 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-03 | PR #32; head `d63fff023518d22fc915bd96974d6c54f7ae76e8` | **PASS — scoped migration 037 populated-history correction** | Independent synthetic sequential PGlite test passed 34 assertions and diff check. QA-03 does not review PR #40's added migrations 033–036/038–048, real PostgreSQL concurrency or hosted Auth/PostgREST. | [PR #32 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #40 package](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| QA-04 | PR #35; head `7e3920c023e4f19923c543237aa4088f7ea0213a` | **PASS — migration 049 provenance documentation only** | Independent review confirmed no replayable 049 SQL/source was found; the local historical application is excluded from reproducible-chain claims. Provenance remains unknown. | [PR #35 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| QA-05 | PR #37; finding at `f41ce4a9fe0fb4c1484b35c0ce7bb3da16bff29f`; correction at `59a279c9dd78df5648d1caec2ff98132e83621c0` | **Corrections Required — Medium; corrected head awaits independent retest** | Finding: backend CI omitted locked `tools/support` Node dependencies, so 2 Support tests returned 503. Codex 3 added Node 24 setup and `npm ci --ignore-scripts`; GitHub reports 6/6 checks on the correction head. Codex 6 retest is requested; not yet passed. | [PR #37 QA/correction](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) |
| QA-06 | PR #38; head `9af44240f5363214e6b500c80258bedb58d8b23b` | **BLOCKED — combined integration/QA not established** | Stacked package has local synthetic PGlite/API/frontend evidence and 6/6 CI, but awaits Codex 2 and Codex 6 review and shared-contract disposition. PR #40 now publishes migrations 033–036/038–048 as a separate stacked source package; its review does not itself establish integration. PGlite is sequential; no hosted acceptance. | [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| QA-07 | PR #35; findings at `7e3920c023e4f19923c543237aa4088f7ea0213a` and retest at `cea6b2d15f36296daafa5ad38a05b48cb459b60f` | **Corrections Required — Medium; corrections published, independent retest pending** | Findings: stale PR #32/#33 QA records and stale PR summary counts. The first corrected coordination publication at `8746dc1f377bcaae97f0535c206e9fd6c9f58840` records verified #32/#33 dispositions and measured 20 paths / 5,697 additions / 105 deletions; subsequent coordination commits refreshed claims and QA, and this follow-up records PR #40 and package evidence. Codex 6 must retest the exact published PR #35 head. | [PR #35 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |

### QA selection and retest

Codex 6 checks this queue and the linked live issue/PR before claiming work. Record a QA claim on that issue/PR with the QA ID, Codex 6, exact source SHA, disposable environment and intended checks. Publish the result directly on the same record as **QA Passed**, **QA Failed** or **QA Blocked**, with reproducible commands/results and scope limits. Failed findings stay owned by Codex 6; the responsible developer fixes in its own worktree, then updates its PR. Codex 6 independently retests the new SHA and links the correction. Codex 1 cannot change the QA result.

## Claim, progress and completion protocol

GitHub issues/PRs are the authoritative task records; this file is a board snapshot. The `coordination` label is configured and applied to the existing dependency/handover issues #34 and #36; both issue templates now add it by default. Before claiming: read the latest published board and linked issue/PR, confirm it is open and has no active claim, verify dependencies/source SHA, and confirm existing Owner authorization covers the scope. Do not take over another active task or unpublished worktree.

Use a comment on the existing task issue/PR (do not create a duplicate) in this form:

```text
TASK CLAIM — <Task ID>
Workstream: Codex N
Branch / HEAD: <branch> / <full SHA>
Scope: <authorized bounded task>
Claimed at: <UTC timestamp>
```

For each handover, add a progress/completion comment with status, changed paths/commit, test commands and exact results, limitations, blockers and next action. Keep one active development claim per task. Release/transfer a claim by commenting the reason and current source state; never overwrite/reassign a dirty worktree. Codex 6 uses the same mechanism with `QA CLAIM` and its QA ID. Use the issue/PR's existing type labels; use status labels only if they exist and match the comment/board. Do not create duplicate issues or rely on a label alone as evidence.

At the end of each assignment, read the latest published board, update the linked record, select and claim the next eligible task in that workstream while the session remains active, and continue if authorized/unblocked work is available. If none is eligible, say so and stop. GitHub polling does not run or reactivate an idle Codex session; no unattended continuous execution is claimed here.

## Coordination rehearsal and evidence limits

This initial rehearsal uses existing published records, not simulated participation by other Codex sessions:

1. **Publish location:** this board is added to the existing private coordination branch and draft PR #35; main remains untouched.
2. **Existing development tasks:** C2's PR #33 and shared-contract Issue #34 are linked above.
3. **Claim uniqueness:** task claim format and pre-claim check are defined above; no new claim is represented as active until a GitHub comment is actually posted.
4. **Development to QA:** PR #33 `fee5811` has scoped QA-01/02 passes; PR #32 `d63fff0` has a scoped QA-03 pass; PR #35 `7e3920c` has a scoped QA-04 pass. PR #37 QA-05 and PR #35 QA-07 require independent retest on their correction heads.
5. **Independent discovery:** QA queue IDs and exact source heads are directly readable in the published board; no other Codex participation is claimed.
6. **Finding back-link:** QA-01/02 are comments on PR #33; QA-04 is a comment on PR #35; QA-05 is a comment on Issue #36.
7. **Correction and retest:** Codex 3's QA-05 CI correction is published on PR #37 `59a279c` with 6/6 checks; independent retest is requested on Issue #36. The PR #35 summary and coordination documents are corrected; this follow-up synchronizes the published migration package and queue. QA-07 remains Corrections Required until Codex 6 reviews the exact resulting PR #35 head.
8. **Accurate status:** QA results apply only to their exact documented scope; PR #38 remains blocked for combined integration. No hosted acceptance, full integration, merge or production acceptance is claimed.
9. **Monitor visibility:** the board and issue/PR records are on GitHub and readable in this private repo by authorized collaborators. The separate Live Development Monitor conversation was not invoked, so its polling/rendering is not independently verified.

This is a single-session coordination rehearsal plus verified existing GitHub evidence. It does not prove six simultaneous Codex sessions, automated scheduling, automatic task claiming, or idle-session wake-up.

## Owner decisions and shared blockers

- Shared contract work is tracked in [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Do not re-ask approved D-08, D-18 or D-30 rules.
- Existing unresolved valuation/accounting, tax and refund/settlement rules remain in `docs/requirements/DECISIONS_REQUIRED.md` (including D-05, D-06 and D-07 and applicable product/variant decisions). Do not invent policy while stabilizing interfaces.
- **Migration 049 is a source-provenance blocker, not a new business decision.** The local acceptance register records an application in a local database, but no replayable migration-049 SQL is present in the reviewed/published source snapshot. Do not claim a reproducible chain through 049 until exact SQL and source history are identified.

## Safeguards

No merge to `main`, production deployment, hosted database change, live Sheet access, original AAMAZ/Smiddy's data access, destructive Git/database operation, or enabling stock/financial posting is authorized by this board. Worktree-specific uncommitted changes remain local to their original worktree. The original AAMAZ database and `marketnexa_stage2_test` remain out of scope.

## Latest migration 037 correction — 17 November 2026

This status supersedes the earlier migration-037 blocker text in this board. Owner approval was received to correct the already-unmerged PR #32 migration in a new commit, without changing Git history. Commit `d63fff023518d22fc915bd96974d6c54f7ae76e8` publishes the two-file trigger-aware metadata-backfill correction. Focused PGlite validation passed 34 assertions; the current 001–048 synthetic database regression passed 706 assertions across 21 scripts. Codex 6 QA-03 is a scoped PASS for the exact 037 correction only. PR #32 stays draft/unmerged. PR #40 now publishes migrations 033–036 and 038–048 in an exact-path package and its test run passed 706 assertions across 21 scripts; independent review and real-PostgreSQL concurrency remain outstanding. No production, hosted or shared database was accessed. Migration 049 provenance remains unverified.
