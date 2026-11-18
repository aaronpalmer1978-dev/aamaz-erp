# MarketNexa Published Source Compatibility Map

**Task:** C1-PIPE-01 — exact source compatibility map
**Verified:** 18 November 2026 (Australia/Perth)
**Scope:** Read-only review of published source. This is not integration, merge, migration application, hosted acceptance or production approval.

## Executive result

The published graph has three separate layers:

1. PR #32 publishes corrected migration 037 for shared physical inventory identity.
2. PR #40 is stacked on #32 and adds migrations 033–036 and 038–048. Its QA-08 package replays the ordered 001–048 chain in synthetic, sequential PGlite.
3. PR #33 is an independent master-data branch from the 19c8c3f application baseline. PR #38 combines #32 and #33, but does **not** contain PR #40's migration overlay.

Thus PR #38 is not yet the combined application-plus-001–048 source required for QA-06. The only published path overlap between the #38 application delta and #40 migration-package delta is tests/database/package.json. A combined version must preserve both test lists. Issue #34 separately records unpublished C1 TPL/identifier/variant overlap in backend/products.py and frontend/src/components/ProductCatalog.tsx; it was not inspected or edited here.

Migration 049 is excluded because no replayable 049 SQL was found in the inspected published source tree. No source or migration file was changed by this task.

## Exact source graph and status

| Record | Exact head | Source relationship | Scope and current independent status |
|---|---|---|---|
| Baseline | 19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b | Existing market-event-pos baseline | Published source through migrations 001–032 |
| PR #32 | d63fff023518d22fc915bd96974d6c54f7ae76e8 | Based on baseline | Migration 037 physical identity; QA-03 PASS scoped to corrected populated-history migration, 34 focused PGlite assertions |
| PR #33 | fee5811446b4d89b4b1a8b205eb02c10399d0233 | Based on baseline | Master-data pagination and UI/API; QA-01/02 PASS for declared 001–032 base |
| PR #38 | 9af44240f5363214e6b500c80258bedb58d8b23b | Merge parents are PR #32 d63fff0 and PR #33 fee5811 | Combined #32+#33 application/test source; QA-06 BLOCKED, does not contain #40 overlay |
| PR #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | Based on PR #32 | Adds migrations 033–036 and 038–048, inheriting corrected 037 unchanged; QA-08 PASS for synthetic sequential PGlite replay through 048 |
| PR #67 | 207d8a2a017ee002211303fb8ea6703f1f8211a8 | Latest planning draft head | Latest Task Board and AGENTS.md read; C7 owns the active board reconciliation |

