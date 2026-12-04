# MarketNexa C1 Handover — P1 Baseline and Migration 049 Proposal

## PR #103 — concurrent duplicate stocktake-post correction (4 December 2026)

**Current correction:** added forward-only migration `202612040052_stocktake_post_race_replay.sql`; migration 051 remains unchanged and migration 049 remains excluded. The new public V2 posting RPC retains the existing Owner/Admin gate, takes the established tenant-scoped idempotency-key advisory lock followed by a tenant/stocktake advisory lock, then rechecks both the request event and any successful post after waiting. A losing concurrent retry now returns the already committed posted result (`replayed: true`) instead of entering the inner reviewed-status guard. The underlying 051 freshness, movement, audit, transaction and no-negative-stock behavior remains the implementation path for the first post.

Regression coverage adds a synthetic alternate-key replay assertion with a single movement/balance effect. The existing independent-session PostgreSQL harness exercises two simultaneous authenticated calls, then verifies one movement and the final balance. Local PGlite validation: stocktake workflow **35 assertions passed** and posted corrections **16 assertions passed**; these sequential tests are not PostgreSQL concurrency evidence. The native concurrency test remains for C6 to rerun on a fresh approved disposable set after C9/C8 refreshes its manifest through 052; failed set `c6qa20261204c` remains untouched. No PostgreSQL service, container, hosted service or live data was accessed for this correction.

The correction is not yet independently QA accepted. See the latest PR #103/Issue #34 handoff for the exact commit and C6 request before relying on the updated migration boundary.

### C6 follow-up — linked-correction fixture lifecycle

C6's native rerun at `210806ce1c090e90fd32fdbde0d258320a3d4636` independently passed migration replay through 052, database acceptance and the duplicate-post race (one apply, one replay, one movement, balance 5.000). The overall concurrency suite then failed only because the harness created a linked correction immediately after posting, without first closing the original stocktake. This is a harness sequence defect: migration 046 intentionally requires the source stocktake status `closed`, and the existing correction acceptance test already performs the approved explicit close before correction creation.

The PostgreSQL concurrency harness now calls the authorized Admin close RPC, verifies its `closed` result and persisted status, then creates/replays the correction draft. No RPC rule, migration or posting behavior changed. C1 has not rerun native PostgreSQL or touched C6 sets `c6qa20261204c`/`c6qa20261204d`; C6 should rerun the full Concurrency suite at the new exact PR head using a fresh set.

**Updated:** 26 November 2026 (Perth)
**Current update status:** C8's clean/populated PostgreSQL migration replay through 050 passed, but acceptance exposed the V2 stale-snapshot gap described below. C1 added forward-only migration 051 and synthetic regression coverage. Package A awaits exact-head C6 review and C8 PostgreSQL replay through 051; this update supersedes earlier status paragraphs that conflict with it. Earlier source and test rows remain historical evidence.

## C8 PostgreSQL replay finding — V2 stale snapshot enforcement

C8 reports an ordered synthetic PostgreSQL 17 replay **passed** for clean install and populated legacy upgrade through migration 050, excluding 049; legacy movement/audit preservation passed. Acceptance then failed on the stocktake stale-review assertion. C8's `Concurrency` action was also run without the preceding `Test` fixture and stopped before any concurrency race; the harness README now explicitly documents that `Test` must run first.

Static inspection shows this was a runtime/contract gap, not a faulty stale-review assertion. The approved adapter contract requires a `40001` stale conflict before review/post. The legacy review RPC checked the tenant stock revision, but the V2 review RPC from migration 044 did not check the captured stock, location and reservation evidence. V2 posting checked location revision/reservations for physical lines but omitted their captured tenant-wide `baseline_revision`; the aggregate path already checked both revision scopes. A tenant-wide adjustment could therefore leave a V2 physical count apparently current at review/post.

Added forward-only migration `202611260051_stocktake_v2_stale_snapshot_guard.sql`. A private helper, with execute revoked from `PUBLIC`, `anon` and `authenticated`, locks relevant stock controls and location balances in deterministic order and compares physical-line and aggregate snapshots against current global/location revisions and reservations. V2 approval and posting invoke the same guard; stale evidence raises SQLSTATE `40001` before review state or posting effects. Existing role gates, tenant/location scoping, idempotent replay, movement/audit rows and migration history are preserved. Migration 049 remains excluded.

