# MarketNexa Codex Handover

**Updated:** 18 November 2026 (Codex 7 self-service planning and source resync)
**Purpose:** Single shareable handover for the six-workstream coordination and current source-integration assignment.

## C1 SEC-ARCH-01 — global security/privacy architecture gap review — 18 November 2026

The read-only architecture review is in [`docs/MARKETNEXA_SECURITY_ARCHITECTURE_GAP_REVIEW.md`](docs/MARKETNEXA_SECURITY_ARCHITECTURE_GAP_REVIEW.md). It inspected PR #67 source snapshot `52e4be4e637787c58417b50179d264fa81850d7c` against the Owner-approved design in Issue #78. The review found partial authentication/tenant controls, API/RLS permission inconsistencies, an inactive-business read boundary difference, address/country provenance gaps, and no policy-catalog or tenant residency/cross-border enforcement in the inspected sources. Migration 049 remains a provenance gap; no replayable SQL was found. It does not claim runtime verification, legal compliance or certification.

The review was initially published on draft PR #83 from branch `codex/c1-security-architecture-review` at commit `62ee0ad5619d4b58391358b53cfae2ac833bcfd3`; a follow-on conflict-resolution commit synchronizes the branch with PR #67 head `aec5c209fe03091b261f68dc08dc7518753b07cc` while preserving that refreshed baseline. Static citations and `git diff --check` were validated; application tests/migrations were not applicable. GitHub reports backend/database checks passed and the inherited frontend check failed; the dependency cause is tracked separately and no audit was bypassed. Codex 6 exact-head documentation/security-design review remains required for the updated PR head. No implementation, policy change, migration, database/hosted access, or live business-data access occurred.

## Current Codex 7 planning handover — 18 November 2026

**Task:** `C7-BOARD-RECON-18NOV` / `SEC-DESIGN-01`; existing claim recorded on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Worktree branch: `codex/marketnexa-development-planning-20261117`. Claimed base: `27722c74e47a075f054ed1b5ce0749cee9d09d66`; the previous board refresh was published on PR #67 at `52e4be4e637787c58417b50179d264fa81850d7c`. This follow-up reconciles C5 PR #48, C3 PR #81, the PR #55 scoped PASS, C1's source-map PR #82 and its new SEC-ARCH-01 claim; the resulting publication head is recorded on Issue #34 and PR #67.

This documentation-only follow-up records C5's PR #48 collision correction at `74b700e4c85a8c8af62a94840cab957dfdb1f528` pending exact-head C6 retest, preserves the blocked #48 → #59 → #72 dependency, and records C3-PIPE-01 as development-complete awaiting QA on PR #81 `a17cb4c`. PR #55 has a C6 scoped PASS at `13b3b4a`; its PASS does not extend to parent PR #51, which remains pending. C1's read-only source map is published at PR #82 `59aaa3d4` awaiting exact-head review. C1 completed the separate SEC-ARCH-01 assessment in PR #83; exact-head C6 documentation/security-design review is pending. The shared frontend audit remains a separate C1/C6 blocker. The existing [security/privacy assessment](docs/MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md) remains design-only and marks no system-wide control verified; no legal/compliance claim is made.

Current blockers: C5's #48 correction awaits Codex 6 retest; after it passes, C5 resumes the existing #59 task and then #72 remains blocked until both stack gates pass. C3's PR #81 waits for C6 QA. Codex 1 owns the shared frontend dependency-audit coordination (no safe compatible package-only fix was established at reviewed refs); the exact PR #67 head at `52e4be4` has successful backend/database checks and frontend failures at `npm audit --audit-level=high` on push and pull_request. Codex 6 retains independent security review. C1's PR #82 source map and PR #83 security-design review both await exact-head C6 review; C3's separate read-only operations assessment remains distinct. C2's Services runtime remains unauthorized pending C6/C1 gates; C5's read-only boundary review on PR #49 found no blocker. No further Ready, unclaimed C7 task remains after this resync; SEC-DESIGN-02 awaits C1/C3 reports and SEC-APPROVAL-01 is proposed pending review/legal gates.

