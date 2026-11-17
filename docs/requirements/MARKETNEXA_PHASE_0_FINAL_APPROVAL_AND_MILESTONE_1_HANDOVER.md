# MarketNexa Phase 0 Final Approval & Milestone 1 Handover

**Prepared:** 9 November 2026 (Australia/Perth)

**Status:** Phase 0 approved; Milestone 1 authorized by the Owner on 9 November 2026. Milestone 1 local synthetic implementation is complete and regression-validated. This authorization did not permit live data changes, production/shared migrations, posting activation, deployment, merge or partner-data access.

> **Historical handover:** This report records the 9 November Phase 0/Milestone 1 baseline. Owner-approved requirements on 10 November supersede earlier open-policy wording on D-08, D-18, D-30, D-11 and GBM service/custody. The original Milestone 1 safety limits remain in force; the new [Milestone 2 amendment](MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) is documentation only and does not authorize implementation.

## 1. Completed and verified

- The read-only Phase 0 review covers the repository, migration chain, all three supplied Apps Script projects, workbook structure, the master handover, the complete MarketNexa requirements and the six development registers. The evidence, classification and source limits are in [the Phase 0 audit](../MARKETNEXA_PHASE_0_AUDIT.md), [the script audit](../ERP_SCRIPT_AUDIT.md), [workbook discovery](../ERP_WORKBOOK_DISCOVERY.md) and [the workbook structure audit](../ERP_WORKBOOK_STRUCTURE_AUDIT.md).
- The Apps Script archive has 92 files: 73 Master ERP, 16 Social Intelligence and 3 Maintenance files. It was inspected statically; no Apps Script function or trigger was run.
- Workbook evidence is structural and read-only. The retained Master snapshot has 126 sheets (118 visible, eight hidden), 124 list validations and 55 hidden filter-only defined names. Social has 26 visible sheets. Exported snapshots contain no formula elements; this does not rule out values written by Apps Script. No transaction rows or customer/financial data were copied into the repository. There is no connected Sheets session for a live refresh in this session.
- Phase 0 baseline: locally verified areas included tenant/access foundations, TPL save/promotion, the non-posting VAR catalog, selected pricing/cost estimation, product-keyed inventory/order foundations, market sale review and non-posting closeout, draft accounting and an advisory Australian GST monitor. Migration 037 now adds the shared physical inventory identity and item-keyed stock paths; these remain partial workflows, not a production-ready ERP.
- The pre-Milestone 1 Phase 0 baseline was 328 passing Python tests and 14 disposable database regression scripts through migration 036. The final Milestone 1 validation is recorded separately below and in the test register: 329 Python tests and 15 database scripts through migration 037, plus frontend build/lint/demo/barcode checks. Neither run proves hosted Supabase/PostgREST, independent PostgreSQL concurrency, live migration, equipment operation or a partner pilot. See [the test register](../TEST_AND_ACCEPTANCE_REGISTER.md).
- The six registers, decision register, backlog, migration plan, synthetic fixtures, Founding Partner plan and this handover are present in the repository. The migration plan now expressly assigns source data to the AAMAZ tenant only, separates market/vendor lifecycle from POS and GBM service/token records, and documents product identity, costing/equipment, Social and Maintenance migration boundaries.
- GitHub status previously verified: PR #1 is merged; PR #2 remains an open Draft. Local `HEAD` is `19c8c3f` on `codex/market-event-pos`; it contains both PR heads as ancestors.

## 2. Outstanding issues and defects

### Milestone 1 result and remaining acceptance limits

- **Milestone 1 local implementation is complete.** Forward migration 037, product-to-item linking, item-keyed stock balance and movement writers, API reads/link endpoint, Stock Control UI and synthetic tenant tests are present on `codex/market-event-pos`. Existing product/TPL/SKU/VAR identities and migrations 001–036 are preserved.
- **No unresolved business decision blocked this local milestone.** No valuation method, location policy, stocktake approval rule, tax, accounting or GBM policy was selected. Posting flags remain unchanged/default-off.
- **Remaining before hosted/production acceptance:** hosted Supabase/PostgREST authorization and migration execution; independent PostgreSQL concurrency; review of any legacy rows with missing/inconsistent stock units; approved source-data mapping. None was attempted in this local milestone.

### Blocks later acceptance or production use

