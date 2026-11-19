# AAMAZ ERP database architecture

Updated 10 November 2026 (Australia/Perth). This document distinguishes the SQL currently present in the feature branch from the proposed complete target model. The Owner-approved [Milestone 2 requirements amendment](requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) supersedes conflicting earlier GBM-specific architecture. Conceptual entities below are not an instruction to duplicate existing tables or to apply a migration to shared Supabase.

Commercial licensing principle: schema invariants enforce tenant isolation and transaction integrity; identifier roots/formats, role policies, rates/tax, thresholds, printers, workflows and licence plans are tenant data. AAMAZ-specific prefixes, rates and provisional pricing are AAMAZ defaults only. Entitlements are separate from staff permissions; subscription status never becomes the sole access/security control. Cancellation preserves protected, exportable data subject to an approved retention policy. See [DECISIONS_REQUIRED.md](requirements/DECISIONS_REQUIRED.md) for classifications.

## Owner-approved universal services, stocktake, location and accounting corrections — 10 Nov 2026

This section supersedes earlier proposed GBM-specific machine, prize-loading, token-custody and direct-dispense schema. Services and consumables are universal tenant-configurable features; GBM is only an AAMAZ tenant profile. Stocktake variance decisions are approved under D-08/D-18; locations/transfers under D-30; integrated accounting architecture under D-11. Migration 038 now provides a local location/transfer schema and workflow foundation; stocktake template and variance workflows remain unimplemented. The coordination publication did not alter migration 037; the published 037 source currently has a reproducible legacy-movement backfill failure described below.

## Architecture principles

1. Use a tenant-aware PostgreSQL modular monolith. Every business record carries `business_id`; cross-table references use same-tenant composite foreign keys where appropriate. RLS scopes reads and authenticated RPCs enforce state transitions and write permissions.
2. Operational source records are owned by one module. Inventory movements, market sales, POs/receipts, and invoices/payments each have one authoritative write path. Other modules consume versioned events or read models.
3. Distinguish catalog estimates, transaction-time price/tax snapshots, physical stock, financial valuation and posted accounting. A current settings change never rewrites historical records.
4. Use PostgreSQL `numeric` for money and quantities, exact decimal strings in APIs, and `timestamptz` for event times. Store UTC; display using a business timezone (AAMAZ currently Australia/Perth).
5. Append-only history for posted movements, approvals, rate/price versions, journal versions and audit events. Corrections link to the source event and retain actor, reason and time.
6. Every retriable write is idempotent by tenant + command/event + source key, with content mismatch rejection. The event, stock/financial effect and audit commit or roll back together.
7. Business-specific behavior is configuration data, not AAMAZ-only constants in shared module code. Defaults are tenant-scoped and effective-dated when rules change over time.
8. **Proposed hosting target:** PostgreSQL is the transactional system of record in managed and self-hosted deployments. Customer-connected Drive/OneDrive/equivalent providers store documents, exports and approved backup copies only. File storage cannot replace transactional PostgreSQL.
9. **Proposed integration target:** external adapters are tenant-isolated and independently enabled. Store OAuth/API credentials in a secure secret facility and keep only tenant-scoped references/metadata in application records. Validate signed webhooks, make event ingestion idempotent, audit retries/failures, maintain external-ID mappings, and default connectors to read-only unless write scopes are separately approved.

## Current repository schema — migrations 001–039 (local feature work)

These objects exist in the current branch's migration chain. Their presence does not mean every path is deployed, integrated with hosted Supabase, or approved for production posting.

| Domain | Existing tables / functions | Verified boundary |
| --- | --- | --- |
| Core identity/access | `businesses`, `business_memberships`, `aamaz_user_profiles`, `business_invitations`, `business_member_permissions`, `business_temporary_access`, `business_access_audit`; `aamaz_manage_access`, `aamaz_manage_temporary_access`, module access helpers. | Tenant membership, role/action permissions, invitation/profile, temporary access and revocation foundations. Commercial module entitlement table is not present. |
| Core integrations and customer storage | No general integration, OAuth credential-reference, signed webhook inbox, sync job/failure queue, external ID mapping or customer file-storage connector schema is present. | Not implemented. Current workflow uses local/manual CSV and platform storage; no external app or live credential was created. |
| Core configuration/audit | `business_settings`, `business_audit_events`; access audit tables; migrations 034–035 add tenant identifier formats/sequences/aliases and suffix settings. | Business settings and transactional audit for covered features. TPL/VAR sequence and promotion regressions pass in PGlite. Admin configuration UI, controlled alias changes and hosted integration remain unverified. |
| Core tax jurisdiction/rule foundation (migration 036) | `tax_jurisdiction_rule_versions`; `business_tax_registration_profiles`; `business_tax_monitoring_policies`; `business_tax_turnover_evidence`; `business_tax_turnover_coverage`; `business_tax_monitor_assessments`; `aamaz_is_business_tax_collection_active`. | Effective-dated shared legal rule versions and tenant-owned configuration/evidence/assessments. Rule versions and snapshots are immutable; registration activation is explicit and verified; authenticated evidence writes are restricted to service role; configuration is tenant-isolated and audited. Australia GST rule pack only. Owner dashboard warnings exist; email/push notification delivery, real source-event completeness and hosted Supabase validation remain unverified. |
| Catalog/pricing | `business_products` (including `inventory_item_id`), `business_product_price_versions`, `business_product_templates`, `business_product_template_counters`, `business_product_manufacturing_specs`, `business_product_variants`, `business_rate_versions`. | Tenant-scoped product/TPL/VAR catalogs; effective-dated price/rate versions; non-posting parent promotion and child variant catalog. Products now link to physical item UUIDs through migration 037. VARs have explicit normalized options and archived identity; printer-specific profiles and stocktake composition remain absent. |
| Recipes/plans | `business_product_recipe_versions`, `business_product_recipe_lines`, `business_production_plan_drafts`, `business_procurement_plan_drafts`, `business_procurement_plan_draft_lines`. | Versioned non-posting recipe and planning records. No production execution/consumption or purchase order/receipt ledger. |
| Supplier/customer masters | `business_suppliers`, `business_supplier_products`, `business_customers`. | Tenant-scoped master data and supplier item/unit conversions. Supplier mapping does not record purchase price, receipt, bill, AP or payment. |
| Stock/order | `business_inventory_items`, `business_inventory_item_events`, `business_inventory_settings`, tenant-total `business_stock_control`, location-aware `business_stock_location_balances`, `business_stock_locations`, `business_stock_movements`, transfer headers/lines/events, `business_sales_orders`, order/reservation/stocktake records. | Migrations 037–039 provide canonical item identity, locations/transfers, and reservation checks against the selected location with shared order/market availability. Location totals reconcile to the tenant/item aggregate. Transfers create paired immutable movement legs. Only Owner/Admin may manage locations and approve/post; authorized staff with grants may submit. Posting gates remain default-off. Actual valuation, reusable stocktake templates, lots, supplies classification and VAR balances are not implemented. |
| Market | `business_market_event_access_grants`, `business_market_events`, `business_market_event_allocations`, `business_market_sales`, `business_market_sale_lines`, `business_market_reconciliations`, `business_market_event_log`. | Event, allocation, pending-sale/review and non-posting closeout records. Synthetic tests cover transactional paths; hosted transport and production gates remain unverified/off. No GBM token custody/prize allocation model. |
| Draft accounting | `business_accounting_accounts`, `business_journal_drafts`, `business_journal_draft_versions`, `business_journal_draft_lines`. | Tenant-configured accounts and balanced immutable journal drafts. No posted journal table/status or posting RPC. |

Detailed endpoint list and module mapping: [MODULE_FEATURE_MATRIX.md](MODULE_FEATURE_MATRIX.md). Migration list is `supabase/migrations/`; do not rewrite or delete existing migration history.

### Milestone 1 actual schema and migration boundary