Links: [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32), [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33), [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38), [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40), [PR #67](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34).

The earlier QA-03 failure on pre-correction migration 037 remains in PR #32 history. The PASS applies only to corrected head d63fff0. It does not replace QA-06.

### Dependency graph

- 19c8c3f → PR #32 d63fff0.
- 19c8c3f → PR #33 fee5811.
- PR #32 + PR #33 → PR #38 9af4424.
- PR #32 → PR #40 ba978b8.
- PR #40 is not an ancestor or overlay of PR #38.

Git ancestry is not migration order. PR #40 adds earlier-numbered migrations after its Git base already contains 037. Replay the migrations by ordered filename, not commit arrival order. QA-08 recorded the ordered PGlite replay through 048.

## Ordered replayable migration manifest

The PR #40 source tree contains 44 migration files, listed in execution order. The filenames are reproduced exactly.

001 — 202611060001_initial_foundation.sql (baseline)
002 — 202611060002_business_configuration.sql (baseline)
003 — 202611060003_users_permissions.sql (baseline)
004 — 202611060004_access_management_rpc.sql (baseline)
005 — 202611060005_invitation_acceptance.sql (baseline)
010 — 202611060010_user_profiles.sql (baseline)
011 — 202611060011_temporary_access.sql (baseline)
012 — 202611060012_product_master.sql (baseline)
013 — 202611060013_supplier_directory.sql (baseline)
014 — 202611060014_customer_directory.sql (baseline)
015 — 202611060015_inventory_control.sql (baseline)
016 — 202611060016_sales_order_stock_lifecycle.sql (baseline)
017 — 202611060017_stocktake_review_posting.sql (baseline)
018 — 202611070018_product_recipe_catalog.sql (baseline)
019 — 202611070019_accounting_draft_journals.sql (baseline)
020 — 202611070020_supplier_product_catalog.sql (baseline)
021 — 202611070021_effective_dated_business_rates.sql (baseline)
022 — 202611070022_production_plan_drafts.sql (baseline)
023 — 202611070023_procurement_plan_drafts.sql (baseline)
024 — 202611070024_product_base_units.sql (baseline)
025 — 202611070025_stock_unit_enforcement.sql (baseline)
026 — 202611070026_stock_tracking_barcode_scope.sql (baseline)
027 — 202611070027_additive_purchasing_permissions.sql (baseline)
028 — 202611070028_purchasing_receive_permission.sql (baseline)
029 — 202611080029_product_price_versions.sql (baseline)
030 — 202611090030_market_event_stock_workflow.sql (baseline)
031 — 202611090031_market_closeout_reconciliation.sql (baseline)
032 — 202611090032_product_templates.sql (baseline)
033 — 202611090033_product_template_sku_promotion.sql (PR #40)
034 — 202611090034_tenant_identifier_engine.sql (PR #40)
035 — 202611090035_product_variants.sql (PR #40)
036 — 202611090036_tax_registration_monitor.sql (PR #40)
037 — 202611090037_shared_physical_inventory_identity.sql (PR #32; inherited unchanged by #40)
038 — 202611100038_stock_locations_and_transfers.sql (PR #40)
039 — 202611100039_location_aware_stock_reservations.sql (PR #40)
040 — 202611100040_stocktake_creation_serialization.sql (PR #40)
041 — 202611100041_variant_inventory_tracking.sql (PR #40)
042 — 202611100042_stocktake_templates_and_workflow.sql (PR #40)
043 — 202611100043_stocktake_workflow_rpcs.sql (PR #40)
044 — 202611160044_stocktake_stale_review_return.sql (PR #40)
045 — 202611160045_tracking_mode_conversion.sql (PR #40)
046 — 202611160046_posted_stocktake_corrections.sql (PR #40)
047 — 202611160047_stocktake_post_idempotency_serialization.sql (PR #40)
048 — 202611160048_stocktake_correction_lock_order.sql (PR #40)

No 202611160049_*.sql file is present in PR #40. Prior source/history review did not find replayable migration 049 SQL. A historical local application record is not a reproducible migration source; do not reconstruct or include 049.

## Changed paths and compatibility

### PR #32 and PR #33

The two branch deltas from common base 19c8c3f both change backend/products.py and tests/database/package.json. PR #38 is the published merge resolution of those overlaps. The standalone #33 projection remains compatible with its base through 032 and does not assume inventory_item_id exists. In #38, the product projection includes inventory_item_id supplied by #32's migration 037. Preserve both supported shapes.

### PR #38 and PR #40

The #32→#38 and #32→#40 changed-path intersection is tests/database/package.json. PR #38's test command includes master-data-pagination.test.mjs and physical-inventory-identity.test.mjs. PR #40's suite runs 21 scripts through migration 048 and includes physical identity, but not master-data-pagination. The combined package must union the script lists and retain the #40 test updates; replacing either file wholesale drops coverage.

Issue #34 records that unpublished C1 TPL/identifier/variant work also touches backend/products.py and frontend/src/components/ProductCatalog.tsx. This separate worktree was left untouched and its contents are not inferred in this map.

## Evidence and limits

| Source | Verified evidence | Limit |
|---|---|---|
| PR #32 / QA-03 | Exact d63fff0; 34 focused PGlite assertions for populated-history migration, rollback, preservation and trigger restoration | Not the full chain, real PostgreSQL concurrency or hosted Auth/PostgREST |
| PR #33 / QA-01/02 | Exact fee5811; declared-base pagination and product projection checks; API/UI tests | Not combined #40 schema, browser viewport or hosted acceptance |
| PR #40 / QA-08 | Exact ba978b8; 706 assertions across 21 scripts; ordered 44-file chain through 048 | Sequential PGlite, not multi-session PostgreSQL; not #38 application integration |
| PR #38 / QA-06 | Exact 9af4424 includes #32+#33 merge; GitHub checks pass | QA-06 is blocked; no #40 overlay, connected full-chain API tests or real-PG concurrency |

## Recommended integration sequence (not executed)

1. Keep PRs #32, #33, #38 and #40 draft/unmerged and preserve exact reviewed commits.
2. Create a separate reviewable combined-source candidate that explicitly includes #32's corrected 037, #40's 033–036/038–048, and compatible #33/#38 application changes.
3. Replay the ordered 001–048 manifest above against a fresh disposable local PostgreSQL database with synthetic legacy movement history; do not use marketnexa_stage2_test or shared/hosted services.
4. Merge the database test script lists while retaining #40's modified tests. Separately reconcile the recorded unpublished C1 TPL/variant paths without overwriting that worktree.
5. Run real multi-session PostgreSQL concurrency and connected FastAPI/schema/permission tests against the exact combined source.
6. Obtain C1/C2/C4/C5 interface review and Codex 6 independent QA on the exact combined SHA. Keep QA-06 blocked until its existing gates are satisfied.

## Current boundary

QA-06 remains BLOCKED at PR #38 head 9af4424. QA-08 remains PASS, scoped to PR #40 migration source replay. Combined 001–048 application integration, real PostgreSQL concurrency, connected Auth/PostgREST tests, contract-owner review and exact-head Codex 6 QA remain outstanding. All four PRs remain drafts. No migrations were applied; no hosted/production database, live Sheets or business data was accessed; no posting or deployment occurred. Approved policies were not reopened.
