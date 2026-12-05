# MarketNexa Codex Handover

**Updated:** 5 December 2026 (current QA/source reconciliation; coordination only)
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
- **Historical published coordination head at the prior snapshot:** `9fa23209198da09a9c7304502092001b3c3f025e`; the earlier QA-07 PASS at `a86542d0adf1cb24d8dc07eff66af7f73c3fc236` remains exact-SHA scoped.

The board records six owners: Codex 1 Core/Administration/Security/Integration; Codex 2 Products/Services/Customers/Suppliers; Codex 3 Support & Operations; Codex 4 POS; Codex 5 Inventory; Codex 6 independent QA. Codex 6 alone records QA outcomes. No other Codex's participation or completion is inferred from a board update.

### Current PR heads and QA disposition

Live GitHub refs were refreshed for this handover. All listed PRs remain drafts; no full integration, hosted acceptance or production readiness is claimed.

| PR | Exact current head | Status |
|---|---|---|
| #32 | `d63fff023518d22fc915bd96974d6c54f7ae76e8` | QA-03 scoped PASS for migration 037 populated-history correction only. Migrations 033–036/038–048 are outside the PR. |
| #33 | `fee5811446b4d89b4b1a8b205eb02c10399d0233` | QA-01/02 scoped PASS for declared migration-through-032 base and deterministic pagination; combined integration remains pending. |
| #42 | `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d` | C2-MASTER-02 test-only customer/supplier database regression package; QA-10 scoped PASS at comment #6948396759. PGlite/local synthetic evidence only; no real PostgreSQL concurrency or hosted acceptance. |
| #43 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | C2-MASTER-03; Codex 6 scoped QA PASS confirmed in Issue #34 comment #6950915850. Integration remains pending. |
| #47 | 1951ce1351e1158ce31d32f2e1db1e2522cb7ca6 | C2-MASTER-04; C6 scoped PASS #6994736393 at this exact head. Inherited dependency-audit/CI and integration gates remain open. |
| #44 | `a17cb4cbbc7602b25d000befe0fa5e1d43440956` | C3-SUPPORT-02; C6 scoped PASS #6995446578 records browser tests 3/3 and closes the earlier browser-readiness Low #6950040260 for this exact head. Local synthetic only; no hosted or integration acceptance. |
| #35 | C6 scoped documentation PASS #6203507200 at exact head `6d7135f92f1230bc01966e69aa05d71eecc83fc3`; clarification #7439250392 closes Medium #6952214189 for that SHA. | This new documentation synchronization needs exact-head applicability review. Prior PASS at a86542d remains exact-SHA only; PR-description Low is closed; no merge/release acceptance is implied. |
| #37 | `59a279c9dd78df5648d1caec2ff98132e83621c0` (no newer head supplied) | QA-05 scoped PASS for Support CI correction; the Owner confirms its separate Low metadata finding is independently closed. |
| #38 | `9af44240f5363214e6b500c80258bedb58d8b23b` | Stacked C1/C2 review; QA-06 blocked pending responsible-owner/Codex 6 review and approved shared contracts. PR #40 publishes the migration source separately but does not establish #38 integration. |
| #39 | f4f9e78337343c4b6839e35a039a34835512cdd9 | QA-09 scoped PASS; Owner approval at comment #6940803040; two non-blocking Low documentation findings remain with PR owner. CDR-20261117-001 remains Awaiting Owner. |
| #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | QA-08 scoped PASS for migration source review and synthetic replay through 048; source package only, migration 049 excluded; real PostgreSQL concurrency and combined integration remain outstanding. |
| #48 | `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5` | C5-INV-02; Corrections Required — Medium selected-tenant draft-list isolation plus separate Low findings, comment #6951430306. No posting, valuation or accounting. |
| #46 | 3d966a3bcdfa3892f25f4b4792ad3c4420c5297e | C3-SUPPORT-03; C6 scoped PASS #6202925951 on current base #44 a17cb4cbbc7602b25d000befe0fa5e1d43440956. Local synthetic scope only; no hosted acceptance. |
| #49 | `fc1466ec26fa64c1b1f0e5472d2351780081aa0f` | C2 Services v0.2 proposal/fixture only; C4 review incorporated, C1 review underway, C5 and Codex 6 reviews pending; no schema/runtime contract approved. |
| #50 | 8440d072c3486f086e93252ead08384b01d75eec | C3-SUPPORT-04 retry regression; developer evidence on Issue #36; exact-head Codex 6 QA pending. |
| #51 | e28dd626aaf4e7581d8242998d68a90f95c48ecf | C2-MASTER-05 directory status accessibility; 14/14 tests and 6/6 CI reported; exact-head QA pending. |
| #52 | 6c418cfdd0b5b1b5fe751e212090034b3f1e2b12 | C4-POS-01 product-only, in-memory non-posting preview; exact-head QA pending; developer reported demo 5/7 from known costing fixtures. |
| #53 | 51c4a869c4bc70f20c49d97f159c0c913c755aae | C3-SUPPORT-05 synthetic incomplete-ticket validation regression; exact-head QA pending. |
| #55 | `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` | C2-MASTER-06; developer reports frontend 17/17, backend 26/26, lint/build; exact-head Codex 6 QA pending. |
| #57 | `e7c59711103c6dc5b394e98d31cd216f92b4ff91` | C4-POS-02 non-posting preview hardening; developer reports 9/9 POS, lint/build and 6/6 CI; exact-head QA pending. |
| #59 | da10be78f5609ce7a4f4cc5aaf2287fe1c700942 | C5-INV-03; C6 scoped PASS #6994785218 addresses prior findings #6952051528 for bounded synthetic scope. Separate gates remain. |