Migration `202611090037_shared_physical_inventory_identity.sql` adds `business_inventory_items` and immutable `business_inventory_item_events`, adds tenant-scoped `business_products.inventory_item_id`, and moves the `business_stock_control` primary key to `(business_id, inventory_item_id)`. Stock movements and relevant sales-order, reservation, stocktake and market rows carry immutable item UUID snapshots. A unique tenant/item balance is enforced by the primary key; composite tenant foreign keys prevent cross-business references. Link changes use `aamaz_link_business_product_inventory_item`, which requires Owner/Admin plus product-edit permission, a reason and idempotency key. Direct table writes remain denied.

Every existing tracked product receives a separate item; the migration does not infer product merges from names or displayed identifiers. A legacy product that has stock transaction history also receives one item even when migration 026 left it untracked. Its quantities/history are preserved, but the existing tracking guard continues to block writes until explicit classification. Migration 037 aborts if required historical stock rows contain unknown or inconsistent units; it does not infer a unit. This is a fail-closed migration precondition, not a change to live data. Migrations 001–036 remain unchanged.

The item UUID is the future physical-cost identity anchor only. Migration 037 adds no valuation fields, costing policy, opening-cost import or accounting posting. TPL/product cost estimates and prices remain as their existing snapshots; no actual inventory valuation was selected.

## Migration 037 legacy-history blocker — 17 November 2026

In a disposable PGlite replay, the exact committed 037 SQL was applied after migrations 001–036 with a synthetic legacy stock movement already present. The existing physical-inventory test passed its first 28 assertions, then the metadata backfill raised `Stock movements are immutable; record a linked correction`. The current dirty C1 candidate wraps that metadata-only backfill in a transactional drop/recreate of the immutable trigger while the `ALTER TABLE` lock prevents concurrent writes; the full 001–048 PGlite suite passes against that candidate. The candidate is not published, and repository instructions prohibit editing a migration already in history. Consequently PR #32 is not a reproducible legacy upgrade for populated movement history until the Owner resolves how the unmerged migration source may be corrected. This finding is synthetic-only and is not PostgreSQL concurrency validation.

## Target logical relationships

```mermaid
erDiagram
  BUSINESSES ||--o{ MEMBERSHIPS : has
  BUSINESSES ||--o{ PRODUCTS : owns
  BUSINESSES ||--o{ MARKET_OPPORTUNITIES : discovers
  MARKET_OPPORTUNITIES ||--o{ MARKET_APPLICATIONS : submits
  MARKET_APPLICATIONS ||--o| MARKET_BOOKINGS : confirms
  MARKET_BOOKINGS ||--o{ MARKET_BOOKING_POS_EVENT_LINKS : has_pos_links
  MARKET_EVENTS ||--o{ MARKET_BOOKING_POS_EVENT_LINKS : linked_from_booking
  BUSINESSES ||--o{ PRODUCT_TEMPLATES : owns
  PRODUCT_TEMPLATES o|--|| PRODUCTS : promotes_to
  PRODUCTS }o--|| INVENTORY_ITEMS : represents
  INVENTORY_ITEMS ||--o| STOCK_BALANCES : projects
  INVENTORY_ITEMS ||--o{ STOCK_MOVEMENTS : moves
  INVENTORY_ITEMS ||--o| MANUFACTURING_SPECS : costs
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  PRODUCTS ||--o{ PRODUCT_PRICES : versions
  PRODUCTS ||--o{ RECIPE_VERSIONS : defines
  RECIPE_VERSIONS ||--o{ RECIPE_LINES : contains
  STOCKTAKES ||--o{ STOCKTAKE_LINES : counts
  MARKET_EVENTS ||--o{ MARKET_ALLOCATIONS : reserves
  MARKET_EVENTS ||--o{ MARKET_SALES : records
  MARKET_SALES ||--o{ MARKET_SALE_LINES : contains
  PRODUCTS ||--o{ MARKET_SALE_LINES : sells
  MARKET_EVENTS ||--o| MARKET_RECONCILIATIONS : closes
  SALES_ORDERS ||--o{ SALES_ORDER_LINES : contains
  SALES_ORDERS ||--o{ SALES_ORDER_EVENTS : changes
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
  GOODS_RECEIPTS ||--o{ STOCK_MOVEMENTS : creates
  SOURCE_EVENTS ||--o{ JOURNAL_ENTRIES : posts_once
  JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : balances
  TAX_CODES ||--o{ TAX_SNAPSHOTS : classify
  BUSINESSES ||--o{ TAX_REGISTRATION_PROFILES : configures
  TAX_REGISTRATION_PROFILES ||--o{ TAX_TURNOVER_EVIDENCE : assesses
  TAX_REGISTRATION_PROFILES ||--o{ TAX_MONITOR_ASSESSMENTS : snapshots
  TAX_JURISDICTION_RULE_VERSIONS ||--o{ TAX_MONITOR_ASSESSMENTS : governs
  SOCIAL_IMPORT_BATCHES ||--o{ SOCIAL_ROWS : stages
```

Existing entities are shown above where applicable. Physical inventory items are implemented in migration 037; `MARKET_OPPORTUNITIES`, `MARKET_APPLICATIONS`, `MARKET_BOOKINGS`, `MARKET_BOOKING_POS_EVENT_LINKS`, purchase-order/receipt tables, `SOURCE_EVENTS`, posted journal entries/lines, transaction tax snapshots/codes, subscription/entitlement records and social tables remain proposed future concepts. Tax registration profiles and related monitoring foundations exist in migration 036. Shared inventory and per-business licensing are approved architecture requirements; only the shared physical identity foundation is implemented locally. The market opportunity/application/booking lifecycle is separate from POS events and depends only on Core tenant/security/audit foundations. Booking-to-POS associations use immutable tenant-scoped IDs and have no stock or accounting effect. The Mermaid view remains logical and is not a statement that every shown entity exists in migrations.

## Domain ownership and target entities