Regression coverage now includes a global-only inventory adjustment after count/submission (review fails and leaves status submitted with no extra movement) and location/global movements after review (posting fails without adding a duplicate movement; recount remains possible). Targeted stocktake workflow validation: **34 assertions passed**; correction validation: **15 passed**; full PGlite database suite: **all 22 scripts passed**, including migrations through 051; Python suite: **325 passed**; PowerShell parsing and diff checks passed. PGlite is sequential WASM evidence only. C8 must replay the ordered chain through 051 and rerun PostgreSQL acceptance/concurrency after exact-head review/manifest coordination. No C1 database/container was started or changed.

## C2 TPL promotion dependency

PR #94 remains at `5c1938e3f5dacb7ecac916e5c28b7dfa32aebb86`; its reported work does not implement or confirm the ProductCatalog/template promotion path. The C1-reviewed v0.1 promotion HTTP contract at Issue #34 comment `#7186716233` remains pending explicit C2 confirmation/discrepancies. It creates/links canonical identity but no quantity or stock effect; no route or UI was implemented in this checkpoint.

## Latest consolidated checkpoint — Package A Low finding and TPL contract

**Branch:** `codex/c1-package-a-c5-combined`

**Starting exact head:** `18445a4ba5de89996415827aafe26db15aadb580` (clean and matched the published PR #103 branch before edits).

**Scope:** resolve C6's Low response-validation finding at PR #103 comment `#7186323748`, add regression tests, and review C2's existing TPL promotion request at Issue #34 comment `#7183223328`. No migration or database infrastructure changes.

- `stocktake_rpc()` now fails closed unless the RPC name is known, identifiers are canonical UUID strings, the operation's fields have valid JSON types, integer counts are non-negative integers (excluding booleans), quantities are finite non-negative numbers/null where the legacy RPC permits null, and V2 count line/observation identifiers have the documented mutually exclusive shape. The minimal replay response and nullable observation ID remain supported.
- Added malformed-response regression coverage for bad stocktake/line/observation UUIDs, conflicting/missing count target IDs, non-boolean replay markers, malformed status/count types, booleans masquerading as integers, negative counts and malformed optional values on replay.
- Reviewed C2's TPL promotion proposal against migrations 033, 034 and 037, `backend/product_templates.py` and the synthetic `product-template-skus` database test. The shared contract now contains C1-reviewed v0.1 for the proposed `POST /product-templates/{template_id}/promote` adapter, permissions, request/response, idempotency, errors, pricing and stock boundary. C2 confirmation remains pending; no promotion route, RPC or UI was implemented.
- Confirmed promotion creates a canonical physical inventory identity through the existing stock-tracked-product trigger, but no opening quantity, balance, movement, reservation, sale, purchase or journal. Existing PGlite test evidence is not real PostgreSQL concurrency or connected Auth/PostgREST acceptance.

**Tests for this checkpoint:** `py -3 -m pytest -q tests/test_inventory.py` — **38 passed**; `py -3 -m pytest -q` — **325 passed**. The full Package A PGlite/frontend/demo counts below are from the prior exact source checkpoint and were not rerun in this focused correction. No PostgreSQL service, container, database or SQL was started. Native PostgreSQL setup remains with C8.

**Status:** the RPC response-validation correction received C6 scoped PASS at `0e50aede3da808d433a34edf049b039ad15e1c85` (comment `#7187476920`). The harness correction is published at `8012d32c9f516ed58a6d5a07dd53fffd8cfd3646`, with a documentation follow-up at `9b5c560bb88092e1e9b6129a142b3efdb3209c1f`; C6 retest of that exact head was requested in comment `#7187914968`. The new migration 051 correction is the current implementation focus and requires fresh exact-head QA. This does not close Package A QA, clear PostgreSQL replay/concurrency or connected acceptance, or authorize production stock effects. Migration 049 remains excluded.

### C8 smoke-check correction — migration ledger empty-row handling

C8's separate local Windows PostgreSQL 17.12 smoke checks reported that the first migration-ledger query returns no output on an empty ledger; PowerShell 7 attempted `.Trim()` on `$null` before applying migration 001. The initial `[string]` cast did not fix PowerShell's empty native-process pipeline behavior; C8's next isolated attempt stopped at the same lookup. C8 reports its partial synthetic test sets are preserved and no migration file ran. C8 owns those sets; C1 did not start or modify them.

The harness now joins the captured output array with `[string]::Join('', @(...))` before trimming. This safely normalizes no rows to empty text and preserves a single returned SHA-256 unchanged. It only changes PowerShell output handling; migration order, SQL, target guards and database semantics are unchanged. C8 owns the next isolated replay and migration run. C1 syntax-checked the script and smoke-tested empty/single-row native process output without connecting to PostgreSQL.

## Current assignment — PR #103 Package A / C5 Stocktake HTTP contract

**Worktree:** `C:\Users\aaron\.codex\worktrees\c1-package-a-c5-combined\aamaz-erp`
**Branch:** `codex/c1-package-a-c5-combined`
**PR #103 baseline at start:** `0ef0d888dfe0ce96a13c9db15685ae717f08c8e8`
**Package A read-contract correction commit:** `cc50037217599565cd8382df783c806b642a3c96`
**Initial contract migration boundary:** ordered migrations through 048 plus 050, with 049 excluded. The subsequent stale-snapshot correction adds forward migration 051; see the current checkpoint above.

### C5 discrepancies reconciled against Issue #34 comment `#7183509710`

1. **Read model:** `GET /stocktakes` now returns both physical lines and aggregate observations, with location and variant identities, baseline/current balances and revisions, stale indicators, reservation baselines, current-submission review classifications/comments and reconciliation cases. It includes correction metadata on history headers. Database RPCs remain authoritative for all stale checks and writes.
2. **Location source:** added tenant-filtered, view-permission-gated `GET /locations`; read-only; returns location/default/active metadata. RPC validation remains authoritative for inactive and foreign locations.
3. **Template source:** added tenant-filtered, view-permission-gated `GET /stocktake-templates`; read-only; returns each template and its immutable revision metadata for custom workflow selection.
4. **Correction history:** history read includes correction-to-original and original-to-linked-corrections references with reason/requester/time, bounded by the current 20-header history window. This is not a full audit export.
5. **Review text/classifications:** surfaces the persisted line `variance_classification` and `review_comment` for the current submission revision plus the stocktake-level comment. It does not invent a separate variance-explanation field or imply older review revisions are in this response.

The response shape, limits, authorization boundary and technical details are pinned in `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`. C5 remains the Inventory owner; these shared routes/read models are C1-owned. No new write route or permission policy was added. Location and template reads use the authenticated caller token and tenant filters, with existing RLS still authoritative.

### Current verification

- `py -3 -m pytest -q` — **315 passed**.
- `npm test` in `tests/database` — **all 22 scripts passed**, including the new migration 051 and stocktake stale-review/post regressions. PGlite is sequential PostgreSQL-WASM evidence, not independent-session PostgreSQL concurrency.
- Frontend `npm run build` — **passed**.
- Frontend `npm run lint` — **exit 0, 9 existing warnings**.
- Frontend tests — master-data 2/2, opening stock 16/16, stocktakes 28/28, barcode 7/7. Demo 5/7; two synthetic PLA rate failures remain. Both demo source files are byte-identical to PR #103 baseline (`demoCosting.ts` SHA-256 `8ecba5044f6942d677a946d49ebe8a165fa2fa9b`; test SHA-256 `95f8bffb8594d3f8b98ee4fd7635dce03e53d85b`), so this is a pre-existing, unrelated failure and was not edited.
- `git diff --check`, Python compilation and PowerShell parsing — passed.
- C8's actual local PostgreSQL clean/populated migration replay through 050 passed; its acceptance failed on the now-corrected stale-snapshot gap. No real PostgreSQL replay through 051, connected API/RLS authorization, browser acceptance or independent-session concurrency result is claimed yet.

### Historical initial PostgreSQL runtime blocker — superseded by C8 replay through 050

The initial dedicated synthetic PostgreSQL 17 Podman start failed with `crun: open memory.max for writing: No such file or directory`; that initial attempt ran no SQL. C8 later established its separate test environment and successfully replayed the ordered chain through 050. Do not delete or reset any C8 test set. The local harness retains its resource/target guards.

At the initial attempt, available host RAM fell to **1.20 GiB** and a read-only native PostgreSQL authentication attempt failed without a supplied password; no credential was inspected or changed, and native PostgreSQL plus `marketnexa_stage2_test` were not modified. C8 now reports migration/legacy preservation success through 050, but its stale-review acceptance failed. The C8 concurrency command was invoked before its required Test fixture and stopped before a race; no independent-session concurrency evidence is available yet.

### Files in the current Package A correction

- Modified in this checkpoint: `supabase/migrations/202611260051_stocktake_v2_stale_snapshot_guard.sql` (new), `tests/database/stocktake-workflow.test.mjs`, `tests/database/stocktake-corrections.test.mjs`, `tests/postgres/package-a/acceptance.sql`, `tests/postgres/package-a/local.ps1`, `tests/postgres/package-a/README.md`, `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`, and this handover.
- Existing RPC response validation, adapter, TPL contract and migration 050 remain preserved. No historical migration, frontend, credential, live-data file, or other worktree was changed.

### Remaining gates and next actions

1. Publish the exact reviewed branch head, then ask C6 for an exact-head source/contract/security review. Do not characterize that as full Package A or QA-06 acceptance while PostgreSQL replay/concurrency is blocked.
2. Give C5 the pinned HTTP route/read-model contract from the shared-contract document; C5 may implement its owned UI against these documented responses but must not duplicate C1 backend routes.
3. C8 to rerun the disposable PostgreSQL chain through 051 excluding 049, including populated legacy upgrade, permission/tenant/location checks, rollback/idempotency, stale review/post conflicts and independent-session concurrency after exact-head review and manifest coordination.
4. Connected Auth/PostgREST/browser acceptance, hosted validation, merge, deployment and production stock effects remain out of scope.

---

**Historical P1 branch at prior snapshot:** `codex/p1-combined-through-048`
**Historical source state at prior snapshot:** PR #97; combined application baseline through 048, with a proposed Package A role-parity correction and forward migration 050 in that draft update.
**Migration 049:** excluded; proposal-only. No implementation authorization.

## Executive summary

The combined C1 source is published as draft PR #97. It layers the reviewed PR #38 master-data work onto PR #40's migration package through 048 and preserves the migration and master-data test manifests. Pinned, factual API/transaction boundaries are documented in `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`. The current proposed Package A correction adds v2 stocktake API adapters with Owner/Admin create and review/post/correction gates, authorised Staff count/submit gates, and migration 050 to apply Owner/Admin creation restrictions at the direct-RPC boundary. This remains pending independent C6 exact-head QA; no connected stock-effect acceptance is claimed.

The bounded migration 049 audit-bypass proposal is published separately as draft PR #98. It recommends removing authenticated direct settings-table UPDATE and routing allowed profile changes through an audited RPC, while preserving the GST registration workflow. It does not authorize implementation and does not validate migration 049 provenance.

## Decisions and controls

- Owner selected “Prepare the proposal” for PR #91's Medium audit-bypass finding. Migration 049 remains excluded from PR #97 and from the P1 migration chain.
- No migration history was rewritten; no data, hosted service, production system or live Sheet was accessed.
- Migration 050 is forward-only and targets migration 043's v2 create function. It renames the original SECURITY DEFINER implementation, revokes its direct execute grant from `PUBLIC`, `anon` and `authenticated`, and exposes a guarded same-signature wrapper requiring active Owner/Admin membership plus inventory `create` action. Migration 049 remains excluded.
- No merge, deployment or real PostgreSQL migration/concurrency run was performed.
- PR #83's historical 18 November statement correction is published at `373d52c5c09528ff4e7691d4551f93d9c0d316c2`; the OA-06 packet and SEC-ARCH-01 evidence were preserved. C6 review is pending.

## P1 source lineage and tests

- PR #40 baseline: `ba978b8486d4979a4a5e5c064649b9a7fd150f75`.
- PR #38 integrated second parent: `9af44240f5363214e6b500c80258bedb58d8b23b` (PR #32/#33 lineage).
- Combined code/test merge: `a7cb4eb1d91c3c9ac9c63acc4a7754dbe9729178`.
- P1 contract documentation commits: `8469f9b`, whitespace cleanup `b430377`, Stocktake/API gap clarification `368fee2a1dd58800ff908d054faecf9c6df6ebd1`.
- Database PGlite suite on combined+PR84 overlay: 22 scripts, 647 summarized assertions passed; migrations 001–048 and PR #84 migration `202611180001` applied in synthetic PostgreSQL WASM. This is not PostgreSQL concurrency evidence.
- Python suite on combined+PR84 overlay: `py -3.14 -m pytest -q` — 309 passed.
- Package A role-parity correction retest on this PR #97 worktree: all 22 database-manifest scripts passed through migration 050, with migration 049 absent; `py -3.14 -m pytest -q` — 311 passed; `py -3.14 -m pytest -q tests/test_inventory.py` — 24 passed. Database checks are PGlite synthetic tests; API checks mock RPC transport.
- Combined P1 suite before the PR #84 overlay: Python 303 passed; frontend master-data 2/2; barcode 7/7; build passed; lint exited 0 with 9 existing warnings; `npm audit` reported 0 vulnerabilities; database suite 22 scripts passed through 048.
- Demo suite: 5/7; the same two synthetic PLA-rate fixture failures reproduced on unchanged PR #40 and are not caused by P1.

## Earlier verification record (superseded where noted in the current update above)

- Real local PostgreSQL upgrade and multi-session concurrency remain blocked because the existing password file does not match the new disposable database. `marketnexa_p1_combined_048_test` is separate and remains empty; `marketnexa_stage2_test` was not modified. Do not edit credentials or retry on another database without the correct safe credential setup.
- Connected local FastAPI/Auth/PostgREST/RLS and cross-tenant testing remains outstanding.
- Independent Codex 6 QA-06 is requested against the exact PR #97 head; full QA-06 cannot pass until real PostgreSQL concurrency and connected authorization evidence exist.
- Product catalogue file/path clearance requires C2 review. C4 and C5 should review the pinned read/transaction contracts. Issue #34 remains the coordination record.
- At the previous published PR #97 head, v1 Stocktake API gates did not match the approved v2 role rules: Staff could not count/submit and Owner could not review/post. The proposed source now adds v2 adapters with matching API/RPC role and action gates; legacy v1 routes retain their old role behavior for compatibility. Location/transfer and template APIs remain outside this adapter. C6 exact-head review of migration 050 and the combined API/database contract is required before connected stock-effect acceptance.
- PR #84 security behavior passed synthetic combined-source testing, but remains separate from PR #97 and does not constitute hosted or independent C6 acceptance.

## Files changed by this C1 task

- P1: `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`.
- Current Package A correction paths: `backend/inventory.py`, `supabase/migrations/202611260050_stocktake_create_owner_admin_gate.sql`, `tests/test_inventory.py`, `tests/database/stocktake-workflow.test.mjs`, `tests/database/stocktake-corrections.test.mjs`, `tests/database/stock-tracking.test.mjs`, `tests/database/stock-locations-transfers.test.mjs`, and `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`.
- Separate migration proposal: `docs/proposals/MIGRATION_049_AUDIT_BYPASS_PROPOSAL.md`.
- This consolidated handover.
- PR #83 correction: `MARKETNEXA_CODEX_HANDOVER.md` in its isolated PR #83 worktree only.

## Earlier next-step plan (superseded where noted in the current update above)

1. Request C6 exact-head QA of the Package A role correction and migration 050. Do not proceed with connected stock-effect acceptance until the database authorization path is cleared.
2. C2 reviews catalogue ownership; C4/C5 review their contract sections; record outcomes on Issue #34 without editing their worktrees.
3. After exact-head C6 review and the migration manifest update, C8 should replay through 051 (excluding 049), run the acceptance suite first, then run independent-session concurrency on its separate fresh test set.
4. Keep PR #97 and #98 drafts. Do not merge, deploy, or include migration 049 without separate approval.