QA-01/02, QA-03, QA-04, QA-05, QA-08, QA-09 and QA-10 are scoped passes only. QA-07's earlier PASS is limited to exact PR #35 head `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; C6 later found Corrections Required — Medium at `4e0f1f9f3c7bedc187cfd48ae9feaebf93218b27` (#6202929179), then posted scoped documentation PASS at `6d7135f92f1230bc01966e69aa05d71eecc83fc3` (#6203507200); clarification #7439250392 confirms this closes the original Medium for that exact head. The separate PR-description Low is closed. This later status synchronization requires review at its own exact head. The earlier PR #33 High/Medium findings remain resolved for QA-01/02 scope; C2-MASTER-02 is complete at PR #42. The Owner reports QA-05's separate Low metadata finding independently closed. PR #44 current head `a17cb4cbbc7602b25d000befe0fa5e1d43440956` has scoped PASS #6995446578. PR #46 current head `3d966a3bcdfa3892f25f4b4792ad3c4420c5297e` has scoped PASS #6202925951. PR #59 current head `da10be78f5609ce7a4f4cc5aaf2287fe1c700942` has scoped PASS #6994785218. PR #48 has an open correction finding; #51/#55/#50/#53/#52/#57 await exact-head QA. QA-06 remains Blocked. No full integration, hosted acceptance or production readiness is claimed.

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
4. **Codex 3:** QA-05's PR #37 CI correction remains a scoped PASS and its separate Low metadata finding is independently closed per Owner update (no newer PR #37 SHA supplied). PR #44 current head `a17cb4cbbc7602b25d000befe0fa5e1d43440956` has scoped PASS #6995446578; PR #46 current head `3d966a3bcdfa3892f25f4b4792ad3c4420c5297e` has scoped PASS #6202925951. PRs #50/#53 await exact-head QA.
5. **Codex 4/5:** Use reviewed published baselines; keep checkout/stock-posting and Inventory implementation within their separate authorisation gates and shared contract dependencies.
6. **QA status:** QA-01/02/03/04/05/08/09/10 and prior QA-07 outcomes remain scoped to their exact heads. For QA-07, C6's scoped documentation PASS #6203507200 at PR #35 exact head `6d7135f92f1230bc01966e69aa05d71eecc83fc3`, clarified by #7439250392, closes the original Medium #6952214189 for that exact head; separate PR-description Low is closed. This newer documentation-only synchronization needs its own exact-head applicability review. PR #43/#47 have scoped QA PASS at their recorded exact heads. QA-06 remains blocked on compatible combined source, real PostgreSQL concurrency, contract-owner review and Codex 6 review. PR #39 has Owner approval at f4f9e with two non-blocking documentation findings. CDR-20261117-001 remains Awaiting Owner.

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

## POS source handover and shared-contract progress - 17 November 2026

### Source versions reviewed

- PR #38 application source: exact head `9af44240f5363214e6b500c80258bedb58d8b23b`, merge parents PR #32 `d63fff023518d22fc915bd96974d6c54f7ae76e8` and PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`. It is a draft combined review source; QA-06 remains BLOCKED.
- PR #32: exact head `d63fff023518d22fc915bd96974d6c54f7ae76e8`; QA-03 is scoped PASS for migration 037 populated-history correction only.
- PR #33: exact head `fee5811446b4d89b4b1a8b205eb02c10399d0233`; QA-01/02 are scoped PASS for their declared master-data source/base.
- PR #40: exact head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`; QA-08 is scoped PASS for ordered synthetic PGlite migration-source replay through 048. It is migration source only, not combined application integration.