| Owner | Existing schema reused | Missing target records (add only when milestone is approved) | Key relationship/invariant |
| --- | --- | --- | --- |
| Core | businesses, memberships, user profiles, invitations, permission grants, temporary access, settings, audit events, identifier configs/sequences/aliases (migration 034), shared tax jurisdiction rule versions and tax registration/monitor configuration (migration 036) | Future `licence_plan_versions`, `business_subscriptions`, `business_module_entitlements`, effective-dated price/seat entitlements, billing periods/renewal and subscription lifecycle/audit events; `business_integration_connections`, `integration_secret_refs`, `integration_webhook_inbox`, `integration_jobs`, retry/failure records, `external_identifier_mappings`, `business_storage_connections` and file metadata; identifier admin API/change-alias workflow, `outbox_events`, `idempotency_commands`, backup/restore evidence, additional jurisdiction rule packs | One current subscription per business with immutable price/version snapshots, billing interval, enabled-seat count, paid-through date, renewal/cancellation state, trial/payment-recovery/grace/retention windows and auditable provider charge references. Charge and renewal commands are idempotent. Price increases apply only to a future renewal after notice; upgrade/downgrade dates preserve the paid period. Module/user entitlements are separate from staff permission. Deactivation never changes tenant isolation or authorization. Integration connection, scope, mapping, enablement and sync state are tenant-scoped; secret values live in a secure secret facility, not logs or ordinary business tables. Webhook signatures, idempotency keys, retries, audit and reconciliation protect event processing. Customer file connections store approved documents/exports/backup copies only; PostgreSQL remains authoritative. Identifier sequences are per tenant/type and allocate atomically; UUID remains the relationship key. Tax rule versions are jurisdiction/type/effective-date scoped; tenant status, warning policy, evidence, coverage and assessment are separate. Legal alerts cannot activate collection. |
| Mod 1 catalog/costing | business_products, TPL/counters, manufacturing specs, price/rate versions, recipe versions/lines, `business_product_variants`, `tenant_identifier_suffix_settings` (migration 035) | Printer model/profile revisions, material/pack catalogs and explicit unit conversion where approved | One or more commercial identities may reference one physical inventory item. Cost/spec and on-hand belong to that item once; VAR is a physical option under the parent sale SKU. The initial VAR catalog creates no stock balance. |
| Mod 1 inventory | `business_stock_control` tenant totals and `business_stock_movements`; migration 038 adds `business_stock_locations`, `business_stock_location_balances`, `business_stock_transfers`, lines and immutable events; stocktake headers/lines/events | Stocktake profiles/revisions, VAR composition evidence at stocktake, supplies classification; optional lot/cost layers remain separate | **Partially implemented locally:** each tenant gets one default location, additional locations are tenant-managed, and per-location quantities reconcile to the legacy tenant/item total. Only Owner/Admin may manage locations. Authorized staff may request/submit transfers; Owner/Admin alone approves/posts. Migration 038 is forward-only; migration 037 is unchanged. Existing location-blind paths default to the default location or fail closed where a distributed-stock count cannot be safely interpreted. |
| Mod 2 sales/markets | sales orders/lines/events, market event/access/allocation/sale/line/reconciliation/log | `market_opportunities`, `market_applications`, `market_bookings`, `market_booking_pos_event_links`, product/service/bundle POS lines with immutable component snapshots, service definitions/price versions/consumable rules/service events/usage records, invoices/lines, payments/allocations, returns/credits, tenant-configurable stored-value issue/redemption/cancellation and voucher-entitlement events (D-33 gated), `purchase_orders/lines`, `goods_receipts/lines`, operational bank-import/match records | Opportunity/application/booking is separate from POS event. Products, Services and Bundles & Offers share checkout/tenders but retain typed components and fulfillment. Service revenue is recorded once; usage is a separate event. Consumables link to Mod 1 canonical inventory UUIDs. Reconciliation cannot create a second sale. No GBM-specific subsystem is required. |
| Mod 3 | production plan drafts | printer registry/profile, jobs/plates/runs, actual input/output, failures/rework, maintenance windows | Job uses an immutable recipe/profile version; good output and consumed inputs post once at approved completion event. |
| Mod 4 | None in new app | import batches, raw-row references, normalized posts/metrics, attribution revisions, review/approval and export records | Preserve file hash, platform, profile/version, period and metric provenance; no direct stock/money writes. |
| Mod 5 | procurement plan drafts and supplier catalog | recommendation runs and evidence snapshots only | Suggested purchase references Mod 2 records; it never duplicates POs/receipts/bills/payments. |
| Mod 6 | account and journal draft schema | posted journal headers/lines, event-to-journal mapping, periods, AR/AP ledgers and reconciliation references | Only approved operational events post once. Debits equal credits; reversal links to source; no edit/delete of posted journals. |
| Mod 7 | `business_rate_versions`, tax profile/rule/evidence/coverage/assessment tables (migration 036) | configurable `tax_codes`, immutable transaction tax snapshots, BAS periods/workpapers and additional jurisdiction rule packs | Keep tax code, legal rule version, effective rate, taxable base, GST and rounding context with the source transaction. Tax monitor assesses legally defined turnover, shows advice only, and never registers or enables collection. Mod 2 must supply reviewed source transactions and coverage before assessments can be conclusive; BAS reads approved ledger/source snapshots. |

## Tenant-configurable policy records

The implementation should resolve a business's current policy through data, with actor/effective-date audit where relevant. Initial AAMAZ values are defaults, not universal constants:

| Configuration | Tenant-scoped target | Current status |
| --- | --- | --- |
| GST and cost assumptions | `business_rate_versions` (existing): effective-dated GST/material/electricity/printer/labour assumptions. | Present and tested for non-posting calculations. |
| Tax registration and monitoring | `business_tax_registration_profiles`, `business_tax_monitoring_policies`, `business_tax_turnover_evidence`, `business_tax_turnover_coverage`, `business_tax_monitor_assessments` (migration 036); shared `tax_jurisdiction_rule_versions`. | **Partial:** tenant status/verification/activation, optional warning thresholds, source evidence and monthly completeness, immutable assessments are present. AU GST rule pack first; no transaction-source integration or other jurisdiction rule pack yet. Legal threshold and optional warning are stored separately. |
| Identifier configuration | `tenant_identifier_configs`, `tenant_identifier_sequences`, `identifier_aliases` (migration 034). | **Partial:** tenant formats, atomic sequence and alias foundations are locally tested through TPL promotion. API/admin configuration, controlled alias changes, broader concurrent product creation and hosted integration remain. |
| Product/TPL/VAR numbering | Core tenant identifier engine; independent namespace and sequence by identifier type. | AAMAZ seed defaults: sellable `AAZ-00001` onward; TPL `TPL-xxxxx`; components `CMP-xxxxx`; filament `FIL-xxxxx`. These are AAMAZ tenant data only. Other businesses configure their own formats; a business may disable manufacturing-family identifiers if unused. |
| AAMAZ GBM service-profile settings | Generic tenant service/pricing and approval configuration; any optional eligibility policy is associated with the configured service or generic policy framework, never a global constant. AAMAZ defaults include the current $3 service price and, where applicable, the $1.20 estimated-cost eligibility threshold. | AAMAZ tenant profile only; no GBM settings table or machine/prize ledger exists in the app. Threshold is not valuation and does not change retail price or historical cost. |
| Printer registry | Proposed business printer profile: name/model, volume, supported materials/colors, max slots, power draw and effective date. | Not implemented; no printer-specific assumptions in shared code. |
| Approval thresholds and authorities | Proposed business approval policy joined to role/action grants; effective-dated thresholds for exceptions/stock corrections. | Existing role/action checks plus specific per-user grants in selected workflows. General thresholds/permission matrix incomplete. |
| Stocktake scopes and templates | Proposed tenant-owned reusable profiles/revisions selecting products, supplies, consumables, categories, saved groups and locations; template can be copied from a service consumables list without assumed usage quantities. | Selected-product count sessions exist; profiles and revisions absent. Stock Control owns templates, count, review and posting. |

Do not store user-provided configuration as a Python module constant or front-end-only value. Provide safe defaults, unit validation, effective dates, role checks, append-only revisions and historical snapshots.

## Transaction and event contract

Future cross-module event/outbox records should carry at least:

`event_id`, `business_id`, `event_type`, `schema_version`, `source_module`, `source_record_type`, `source_record_id`, `source_event_id`, `actor_user_id`, `occurred_at_utc`, `business_effective_date`, `idempotency_key`, `correlation_id`, `causation_id`, `approval_id`, immutable payload snapshot, and optional `reversal_of_event_id`.

Financial payloads also retain currency, decimal amount, tax class/code/rate snapshot, taxable base, GST amount and rounding method. Stock payloads retain product/VAR (only where approved), unit, exact quantity, source/destination location, cost snapshot only under an approved valuation method, and movement reference. No mutable report/projection (Sales History, dashboard total) may be replayed as a source event.

## Canonical stock and money transaction boundaries