**Validation:** documentation consistency/reference review and `git diff --check`; no application tests were applicable or run. Exact-head Codex 6 review is requested for the resulting PR #67 update. The PR remains draft; no merge, deployment, hosted access, runtime work, risk acceptance or business-policy change is authorized.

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
| #43 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | C2-MASTER-03 accessibility implementation; exact-head QA pending and requested in PR. 6/6 CI, backend 41, 8 focused frontend tests, lint/build with 9 existing unrelated warnings. |
| #47 | `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e` | C2-MASTER-04 search debounce, based on PR #43 exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; exact-head QA pending and requested in PR. 6/6 CI, backend 41, 10 focused frontend tests, lint/build with 9 existing unrelated warnings. |
| #44 | Current head `0c2974867b63f3a25cbf520744e4632213e94d87`; initial scoped PASS was at `026256d56c2853140839eac7cbe5353376b8ec68` | C3-SUPPORT-02 initial PASS had one Low; Codex 3 published a correction covering per-content empty-state gating. Exact-head Codex 6 retest pending. Correction evidence: backend/security 53, PGlite 9, browser 3 (complete rerun passed after one transient timeout), build/lint pass, 6/6 CI. |
| #35 | Last verified pre-refresh head `9e4d674b2a77c3a54f3acd75924b4a3a6cc02e94`; this docs-only publication creates a new head, recorded on Issue #34. | QA-07 PASS remains scoped to `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; Codex 6 exact-head applicability review is requested for the resulting PR head. Draft/unmerged; no integration or hosted acceptance. |
| #37 | `59a279c9dd78df5648d1caec2ff98132e83621c0` (no newer head supplied) | QA-05 scoped PASS for Support CI correction; the Owner confirms its separate Low metadata finding is independently closed. |
| #38 | `9af44240f5363214e6b500c80258bedb58d8b23b` | Stacked C1/C2 review; QA-06 blocked pending responsible-owner/Codex 6 review and approved shared contracts. PR #40 publishes the migration source separately but does not establish #38 integration. |
| #39 | f4f9e78337343c4b6839e35a039a34835512cdd9 | QA-09 scoped PASS; Owner approval at comment #6940803040; two non-blocking Low documentation findings remain with PR owner. CDR-20261117-001 remains Awaiting Owner. |
| #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | QA-08 scoped PASS for migration source review and synthetic replay through 048; source package only, migration 049 excluded; real PostgreSQL concurrency and combined integration remain outstanding. |
| #48 | `74b700e4c85a8c8af62a94840cab957dfdb1f528` | C5's sequence/ID collision correction is published with a regression; developer reports Opening Stock 16/16, barcode 7/7, build/lint and diff-check pass. Exact-head C6 retest requested/pending. Synthetic local draft/review scope only; no stock posting, valuation, accounting or integration authority. |
| #81 | `a17cb4cbbc7602b25d000befe0fa5e1d43440956` | C3-PIPE-01 Support browser-suite reliability correction, based on #44 correction head `0c29748`; development complete awaiting exact-head C6 retest. Database/backend CI pass; frontend fails only at shared `npm audit --audit-level=high`. |
| #49 | `98366e7cf480aef1c90de3dd22484f07e1611747` | C2 Services proposal v0.3 addresses the previous Low finding. C5's read-only Inventory boundary review found no blocker; C6 exact-head retest and C1/shared-contract gates remain pending. No runtime/API/schema implementation. |
| #51 | `e28dd626aaf4e7581d8242998d68a90f95c48ecf` | Customer/Supplier directory accessibility changes; six checks pass. No independent exact-head QA disposition is recorded. |
| #55 | `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` | **Codex 6 scoped PASS** for trimmed/nonblank Customer/Supplier name validation, invalid-field feedback/focus and error clearing. Independent evidence: 17 frontend tests, 26 backend tests, build, lint and 6/6 CI. This does not pass parent #51 or establish hosted authorization/RLS. |
| #57 | `a7503c96cb768771b8a198f04c0c930e3da216d3` | C4's stale-price correction is published; exact-head C6 retest remains pending. Keep separate from the subsequent #70 preview. |
| #59 | `37e1bd825baf2c6f6bf8d8405eb1d48293546f44` | **Corrections Required — Low:** sequence collision, persisted reviewed draft can reload with incomplete counts, and Staff helper/UI review mismatch. Earlier nested tenant-data and responsive-overflow findings are corrected; this same task remains blocked until #48's `74b700e` head passes C6. |
| #76 | `710e6982164e7304dcbb34ec6c07a6faba65269f` | C2 synthetic date-fixture correction; local demo reports 7/7. Exact-head C6 QA and inherited frontend audit gate remain pending. |
| #82 | `59aaa3d4ac41e3c3cfb8dc37b5f73b65f1d774f9` | C1-PIPE-01 read-only source compatibility map; exact-head C6 documentation QA requested. Migration 049 is excluded; QA-06 combined integration remains blocked. |

