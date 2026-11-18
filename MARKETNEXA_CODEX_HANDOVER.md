# MarketNexa Codex Handover

**Updated:** 18 November 2026 (Codex 7 planning and security-source resync)
**Purpose:** Single shareable handover for the six-workstream coordination and current source-integration assignment.

## Current Codex 7 planning handover — 18 November 2026

**Task:** `C7-BOARD-RECON-18NOV` / `SEC-DESIGN-01`; existing claim recorded on [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34). Worktree branch: `codex/marketnexa-development-planning-20261117`. Claimed base: `27722c74e47a075f054ed1b5ce0749cee9d09d66`; the previous board refresh was published on PR #67 at `aec5c209fe03091b261f68dc08dc7518753b07cc`. This follow-up reconciles C1's completed SEC-ARCH-01 report at PR #83, the latest linked QA and check states, and resulting tenant-isolation blockers; the resulting publication head is recorded on Issue #34 and PR #67.

This documentation-only follow-up records C5's PR #48 collision correction at `74b700e4c85a8c8af62a94840cab957dfdb1f528` pending exact-head C6 retest, preserves the blocked #48 → #59 → #72 dependency, and records C3-PIPE-01 as development-complete awaiting QA on PR #81 `a17cb4c`. PR #55 has a C6 scoped PASS at `13b3b4a`; its PASS does not extend to parent PR #51, which remains pending. C1's read-only source map remains published at PR #82 `59aaa3d4` awaiting exact-head review and C1 branch sync. C1 has completed SEC-ARCH-01 in PR #83 at `3c5c9643a6be95c36a8579c613cb6b6d736dd6c8`, synced to the `aec5c20` planning baseline; the prior PR branch conflict is resolved, and exact-head C6 review is pending. Its static report identifies inactive-business RLS metadata exposure and inconsistent API versus direct PostgREST module-permission behavior. These are technical security blockers: C1 owns remediation, C6 independently verifies, and dependent tenant/permission work must wait. They do not create a new Owner policy question or runtime/legal approval. The shared frontend audit remains a separate C1/C6 blocker. The existing [security/privacy assessment](docs/MARKETNEXA_SECURITY_PRIVACY_ASSESSMENT.md) remains design-only and marks no system-wide control verified; no legal/compliance claim is made.

Current blockers: C5's #48 correction awaits Codex 6 retest; after it passes, C5 resumes the existing #59 task and then #72 remains blocked until both stack gates pass. C6's latest #59 retest retains three Low corrections for C5 and separately reproduces PLA/backdated synthetic-rate fixture failures on the older #48 base; those fixture failures are C2's already-published #76 correction, still awaiting C6, not duplicate C5 work. C3's PR #81 waits for C6 QA. Codex 1 owns the shared frontend dependency-audit coordination (no safe compatible package-only fix was established at reviewed refs). At the last completed PR #67 head `48b77bcf5f7e3f81c7557686f5a488abe36b4c9f`, both push and pull_request runs passed database/backend and failed frontend at `npm audit --audit-level=high`; PR #83 head `3c5c964` has the same inherited audit failure alongside passing database/backend. C1's PR #83 static RLS/API permission findings remain a technical tenant-isolation blocker pending C1 remediation and C6 independent verification; they are not an Owner decision. C1's PR #82 source map also awaits exact-head review and branch sync to the latest #67 head. C3's separate read-only operations assessment remains outstanding. C2's Services runtime remains unauthorized pending C6/C1 gates; C5's read-only boundary review on PR #49 found no blocker. No further Ready, unclaimed C7 task remains after this resync; SEC-DESIGN-02 awaits C3's report and C6's PR #83 review; SEC-APPROVAL-01 is proposed pending the design and jurisdiction-specific professional gates.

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
| #83 | `3c5c9643a6be95c36a8579c613cb6b6d736dd6c8` | C1 SEC-ARCH-01 static architecture-gap report, synced to PR #67 head `aec5c209fe03091b261f68dc08dc7518753b07cc`; exact-head C6 documentation/security review pending. The prior branch conflict is resolved. Push and pull_request database/backend checks pass; frontend fails at the inherited audit gate. Identified API/RLS tenant and module-permission mismatches remain technical blockers; no runtime or legal conclusion. |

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
- **PR #59:** Current exact head `37e1bd825baf2c6f6bf8d8405eb1d48293546f44` remains **Corrections Required — Low** for the sequence collision, reviewed draft with incomplete counts, and Staff helper/UI review mismatch. The earlier nested tenant/item/location validation and responsive-overflow findings were verified corrected. C6 also reproduced PLA/backdated synthetic-rate fixture failures on the older exact #48 base; C2's separate correction is already published at #76 `710e698` awaiting C6, not a new C5 task. Resume this same C5 task only after C6 passes #48 at `74b700e`, then reconcile/rebase #59 on its current #48 base before correcting the three findings. #72 remains behind both QA gates.
- **PR #66:** Codex 6 scoped PASS at `3a0da9a76ce009f6e70329636943766db81f0f22` for a synthetic UI tenant-switch regression only; not server-side or hosted isolation.
- **PR #51, #64 and #65:** independent exact-head QA remains pending; #65 follows #64. PR #55 is a scoped PASS for its own separate validation/accessibility delta. PR #82 (`59aaa3d4`) is C1's published read-only source map awaiting exact-head documentation QA and branch sync. C1's SEC-ARCH-01 report is published at PR #83 head `3c5c964`; exact-head C6 review is pending. Its static RLS/API permission gaps are technical tenant-isolation blockers for dependent work; C1 owns correction, and C6 owns independent verification.