| Event | Stock transition | Financial/tax transition | Required control |
| --- | --- | --- | --- |
| TPL draft/save/edit/archive | None | None | Idempotent catalog RPC, exact rate/input snapshot, audit. |
| TPL promotion to sellable SKU | Create catalog identity/spec/initial price; no on-hand or movement. | No journal or sale. | Atomic, idempotent, same tenant, tenant-configured identifier, price choice/reason and audit. **Locally verified for non-posting workflow**; VARs, stocktake mix and hosted integration remain separate work. |
| VAR create/archive | No stock transition. AAMAZ does not maintain continuous VAR sub-balances; stocktake stores dated physical-mix snapshots that reconcile to the parent SKU balance and separately recorded movements. | No journal. | Migration 035 records explicit options, tenant root/suffix settings, alias, audit and archive-only lifecycle. PGlite proves suffix 1–40, tenant/permission isolation, idempotency and no movement. Printer profile and stocktake composition are separate unfinished work. |
| Market event allocation | Available decreases; on-hand unchanged. | None. | Atomic floor against reservations; release on approved close/cancel. |
| Pending market sale | No stock movement until approval. | Closeout/tender stored operationally, no GL. | Entry and approver identities; exception for single Owner; idempotency. |
| Approved market sale | Decrease parent SKU once. | Revenue/tax posting only through separately approved Mod 6/7 event. | One movement tied to sale; no duplicate Sales History posting; correction linked. |
| Event closeout | No sale movement beyond already-approved lines; unused allocation released. | Record cash/card/fees/variance; no GL/bank entry in initial scope. | Owner close, immutable revision, explained variance and replay key. |
| Location transfer request/approval | Atomically debit source location and credit destination; business total unchanged. | No sale, revenue or change to total inventory value. | Staff may submit; only Owner/Admin approves/posts. Validate available stock; one idempotent audited transfer; linked correction. |
| Service sale | No automatic consumable movement unless that consumable is configured for sale/issue-time capture. | Record service revenue once under approved tax/accounting policy. | Tenant service definition, immutable price/tax snapshot, typed POS line; no prize/machine fields are mandatory. |
| Service consumable usage | Reduce the canonical item balance once, at the configured capture stage and only after authorized approval. | No additional sale/revenue; cost attribution follows approved valuation/accounting policy. | Separate usage event; expected quantities are advisory; idempotent linked inventory movement and audit. |
| Stocktake variance/service reconciliation | Count submission is non-posting. Owner/Admin-approved variance posts exactly one effect, classified as inventory adjustment unless explicitly approved as service use. | Variance is never revenue; service-use posting does not replay service revenue. | Mandatory explanatory comment; never duplicate adjustment and consumption. Correct through linked audited event. |
| Supplier PO | None. | None. | Owner creates, explicit Admin grant for approval. |
| Accepted partial goods receipt | Increase accepted quantity once, leave remainder open. | Bill/AP recognition separate. | Owner or specifically granted receiver; unit snapshot, duplicate guard and linked correction. |
| Manufacture complete | Consume actual inputs and add actual good units once; failures recorded separately. | WIP/costing/COGS treatment pending accountant. | No execution until BOM, yield, permissions and valuation approved. |
| Invoice/payment/refund | No stock change unless an independent inspected return movement is approved. | Post once via approved Mod 6/7 contract. | Separate orthogonal states, linked credit/refund, balanced journal and tax snapshot. |
| Stocktake selected adjustment | Movement only for reviewed, selected, counted rows. | Inventory adjustment accounting pending policy. | Blank is not zero, stale count rejection, approver, atomic audit and linked correction. |

## Access and transaction security

- Every API route checks current active membership and current effective action grants. UI visibility is not security.
- Every SECURITY DEFINER function sets a safe `search_path`, checks `auth.uid()` and the same active business membership, validates input, authorizes the exact transition, locks the tenant/item/event row as needed, and writes audit in the same transaction.
- Authenticated users cannot directly insert/update/delete immutable ledgers, posted events, price/rate/revision history, or journal lines. Use narrow RPCs and read-only RLS policies.
- Row locks/constraints enforce no oversell, no duplicate accepted receipt, no duplicate promotion, one reversal, no negative available/on-hand and no duplicate journal event.
- Sensitive grants and approvals retain grantor, actor, target, reason, effective/expiry time, revoke event and action scope. Revocation is checked live, not inferred from stale access-token claims.
- Synthetic tests must verify cross-tenant reads/writes, permission denial, direct-write denial, idempotent replay/content mismatch, concurrency, audit rollback and correction linkage.

## Migration and change policy

- Preserve existing numbered migrations; add new forward-only migration files and document preconditions, constraints, RLS, grants, RPC, rollback/restore considerations and test fixture setup.
- Apply to a disposable local PostgreSQL/PGlite database first. Verify every existing migration/regression script and relevant Python/API/frontend checks.
- Do not add automatic live backfills based on product name, source row number, legacy SKU or guessed variant. Mapping files must flag duplicate/ambiguous records and require Owner review.
- Before live cutover: sanitized trial copy, mapping approval, duplicate resolution, opening quantity/value reconciliation, market/Sales History comparison, GL/BAS reconciliation, verified backup, restore test and explicit approval. No dual-write by default.
- Destructive schema/data changes, shared Supabase migrations/settings, production data, deployment and main merge remain approval-gated.

## Open model decisions

See [requirements/DECISIONS_REQUIRED.md](requirements/DECISIONS_REQUIRED.md) for remaining business questions: D-05 accounting/valuation, D-06 tax/BAS, D-07 payment/refund exceptions, Social scoring, recovery/hosting, licensing/theme, and legacy-row mapping. D-08 no-auto-variance, D-18 Owner/Admin stocktake approval, D-30 configurable locations/transfers, and D-11 integrated-accounting architecture are approved; implementation/tests remain. D-04, D-09, D-15, D-16 and D-17 are approved policies with implementation/acceptance work outstanding. Parent-SKU/VAR and shared physical identity are confirmed; migration 037 implements the latter locally. Identifier infrastructure in migration 034 is partial; controlled alias changes and independent concurrency acceptance remain.




## MarketNexa Phase 0 architecture reconciliation — historical baseline

Detailed read-only findings are in [MARKETNEXA_PHASE_0_AUDIT.md](MARKETNEXA_PHASE_0_AUDIT.md). The statements below record the Phase 0 recommendation before Milestone 1; migration 037 now implements the first item locally.

- **First schema dependency: shared physical inventory identity — implemented locally in migration 037.** A tenant-owned physical item is linked to commercial products by UUID; one item owns one stock balance and movement identity. The item can anchor future valuation, but M1 did not choose or add a cost ledger. Any real source mapping still requires explicit review; never merge by name/SKU or silently backfill live data.
- **Separate market lifecycle from POS.** Add Mod 2 opportunity/application/submission/booking records and audited booking-to-POS association records. Keep organizer, venue, deadlines, requirements, stall, fees/deposits and application status on the lifecycle record. Fee payments remain non-posting until Mod 6 policy is approved.
- **Cost Library and Pricing Profiles belong to Mod 1.** Reuse effective-dated rate foundations as appropriate; add tenant-scoped cost definitions, dimensions/conversions, profile versions, allocations and immutable snapshots. Do not create industry-specific costing engines or equate management estimates with inventory valuation.
- **Equipment belongs to Mod 3.** Version product/task/machine eligibility and measured time/material/waste/setup/energy/yield. Resellers have no required equipment. Preferred Machine First remains advisory until approval; never start machinery automatically.
- **Mod 5 recommends only.** Convert an approved recommendation through Mod 2's single PO path or Mod 3's production job; never duplicate purchasing.
- **Mod 4 is a reviewed read model.** Social imports, attribution and forecasts cannot create stock/financial events.
- Commercial licensing is Core but future implementation. The approved model is a per-business subscription with separate licence entitlements and staff permissions. A future entitlement check may gate module features but must never be the sole authentication/authorization/tenant-isolation control. Downgrade/cancellation must preserve protected export access and historical records under the approved retention policy.
- Hosting and integrations are proposed future Core architecture. Implement provider-independent tenant connection, secret-reference, webhook, retry, mapping, audit and reconciliation boundaries before specific adapters. Candidate ownership: marketplace/POS/shipping and hardware in Mod 2; approved social in Mod 4; accounting in Mod 6/7; shared document/export/backup file connections in Core. No external app registration or live connection is authorized by the proposal.