- **Physical identity is implemented locally, but end-to-end hosted operation is unverified.** Retail-like aliases, customer-order, market and stocktake paths share one physical UUID balance in synthetic database tests. The generalized service/production/GBM workflows are still incomplete and must not be treated as operational.
- **Tax-monitor engineering defects:** a duplicate assessment POST can find the prior snapshot but return `snapshot_persisted: false`; API effective-date checks use tenant-local dates while SQL guards use session `CURRENT_DATE`. Fix and test both before claiming conclusive or live tax monitoring.
- **Identifier history gap:** tenant-specific sequences and aliases exist, but controlled identifier change/supersession and its audit workflow do not. Identifier edits remain disabled. SQL row locking exists, but independent concurrent-session allocation has not been tested.
- **Hosted security acceptance is incomplete.** Local tests cover selected tenant and permission paths, but authenticated browser → API → Supabase/PostgREST/RLS behavior has not been proven. Docker, Supabase CLI and `psql` were unavailable in the recorded environment.
- **Operational posting is incomplete or disabled.** There is no complete PO/receipt/AP workflow, production actual-consumption path or posted accounting ledger. Stocktake approval (D-18), location transfer policy (D-30), valuation (D-05), tax/BAS (D-06B), refund/payment settlement (D-07) and GBM financial treatment (D-11) remain gates for their respective actions.
- Existing migration files 033–037 and substantial application/test/docs work are uncommitted or untracked in the worktree. Preserve them exactly; do not reset, clean, overwrite or rewrite a migration.

## 3. Decisions and timing

| Decision / gate | Before Milestone 1? | Blocks |
| --- | --- | --- |
| Owner approval of Phase 0 and Milestone 1 | **Resolved — approved 9 Nov 2026** | Authorizes only local synthetic Milestone 1 development under this handover's restrictions. |
| D-32: map source identities to physical inventory | No | Any source-data trial/import. For Milestone 1, use synthetic explicit mappings only; never infer or auto-merge. |
| D-05: accounting basis and inventory valuation | No | Valued opening stock, COGS, landed-cost capitalization or live journals. Milestone 1 must not select a valuation method. |
| D-18: stocktake final approver and permission matrix | No | Enabling stocktake adjustments or staff access. Keep affected posting gates off. |
| D-30: location transfers/reservations and authority | No | Multi-location or event/machine transfer posting tests. Milestone 1 uses one tenant balance per physical item and no transfer. |
| D-06A / D-06B: AAMAZ legal facts, tax assessment completeness and registered-period accounting policy | No | Conclusive AAMAZ turnover status, tax invoices, BAS and live tax/accounting posts. |
| D-08: positive automatic shortage tolerance; D-11: GBM revenue/tax/liability treatment | No | Automatic shortage reconciliation and GBM stock/financial/tax posting. Zero-tolerance denial can be tested. |
| D-07: payment/refund/settlement policy | No | Live receipts, refunds, chargebacks, bank settlement and related accounting. |
| D-06, identifier alias-change/concurrency engineering | Not a business decision | Must be fixed/tested before accepting tax monitoring and broad concurrent identifier use respectively; neither changes Milestone 1's physical identity model. |
| D-10/D-31, D-23/D-26 and D-13/D-20 | No | Respectively normalized Social scoring/operational forecasts, optional variant dictionary/BOM overrides, and commercial launch/external connectors. |

Full questions, recommendations, alternatives and classifications remain in [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md). Do not reopen previously approved shared-inventory, TPL/SKU/VAR, role-default, GBM token/prize or no-automatic-machine-start requirements.

## 4. First build: shared physical inventory identity

Milestone 1 was authorized as a **Core/Mod 1, forward-only, synthetic-first schema and API milestone**. Implementation result:

1. **Implemented:** tenant-owned `business_inventory_items` uses immutable UUID, item class, explicit unit and audit timestamps. The UUID can anchor future physical valuation, but this milestone adds no stock valuation method, cost ledger or cost fields.
2. **Implemented:** `business_products.inventory_item_id` is same-tenant and composite-FK constrained. Explicit Owner/Admin link RPC may link multiple products to one item; historical products and identifiers remain unchanged.
3. **Implemented:** `business_stock_control` has one balance per `(business_id, inventory_item_id)`. Movements and relevant order, reservation, stocktake and market records snapshot the item UUID while retaining source product identity. The initial model remains single-location.
4. **Implemented:** adjustment, order reserve/fulfil/cancel, stocktake create/count/review/post and market reserve/sale review paths resolve the canonical item. Identical retries replay; changed payloads fail; negative adjustments fail; audit failure rolls back. Manual adjustment correction creates one linked compensating movement and cannot reverse twice.
5. **Implemented:** explicit product-to-item linking is audited and idempotent. No name/SKU auto-merge, bulk import or live mapping was added. Products with existing stock activity cannot be merged onto another item.
6. **Preserved (historical Milestone 1 scope):** existing product/TPL/SKU/VAR IDs and price snapshots. At that time VAR composition was scoped to future stocktake work. This parent-only stock interpretation was superseded by the Owner's 10 Nov 2026 MarketNexa Consolidated Architecture & Requirements Review: separately tracked physical variants now require their own canonical physical inventory UUID, with no duplicate parent/child units. See `docs/requirements/DECISIONS_REQUIRED.md` D-34. This later requirement does not retroactively change Milestone 1 implementation.
7. **Not part of M1:** selecting/centralizing actual inventory costs, inventory valuation, opening cost, COGS, journals, or enabling live production/GBM/market/stocktake posting. Existing estimates remain their current product/TPL snapshots; no new valuation or duplicated posting was created.