### Codex 4: safe checkout-draft interface handover

The reviewed product read API is `GET /api/business/{business_id}/products`; it is authenticated, business-scoped and requires `inventory_products` view permission. The projection includes product UUID, SKU, name, base unit, track-stock flag and canonical inventory UUID; it does not contain price. The read-only price API is `GET /api/business/{business_id}/products/{product_id}/pricing/current?as_of=YYYY-MM-DD`; it may return null and is not a tax decision.

The existing order write (`POST /api/business/{business_id}/sales/orders`) creates a durable sales order via RPC, and the market event write (`POST /api/business/{business_id}/market/events/{event_id}/sales`) records a durable pending market sale. Existing connected MarketPOS invokes the latter. Neither endpoint is suitable for an unsaved cart. Codex 4's authorized slice is product browsing plus an in-memory preview only, with no browser storage or API writes; it excludes Services pending a canonical API, customer order persistence, market-sale persistence, tenders, receipts, returns, tax, inventory changes and accounting events. It must communicate “unsaved preview”. Preserve Codex 4's detached worktree and untracked plan; use a new isolated worktree from PR #38 head for implementation.

### Codex 5: bounded Opening Stock tasks

Canonical physical inventory UUIDs, product aliases and explicit base units are usable identity prerequisites. No dedicated Opening Stock route/RPC was found; stock, movements, stocktakes and general adjustments do not establish an approved initial-balance workflow. C5-INV-01 remains read-only readiness review. Separately, C5-INV-02 is Owner-authorised only for the synthetic local draft/validation/review UI and tests at PR #48 current head `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5`; Codex 6 found a selected-tenant draft-list isolation defect plus separate Low findings. This does not authorize posting, valuation, accounting, hosted data, shared integration, merging or deployment.

### C2 Services and Issue #34

No canonical `business_services` table or service-specific API was found in the reviewed migration/backend source. Codex 2 owns the versioned proposal; C1, C4 and C5 review tenant/security/audit, POS and consumable boundaries on Issue #34 before schema/API implementation. Shared contracts still requiring coordination include location-aware inventory posting, UOM/conversions, service consumable usage, POS tender/payment/reversal, and operational-to-accounting events. Existing approved policies are unchanged; unresolved tax, valuation and accounting decisions remain open.

### Work performed and validation boundary

C1 recorded its source/contract task claim on Issue #34 and updated the Task Board, coordination guide, acceptance register and this handover in the PR #35 documentation branch. Source inspection was read-only. No application code, database migrations, tests, services or other worktrees were changed. No test suite was run because this update changes coordination documentation only; document validation and exact publication SHA are reported in the current Owner handover.

### Current Codex 2 task claims discovered on Issue #34

Issue #34 records C2-MASTER-03/#43 and C2-MASTER-04/#47 at exact heads `99ad2b22649af4f7fe4dc0c6966572d965cddda5` and `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`; both have scoped Codex 6 QA PASS at comment #6950915850. Both remain draft and unintegrated. C2's Services proposal v0.2 is published at PR #49 `fc1466ec26fa64c1b1f0e5472d2351780081aa0f`; C4 review is incorporated, C1 directional feedback is posted at comment #6952564139, and C5 review remains. Codex 6 reported Corrections Required — Low for positive-amount wording vs unresolved zero-price policy at comment #6952337221. Proposal/review only; runtime implementation waits for approved contract and exact-head correction/retest.


## Historical coordination snapshot — superseded by live snapshot below

Historical Owner update incorporated without altering prior QA history:

- **PR #35 / QA-07:** Previous PASS is limited to exact head `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; the later review of `9fa23209198da09a9c7304502092001b3c3f025e` is claimed at comment #6952137913. This new documentation refresh requires a fresh exact-head review.
- **C2-MASTER-03 / PR #43:** exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; scoped QA PASS at Issue #34 comment #6950915850.
- **C2-MASTER-04 / PR #47:** exact head `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`; scoped QA PASS at Issue #34 comment #6950915850.
- **C3-SUPPORT-01 / PR #37 QA-05:** scoped CI correction PASS remains. Owner confirms the separate Low metadata finding is independently closed. No newer PR #37 head was supplied, so the closure is recorded without inventing a SHA.
- **C3-SUPPORT-02 / PR #44:** scoped PASS at `026256d56c2853140839eac7cbe5353376b8ec68` included one Low for article/announcement empty messages during loading/failure. Codex 3 published the correction at `0c2974867b63f3a25cbf520744e4632213e94d87`, with a synthetic regression and passing local checks; Codex 6 exact-head retest is pending.