| Entity group | Owner | Existing state | Target rule |
| --- | --- | --- | --- |
| Physical item, stock balance and movement | Mod 1 | Migration 037: `business_inventory_items`, product `inventory_item_id`, item-keyed `business_stock_control`, movement/source snapshots and append-only mapping events | One balance per tenant/item UUID; multiple commercial identities may reference it. No displayed code as FK. No valuation method or cost ledger was selected. |
| Market opportunity/application/booking | Mod 2 | Absent from migrations 001–036 | Separate from POS event; audited association records link bookings and POS events without duplicate identities or transaction effects. |
| Cost definitions, units and pricing profiles | Mod 1 | Dated rates and TPL costing only | Versioned tenant configuration and source-rate snapshots. |
| Equipment and machine profiles | Mod 3 | Generalized records absent | Tenant equipment and product/task/machine measurements; estimates and actuals separate. |
| Social import/trend/forecast | Mod 4 | New-app schema absent | Provenance/reviewed read model, no operational writes. |
| Per-business subscriptions and licence entitlements | Core | Absent; architecture approved, no billing or activation | Effective-dated plan/pricing and business entitlement records; distinguish Trial, Standard, Complete, Internal and Founding Partner classifications from user roles. Three included named users and additional active-user entitlements are commercial limits, not permissions. Keep access security independent of subscription status and retain protected/exportable data after cancellation subject to approved policy. |
| Signed/encrypted `.MNEX` licence snapshots and special grants | Core | Absent; design-only per Issue #34 Owner comments #6995447114, #6995468695 and #6995558300 | Platform-controlled tenant grants for paid subscriptions, selected-module trials, time-limited full-access evaluation/pilots, custom module grants and individually approved Founding Partner benefits. Use a versioned module catalogue and immutable grant/entitlement history; explicitly state future-module scope and separate Workforce Management/Payroll entries. Server authority is decisive; API and RLS/PostgREST require both business entitlement and user permission. A file alone never activates access. See [`.MNEX architecture`](requirements/MARKETNEXA_SECURE_LICENCE_MNEX_ARCHITECTURE.md). No schema or crypto implementation exists. |
| Emergency offline extension codes | Core | Absent; design-only; CDR-20261117-001 unresolved | One-time device/tenant/licence-bound challenge/response, signed by platform authority, extends only pre-authorized offline functions and cannot add modules or permissions. Preserve the standard 14-day offline verification limit; do not invent extension duration/frequency/caps. Requires protected replay state, audit/revocation and explicit disclosure of offline revocation/clock/clone limits. |
| Subscription billing and retention lifecycle | Core | Absent; Owner-approved policy, future implementation | Monthly/annual auto-renewal, 14-day trial, 7-day payment recovery, 30-day read-only grace and 90-day inactive retention; paid cancellation through paid-through date; immediate prorated upgrades; period-end downgrades; renewal-only noticed price changes; idempotent charges; legal-retention-aware audited deletion. Exact provider, notice/retry schedule and legal-hold workflow remain open. |
| Internal and Founding Partner licence classes | Core | Absent; commercial direction recorded | AAMAZ uses Internal. Founding Partner is invitation-only and agreement-bound; lifetime access covers MarketNexa-provided products/services, while independent vendor charges are excluded. No access, equity or unlimited bespoke work is implied. Non-participation remedy remains open. |
| Hosting deployments and customer file storage | Core | No customer storage connector or self-hosting package | PostgreSQL remains transactional authority. Design managed cloud first as a candidate; customer-connected file storage covers documents, exports and approved backup copies. Self-host support needs separate security, backup, update, support and licensing approval. |
| External integration framework | Core; connectors owned by the relevant module | No general connector framework | Tenant-specific connections/scopes and secure secret references; signed webhooks; idempotent inbox, retries/failure queues, external ID mapping, audit logs, reconciliation and independently controlled read/write modes. Provider-specific adapters require current API/commercial/region/fee/limit review. |

### Identifier history implementation gap

Migration 034 provides tenant-scoped sequence/configuration rows and `identifier_aliases`; `aamaz_allocate_tenant_identifier` serializes allocation with `FOR UPDATE` and issuance is logged to `business_audit_events`. This is not yet a complete identifier-change lifecycle. The `trg_identifier_alias_immutable` trigger rejects every alias update, while the partial unique index allows only one current alias per entity. `aamaz_register_business_product_identifier` rejects SKU changes and refers callers to a controlled workflow, but no such RPC/API is present. There is also no separate `identifier_change_audit` table. Preserve old aliases append-only and design a transactional change event/current-alias projection so a new code can supersede the old one without rewriting transaction references; require exact permission, reason, actor and audit before enabling changes. No database change is made in Phase 0.

Keep migrations 001–036 unchanged. A future forward migration documents preconditions, reviewed source mapping, isolation, replay, rollback and local regression before hosted validation.

## Owner addendum — remaining target schema additions (location/transfer foundation is implemented locally)

These are proposed module-owned structures for the complete Sections A–I requirements. They do not authorize a migration or posting. Use immutable tenant UUIDs throughout; avoid duplicate stock, service revenue and journal ownership.

| Proposed entity group | Owner | Key relationships and constraints |
| --- | --- | --- |
| Existing `business_inventory_items`, product `inventory_item_id`, `business_stock_control`, `business_stock_movements`; migration 038 `business_stock_locations`, `business_stock_location_balances`, transfer headers/lines/events | Mod 1 | Migration 038 preserves migration 037 UUID relationships and backfills each current tenant into one default location without changing quantity or movements. Location balances reconcile to the tenant/item total. Owner/Admin-only location management and transfer review/post; authorized staff request/submit. Multiple products, bundle components and service consumables still reference one item; SKU is not a foreign key. Hosted and independent-session concurrency validation remain. |
| `business_stocktake_profiles`, profile revisions, existing stocktake sessions/lines/events, stocktake service links | Mod 1 | Tenant-owned reusable templates select physical item identities, item classes, products/categories, saved groups and locations. Creating a profile from a service copies item identities, never assumed consumption. Sessions snapshot units and scope; `NULL` differs from zero. Owner/Admin approval, mandatory variance comments, one effect classification and linked correction are required. Under the 10 Nov approved variant requirement, separately tracked variants are counted by their canonical item UUID; a Quick aggregate discrepancy is non-posting until reconciled and must not be allocated to variant balances by guess. |
| `business_service_definitions`, price versions, consumable rules, service sale/fulfilment events, actual-usage events and reconciliation reviews | Mod 2 transaction; Mod 1 stock | Tenant may configure no/one/many consumables and capture timing per consumable, including mixed timing. Service sale/revenue is once; usage is separate and references canonical inventory UUIDs. Suggested quantities do not post. Unattributed usage remains flagged; Owner/Admin classifies with a mandatory comment. GBM is only an AAMAZ-configured example. |
| `market_closeout_sections`, `service_event_market_links`, `market_reconciliation_evidence` | Mod 2 | Product sales, services, consumables, tenders, fees and variances remain separate. A closeout links to its source service/POS event; unique source reference prevents duplicate revenue. Inferred use is a draft calculation with movement inputs, evidence and reviewer, never a fabricated movement. |
| `equipment_assets`, `equipment_capability_versions`, `equipment_product_eligibility`, `equipment_profiles`, `operator_rosters`, `equipment_availability`, `production_jobs`, `production_actuals` | Mod 3, with Mod 1 measurements | Versioned tenant-specific capability and per-product/machine measured print duration, material, waste, yield and cost; operator roster, maintenance and unavailability constrain scheduling. An approval precedes fallback. Job actuals link to the one inventory event path; no automatic machine start. |
| `demand_observations`, `demand_forecast_runs` | Mod 4 read model | Sources distinguish direct sales from service-consumable use by channel/type and retain source IDs, time window and method. Both may inform total item demand, but service use never mutates sales history. Forecast has no operational write permission. |

