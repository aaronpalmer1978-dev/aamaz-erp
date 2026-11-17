# MarketNexa Codex Handover

**Updated:** 17 November 2026
**Purpose:** Single shareable handover for the six-workstream coordination and current source-integration assignment.

## Executive summary

The six-workstream coordination system is published on the private repository's draft PR #35. The shared board defines ownership, a development queue for Codex 1–5, an independent QA queue for Codex 6, claim and update rules, and explicit limits on what local tests establish. This is a GitHub handoff mechanism; it does not wake stopped Codex conversations or prove that six sessions have participated.

Codex 1 resumed migration-source reconciliation under issue #34. The separate source-integration checkout remains dirty and untouched: its latest read-only count is 31 modified tracked paths and 66 untracked paths. A path-limited migration package is now published as draft PR #40, stacked on PR #32: it adds 033–036 and 038–048 while inheriting the QA-03-passed migration 037 unchanged. Its local synthetic PGlite suite passed 706 assertions across 21 scripts through 048. Independent package review and real-PostgreSQL concurrency remain pending. No replayable migration 049 SQL was found.

## Published coordination state

- **Repository:** [aaronpalmer1978-dev/aamaz-erp](https://github.com/aaronpalmer1978-dev/aamaz-erp), private remote verified before publication.
- **Branch:** `codex/marketnexa-coordination-baseline`.
- **Draft PR:** [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35), remains draft and unmerged.
- **Task board:** [docs/MARKETNEXA_CODEX_TASK_BOARD.md](docs/MARKETNEXA_CODEX_TASK_BOARD.md).
- **Authoritative shared-contract/dependency issue:** [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34).
- **Support source handover:** [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36).
- **Migration-only review PR:** [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32).
- **Master-data PR:** [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33).
- **Support & Operations PR:** [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37).
- **Stacked C1/C2 integration review:** [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38).
- **Migration source package:** [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), stacked on PR #32 and awaiting independent review.
- **Published coordination commits:** `b5e3ce53dbbe83ee6afaf7e04bc01168561670f2` (board and coordination system), `faa6d0aa32e645a2631f67208332fa0a8382b5d8` (migration QA snapshot), `8b8e79f7eee8f430369e9b04988ac9eee85b16ac` (root handover), `fc2e28e3861de3f07a22f71b75c208ad664a462e` (QA/PR refresh), `8746dc1f377bcaae97f0535c206e9fd6c9f58840` (first QA-07 corrections), and `e98506a302ef06581a9b3914aadba5515c5bbaa8` (claim/QA synchronization). The current documentation update will be a new reviewed commit on PR #35.

The board records six owners: Codex 1 Core/Administration/Security/Integration; Codex 2 Products/Services/Customers/Suppliers; Codex 3 Support & Operations; Codex 4 POS; Codex 5 Inventory; Codex 6 independent QA. Codex 6 alone records QA outcomes. No other Codex's participation or completion is inferred from a board update.

### Current PR heads and QA disposition

Live GitHub refs were refreshed for this handover. All listed PRs remain drafts; no full integration, hosted acceptance or production readiness is claimed.

| PR | Exact current head | Status |
|---|---|---|
| #32 | `d63fff023518d22fc915bd96974d6c54f7ae76e8` | QA-03 scoped PASS for migration 037 populated-history correction only. Migrations 033–036/038–048 are outside the PR. |
| #33 | `fee5811446b4d89b4b1a8b205eb02c10399d0233` | QA-01/02 scoped PASS for declared migration-through-032 base and deterministic pagination; combined integration remains pending. |
| #35 | This handover publication advances PR #35 from `e98506a302ef06581a9b3914aadba5515c5bbaa8`; the published commit containing this table is the current head. Original finding: `7e3920c023e4f19923c543237aa4088f7ea0213a`; retest finding: `cea6b2d15f36296daafa5ad38a05b48cb459b60f`. | QA-04 scoped PASS for provenance documentation; QA-07 remains Corrections Required — Medium until Codex 6 independently retests the exact published head. |
| #37 | `59a279c9dd78df5648d1caec2ff98132e83621c0` | Codex 3's workflow-only Support dependency fix is published; GitHub validation 6/6. QA-05 remains Corrections Required — Medium until Codex 6 retests this exact head. |
| #38 | `9af44240f5363214e6b500c80258bedb58d8b23b` | Stacked C1/C2 review; QA-06 blocked pending responsible-owner/Codex 6 review and approved shared contracts. PR #40 publishes the migration source separately but does not establish #38 integration. |
| #40 | `ba978b8486d4979a4a5e5c064649b9a7fd150f75` | Draft migration-source package stacked on #32. Local PGlite 706 assertions / 21 scripts pass; both GitHub validation events pass database, backend and frontend jobs (6/6 jobs total). Independent package review and real PostgreSQL concurrency are pending. |

QA-01/02, QA-03 and QA-04 are scoped passes only. QA-05 and QA-07 remain Corrections Required; QA-06 is Blocked. This does not establish full integration or hosted acceptance.

## Coordination process and rehearsal

GitHub issues remain the source of truth for task details and dependencies; draft PRs hold reviewable source and test evidence; the task board summarizes current queues. Stable task IDs identify queue entries. A workstream checks issue status, claim, baseline, dependencies and authorization before editing; records its current branch/commit and progress; then updates its issue/PR and board at completion. Claims are comments on existing issues to prevent duplicate assignment. QA records the reviewed SHA, evidence and Pass/Fail/Blocked outcome; source changes require an applicability check and retest. No work is marked integrated or accepted merely because it is published or CI passes.

**Rehearsal status:** C1 published the board to the authorized private draft PR. Existing issue #34 was used rather than duplicating it, and a C1 migration-task claim was recorded there against the exact local branch/HEAD. The claim is not a source publication. QA queue entries reference the published PRs and Codex 6 findings. Actual six-session simultaneous claiming, corrected-package retest, and the separate Live Development Monitor's rendering/access were not verified. No other Codex's work was fabricated or claimed.

## Current migration source reconciliation

The C1 source worktree is `codex/complete-inventory-source-handover` at `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`. The latest read-only status count is 31 modified tracked paths and 66 untracked paths; these were inspected read-only and preserved. In particular, the candidate migration files are:

- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611090033_product_template_sku_promotion.sql` through `202611090036_tax_registration_monitor.sql`.
- Published baseline: `supabase/migrations/202611090037_shared_physical_inventory_identity.sql` (PR #32).
- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611100038_stock_locations_and_transfers.sql` through `202611160048_stocktake_correction_lock_order.sql`.
- Migration 049: no replayable SQL source was located. The register contains a historical local application record named `202611160049_audited_business_profile_update.sql`; that does not establish a reproducible migration source or its exact contents.

The current source audit shows filename ordering 033–036, 037, then 038–048. The path-limited files 033–036 and 038–048 are now published in PR #40, stacked directly on PR #32. The package deliberately inherits PR #32's corrected migration 037 and unchanged strong trigger/backfill test; it excludes the altered migration-037 SQL/test from the dirty source worktree. The package is not integrated or independently accepted. PR #33's product projection dependency and customer/supplier pagination findings were corrected at `fee5811` and independently passed scoped QA-01/02 checks. Its stacked combined source review in PR #38 is still pending; do not treat scoped PR tests as integration acceptance.

### Original QA finding: migration 037 with legacy movement history (superseded by latest correction)

An isolated PGlite copy using the original PR #32 migration 037, migrations 001–036 and a synthetic pre-existing stock movement passed the first 28 checks, then failed the `inventory_item_id` metadata backfill because the immutable trigger rejected the update. This was the finding that led to the Owner-approved correction now published as PR #32 commit `d63fff023518d22fc915bd96974d6c54f7ae76e8`. The corrective migration and focused rollback/success tests are documented in the latest section below. No PostgreSQL production service, live business data or Sheets were used.

### Test evidence recorded for the current C1 source snapshot

| Layer | Result | Limitation |
|---|---|---|
| Database (dirty source snapshot) | `npm test` in `tests/database`: exit 0; 701 PASS assertions across 21 scripts, replaying migrations through 048 in disposable PGlite. | Sequential PostgreSQL-WASM evidence; no real-PG concurrency. No SQL 049. The published PR #40 package independently reran this suite at 706 assertions / 21 scripts. |
| Backend | `py -3.14 -m pytest -q`: 345 passed. | Current dirty source snapshot, 345 tests collected. The prior register's 397 count refers to a different snapshot. |
| Frontend lint | `npm run lint`: exit 0, 13 non-fatal React/plugin warnings. | Warnings remain; not reported as lint-clean. |
| Frontend demo | `npm run test:demo`: 16/16 passed. | Synthetic browser-demo state, not connected acceptance. |
| Barcode | `npm run test:barcode`: 7/7 passed. | Synthetic label tests. |
| Frontend build | `npm run build -- --outDir $env:TEMP\marketnexa-frontend-build-c1-20261117`: passed, 2,206 modules. | Used a new temporary output directory to avoid overwriting the existing `frontend/dist`. No browser acceptance tests in this run. |
| Existing local PostgreSQL | Read-only identity query confirmed PostgreSQL 17.12 at `127.0.0.1:5432/marketnexa_stage2_test`; it already contains application schema objects and was not modified. | No fresh database was created: connection to the local maintenance database failed for lack of an available password. Prior register evidence documents 43 independent-connection concurrency cases through 048, but that historical run was not repeated here and is not independent QA. |

No hosted Supabase/PostgREST, production database, live Sheets, original AAMAZ or Smiddy's business data was accessed. No migration was applied in this recheck. No source files in the dirty integration worktree were staged, committed, overwritten or discarded. The three register updates in the coordination worktree were reviewed and committed separately.

## Changed files in this coordination package

First coordination commit `b5e3ce5` added or updated:

- `.github/ISSUE_TEMPLATE/dependency-blocker.yml`
- `.github/ISSUE_TEMPLATE/shared-contract-change.yml`
- `AGENTS.md`
- `docs/DATABASE_ARCHITECTURE.md`
- `docs/LEGACY_MIGRATION_MATRIX.md`
- `docs/MARKETNEXA_CODEX_TASK_BOARD.md`
- `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`
- `docs/MASTER_DEVELOPMENT_ROADMAP.md`
- `docs/MODULE_FEATURE_MATRIX.md`
- `docs/TEST_AND_ACCEPTANCE_REGISTER.md`

Second commit `faa6d0a` updated only:

- `docs/MARKETNEXA_CODEX_TASK_BOARD.md`
- `docs/MASTER_DEVELOPMENT_ROADMAP.md`
- `docs/TEST_AND_ACCEPTANCE_REGISTER.md`

This handover is a separate root-level document included in its own reviewed commit; later coordination commits maintain its findings. No application code or migrations are included in the coordination publication.

## Current blockers and next work

1. **C1-MIG-01:** QA-03 passes for the exact PR #32 037 correction. PR #40 publishes migrations 033–036 and 038–048 in a 29-file package and passed 706 synthetic PGlite assertions / 21 scripts through 048. Independent package review, real PostgreSQL concurrency and integration remain pending. Keep C1's existing dirty files intact.
2. **Migration 049:** Locate the actual source/commit or retain “provenance unverified” in all registers. Do not reconstruct SQL from a description.
3. **C2-MASTER-01 / QA-01 / QA-02:** Corrections are complete and QA-01/02 pass at PR #33 `fee5811` for stated synthetic scope. Codex 2 can proceed with independent product/customer/supplier CRUD and master-data regression work; combined integration review at PR #38 remains pending.
4. **Codex 3:** PR #37 publishes a path-limited Support package. QA-05 found its backend CI dependency gap; Codex 3's workflow-only fix is at `59a279c` and 6/6 CI passes. Independent QA-05 retest is requested and pending on Issue #36/PR #37.
5. **Codex 4/5:** Use reviewed published baselines; keep checkout/stock-posting and Inventory implementation within their separate authorisation gates and shared contract dependencies.
6. **QA-03/QA-04/QA-05/QA-06/QA-07:** QA-03 and QA-04 are scoped passes; QA-05 requires independent retest at PR #37 `59a279c`; QA-06 is blocked on PR #38 combined source/contracts; QA-07 corrections are published, but remain Corrections Required — Medium until Codex 6 retests the exact latest PR #35 head. PR #40 also awaits independent package review. The Task Board does not provide automated idle-session wake-up.

No new Owner business decision is required to continue the migration-source audit. Migration 049 provenance and PostgreSQL test access are engineering/evidence blockers. Existing tax, inventory valuation and accounting-policy decisions remain in `docs/requirements/DECISIONS_REQUIRED.md` and continue to gate affected postings.

## Not executed / continuing safeguards

- No merge to `main`, deployment, hosted database/schema change, production action, original AAMAZ/Smiddy's data access, live Sheets access, destructive Git/database operation, or new POS/Inventory posting implementation.
- No claim that all six Codex sessions ran, that the Live Development Monitor read the board, that migration 049 is reproducible, or that current PGlite/backend/UI checks establish hosted or real-PostgreSQL acceptance.
- Existing source-integration worktree and all uncommitted files remain preserved. Next source handover should be a reviewed exact-path commit/PR only after migration dependency review and secret/sensitive-data scan.

## Latest migration 037 correction and validation — 17 November 2026

The Owner-approved migration-source exception was applied as a new commit, without rewriting Git history: `d63fff023518d22fc915bd96974d6c54f7ae76e8` on `codex/shared-physical-inventory-baseline`, published to the existing draft PR #32. It changes exactly two files: migration 037 and `tests/database/physical-inventory-identity.test.mjs`. The migration drops only `trg_business_stock_movements_immutable` around the metadata-only movement identity update, then recreates the same trigger/function within the existing migration transaction. A failure rolls back the schema and trigger DDL.

The focused test passed **34 assertions**. Current tests in an isolated temporary overlay applied **44 ordered migration files through 048** and `npm test` passed **706 assertions across 21 scripts**. PR branch `npm test` through migration 037 also passed. Tests cover fail-closed unit preflight, forced failure after trigger drop, schema/trigger rollback restoration, all historical movement fields and prior audit records preserved, successful backfill, immutability afterward, and a second fresh synthetic database. PGlite is sequential; these results do not establish real-PostgreSQL concurrency or hosted Auth/PostgREST behavior. Codex 6 has since independently recorded QA-03 as PASS for the exact 037 correction only.

Codex 6 independently retested the exact commit; QA-03 is PASS for this narrow migration-037 correction only. The PR remains draft and unmerged. Migration 049 still has no replayable SQL in the inspected source; its local history record is not sufficient provenance. The dirty source-integration worktree remains untouched (31 modified tracked paths and 66 untracked paths). Migrations 033–036 and 038–048 are now in PR #40 and await independent review. No shared/hosted/production database, original AAMAZ/Smiddy's data or live Sheets were accessed.

This latest result supersedes the earlier handover paragraph that described the 037 migration-source exception as awaiting Owner direction. The exact-path 033–048 package is published in PR #40 and awaits independent source review; locate (or continue to mark unavailable) the exact migration 049 source separately.