### Milestone 1 acceptance results

- **PASS:** two commercial products in synthetic AAMAZ share one item and one balance; order, market and stocktake movements affect it once.
- **PASS:** synthetic Smiddy's tenant can use the same visible SKU and receives a separate UUID/balance; cross-tenant mapping is rejected and RLS hides its item catalogue.
- **PASS:** PGlite tests cover exact replay, changed-payload rejection, identity constraints, direct-write denial, no-negative adjustment, audit rollback, linked one-time correction, order/market/stocktake paths and movement-ledger reconciliation.
- **NOT RUN:** independent concurrent PostgreSQL sessions. PGlite is a sequential PostgreSQL-WASM engine; SQL row locks and unique constraints are present but this does not prove runtime concurrency.
- **NOT RUN:** hosted Supabase/PostgREST or browser-to-database integration.
- **PASS:** all development uses synthetic records and disposable local database state. Legacy untracked balance test confirms quantity/history are retained and writes stay blocked until explicit stock classification.
- **LIMIT:** no actual inventory valuation/cost identity ledger exists, no VAR mix model is included, and no live source rows are mapped/backfilled.

## 5. Two-business acceptance using synthetic data

Create two test tenant archetypes labelled **AAMAZ Creations** and **Smiddy's 3d Prints** in the disposable test environment only. Use fake users, products, identifiers, costs, permissions and sales; do not use or request access to Smiddy's workbook or records.

- Give each tenant its own UUID, identifier configuration, item records, rates, permissions and audit stream. Configure AAMAZ with its approved AAZ/TPL/CMP/FIL seed formats. Give the synthetic second tenant an independent format; also prove that equal visible identifiers can exist in separate tenants.
- Within AAMAZ, map a synthetic retail SKU and a synthetic GBM/service commercial identity to one physical item; verify one balance and no duplicated cost or deduction. Within the second tenant, map independently and verify no record is visible or mutable across tenants.
- Exercise API and database denial paths, tenant-scoped uniqueness/FKs, audit actor/tenant scope, replay, correction and rollback. Repeat at least one movement under concurrent requests using a real disposable PostgreSQL test environment before claiming concurrent safety; PGlite-only sequential tests are insufficient for that claim.
- Run the complete two-business cross-tenant regression again before any external partner onboarding. Onboarding, partner data access and any live import need separate authorization and a completed pilot/security review.

## 6. Existing work and migration risks

- Worktree: `codex/market-event-pos`, current `HEAD` `19c8c3f`, dirty with many pre-existing changes. Files must be inspected before any later edit. Do not discard or reset them.
- Migrations 033–037 are local untracked additions in the preserved dirty worktree; migrations 001–036 were not edited. Migration 037 passed in disposable PGlite. Use forward-only migrations and do not rewrite 001–037.
- Historical product/market identities were not merged by label and no workbook data was mapped. Any future source mapping must account for opening quantity, reservations, units, location, valuation, VAR counts and movement history. Migration 037 fails closed if required stock history has missing or inconsistent units; reconcile those records before any hosted migration. D-32 gates any source trial/import.
- The 12-week plan is a focused-pilot target, not a delivery guarantee. Availability of authenticated local Supabase/PostgREST and real concurrent PostgreSQL validation is a schedule risk. Live cutover is separate and needs explicit approval.
- Validation results above were run on 9 November, not rerun while preparing this handover. This read-only closeout made no app, migration, database or Sheet changes; it did add a planning-only extension to `ERP_MIGRATION_PLAN.md`.

## 7. Recommended sequence after approval

1. **Milestone 1 shared physical inventory identity is complete locally** under the Owner's authorization.
2. **Recommended next candidate after separate approval: Mod 2 manual market reconciliation vertical slice**, using existing catalog/shared stock, product name or SKU plus quantity, and event cash/card totals. Keep approval before stock deduction; keep fees/variance transparent and accounting closeout non-posting.
3. Extend Mod 1 stocktake scopes/corrections and purchasing/receiving after the relevant permission, source-correction and unit reconciliation tests pass.
4. Add Mod 2 opportunity/application/booking separately from POS; then Mod 3 equipment/production, Mod 5 replenishment and Mod 4 Social/trending as advisory features with approved controls.
5. Mod 6/7 accounting and tax follow only after accountant decisions, source-event reconciliation, balanced-posting tests and hosted security acceptance.
6. Commercial licensing, external integrations, partner onboarding and live migration remain separately gated. No follow-on implementation has started or is authorized by Milestone 1.

## Approval

**Approval record:** The Owner approved Phase 0 and authorized Milestone 1 local synthetic development on 9 November 2026. No production migration, live Google Sheets access/change, shared Supabase change, live stock/accounting/tax posting, deployment, merge, push or partner-data access was authorized.

**Milestone 1 status:** Local implementation and requested regression suites are complete. Stop here; no Milestone 2 or other feature work is authorized by this milestone approval. The next milestone requires separate scope approval.