### Reconciliation boundaries
- Count-based candidate usage is calculated per physical item and location from opening quantity + verified receipts/transfers-in/returns − verified non-service outflows (including POS products, bundle components, transfers-out, and already-posted service use) − physical closing quantity. Use the complete movement history for the count period; do not assume the residual belongs to one service.
- Example: opening 150 Flexis, 20 individual sales, no other movements, closing 52 → 78 potential consumable units. Seventy-eight GBM service sales may be shown as a comparison, not proof of use. Owner/Admin reviews with mandatory comment and classifies one approved effect as service consumption or inventory adjustment.
- A stocktake worksheet is non-posting. Submitted counts and service consumable requests are previews. Only the authorized posting transition changes the canonical location balance, exactly once. Never post the same quantity as both an adjustment and service usage.
- If multiple services share an item and evidence cannot attribute it, keep usage Unattributed/Unexplained. Owner/Admin may classify it with a mandatory comment. Unexplained differences never create a sale.
- D-30 location and transfer policy is implemented locally through migration 038, API/UI and synthetic acceptance tests; Owner/Admin-only location management is enforced. Independent-session PostgreSQL/hosted Supabase checks remain. D-18 approval and D-08 variance controls still need implementation and tests. Optional physical token custody is separate equipment functionality; no GBM token ledger is required for the universal Services Engine.

## Owner-approved architecture review addendum — variants, recipes and manufacturing (10 Nov 2026)

This section records requirements and proposals only. It does not authorize a migration, stock posting, manufacturing execution, or a change to Stage 1.

### Existing schema boundary

- Migration `202611090035_product_variants.sql` defines tenant-scoped `business_product_variants` with immutable UUID, parent `product_id`, sequence/code, explicit option JSON, normalized option uniqueness, lifecycle/archive and audit. It does **not** define `inventory_item_id`, variant stock, variant price versions or recipe overrides.
- Migration `202611090037_shared_physical_inventory_identity.sql` gives commercial products a tenant-owned canonical `inventory_item_id`; the authoritative stock balance and movement keys are item-based. It does not link a VAR catalog row to a canonical item.
- Migration `202611100038_stock_locations_and_transfers.sql` adds locations and location balances while preserving migration 037; do not modify it during this review.
- Migration 018's recipe catalog/version/lines are parent-product oriented and non-posting; production actuals and output/consumption are not implemented. Current structure does not establish variant-specific recipe overlays or pin an executing job to an immutable resolved recipe snapshot.

### Required logical model, subject to future schema design

1. Keep parent product, variant, recipe/configuration revision and physical inventory identity as distinct immutable UUID entities. Displayed PRD/SKU/VAR codes remain tenant-configured aliases, never foreign keys.
2. A tenant chooses whether a parent is represented as aggregate inventory or has separately tracked physical variants. A separately tracked variant links to exactly one canonical physical item; the same physical item may be referenced by multiple commercial identities where they truly represent the same goods. A unit cannot be represented simultaneously in both a parent aggregate balance and a variant balance.
3. Store selected variant UUID and an immutable label/options/price/tax snapshot on transaction lines. Archive referenced variants; do not rewrite past sales, production or stock records.
4. Represent recipe revisions as immutable. A proposed variant configuration is a sparse override over one parent base recipe, or a distinct manufacturing configuration when process differs materially. Resolve its ingredients/quantities once into a versioned job snapshot; in-progress jobs remain pinned to that snapshot when later revisions are made.
5. Manufacturing execution eventually records actual input lots/items, stage outputs, accepted yield, rework/scrap and costs with one idempotent source event path. Sales consume accepted finished stock once; they do not consume component inputs again.
6. Equipment is modeled as `Equipment Template → Vendor Equipment → Operating Setup → Manufacturing Operation`. Capability/eligibility, safety approvals, maintenance and operator constraints are tenant-scoped and versioned. A template is descriptive and does not certify safe operation.

### Open representation decisions

- **Variant tracking mode and conversion:** decide whether tracking mode is selected per parent or per variant and how to convert existing aggregate quantities into variant identities. No automatic split or migration backfill is safe. See D-34/D-32.
- **Quick-count aggregate variance:** when separately tracked variant balances do not match a physical parent aggregate count, record a non-posting reconciliation case. Posting requires a later exact count or another evidence-based allocation. Never post an unexplained parent-level decrement in addition to variant balances.
- **Recipe inheritance and versions:** approve precedence for parent defaults, sparse variant material/component/quantity overrides, price/cost/production-setting overrides, and effective dates. Jobs pin a fully resolved immutable revision. See D-35/D-36.
- **Equipment and process model:** product dimensional fit is insufficient. Each tenant must configure allowed material/process/capability and safety constraints; unsafe or unknown eligibility fails closed. No universal limits are assumed.
- **Accounting/valuation:** machine energy, labor, shared kiln/batch time, yield, scrap and rework require tenant policy and D-05 accountant approval before inventory value/COGS journals. Cost estimates are not stock valuation.

## Stage 1 location-aware reservation correction — migration 039

The repository now includes forward migration 202611100039_location_aware_stock_reservations.sql. It leaves migrations 001–038 unchanged and performs no stock backfill or quantity movement.

- aamaz_transition_sales_order checks and reserves against the configured default location's balance. It combines outstanding sales-order lines and market-event allocations for the same business and canonical inventory UUID before accepting a reservation.
- aamaz_reserve_market_stock checks the same location-level availability and the same combined reservation total, and processes physical item UUIDs in stable order.
- aamaz_review_stock_transfer locks tenant/item totals before location balances, then checks source-location reservations before posting paired legs. This aligns lock order with inventory writers.
- Tracked-product and unit-validation triggers use a compatible shared product-row lock so independent stock writers do not deadlock while changing units/tracking settings remain blocked until the transaction ends.
- Existing stock movements remain the single physical ledger. Tenant totals continue to reconcile to summed location balances. A reservation is not a movement.

All migration SQL through 039 applied to a fresh local PostgreSQL 17.11 database using synthetic Supabase auth stubs. Independent-connection stock concurrency tests passed against a second disposable local database. This is evidence for local PostgreSQL SQL behavior, not hosted Supabase/PostgREST, production configuration or browser authentication.

## Proposed Stage 2 database design — not implemented or authorized

The stage order remains variant physical identity decision → versioned Stock Control profiles → count sessions and immutable snapshots → reviewed atomic post/correction RPCs.

- Proposed migration 040: tenant-configurable parent aggregate or separate-variant mode; separately tracked variants reference same-tenant canonical physical UUIDs; enforce no duplicate parent/child units; append-only mapping/conversion events; preview and reconciliation only, with no automatic split.
- Proposed migration 041: tenant-owned stocktake profiles and immutable revisions containing item/category/location scope and count granularity.
- Proposed migration 042: sessions and line snapshots with template revision, canonical item/optional VAR, location, explicit count state (blank versus zero), expected quantity/unit and movement watermark; non-posting reconciliation cases and event history.
- Proposed migration 043: permission-checked submit/review/post/correct RPCs; stale snapshot recheck; reservation-aware availability; atomic location movement, idempotency, audit and linked compensating corrections.
- Proposed API/UI: guided Full, Quick and Custom flows. Staff draft/submit only; Owner/Admin review and post. No service/POS or accounting side ledger is introduced.

These names and order are a technical proposal, not created migrations. D-34 and separate Stage 2 implementation authorization are required before implementation. Hosted Supabase security is a separate release check.

## Stage 2 schema and runtime update — 16 November 2026

The above “not implemented or authorized” text is historical. Stage 2 is Owner-authorized for local synthetic implementation. New forward migrations 040–044 are present; 001–039 were preserved unchanged.

- **040:** stocktake creation serialization and variant-aware stocktake line preparation.
- **041:** `business_products.inventory_tracking_mode`, variant-to-canonical inventory links, append-only variant inventory events, mode/identity guards and variant adjustment support. Mode conversion remains fail-closed if stock/history exists.
- **042:** template/revision tables; v2 session scope/template/correction-reference columns; location-aware lines; immutable submission snapshots; aggregate observations/reconciliation cases; append-only review evidence.
- **043:** template, session, count, submit, review, reconciliation, post, close and cancel RPCs. Posting is atomic, idempotent, audited and location-aware.
- **044:** `aamaz_review_stocktake_v2` replacement that permits returning a reviewed session only when count movement/reservation evidence has become stale. It retains original immutable submission evidence.