QA-01/02, QA-03, QA-04, QA-05, QA-07, QA-08, QA-09 and QA-10 are scoped passes only. QA-07 PASS now includes exact PR #35 head a86542d; a new exact-head review is needed after this documentation publication. The earlier PR #33 High/Medium findings remain resolved for QA-01/02 scope; C2-MASTER-02 is complete at PR #42. The Owner reports QA-05's separate Low metadata finding independently closed. PR #44's scoped PASS at 026256d included one Low; Codex 3 published correction 0c29748 and Codex 6 retest is pending. QA-09's two Low findings remain as previously recorded. QA-06 remains Blocked. No full integration, hosted acceptance or production readiness is claimed.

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
4. **Codex 3:** QA-05's PR #37 CI correction remains a scoped PASS and its separate Low metadata finding is independently closed per Owner update (no newer PR #37 SHA supplied). PR #44 / C3-SUPPORT-02 passed at `026256d` with one Low. Codex 3 published correction `0c29748`; Codex 6 exact-head retest is pending.
5. **Codex 4/5:** Use reviewed published baselines; keep checkout/stock-posting and Inventory implementation within their separate authorisation gates and shared contract dependencies.
6. **QA status:** QA-01/02/03/04/05/08/09/10 and QA-07 have scoped passes at their documented exact heads. QA-07 is PASS at PR #35 `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`; this new documentation update requires an exact-head applicability review. PR #43 and PR #47 each request independent Codex 6 review at their exact heads. QA-06 remains blocked on compatible combined source, real PostgreSQL concurrency, contract-owner review and Codex 6 review. PR #39 has Owner approval at f4f9e with two non-blocking documentation findings. CDR-20261117-001 remains Awaiting Owner.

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

Canonical physical inventory UUIDs, product aliases and explicit base units are usable identity prerequisites. No dedicated Opening Stock route/RPC was found; stock, movements, stocktakes and general adjustments do not establish an approved initial-balance workflow. C5-INV-01 remains read-only readiness review. Separately, C5-INV-02 is Owner-authorised only for the synthetic local draft/validation/review UI and tests at PR #48 exact head `548fe8a1677c5e5ef4f36f638c9baa2295f06327`. This does not authorize posting, valuation, accounting, hosted data, shared integration, merging or deployment.

### C2 Services and Issue #34

No canonical `business_services` table or service-specific API was found in the reviewed migration/backend source. Codex 2 owns the versioned proposal; C1, C4 and C5 review tenant/security/audit, POS and consumable boundaries on Issue #34 before schema/API implementation. Shared contracts still requiring coordination include location-aware inventory posting, UOM/conversions, service consumable usage, POS tender/payment/reversal, and operational-to-accounting events. Existing approved policies are unchanged; unresolved tax, valuation and accounting decisions remain open.

### Work performed and validation boundary

C1 recorded its source/contract task claim on Issue #34 and updated the Task Board, coordination guide, acceptance register and this handover in the PR #35 documentation branch. Source inspection was read-only. No application code, database migrations, tests, services or other worktrees were changed. No test suite was run because this update changes coordination documentation only; document validation and exact publication SHA are reported in the current Owner handover.

### Current Codex 2 task claims discovered on Issue #34

Issue #34 records C2-MASTER-03 accessibility dialogs at PR #43 exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; its exact-head Codex 6 QA request remains pending. C2-MASTER-04 has since been published as PR #47 exact head `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`, based on PR #43 `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; it adds a 250 ms directory-search debounce and requests exact-head Codex 6 QA. Both PRs remain draft and unaccepted. C2 can next submit a versioned canonical Services schema/API proposal on Issue #34 for C1/C4/C5 review; proposal/review only, with implementation waiting for contract approval.


## Latest coordination snapshot — 17 November 2026

Owner update incorporated without altering prior QA history:

- **PR #35 / QA-07:** Codex 6 PASS confirmed for exact head `a86542d0adf1cb24d8dc07eff66af7f73c3fc236`. The earlier Medium finding and correction history remain recorded. This new documentation refresh changes the PR head, so request a new exact-head review; do not extend the a86542d PASS to the new SHA.
- **C2-MASTER-03 / PR #43:** exact head `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; QA pending and requested in PR.
- **C2-MASTER-04 / PR #47:** exact head `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`, based on #43; development complete and QA pending with exact-head review requested in PR.
- **C3-SUPPORT-01 / PR #37 QA-05:** scoped CI correction PASS remains. Owner confirms the separate Low metadata finding is independently closed. No newer PR #37 head was supplied, so the closure is recorded without inventing a SHA.
- **C3-SUPPORT-02 / PR #44:** scoped PASS at `026256d56c2853140839eac7cbe5353376b8ec68` included one Low for article/announcement empty messages during loading/failure. Codex 3 published the correction at `0c2974867b63f3a25cbf520744e4632213e94d87`, with a synthetic regression and passing local checks; Codex 6 exact-head retest is pending.

