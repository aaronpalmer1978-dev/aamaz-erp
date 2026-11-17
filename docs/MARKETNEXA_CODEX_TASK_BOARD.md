# MarketNexa Codex Task Board

**Last verified:** 17 November 2026 (Australia/Perth)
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
| C1-COORD-01 | Codex 1 | High — Development Complete — Awaiting independent QA | Publish six-stream ownership, task/QA queues, claim/update rules and verified status without claiming another session's participation. | Coordination branch `codex/marketnexa-coordination-baseline`, published commit `b5e3ce5`; update existing draft. | [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| C1-MIG-01 | Codex 1 | High — **In Progress; 037 correction published, independent QA pending** | Review/package migrations 033–036 and 038–048 around 037; identify 049 provenance; validate legacy history and preserve migration history. Publish only an accepted, path-limited package. | Correction is published in PR #32 commit `d63fff023518d22fc915bd96974d6c54f7ae76e8`; branch `codex/shared-physical-inventory-baseline`. The existing dirty source worktree remains preserved at `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e` (31 modified tracked paths, 66 untracked paths at latest read-only count). Synthetic PGlite tests pass; 033–036/038–048 remain unpublished; 049 SQL was not found. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| C1-CONTRACT-01 | Codex 1 | High — Ready; no active claim visible | Coordinate reviewed Inventory API/location posting, UOM, service-consumable, POS tender/payment and operational-to-accounting event contracts with affected owners. Keep unresolved tax, valuation and accounting policies in the decision register. | Issue #34; review by C1 and affected domain owners. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C2-MASTER-01 | Codex 2 (implementation); Codex 1 (shared schema coordination) | High — Corrections Required | Resolve the `inventory_item_id`/migration-037 dependency against a compatible ordered schema, or explicitly declare and test the dependency. Add stable `id` tie-breakers for equal customer/supplier names and pagination-boundary regressions. Do not integrate until combined schema/API tests pass. | PR #33 head `c4b527814b03fd7333f107df3563ec216a42b470`, base `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`. | [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| C3-SUPPORT-01 | Codex 3 | High — Corrections Required before source PR | Publish a path-limited Support package; exclude `docs/inventory-control/`; review shared `frontend/vite.config.ts` and `tests/conftest.py` line by line; retain the separate synthetic-only auth boundary. | Codex 3 branch `codex/support-operations`, HEAD `b0a36f3c019526b3a34ec77e4fd45c554882df4f`; original worktree is dirty and must remain untouched by other streams. | [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) |
| C4-POS-01 | Codex 4 | High — Ready for source review/non-posting work | Inspect usable POS functionality on the reviewed source baseline; document gaps; continue only non-posting UI/contracts/tests until stock, tender, refund and accounting semantics are approved. | PR #32 head `d63fff023518d22fc915bd96974d6c54f7ae76e8` / Issue #34; do not treat unpublished Stage 2 migrations as available. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) |
| C5-INV-01 | Codex 5 | High — Ready for read-only readiness/source review only | Review canonical inventory identity and available stocktake source; assess Opening Stock requirements and prepare a scoped package for Owner approval. Do not begin gated Inventory implementation or posting. | PR #32 head `d63fff023518d22fc915bd96974d6c54f7ae76e8` / Issue #34; the 038–048 source package is not published in PR #32. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) |

### Blocked development

- **C1-MIG-01 integration:** the Owner-approved 037 correction is now committed and published to draft PR #32. The full local synthetic PGlite chain through 048 passes. Independent Codex 6 retest is requested and pending; do not mark QA passed or merge. Migration 049 source provenance remains unverified; migrations 033–036 and 038–048 still need path-limited package review/publication.
- **C2-MASTER-01 integration:** High schema dependency and Medium unstable-pagination findings on PR #33 remain uncorrected in the latest viewed commit.
- **C3-SUPPORT-01 publication:** inventory-owned documentation is mixed into the dirty Support worktree; only Codex 3 can select and publish its path-limited package.
- **C4/C5 posting work:** blocked on the relevant reviewed shared contracts and existing Owner authorization gates.

### Lifecycle buckets with no current item

- **QA In Progress:** No active Codex 6 claim was visible in the linked QA records at last verification. Do not infer that a session is running.
- **QA Passed — Awaiting Integration:** None. PR #32 has scoped exact-head test evidence, but no full migration-chain/integration QA pass; it remains blocked for that scope.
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

The current regression checks do not replace independent QA. The exact 033–048 source package remains unpublished; PR #32 still contains only migration 037. Migration 049 is not part of any reproducible-chain claim.

**Migration 037 legacy-history reproduction — 17 November 2026:** In an isolated temporary PGlite copy, the test harness used migrations 001–036 plus the exact committed 037 SQL from the source branch, seeded a synthetic legacy stock movement, then ran the existing `physical-inventory-identity.test.mjs`. The first 28 checks passed; the legacy movement metadata backfill then failed with `Stock movements are immutable; record a linked correction`. The current dirty source copy includes a 10-line drop/recreate of the immutable trigger around the locked metadata-only backfill, and the full local chain test passes against that candidate. This is a real package compatibility defect, not independent PostgreSQL evidence. No migration was applied to a PostgreSQL service.