PGlite tests verify the new schema against synthetic AAMAZ/Smiddy's tenants and the legacy stocktake RPC path. No live or shared database received these migrations. Independent PostgreSQL locking/concurrency, hosted Supabase RLS/PostgREST and browser authentication remain unverified. The schema field `correction_of_stocktake_id` is present, but a creation RPC and linked correction posting workflow are not.

## Stage 2 continuation schema — migrations 045–046 — 16 November 2026

The prior paragraph is historical for migration 046's local implementation; independent PostgreSQL and hosted validation remain open.

- **045 `business_inventory_tracking_conversions`** stores tenant, product, source/target mode, reason, request payload, idempotency key, actor and timestamp. **`business_inventory_tracking_conversion_lines`** links source/target canonical item UUIDs, optional source/target VAR UUIDs, location, transferred quantity, and before/after quantities. Tenant-scoped foreign keys and unique operation keys prevent cross-tenant links and repeated writes. Update/delete triggers make evidence immutable; RLS permits tenant-authorized reads only.
- **045 preview and execute RPCs** require active Owner/Admin membership and inventory edit access; execute additionally requires the approval action. Conversion locks the business/product transaction context, rechecks blockers and explicit allocation, updates location and global balances atomically, changes tracking mode, records the immutable conversion ledger and audit, and creates no stock movement or accounting journal. Outstanding reservations, pending transfers, active stocktake lines/aggregate observations, shared canonical identities and mismatched global/location totals block. The preview now displays those known blockers before execute. Exact costs/valuation are untouched and no valuation method is implied.
- **046 `business_stocktake_corrections`** binds a new correction session to a closed original posted stocktake and required reason/idempotency key. **`business_stocktake_correction_lines`** binds each correction line to one original stocktake line and movement. **`business_stocktake_correction_postings`** records the correction movement, source movement, quantities before/after, reason, actor and timestamp; a tenant-scoped unique constraint permits at most one posted correction per original movement. All three tables are RLS-protected, read-only to authenticated clients and immutable by trigger.
- **046 correction RPC/trigger** creates a non-posting count session only from closed source history with eligible posted movement rows. It blocks overlapping active stocktakes, rechecks current stock and reservations, requires current tracking identity to match, and posts through the normal approved/idempotent stocktake RPC. An `AFTER INSERT` capture trigger validates source identity and writes linked correction/audit evidence in the same transaction. Any capture/audit failure rolls the movement back. Corrections of corrections form an explicit link chain.
- **Known limitation:** correction creation requires the original stocktake to be closed because the existing active-stocktake uniqueness rule includes posted sessions. If a future conversion changes the source movement identity relative to the product’s current mode, the correction RPC intentionally fails closed. No historical line/movement is rewritten.

All 42 migration files present through migration 046 were applied in local PGlite validation. Migrations 001–044 were not edited during this continuation. PGlite is sequential and is not concurrency or hosted Supabase evidence.

## Stage 2 PostgreSQL concurrency fixes — 16 November 2026