These are scoped dispositions only. They do not establish full integration, hosted acceptance or production readiness. QA-06 remains blocked pending compatible combined source and real PostgreSQL concurrency evidence. Codex 6 retains independent QA ownership.


## Development Planner handoff — 18 November 2026

This update refreshes the forward pipeline in draft PR #67. The task board separates Ready, Blocked and Proposed work, carries two or three candidates per applicable workstream, groups new scope into five Owner-review packets, and names the technical gates that must clear first. Codex 1 remains responsible for integration and shared contracts; Codex 6 remains the sole independent QA owner. No feature scope or business policy was approved by this planning update.

### Exact-head QA refresh

- **PR #55:** Codex 6 scoped PASS at `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` for Customer/Supplier trimmed nonblank validation and accessibility only. This does not pass parent #51 or hosted authorization/isolation.
- **PR #49:** C2 v0.3 at `98366e7cf480aef1c90de3dd22484f07e1611747` addresses the earlier Low proposal finding. C5's read-only Inventory-boundary review found no blocker; C6 exact-head retest and C1/shared-contract approval remain pending. No runtime/API/schema implementation is authorized.
- **PR #57:** C4 published stale-price correction at `a7503c96cb768771b8a198f04c0c930e3da216d3`; exact-head C6 retest remains pending. The prior finding applies to `e7c5971` and is not silently treated as passed.
- **PR #48:** C5 published the sequence/ID collision correction at `74b700e4c85a8c8af62a94840cab957dfdb1f528`; exact-head C6 retest remains pending. The earlier selected-tenant and related persisted-state corrections are in its prior `b0e2d0e` source; do not infer a PASS for the new head.
- **PR #59:** Current exact head `37e1bd825baf2c6f6bf8d8405eb1d48293546f44` remains **Corrections Required — Low** for the sequence collision, reviewed draft with incomplete counts, and Staff helper/UI review mismatch. The earlier nested tenant/item/location validation and responsive-overflow findings were verified corrected. Resume this same C5 task only after C6 passes #48 at `74b700e`, then reconcile/rebase #59 on its current #48 base before correcting the three findings. #72 remains behind both QA gates.
- **PR #66:** Codex 6 scoped PASS at `3a0da9a76ce009f6e70329636943766db81f0f22` for a synthetic UI tenant-switch regression only; not server-side or hosted isolation.
- **PR #51, #64 and #65:** independent exact-head QA remains pending; #65 follows #64. PR #55 is a scoped PASS for its own separate validation/accessibility delta. PR #82 (`59aaa3d4`) is C1's published read-only source map awaiting exact-head documentation QA; C1 has separately claimed SEC-ARCH-01 on Issue #78.

### Pipeline and owner review

Ready work is limited to authorized corrections, exact-head QA, and contract/source review already within the roadmap. Blocked tasks name the specific PR or dependency; Proposed items are held for grouped Owner decisions. C1-PIPE-01 is published on PR #82 awaiting QA, while C1 has claimed SEC-ARCH-01; C3's #81 correction and C5's #48 correction are published awaiting QA. PR #55 is a scoped PASS and PR #51 remains pending. The Task Board records the candidate sequence for Codex 1–6 and grouped OA-01 through OA-05 packets covering export/restore and data portability, commerce/tender/refund scope, stock/production effects, Founding Partner/hosted Support authorization, and future security/privacy and jurisdiction-aware onboarding implementation. These are requests for future Owner decisions, not grants of scope.

The current shared decision request remains CDR-20261117-001, Awaiting Owner, for emergency offline extension caps. Existing approved policies are not reopened, and implementation gaps are not recast as Owner questions. The documented emergency-extension policy is distinct from implementation blockers. The Phase 0 audit path named in AGENTS.md was absent from both this checkout and the PR #39 library source branch; available Phase 0 final approval/Milestone 1 handover and approved Master Requirements/Milestone 2 amendment were used. No visual specification was invented.

This is a documentation-only update. No application code, migrations, tests, CI, other worktrees, business data or production systems were changed. No test suite was run. Git whitespace validation and exact publication evidence are reported with the PR #67 update. PR #67 remains a draft; no merge or deployment is requested.

## C1 security verification checkpoint — 18 November 2026