### Pipeline and owner review

Ready work is limited to authorized corrections, exact-head QA, and contract/source review already within the roadmap. Blocked tasks name the specific PR or dependency; Proposed items are held for grouped Owner decisions. C1-PIPE-01 is published on PR #82 awaiting QA and branch sync; C1 SEC-ARCH-01 is published at #83 and awaits C6 review. C3's #81 correction and C5's #48 correction are published awaiting QA. PR #55 is a scoped PASS and PR #51 remains pending. The Task Board records the candidate sequence for Codex 1–6 and grouped OA-01 through OA-05 packets covering export/restore and data portability, commerce/tender/refund scope, stock/production effects, Founding Partner/hosted Support authorization, and future security/privacy and jurisdiction-aware onboarding implementation. These are requests for future Owner decisions, not grants of scope. C7 has no further Ready, unclaimed task after this update; SEC-DESIGN-02 remains blocked on C3's operations report and C6's review of #83.

The current shared decision request remains CDR-20261117-001, Awaiting Owner, for emergency offline extension caps. Existing approved policies are not reopened, and implementation gaps are not recast as Owner questions. The documented emergency-extension policy is distinct from implementation blockers. The Phase 0 audit path named in AGENTS.md was absent from both this checkout and the PR #39 library source branch; available Phase 0 final approval/Milestone 1 handover and approved Master Requirements/Milestone 2 amendment were used. No visual specification was invented.

This is a documentation-only update. No application code, migrations, tests, CI, other worktrees, business data or production systems were changed. No test suite was run. Git whitespace validation and exact publication evidence are reported with the PR #67 update. PR #67 remains a draft; no merge or deployment is requested.

## C1-PIPE-01 source compatibility map — 18 November 2026

Completed the read-only source graph review at current linked heads: PR #32 d63fff023518d22fc915bd96974d6c54f7ae76e8 (QA-03 scoped PASS), PR #33 fee5811446b4d89b4b1a8b205eb02c10399d0233 (QA-01/02 scoped PASS), PR #38 9af44240f5363214e6b500c80258bedb58d8b23b (QA-06 BLOCKED), and PR #40 ba978b8486d4979a4a5e5c064649b9a7fd150f75 (QA-08 scoped PASS). PR #40 is stacked on #32 and supplies migrations 033–036 and 038–048; #32 supplies corrected 037. PR #38 merges #32 and #33, but does not include #40's migration overlay. The only published changed-path overlap between #38 and #40 is tests/database/package.json; the combined suite must retain both master-data pagination and migration regression scripts. The exact 44-file ordered manifest and source-path analysis are in [docs/MARKETNEXA_SOURCE_COMPATIBILITY_MAP.md](docs/MARKETNEXA_SOURCE_COMPATIBILITY_MAP.md).

Migration 049 remains excluded because no replayable SQL source was found. QA-06 stays blocked on compatible combined source through 048, real multi-session PostgreSQL concurrency, connected FastAPI/schema/permission tests, relevant C1/C2/C4/C5 review and Codex 6 exact-head QA. QA-03/08 PGlite results are scoped sequential evidence, not concurrency or hosted acceptance. No migrations or shared databases were changed; no live data/Sheets, other worktrees or posting paths were touched. The latest verified Task Board source for this branch sync is PR #67 at `f4bafa315a5aae16987dd633e6d48d6ffa2873f2`; C7 owns active board reconciliation and this task did not edit PR #67.