## Queue B — Independent QA (Codex 6)

Only Codex 6 records QA Passed/Failed/Blocked. A changed source commit invalidates the earlier result until applicability is assessed and the changed package is retested.

| QA ID | Package / exact version | Current status | Required independent evidence | Record |
|---|---|---|---|---|
| QA-01 | PR #33; head `c4b527814b03fd7333f107df3563ec216a42b470` | **Corrections Required — High** | Verify `inventory_item_id` against a real compatible schema/migration sequence and API contract; mocked request tests alone do not pass this check. | [PR #33 finding](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-02 | PR #33; same head | **Corrections Required — Medium** | Verify deterministic name + ID ordering for customers and suppliers; test duplicate names across pagination boundaries for omissions/repeats. | [PR #33 finding](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-03 | PR #32; head `d63fff023518d22fc915bd96974d6c54f7ae76e8`; C1 source worktree has unpublished migrations | **Development Complete — Awaiting Codex 6 QA** | Independently test the exact published correction against populated legacy history, including successful backfill, forced transaction failure/trigger restoration, historical data preservation and tenant integrity. Current C1 evidence is 34 focused and 706 full-chain PGlite assertions through migration 048; PGlite is sequential and does not validate real-PG concurrency or hosted Auth/PostgREST. Then review the full 033–048 package and migration 049 provenance separately. | [PR #32 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) |
| QA-04 | PR #35 migration 049 provenance | **Development correction prepared in this package — Awaiting independent retest** | Confirm the documents distinguish a recorded local 049 application from a replayable, published SQL migration. Identify and review exact SQL/commit if found; otherwise retain source provenance as unverified and exclude it from reproducible-chain claims. | [PR #35 finding](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |
| QA-05 | Codex 3 Support package / Issue #36 | **Corrections Required before package review** | Verify the actual C3 path manifest excludes Inventory docs; review shared config/test changes; rerun synthetic Support API, PGlite and browser checks against the published C3 commit. | [Issue #36 QA record](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) |
| QA-06 | Combined C1/C2/C5/C4 integration | **Blocked — compatible packages/contracts not yet available** | Independently rerun combined database, backend, frontend, permission, tenant-isolation and applicable concurrency tests after schema dependency and contract packages are published; record exact combined SHA. | [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) |
| QA-07 | Task Board and coordination workflow in PR #35 | **Development Complete — Awaiting independent review after publication** | Review ownership, status accuracy, claim/retest rules and evidence boundaries; check that the rehearsal below is not represented as multi-session participation. | [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) |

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
4. **Development to QA:** PR #33's committed source and test evidence are linked to QA-01/02; both findings remain Corrections Required.
5. **Independent discovery:** QA queue IDs and exact source heads are directly readable in the published board; no other Codex participation is claimed.
6. **Finding back-link:** QA-01/02 are comments on PR #33; QA-04 is a comment on PR #35; QA-05 is a comment on Issue #36.
7. **Correction and retest:** PR #35 now records a documentation correction for QA-04 and marks it awaiting Codex 6 retest; no retest is claimed.
8. **Accurate status:** PR #32 has scoped test evidence but remains blocked for full migration-chain/integration acceptance; no task is called Integrated or Accepted here.
9. **Monitor visibility:** the board and issue/PR records are on GitHub and readable in this private repo by authorized collaborators. The separate Live Development Monitor conversation was not invoked, so its polling/rendering is not independently verified.

This is a single-session coordination rehearsal plus verified existing GitHub evidence. It does not prove six simultaneous Codex sessions, automated scheduling, automatic task claiming, or idle-session wake-up.

## Owner decisions and shared blockers

- Shared contract work is tracked in [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Do not re-ask approved D-08, D-18 or D-30 rules.
- Existing unresolved valuation/accounting, tax and refund/settlement rules remain in `docs/requirements/DECISIONS_REQUIRED.md` (including D-05, D-06 and D-07 and applicable product/variant decisions). Do not invent policy while stabilizing interfaces.
- **Migration 049 is a source-provenance blocker, not a new business decision.** The local acceptance register records an application in a local database, but no replayable migration-049 SQL is present in the reviewed/published source snapshot. Do not claim a reproducible chain through 049 until exact SQL and source history are identified.

## Safeguards

No merge to `main`, production deployment, hosted database change, live Sheet access, original AAMAZ/Smiddy's data access, destructive Git/database operation, or enabling stock/financial posting is authorized by this board. Worktree-specific uncommitted changes remain local to their original worktree. The original AAMAZ database and `marketnexa_stage2_test` remain out of scope.

## Latest migration 037 correction — 17 November 2026

This status supersedes the earlier migration-037 blocker text in this board. Owner approval was received to correct the already-unmerged PR #32 migration in a new commit, without changing Git history. Commit `d63fff023518d22fc915bd96974d6c54f7ae76e8` publishes the two-file trigger-aware metadata-backfill correction. Focused PGlite validation passed 34 assertions; the current 001–048 synthetic database regression passed 706 assertions across 21 scripts. Independent Codex 6 QA was requested on PR #32 and remains pending. PR #32 stays draft/unmerged. No production, hosted or shared database was accessed. Migration 049 provenance remains unverified; unpublished migrations 033–036 and 038–048 still require an exact package review.