**Scope:** Check the existing PR #82/#83 exact-head requests and record only the remaining verification evidence. The worktree was clean at entry on `codex/c1-security-architecture-review`; current HEAD and PR #83 are `6ae1f8ee541109d5ad4aba55d36ed0ac4d826951`. Remote refs confirm PR #82 at `587e5b4c6cdb6c5e5adc0fe794e3609a302919af`, PR #83 at the current HEAD, and PR #67 at `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`. PR #82 already has an exact-head Codex 6 request (comment #6972294378); PR #83's existing request is for exact-head security-design review. At the latest review observed for this task, neither had a newer formal Codex 6 verdict. Preserve prior QA history and do not treat CI as independent QA.

**Synthetic evidence already completed; not repeated:**

- `tests/database`: `node temporary-access.test.mjs` — **183 assertions passed**, PGlite 0.5.15, synthetic in-memory database, migration replay through 032.
- Repository root: `py -3.14 -m pytest -q tests/test_temporary_access.py tests/test_security.py` — **99 passed**.
- A synthetic PGlite RLS probe confirmed an active membership on an inactive business can still read that business row, its own active membership row and its own permission row (one row each). On an active synthetic tenant, an active temporary-view grant allows the authenticated SQL/RLS view predicate to return true.
- A FastAPI synthetic probe with `temporary_access_enabled=False` returned **403** for business settings before calling the settings API or reading temporary-access grants. This reproduces the API-versus-direct-RLS enforcement difference; it is a FastAPI stub plus PGlite evidence, not a real PostgREST/Supabase Auth test.
- No migration source defines `temporary_access_enabled`. The application flag is local API configuration; it cannot by itself gate direct PostgREST/RLS access.

The two findings remain confirmed technical blockers, not new business-policy questions. The inactive-business visibility correction requires a reviewed forward-only RLS policy change. The temporary-access feature-flag gap requires an approved database-enforceable shared contract so API and RLS fail closed consistently. Neither is changed here: no migrations, enforcement contract, source code or permissions were modified. No hosted Supabase/PostgREST or real PostgreSQL concurrency claim is made.

**Task Board check:** The latest remote PR #67 head is `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`; the checkout's board copy predates that publication. The published board marks SEC-ARCH-01 development-complete awaiting C6 QA at PR #83 `3c5c9643a6be95c36a8579c613cb6b6d736dd6c8` and C1-PIPE-01 awaiting C6 QA at PR #82 `59aaa3d4ac41e3c3cfb8dc37b5f73b65f1d774f9`. Both rows are stale against the verified current heads: #83 `6ae1f8ee541109d5ad4aba55d36ed0ac4d826951` and #82 `587e5b4c6cdb6c5e5adc0fe794e3609a302919af`. The exact-head requests are already published on #83 (comment #6972166867) and #82 (comment #6972294378); neither PR had a formal C6 review recorded when checked. No new C1 Ready task is available: #82/#83 await C6, QA-06 is blocked on compatible source/contracts and real PostgreSQL concurrency, and enforcement remediation is gated on approved migration/enforcement-contract scope. Issue #34 already records the synthetic findings and these dependencies, so no duplicate comment was posted. No task was claimed or board branch edited. No commits, pushes, merges or deployments occurred.

## Owner-authorized security correction handover — 18 November 2026

The Owner authorized bounded local implementation of the two confirmed findings from Issue #34 comment #6980222367, within Codex 6 checkpoint #6979942595: inactive-business metadata visibility and the API/database temporary-access feature-flag mismatch.

A synthetic implementation candidate was prepared separately on local branch `codex/c1-security-feature-gates`, based on PR #40 head `ba978b8486d4979a4a5e5c064649b9a7fd150f75`. It contains a forward-only migration, FastAPI use of the database-owned default-off flag, RLS corrections for inactive tenants and disabled temporary access, and regression tests. The separate worktree is still dirty and unpublished. **None of its code, migration, or synthetic probes are included in this documentation-only PR #83 update.** Preserve that worktree; do not stage or publish its code as part of this handover.

Recorded local synthetic validation for that isolated candidate: the focused PGlite script reported 211 assertions passed; the complete database suite passed across 21 scripts; `py -3.14 -m pytest -q` reported 298 passed; and the focused temporary-access suite reported 62 passed. These results are not independent Codex 6 QA, real PostgreSQL concurrency evidence, or hosted Supabase Auth/PostgREST acceptance. Migration 049 still has no verified replayable source; the candidate replays known migrations 001–048 plus its new forward migration only. No live or hosted database, business data, or Google Sheet was accessed, and no feature was enabled.

This PR #83 handover update records status only. It does not claim that the implementation is published, integrated, accepted, or ready for activation. Next publication action for the implementation owner is to review and publish its isolated change set as a separate draft PR, then request Codex 6 exact-head security/regression QA. Keep the feature disabled and all existing merge, hosted, and production gates in force.