These are scoped dispositions only. They do not establish full integration, hosted acceptance or production readiness. QA-06 remains blocked pending compatible combined source and real PostgreSQL concurrency evidence. Codex 6 retains independent QA ownership.

## Historical coordination snapshot — superseded by 5 December 2026 QA reconciliation

This section reflects exact heads and independent QA comments in the current table above. Codex 2 PRs #43/#47 have scoped PASS; #51/#55 await exact-head QA. PR #49 v0.2 is proposal/fixture only; C4 review is incorporated, C1 directional feedback is posted (#6952564139), C5 review remains, and Codex 6 Corrections Required — Low is open (#6952337221). Codex 3 PR #44's original Low is closed but its separate browser-suite reliability Low remains; #46 has a Low metadata correction requirement; #50/#53 await QA. Codex 4 PR #52/#57 await QA, and C4-POS-03 is Owner-approved and ready to claim. Codex 5 PR #48 and #59 have Corrections Required — Medium findings; C5-INV-04 is blocked on the PR #59 fix and independent retest. QA-07 review is in progress at pre-refresh PR #35 head `9fa23209198da09a9c7304502092001b3c3f025e`, claimed in comment #6952137913; this publication needs a fresh exact-head result. QA-06 remains blocked. No full integration, hosted acceptance, merge or deployment is claimed.

Services proposal review note: PR #49 correctly separates service catalog identity from stock, sale, fulfillment, consumable use, tax and accounting; tenant UUID/composite-FK, soft archive, RLS and append-only price-history concepts align directionally with current conventions. It is not an approved contract. C1 review recommends deferring public_catalog from v1 until a dedicated public security boundary exists; tax, pricing basis, role defaults, quote/zero-price handling, price-version conflict rules and archive-history API remain unapproved policy/contract details. The proposal references Codex 7; correct this to the assigned Mod 7 tax owner because no Codex 7 workstream exists.

## Current QA-07 source reconciliation — corrected 5 December 2026

This current verified snapshot addresses Codex 6's [QA-07 finding #6952214189](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35#issuecomment-6952214189). Earlier snapshots remain historical and are superseded where they conflict with the exact live records below.

| Record | Current exact source and verified status | Next action / limit |
|---|---|---|
| PR #43 / C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; C6 scoped PASS #6949924879. | Exact SHA only; integration remains separate. |
| PR #47 / C2-MASTER-04 | `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`; C6 scoped PASS #6994736393. | Inherited dependency-audit/CI and combined integration gates remain open. |
| PR #44 / C3-SUPPORT-02 | Current head `a17cb4cbbc7602b25d000befe0fa5e1d43440956`; C6 scoped PASS #6995446578 closes browser-readiness Low. | Local synthetic browser suite 3/3 only; no hosted/integration acceptance. |
| PR #46 / C3-SUPPORT-03 | Current head `3d966a3bcdfa3892f25f4b4792ad3c4420c5297e`, based on current PR #44 `a17cb4cbbc7602b25d000befe0fa5e1d43440956`. | C6 scoped PASS #6202925951 applies to this exact head and resolves stack divergence; prior metadata Low closure #6995453940 remains historical. Local synthetic scope only; no hosted/integration acceptance. |
| PR #59 / C5-INV-03 | Current head `da10be78f5609ce7a4f4cc5aaf2287fe1c700942`; C6 scoped PASS #6994785218 addresses the prior Medium and Low findings #6952051528 for this correction scope. | Local synthetic only; separate audit/integration gates remain open. |
| PR #35 / QA-07 | C6 scoped documentation PASS #6203507200 at exact head `6d7135f92f1230bc01966e69aa05d71eecc83fc3`; clarification #7439250392 closes original Medium #6952214189 for that SHA. | This new documentation synchronization needs exact-head applicability review. Separate PR-description Low remains closed; no merge/release acceptance is implied. |

PR #37's separate Low metadata item is Owner-confirmed closed; no new PR #37 SHA is asserted. No scoped result implies hosted acceptance, integration, merge or deployment. This update is documentation-only; no application tests were run.
