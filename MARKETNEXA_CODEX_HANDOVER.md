# MarketNexa Codex Handover

**Updated:** 17 November 2026
**Purpose:** Single shareable handover for the six-workstream coordination and current source-integration assignment.

## Executive summary

The six-workstream coordination system is published on the private repository's draft PR #35. The shared board defines ownership, a development queue for Codex 1–5, an independent QA queue for Codex 6, claim and update rules, and explicit limits on what local tests establish. This is a GitHub handoff mechanism; it does not wake stopped Codex conversations or prove that six sessions have participated.

Codex 1 completed migration-source packaging under Issue #34. PR #40 is QA-08 PASS at exact head ba978b8486d4979a4a5e5c064649b9a7fd150f75 for synthetic source replay through 048. Real PostgreSQL concurrency and combined integration remain pending; migration 049 has no replayable source. The separate source-integration checkout remains dirty and untouched (31 modified tracked paths and 65 untracked paths at the latest read-only status check).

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
- **Migration source package:** [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), QA-08 scoped PASS at ba978b8486d4979a4a5e5c064649b9a7fd150f75; real PostgreSQL concurrency and combined integration remain pending.
- **Recent published coordination commits:** 8746dc1f377bcaae97f0535c206e9fd6c9f58840, e98506a302ef06581a9b3914aadba5515c5bbaa8, 2e7c2ec55fc43603889df9d42d59e0b7b626175b, 7a502c8b2e8e400d2fe24c32e6a4038b0806a026 and b5e864e00e5975abcd4e116d06ffed0f6cd522ec (the exact QA-07-reviewed PR #35 coordination head). The live PR ref resolves any later head.

The board records six owners: Codex 1 Core/Administration/Security/Integration; Codex 2 Products/Services/Customers/Suppliers; Codex 3 Support & Operations; Codex 4 POS; Codex 5 Inventory; Codex 6 independent QA. Codex 6 alone records QA outcomes. No other Codex's participation or completion is inferred from a board update.

### Current PR heads and QA disposition

Live GitHub refs were refreshed for this handover. All listed PRs remain drafts; no full integration, hosted acceptance or production readiness is claimed.

| PR | Exact current head | Status |
|---|---|---|
| #32 | `d63fff023518d22fc915bd96974d6c54f7ae76e8` | QA-03 scoped PASS for migration 037 populated-history correction only. Migrations 033–036/038–048 are outside the PR. |
| #33 | `fee5811446b4d89b4b1a8b205eb02c10399d0233` | QA-01/02 scoped PASS for declared migration-through-032 base and deterministic pagination; combined integration remains pending. |
| #42 | `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d` | C2-MASTER-02 test-only customer/supplier database regression package; QA-10 scoped PASS at comment #6948396759. PGlite/local synthetic evidence only; no real PostgreSQL concurrency or hosted acceptance. |
| #35 | QA-07 passed exact head b5e864e00e5975abcd4e116d06ffed0f6cd522ec; Codex 6 found a Medium C2 coordination mismatch at 830c176. | This follow-up updates PR #33/C2-MASTER-02 records; Codex 6 exact-head retest is pending. Earlier QA-07 PASS remains scoped to b5e; no integration or hosted acceptance. |
| #37 | 59a279c9dd78df5648d1caec2ff98132e83621c0 | QA-05 scoped PASS for Support CI correction; one Low stale PR-description metadata finding remains with Codex 3. |
| #38 | `9af44240f5363214e6b500c80258bedb58d8b23b` | Stacked C1/C2 review; QA-06 blocked pending responsible-owner/Codex 6 review and approved shared contracts. PR #40 publishes the migration source separately but does not establish #38 integration. |
| #39 | f4f9e78337343c4b6839e35a039a34835512cdd9 | QA-09 scoped PASS; Owner approval at comment #6940803040; two non-blocking Low documentation findings remain with PR owner. CDR-20261117-001 remains Awaiting Owner. |
| #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | QA-08 scoped PASS for migration source review and synthetic replay through 048; real PostgreSQL concurrency and combined integration remain outstanding. |

QA-01/02, QA-03, QA-04, QA-05, QA-07, QA-08, QA-09 and QA-10 are scoped passes only. The earlier PR #33 High/Medium findings are resolved for the QA-01/02 scope; C2-MASTER-02 is complete at PR #42. QA-05 has one open Low PR metadata finding; QA-09 has two open Low documentation findings. QA-06 remains Blocked. No full integration, hosted acceptance or production readiness is claimed.

## Coordination process and rehearsal

GitHub issues remain the source of truth for task details and dependencies; draft PRs hold reviewable source and test evidence; the task board summarizes current queues. Stable task IDs identify queue entries. A workstream checks issue status, claim, baseline, dependencies and authorization before editing; records its current branch/commit and progress; then updates its issue/PR and board at completion. Claims are comments on existing issues to prevent duplicate assignment. QA records the reviewed SHA, evidence and Pass/Fail/Blocked outcome; source changes require an applicability check and retest. No work is marked integrated or accepted merely because it is published or CI passes.

**Rehearsal status:** C1 published the board to the authorized private draft PR. Existing issue #34 was used rather than duplicating it, and a C1 migration-task claim was recorded there against the exact local branch/HEAD. The claim is not a source publication. QA queue entries reference the published PRs and Codex 6 findings. Actual six-session simultaneous claiming, corrected-package retest, and the separate Live Development Monitor's rendering/access were not verified. No other Codex's work was fabricated or claimed.

## Current migration source reconciliation

The C1 source worktree is codex/complete-inventory-source-handover at 03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e. Latest read-only status showed 31 modified tracked paths and 65 untracked paths; all were preserved, and this task did not alter that worktree. In particular, the candidate migration files are:

- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611090033_product_template_sku_promotion.sql` through `202611090036_tax_registration_monitor.sql`.
- Published baseline: `supabase/migrations/202611090037_shared_physical_inventory_identity.sql` (PR #32).
- Published in draft PR #40 (stacked on PR #32): `supabase/migrations/202611100038_stock_locations_and_transfers.sql` through `202611160048_stocktake_correction_lock_order.sql`.
- Migration 049: no replayable SQL source was located. The register contains a historical local application record named `202611160049_audited_business_profile_update.sql`; that does not establish a reproducible migration source or its exact contents.

The current source audit shows filename ordering 033–036, 037, then 038–048. The path-limited files are now published in PR #40, stacked directly on PR #32. QA-08 independently passed its exact ordered synthetic source replay; this package remains unintegrated pending PostgreSQL concurrency and combined-source evidence. Migration 049 remains unavailable. PR #33 passed QA-01/02 at fee5811; its stacked combined PR #38 remains blocked.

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

1. **C1-MIG-01:** QA-08 passes the exact PR #40 source review and synthetic replay through 048. Real PostgreSQL concurrency and compatible combined integration remain pending. Keep C1's existing dirty source checkout intact.
2. **Migration 049:** Locate the actual source/commit or retain “provenance unverified” in all registers. Do not reconstruct SQL from a description.
3. **C2-MASTER-01 / QA-01 / QA-02:** The earlier PR #33 schema-dependency and pagination findings are resolved for their scoped package; QA-01/02 pass at PR #33 `fee5811`. **C2-MASTER-02 / QA-10:** The test-only database regression package passed independent QA at PR #42 `ee75d3f`. Codex 2 may continue separately authorized independent master-data CRUD; combined integration remains pending.
4. **Codex 3:** PR #37 QA-05 passes the CI correction at exact head 59a279c; one Low stale-description finding remains. Codex 3 has been asked to update the description to current head/41-path manifest and cross-reference PR #40, then request Codex 6 verification.
5. **Codex 4/5:** Use reviewed published baselines; keep checkout/stock-posting and Inventory implementation within their separate authorisation gates and shared contract dependencies.
6. **QA status:** QA-01/02/03/04/05/08/09/10 pass only for their exact reviewed scopes. QA-07 passed at b5e, then returned Corrections Required — Medium at 830c176; this follow-up corrects that coordination mismatch and awaits exact-head retest. QA-06 remains blocked on compatible combined source, real PostgreSQL concurrency, contract-owner review and Codex 6 exact-head review. PR #39 has Owner approval at f4f9e with two non-blocking documentation findings. CDR-20261117-001 remains Awaiting Owner.

No new Owner business decision is required for safe source/contract review. Existing unresolved accounting, tax and valuation policies remain in the approved registers and gate only affected postings.

## Not executed / continuing safeguards

- No merge to `main`, deployment, hosted database/schema change, production action, original AAMAZ/Smiddy's data access, live Sheets access, destructive Git/database operation, or new POS/Inventory posting implementation.
- No claim that all six Codex sessions ran, that the Live Development Monitor read the board, that migration 049 is reproducible, or that current PGlite/backend/UI checks establish hosted or real-PostgreSQL acceptance.
- Existing source-integration worktree and all uncommitted files remain preserved. Next source handover should be a reviewed exact-path commit/PR only after migration dependency review and secret/sensitive-data scan.

## Latest migration 037 correction and validation — 17 November 2026

The Owner-approved migration-source exception was applied as a new commit, without rewriting Git history: `d63fff023518d22fc915bd96974d6c54f7ae76e8` on `codex/shared-physical-inventory-baseline`, published to the existing draft PR #32. It changes exactly two files: migration 037 and `tests/database/physical-inventory-identity.test.mjs`. The migration drops only `trg_business_stock_movements_immutable` around the metadata-only movement identity update, then recreates the same trigger/function within the existing migration transaction. A failure rolls back the schema and trigger DDL.

The focused test passed **34 assertions**. Current tests in an isolated temporary overlay applied **44 ordered migration files through 048** and `npm test` passed **706 assertions across 21 scripts**. PR branch `npm test` through migration 037 also passed. Tests cover fail-closed unit preflight, forced failure after trigger drop, schema/trigger rollback restoration, all historical movement fields and prior audit records preserved, successful backfill, immutability afterward, and a second fresh synthetic database. PGlite is sequential; these results do not establish real-PostgreSQL concurrency or hosted Auth/PostgREST behavior. Codex 6 independently recorded QA-03 as PASS for the exact 037 correction only.

This latest result supersedes the earlier handover paragraph that described the 037 migration-source exception as awaiting Owner direction. The exact-path 033–048 package is QA-08 PASS for synthetic replay, while real PostgreSQL concurrency and combined integration remain outstanding; locate or continue to mark unavailable the exact migration 049 source separately.

## Owner-approved Requirements Library and QA-06 evidence gates — 17 November 2026

The Owner approved the MarketNexa Requirements & Decisions Library as the authoritative policy baseline at PR #39 head f4f9e78337343c4b6839e35a039a34835512cdd9. The approval record is [PR #39 comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040). It preserves source provenance and earlier supersession history; it does not resolve technical details, professional approvals or separate implementation gates. Two QA-09 Low findings are assigned to the PR #39 owner. The PR remains draft/unmerged. CDR-20261117-001 (emergency offline-extension duration/frequency/cumulative caps) remains Awaiting Owner.

The Low findings are: (1) SOURCE_REGISTER.md has a superseded QA snapshot that should be labelled historical or refreshed to QA-05 PASS at PR #37 59a279c, QA-07 PASS at PR #35 b5e864e and QA-08 PASS at PR #40 ba978b; and (2) CODEX_DECISION_REQUESTS.md needs a stable link to the canonical Support decisions file in PR #37. The PR #37 owner has separately been asked to refresh its stale 40-path/f41ce4a PR description and mention that PR #40 now publishes migrations 038–048. Codex 6 retains independent verification of the resulting exact heads.

All six workstreams may submit a genuine Owner decision request as a structured CDR REQUEST comment on existing Issue #34. Codex 1 checks that it is not already decided, assigns a CDR ID and links it into the library register; the Owner alone resolves policy. The Development Monitor reads the CDR register, Issue #34 and dependency links, blocked Task Board rows and linked Owner approval comments. The Monitor is read-only and cannot infer or approve decisions.

QA-06 remains BLOCKED on PR #38. Before combined-source QA, require: one reviewable combined source commit/PR with ordered migrations through 048 and compatible PR #33/#38 master-data/application changes; disposable PostgreSQL replay with synthetic populated legacy history; real multi-session PostgreSQL concurrency covering stocktake posting, adjustments, reservations, transfers, tracking conversions, linked corrections, recount/stale conflicts, idempotent retries and tenant/location isolation, with no duplicate movements, negative balances, permission bypasses or deadlocks; connected FastAPI/database tests against that schema and full exact-SHA database/backend/frontend regression checks; review by Codex 1/2/4/5 contract owners followed by Codex 6 independent exact-head QA. Do not invent or assume migration 049. PGlite or CI does not substitute for PostgreSQL concurrency, and hosted acceptance remains a separate gate.