- **Migration 047 \`stocktake_post_idempotency_serialization\`:** preserves the legacy and v2 RPC signatures as guarded wrappers, renames the prior bodies as internal helpers, and takes a tenant-scoped transaction advisory lock before checking for the committed idempotency event. Helpers are revoked from public/API roles; only the public wrappers are executable by authenticated clients. Same-key retries return one committed result and one replay.
- **Migration 048 \`stocktake_correction_lock_order\`:** wraps correction creation with a nonlocking membership/permission precheck, then takes the tenant business row lock before delegating to the prior authoritative correction RPC. This avoids the observed shared-to-exclusive lock upgrade deadlock while preserving the final Owner/Admin and module-action check. The internal helper is not executable by API or test-runner roles.
- Both migrations are forward-only; migrations 001–046 were not edited in this continuation. The local PostgreSQL suite and complete PGlite migration/regression suite pass through 048. Hosted Supabase role grants, RLS and PostgREST exposure remain a separate validation gate.

## Owner acceptance demo data boundary — 16 November 2026

The Stocktakes owner walkthrough uses a separate browser `localStorage` key for synthetic balances, locations, movements, workflow records and role selection. It is intentionally not a database schema or persistence layer and is not connected to the local Stage 2 concurrency database. The current FastAPI route implementation depends on Supabase Auth and PostgREST; local Docker, Supabase CLI and PostgREST are unavailable. No second PostgreSQL database was created because a direct PostgreSQL connection alone would not provide the authentication and REST integration the application currently expects. Connected acceptance needs a separately provisioned isolated local-compatible stack or an explicitly designed API adapter before any database integration claim.

## Environment-specific application configuration — 16 November 2026

- The browser API base is read from `VITE_API_BASE_URL`; an empty value uses same-origin `/api` routes for a reverse-proxy deployment. The Supabase URL and browser publishable key remain separate `VITE_` settings. Vite values are public and must never contain database credentials, signing keys or Supabase secret/service-role keys.
- FastAPI CORS uses `CORS_ALLOWED_ORIGINS`, a comma-separated allowlist of exact HTTP(S) origins. Wildcards, `null`, paths, query strings, fragments, user information and invalid ports fail startup validation. The default is an empty allowlist (no cross-origin browser access). Credentials remain disabled; current allowed methods and headers are explicit.
- Development values belong in ignored `frontend/.env.local` and `backend/.env`, copied from the checked-in examples. CI/test/production must provide separate environment values through their secret/configuration store. Same-origin hosting can leave the API base empty and does not require CORS. Separate frontend/API origins require an exact origin allowlist entry.
- Frontend, API and database remain separate deployable components. The current API architecture calls Supabase Auth and PostgREST with the authenticated user's token; the React app also uses Supabase Auth and a small number of direct PostgREST reads. Do not replace this with a direct browser-to-PostgreSQL connection or change auth/RLS to make local startup easier.
- A local connected environment is not configured. Native PostgreSQL 17.12 is installed, but read-only authentication to it failed for lack of a supplied password; no SQL query, database creation or modification occurred. PostgreSQL alone does not provide the required Auth and PostgREST endpoints. Docker/Podman-compatible runtime, Supabase CLI, Auth and PostgREST are not currently available. Any local stack must be isolated, synthetic-only, loopback-bound, and use a separate database/volume from `marketnexa_stage2_test`.
- The deployment target is not selected. Supabase-hosted deployment should continue to use forward migrations and validate Auth, RLS, grants and PostgREST RPC exposure. Vite `VITE_` settings are embedded at build time, so use environment-specific builds unless a future runtime-config mechanism is approved. Keep server secrets server-side. No deployment or hosted configuration has been performed.

## Local runtime installation checkpoint — 16 November 2026

Read-only preflight found Windows 10 Home, build 26200 x64, 15.8 GiB RAM and an Intel Core i5-12600KF that supports VT-x/EPT, plus the PostgreSQL 17 service. Docker/Podman, WSL, Supabase config and local app env files are absent. Supabase CLI 3.1.0 was invoked from the per-user npm cache. Supabase config supports local PostgreSQL 17. `Get-ComputerInfo` reports a hypervisor present, but WMI processor virtualization/SLAT flags are false; effective virtualization exposure needs post-install verification. The Owner approved WSL2 but will run `wsl --install --no-distribution` in Administrator PowerShell and restart manually. After successful checks, the proposed runtime is user-scoped Podman Desktop with a rootless WSL2 machine and separate synthetic Supabase project. The local app must not use `marketnexa_stage2_test` or the native PostgreSQL Windows service.


## Administration foundation — current schema and proposed extension (16 November 2026)

### Verified current structures

- Migration 001 creates public.businesses with immutable UUID, legal_name, trading_name, currency_code (AUD default), country_code (AU default) and timezone (Australia/Perth default). Authenticated users can SELECT; ordinary authenticated clients are explicitly denied INSERT/UPDATE/DELETE.
- Migration 002 creates public.business_settings with ABN, contact, website, address, GST and invoice prefix/due-days/notes. RLS allows active members to read and Owner/Admin to update. Migration 036 changes GST defaults to false/zero and adds effective-dated tax monitoring.
- Membership/access-control migrations store roles, permission configuration and access audit events. A server-side Supabase secret is never safe to expose to the browser.
- No common document-template, business-logo upload, generated-document snapshot or document-number sequence schema was found in the inspected application/migration paths.

### Proposed extension; no migration is authorized by this review

1. Keep identity in the existing businesses row and contact/default fields in business_settings where appropriate; do not duplicate legal/trading name, currency, timezone or tax facts. Add only genuinely missing fields through a forward migration.
2. Expose profile writes through a narrow tenant-scoped API/database RPC that verifies active Owner/Admin membership and writes before/after audit evidence atomically. Do not grant broad client UPDATE on businesses.
3. Use ISO country and currency codes and IANA timezone IDs. Model subdivisions with a reusable country reference catalogue or stable region code plus display label; Australia must include ACT, NSW, NT, QLD, SA, TAS, VIC and WA. Other countries are not forced through Australian region rules.
4. Keep registration identifiers jurisdiction-aware without assuming ABN is the only global identifier. Reuse existing ABN/GST fields for AAMAZ until a non-duplicating extensible registration model is approved.
5. Store logo bytes in private tenant-scoped object storage; PostgreSQL holds object reference, media type, size, checksum/version and audit metadata, not file bytes or credentials.
6. Proposed shared document entities: tenant-scoped document_number_sequences; versioned business_document_templates and immutable revisions; business_documents with type, source reference, assigned number, status, pinned template revision and immutable rendered/business/tax snapshots; private artifact references. Transaction source tables remain owned by their modules.
7. Allocate numbers atomically and never reuse issued numbers. Keep tenant and document type in uniqueness scope. Period reset/prefix rules remain open. Rendering creates no accounting or inventory ledger.




## A1 profile API and audit — migration 049 (16 November 2026)

**Source-provenance qualification (17 November 2026):** the reviewed GitHub/source snapshot does not contain the SQL file or exact source commit for migration 049. The details below summarize prior local acceptance/architecture records and have not been verified against replayable SQL in this source baseline. Treat the migration definition and full-chain reproducibility as **unverified** until the actual SQL and history are located; do not reconstruct it from this description.

Migration 049 is forward-only and adds no table or duplicate business settings. It adds:

- public.aamaz_is_valid_australian_abn(text), an immutable checksum helper.
- public.aamaz_update_business_profile(uuid,jsonb), a SECURITY DEFINER function callable by authenticated users. It allows only a fixed profile-field allowlist, verifies auth.uid(), active tenant membership, Owner/Admin role and business_configuration edit permission, validates ISO-code shapes/timezone/Australian region/ABN/invoice due-days, locks the tenant and settings rows, updates supplied keys only, and appends a value-redacted business_profile audit event atomically.
- Execution is revoked from PUBLIC/anon and granted to authenticated. The function does not accept tax registration/rate fields.

FastAPI GET /api/business/{business_id}/settings reads the existing businesses and business_settings rows using the caller’s JWT and filters each by the verified tenant UUID. PATCH on the same route forwards the partial change set with the caller’s JWT to the RPC. The API layer also uses the existing module permission check. No service-role credential is sent to the browser or needed for A1 profile writes.

Future onboarding recommendation only: keep authoritative profile data in businesses/business_settings and put resumable wizard state in separately scoped workflow metadata, not a second copy of profile data. New tenant, first Owner membership and required default records should be provisioned atomically/idempotently before the same profile API is used. No registration or onboarding progress schema is included in migration 049.

### Local application evidence — 16 November 2026

Migration 049 was applied only to the preserved local Supabase project at `127.0.0.1:54322/postgres`; the local migration history now ends at 049. No hosted database was contacted. The local volume also contains a non-synthetic business contact value despite having synthetic tenant/Auth identifiers. A connected test profile restore returned HTTP 422, so the local AAMAZ row retains temporary synthetic values in trading name, ABN and state/region. Preserve the volume and do not treat it as an entirely synthetic fixture until the Owner approves a recovery plan. The ignored local DB password file does not match the persisted volume credential; this must be reconciled before another migration operation.

The preceding “applied” statement is historical local-environment evidence only. It is not proof that the migration can currently be replayed from the reviewed repository source.

## Owner-approved business data portability and local pilot architecture — 17 November 2026

**Status: proposed architecture requirement; not implemented; no migration authorized.** Do not change the current database or add schema as part of this note.

- Treat each tenant as an independently exportable/importable data package. Include only the tenant's approved business records and associated business files; exclude application code/installers, server configuration, authentication secrets and every other tenant.
- Preserve immutable internal IDs when safe; otherwise include an explicit, deterministic ID-remap manifest and update all tenant-scoped references. Preserve append-only history, audit references, document/tax/pricing snapshots and financial relationships. Never recalculate or revalue history during restore.
- Proposed archive envelope: format/schema version; export identifier; source application/migration compatibility range; entity/file manifest; record counts; checksums; encryption metadata; export time; and integrity/signature metadata. Never embed usable Auth credentials or secret keys. Key custody, envelope format and cryptographic library remain design decisions.
- Restore into a separately identified destination tenant through a staging namespace/database or isolated staging schema. Validate version compatibility, tenant references, required modules, file checksums, unique identifiers, relationships, ledger balance constraints and migration preconditions before activation. Keep a pre-cutover recovery point; use a controlled atomic cutover or switchable verified snapshot and documented rollback.
- Files may use a configured object/file-storage adapter; they are not the transactional database. Storage provider/region, size limits, encryption/key custody, malware handling, retention/legal holds, permissions and deletion remain unresolved. Local durable file storage and future hosted object storage must share an adapter contract.
- **Local-to-hosted pilot model:** each Windows installation runs the compatible MarketNexa app and database independently with separate credentials, files and tenant IDs. Migration uploads/imports only business data into that business's own hosted tenant; application binaries are installed/updated separately. This is not evidence of offline support: enumerate Auth, email, object storage, licensing/config and update dependencies before claiming offline behavior.
- **Two-tenant acceptance gate:** create two synthetic tenant packages; prove export contents and restored relationships are tenant-exclusive, same business data lands only in its explicitly mapped destination, cross-tenant references fail closed, corrupted/unsupported packages are rejected without changing the active tenant, and rollback restores the previous state. No Smiddy's actual data is in scope.
- D-12 remains open for provider/region/cost, customer file providers, key custody, retention/legal holds, identity remapping, restore permissions and cutover procedure. The existing AAMAZ backup cadence/RPO/RTO are targets, not verified service levels.

## Shared contract/source baseline status — 17 November 2026

No schema was changed by the coordination task. Draft PR #32 publishes migration 037 over the reviewed `codex/market-event-pos` source baseline and establishes a single tenant-owned canonical physical inventory item with shared commercial-product references. It does not publish local migrations 038–048. Migration 049's source provenance is unverified as noted above. In particular, location/transfer, location-aware reservation, stocktake workflow, tracking conversion, correction and business-profile work must not be inferred from PR #32. Their exact API/RPC payloads and migration package require separate review before another workstream depends on them. Issue #34 tracks the inventory, UOM, service-usage, POS/tender and accounting-event contracts. No displayed SKU is introduced as a foreign key, and no tenant-specific configuration or permission rule was changed.

## Migration 037 populated-history correction — 17 November 2026

A synthetic legacy movement exposed that migration 037's `inventory_item_id` update was rejected by the immutable-movement trigger. The approved fix, published as PR #32 commit `d63fff023518d22fc915bd96974d6c54f7ae76e8`, drops only `trg_business_stock_movements_immutable` around that metadata-only update and recreates the same trigger/function inside the migration's existing transaction. PostgreSQL transactional DDL ensures failure rolls back both the trigger drop and schema/backfill work. Tests compare the full pre-existing movement JSON minus the new identity column and verify existing audit records remain. Evidence is PGlite only; real PostgreSQL upgrade/concurrency and independent Codex 6 QA remain outstanding. No shared or hosted database was modified.
