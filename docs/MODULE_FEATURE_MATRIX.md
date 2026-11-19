# AAMAZ ERP module feature matrix

Updated 10 November 2026 (Australia/Perth). Status refers to the new application in this repository on `codex/market-event-pos`; a verified feature branch is not a production release. A file, route or table alone does not qualify as completed functionality. The Owner-approved [Milestone 2 requirements amendment](requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md) supersedes older conflicting GBM/stocktake/service wording.

**Status key:** **Verified implemented** = end-to-end scope for the stated boundary has appropriate passing tests. **Partially implemented** = a foundation exists, but workflow, integration, correction or acceptance is incomplete. **Planned** = no verified new-app implementation. **Blocked pending business decision** = cannot safely proceed without a rule/permission choice. **Deprecated or superseded** = legacy or earlier behavior must not be used as the new-system rule.

**Commercial architecture:** Core invariants are mandatory across tenants; identifier formats, tax, rates, permissions, costing thresholds, printer records, workflows and licence plans are tenant-configurable; AAMAZ settings live in AAMAZ seed/config data only. The per-business subscription model is approved, but billing and entitlements remain future capability. Decision-specific classification is in [DECISIONS_REQUIRED.md](requirements/DECISIONS_REQUIRED.md).

## Core Platform

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Business tenant, membership, invitations and user profile | None | **Partially implemented; local synthetic A1/A2 flows verified, hosted validation outstanding** | `businesses`, `business_memberships`, invitations and profiles are enforced in API/SQL. A1 is Owner-accepted for local development; A2 invitation and membership lifecycle has connected local browser/API evidence. New-business registration/onboarding and hosted sign-in acceptance remain unimplemented/unverified. |
| Role-group defaults and granular action permission | Membership | **Partially implemented** | Existing module/action checks plus additive market/purchasing grants. Do not treat role membership or a UI menu as post authorization. Complete a single permission matrix and end-to-end checks for every posting action. |
| Temporary access expiry, revoke and API/database enforcement | Identity, membership | **Verified implemented (foundation)** | Migration 011 and dedicated database/backend tests; full hosted Supabase/PostgREST transport remains unverified. |
| Business settings, GST/cost assumptions, effective-dated rates | Tenant | **Partially implemented** | `business_settings`, `business_rate_versions`; rate history and UI do not make invoice/BAS or stock valuation policies approved. |
| Tax jurisdiction rule registry and compliance monitor | Tenant identity, effective-dated rules, Mod 2 transaction evidence | **Partially implemented** | Migration 036 adds immutable jurisdiction rules, tenant registration profiles, separate warning policy, turnover evidence/coverage, immutable assessment snapshots and guarded activation. FastAPI/UI provide advisory Owner dashboard visibility. AU GST only; business transactions do not yet feed complete turnover evidence, and email/push notification delivery is not implemented. |
| Tenant-configured identifier types, aliases and atomic allocation | Core, module-registered identifiers | **Partially implemented** | Migration 034 adds tenant configs, sequence rows, immutable alias rows, RLS and guarded save/allocation RPCs. Targeted tenant/collision/replay tests pass, but independent concurrent allocation is untested. There is no controlled alias-change RPC: product SKU updates are rejected, the immutable trigger prevents superseding a current alias, and no identifier-change audit record workflow exists. Finish the append-only change model, API/admin configuration, concurrency and hosted tests. AAMAZ defaults remain tenant seed data only. |
| Append-only business and access audit | Tenant, authenticated actor | **Partially implemented** | Transactional audit on covered domains; not every future workflow has an event/reversal implementation yet. |
| Commercial subscription and module entitlements | Core identity, tenant security, module boundaries | **Planned — commercial architecture approved, implementation not started** | One per-business subscription; three enabled users included, additional enabled users billable and disabled users excluded. Core includes administration/permissions, basic product catalogue/simple costing, customers, basic reports and CSV import/export; essential shared dependencies are included. Optional modules/bundles, monthly/annual terms and Trial/Standard/Complete/Internal/Founding Partner classes. `module_key` is authorization scope, not a licence. Security and permissions remain independent of subscription status. Prices/discounts are configurable and provisional. |
| Secure `.MNEX` snapshots and general-purpose grant authority | Core identity, module catalogue, user permissions, audit, server/RLS authorization | **Planned — Owner-approved architecture design only; not implemented or activated** | Tenant-bound encrypted/signed snapshots; platform authority for paid, selected-module trial, time-limited full-access evaluation, custom-module and individually approved Founding Partner grants. Available to any individually authorized tenant; Smiddy's is not hard-coded. Exact modules, expiry and future-module treatment are explicit; a trial cannot become permanent automatically. See `requirements/MARKETNEXA_SECURE_LICENCE_MNEX_ARCHITECTURE.md`. |
| Emergency offline extension codes | Secure licence snapshots, registered installation keys, Support authorization, offline audit | **Planned and blocked pending CDR-20261117-001; not implemented** | Device/tenant/licence-specific one-time challenge/response; signed; subset of existing offline functions only; no new module/user permissions; preserve the 14-day standard verification limit. Extension duration, frequency and cumulative cap unresolved. |
| Subscription, trial, payment recovery and retention lifecycle | Core licensing | **Planned — approved policy, no billing implementation** | 14-day trial; 7-day failed-payment recovery; then 30-day read-only grace and 90 additional days inactive retention. Paid cancellation keeps normal access until paid-through, then the same grace/retention. Immediate prorated upgrades, period-end downgrades, renewal-only noticed price increases, renewal notices, historic pricing, duplicate-charge protection and audited legal-retention-aware deletion. Provider, timing details and legal-hold workflow remain open. |
| Internal and Founding Partner licences | Core licensing, agreement and tenant isolation | **Planned — commercial direction and secure grant design, no licence issued** | AAMAZ Internal. Founding Partner is an individually approved, non-transferable, written-agreement-bound grant available to any eligible business; Smiddy's is proposed, not an exclusive code path. Lifetime coverage is intended for MarketNexa-provided capabilities; third-party vendor charges excluded. Exact future-module scope, Workforce Management/Payroll inclusion and terms must be explicit. No access, equity or automatic access. |
| Deployment flexibility and customer-owned file storage | Core hosting, file handling, backup/restore | **Planned — proposed architecture only** | Future managed cloud app/PostgreSQL; optional Drive/OneDrive/equivalent for documents, exports and approved backup copies; optional self-hosted app with customer PostgreSQL after a separate design. File storage never replaces the transactional database. Provider, region, backup, update, support and licensing decisions remain open. |
| Tenant-isolated integration framework | Core identity, secret handling, audit, idempotency and source-event contracts | **Planned — proposed architecture only** | OAuth/API credentials and scopes, signed webhooks, idempotent events, retry/failure queues, external ID mappings, sync logs/reconciliation, per-connector enablement and read-only/write-enabled control. No connector is active; provider due diligence required before implementation. |
| Marketplace, terminal, shipping and POS equipment connectors | Core integration framework; Mod 2 orders/markets/POS | **Future optional capability; provider evaluation not started** | Candidate Etsy, Shopify, WooCommerce, eBay, Square Terminal, Stripe Terminal, shipping/label providers, barcode scanners and receipt printers. Evaluate APIs, fees, commercial permissions, region and limitations before commitment. |
| Social, file, email/calendar and accounting connectors | Core integration framework; Mod 4 social; Mod 6/7 accounting; Core files | **Future optional capability; provider evaluation not started** | Candidate Google Drive, OneDrive, Xero, MYOB, QuickBooks, email/calendar and approved social services. Customer storage carries files/exports/approved backup copies only; it is not the operational database. No external developer apps or live services connected. |
| External pilot tenant onboarding and two-business acceptance | Core tenant isolation, authorization, audit, module readiness | **Planned; onboarding gate** | A separate Smiddy's 3d Prints pilot is a business-plan target, not an existing tenant or access grant. Prove cross-tenant API/database denial and independent configuration with synthetic data before external onboarding; do not access/import partner data without explicit authorization. Commercial terms are tracked in the founding-partner plan and D-13. |
| Shared outbox, integration jobs, import/export framework, attachments/notifications | Core | **Planned** | No verified general implementation. |
| Backup/restore, retention and recovery verification | Core | **Planned** | Maintenance evidence is in legacy source; no verified new-app recovery drill. Module 8 is not a home for platform safety. |
| Administration theme/color preferences | Core UI | **Planned** | Optional later preference; whether per-user or shared business-wide is recorded as a future decision. Keep Module 8 unassigned. |

## Mod 1 — Production & Inventory

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Product catalog, tenant-scoped IDs, archive/history | Core | **Verified implemented (basic catalog)** | `business_products`; API/database and frontend tests. Full migration mapping and variants are separate work. |
| TPL viability estimate, save/edit/archive | Core, effective-dated costing rates | **Verified implemented** | Migration 032 and Python/PGlite/demo coverage; TPL is not sellable and has no stock effect. |
| Tenant-configured TPL → parent sellable identifier promotion, initial price and print/material slot spec | Core identifier engine, product catalog, price history | **Verified implemented for non-posting local workflow** | Migrations 033–034 and API/UI/demo promotion pass local tests. Hosted Supabase/PostgREST transport and stocktake composition remain unverified/not implemented. No opening balance or stock movement. |
| Child VAR IDs and actual color combinations | Core tenant identifier settings, parent product/TPL as configured | **Partially implemented** | Migration 035 adds tenant-specific suffix settings, alphabet sequence, normalized explicit options, immutable UUID, archive RPC, API and UI. PGlite verifies suffix 1–40, replay, tenant/role denial and no stock/journal. Printer profiles, shared option dictionaries and stocktake composition remain separate. |
| Variant physical inventory identity and aggregate reconciliation | VAR catalog, canonical physical items, stocktakes, market events | **Planned; approved requirement, not implemented** | The 10 Nov MarketNexa review supersedes the earlier universal parent-only on-hand rule. A physically distinguishable variant that a tenant chooses to track separately must map to its own canonical physical UUID/balance; variants may remain aggregated where the tenant chooses that mode. Never create a second parent balance for the same units. Quick aggregate counts cannot guess variant shortages; ambiguous discrepancies remain non-posting pending review/reconciliation. Migration 035 has no variant inventory link; migration 037 links products only. |
| Explicit variant options and valid combinations | Core tenant identifier settings, parent product | **Partially implemented** | Migration 035 stores explicit normalized option combinations and stable variant UUIDs; no Cartesian generation. Shared dictionaries are optional future capability. |
| Variant price inheritance/override and historical snapshot | Parent and variant, price versions, POS | **Planned; technical precedence open** | Requirement permits inherited parent price or variant override. Selected variant must be retained in sale snapshots. Existing parent-price workflow does not prove variant price history. See D-35. |
| Variant-specific recipe/material/component configuration | Variant, immutable recipe versions, Mod 3 jobs | **Documented requirement; not implemented** | Same parent/base recipe with sparse ingredient/material/component and quantity differences; materially different process uses a separate manufacturing configuration. Recipe precedence, revision pinning and exact override representation remain open. See D-35/D-36. |
| Equipment template → vendor equipment → operating setup → manufacturing operation | Core tenant permissions, Mod 1 product/recipe, Mod 3 equipment and scheduling | **Documented requirement; not implemented** | Existing AAMAZ printer settings/maintenance do not establish a universal capability model. Templates never imply safety approval; each tenant configures equipment and operating setups. Product/task eligibility, measured machine time/material/waste/yield, maintenance and staff constraints remain. |
| Configurable product cost estimate and suggested/manual price | Business rates, product/tax class | **Partially implemented** | Batch costing, TPL estimate, price versions and configurable rates exist. Actual BOM/run costing, failure yield, pack conversion and imported price reconciliation are incomplete. |
| Recipe/BOM catalog with versions and units | Products/components | **Partially implemented** | Versioned recipe catalog and draft plan references; no production execution/consumption. Validate component types, conversions, nested builds and cycle handling before use. |
| Stock balances and immutable movement ledger | Stock-tracked product/unit | **Partially implemented** | `business_stock_control`, `business_stock_movements`, adjustment/reversal and order paths. No general location/lot/cost-layer/production ledger. Some posting settings remain off. |
| Shared physical inventory identity and commercial product links | Core tenant identity, explicit units, Mod 1 products | **Verified implemented locally (synthetic only)** | Migration 037 creates tenant-scoped UUID items, aliases products to one item, and keys balance/movements/orders/stocktakes/market reservations and approved sales by item. API link action is Owner/Admin + module-authorized; Stock Control shows aliases. 28 PGlite assertions include tenant separation, idempotency, audit rollback, negative denial, corrections, shared source-path reconciliation and fail-closed legacy-unit preflight rollback. No valuation method/cost ledger was added; existing TPL/product estimates remain unchanged. Hosted PostgreSQL/PostgREST and concurrent-session tests remain. |
| Reservation, backorder and fulfilment | Mod 2 orders; product supply type | **Partially implemented** | Approved AAMAZ rule accepts orders above available stock, reserves available quantity atomically, creates linked production/purchasing demand, never auto-releases/expires, and deducts only at fulfillment. Existing reserve/fulfil/cancel foundation needs concurrency, demand linkage, cancellation and end-to-end acceptance. |
| Stocktake review/post | Stock control, actor permissions | **Partially implemented** | Selected-line, revision-protected workflow; configurable Full/Products/Supplies profiles and common reopen/correction are not built. |
| Tenant stock locations and transfers | Core tenant; Mod 1 inventory | **Partially implemented; local synthetic API/DB acceptance** | Forward migration 038 adds one default plus tenant-managed additional locations, per-location balances, transfer request/review/post, audit and correction. Only Owner/Admin may create/rename/deactivate; Staff/Manager database denial is tested. Authorized staff with action grants may view and submit transfer requests; only Owner/Admin may approve/post. Total is preserved. Hosted Supabase and independent-session PostgreSQL concurrency remain unverified. |
| Barcode printing and Avery-compatible sheet | Tracked products | **Verified implemented (print-only)** | Code 128 exact SKU and A4 L7160 layout tested. Physical alignment/scanner/printer fit is unverified; printing has no stock effect. |
| Multi-stage production, quality, rework and safety-first scheduling | Equipment, versioned recipes, components/material stock, authorization | **Documented requirement; not implemented** | No verified job/stage execution, actual issue/output, yield/scrap/rework ledger, failure taxonomy, safe eligibility scheduler, or maintenance/operator constraints. Rework requires Owner/Admin approval; recommendations never start equipment. |

## Mod 2 — POS & Business Transactions

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Customer and supplier directories | Core | **Verified implemented (basic master data)** | Tenant-scoped CRUD/audit; customer privacy rules and full workflow remain subject to later invoice use. |
| Supplier catalog and pack/unit mapping | Suppliers + products | **Verified implemented (catalog only)** | Exact conversion snapshots; it does not create PO, price, receipt, AP or stock. |
| Sales order capture/history | Customers + products | **Partially implemented** | Quantity-only orders, pagination, reserve/fulfil; no invoice/payment lifecycle or complete online checkout. |
| Market event creation and reservation | Mod 1 stock | **Partially implemented** | Migration 030; Owner/Admin or explicitly Owner-granted action; reserves available quantity without changing on-hand. Synthetic DB tested; feature gates off. |
| Pending market sale entry and review | Market event + product | **Partially implemented** | Manager/Staff entry; separate Owner/Admin approval before movement; single Owner self-approval exception. API/DB synthetic tests pass, but no live posting. |
| Market event closeout: sales/cash/EFTPOS/fees/variance | Event, sales | **Partially implemented** | Migration 031 and UI; immutable, non-posting reconciliation; synthetic DB tested. Reopening/correction and hosted integration remain. |
| Products, Services, Bundles & Offers checkout | Mod 1 shared inventory; Core tenant configuration; Mod 6/7 later | **Planned** | Shared checkout with typed component lines. Bundle/product stock follows configured fulfilment once; service consumables follow service rules; discounts create no movements. Gift cards/vouchers require separate stored-value/entitlement records and remain disabled pending D-33 policy approval. |
| Returns, voids, resellable inspection | Sale and stock | **Planned** | Owner/Admin review; restock only after inspected resellable disposition. Separate financial/tender correction. |
| Purchase order, approval, partial receipt | Supplier catalog, purchasing grants, stock | **Partially implemented** | Additive create/approve/receive access and procurement planning drafts exist. No complete transactional PO/receipt endpoint/schema in current branch. AAMAZ exception approver is Owner; exception handling must be tested before enablement. |
| Supplier bill three-way matching | PO, accepted receipt, supplier bill; Mod 6/7 treatment | **Planned** | AAMAZ policy is resolved: match all three; Owner approves price/quantity/freight/tax differences before payment/posting. No bill/AP workflow. Valuation, landed-cost and GST remain accountant-gated. |
| Invoices, customer payments, credits/refunds | Orders, customers, Mod 6/7 contracts | **Blocked pending business decision** | No new-app workflow. Needs invoice review/send authority, recognition/tax rules, partial payment, clearing and refund policies. |
| Operational bank import/matching | Market/POS tender and Mod 6 handoff | **Planned** | No verified bank feed/import/reconciliation implementation. No paid connector. |
| Universal Services Engine and consumable usage | Mod 2 service sale/fulfilment; Mod 1 canonical stock and Stock Control; Core permissions/audit | **Not implemented** | Tenant services support zero/multiple shared inventory consumables with mixed capture timing. POS sale creates revenue once; consumption is a separate approved stock event. AAMAZ GBM is a saved-stocktake service profile; no machine, ball, prize handover or token custody fields are mandatory. D-08/D-18 policy approved; D-11 architecture approved, detailed financial policies remain. |

## Mod 3 — Production Automation

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Production plan drafts tied to recipe version | Mod 1 recipe | **Verified implemented (draft only)** | `business_production_plan_drafts`; creates no stock or journal. |
| Printer registry, materials, capacity, maintenance schedule | Mod 1 catalog/configuration | **Planned** | Legacy printer list is evidence only; keep printers and capabilities business-configurable. |
| Smart print queue, roster-aware schedule and dispatch | Mod 1 production + optional Mod 2 order signals | **Planned** | Approved D-16: automatically schedule only approved jobs into eligible slots; never start a printer or override confirmed commitments without authorization. Scheduler, machine capabilities and audit tests remain. |
| Start/pause/complete/fail/requeue and actual yield | Production authorization + stock ledger | **Planned / posting-gated** | Actual consumption, successful yield, failures and linked retry drafts must be recorded; retries require approval before release. Valuation remains accountant-gated; no execution verified. |

## Mod 4 — Social Intelligence & Trends

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Social CSV staging/import, raw batch hash and replay safety | Core file/import framework | **Planned** | Legacy importer supports Facebook Daily/Lifetime shapes; new app importer not implemented. Approved AAMAZ policy: metrics only, exclude private messages/contact details, retain source data 12 months and require Owner approval. Test sanitized export compatibility, access and retention before live import. |
| Product attribution, score, trends and forecasting | Mod 1 catalog; approved Mod 2 signals if used | **Planned** | D-10 sets tenant-selected comparison periods (no fixed default), separate Daily/Lifetime, separate volume and rate, preserve historical weights and treat missing metrics as unknown. Exact composite formula remains open; metrics remain advisory. |
| Human approval and controlled insight export | Core audit, Mod 4 data | **Planned** | Preserve source, reviewer, version and reason; no direct stock, sale, purchasing, print or financial write. |

## Mod 5 — Purchasing Automation

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Procurement plan drafts | Mod 1 stock + Mod 2 supplier catalog | **Verified implemented (draft only)** | Planning draft snapshots supplier/product/unit conversions; no PO, supplier price, receipt, stock, AP or accounting effect. |
| Reorder forecasting and supplier recommendations | Mod 1 stock signals + Mod 2 PO history | **Planned** | Confidence, on-hand/reserved/incoming, lead times and minimum quantities must be visible. |
| Convert approved recommendation into Mod 2 PO | Existing Mod 2 PO workflow | **Planned** | Must create one Mod 2 PO record; never duplicate purchasing. Human approval remains required. |

## Mod 6 — Accounting & Financial Reports

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Business-configured chart of accounts | Core business + accountant setup | **Verified implemented (draft configuration)** | Tenant-scoped, no seeded account codes. |
| Balanced journal drafts, immutable revisions and void | Account catalog + permission checks | **Verified implemented (draft only)** | No posting RPC, `posted` status or GL balance. Corrected drafts preserve history. |
| Integrated accounting system: event bridge, posted GL, AR/AP, bank reconciliation and statements | Approved Mod 2 events + accountant policies | **Architecture approved; implementation partial / posting gated** | D-11 requires complete Xero-style accounting in Core architecture. Account catalog and journal drafts exist; posted ledger, AR/AP, bank matching and statements do not. D-05/D-06B/D-07 policy decisions still gate financial/tax postings. |
| P&L, balance sheet, cash flow, trial balance and close | Posted ledger | **Planned** | A draft journal screen is not a functioning financial report. |

## Mod 7 — GST & BAS

| Feature | Dependencies | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Tax registration profile and Australian GST turnover monitor | Core tenant/config/audit; Mod 2 source events | **Partially implemented** | Tenant-specific status, verified effective dates, entity/group/activity fields, separate configurable warning threshold and immutable assessments. Uses current/projected AU 12-month turnover definitions and exclusions; dashboard alerts cannot activate tax. Evidence ingestion and AAMAZ entity/group/activity confirmation remain; outbound notifications are not implemented. Identical-snapshot POST retry is idempotent in storage but the API incorrectly reports `snapshot_persisted: false`; needs a retry regression and fix. Other jurisdictions are extensible but not implemented. |
| Effective-dated GST setting and product tax classes | Core configuration + Mod 1 product | **Partially implemented** | Rates/history and price snapshots exist; use is not a complete transaction tax engine. |
| Tax calculation and transaction snapshot | Approved Mod 2 transaction + Mod 6 journal contract | **Blocked pending business decision** | Confirm basis, line/document rounding, tax attribution and tax invoice rules with accountant. |
| BAS workpapers, period reconciliation and review | Mod 6 posted ledger + tax-coded events | **Planned / decision-gated** | No filing/lodgement or ATO connector. Confirm reporting basis, period and review workflow. |

## Module 8

**Unassigned.** No features or package license should be added here. Platform audit/security/backup remain Core. Theme preferences are parked pending a Core preference decision.

## Register links

- Roadmap and milestones: [MASTER_DEVELOPMENT_ROADMAP.md](MASTER_DEVELOPMENT_ROADMAP.md)
- Approved decisions and unresolved rules: [BUSINESS_RULES_REGISTER.md](BUSINESS_RULES_REGISTER.md)
- Existing/proposed data structures: [DATABASE_ARCHITECTURE.md](DATABASE_ARCHITECTURE.md)
- Legacy source mapping: [LEGACY_MIGRATION_MATRIX.md](LEGACY_MIGRATION_MATRIX.md)
- Test evidence and acceptance: [TEST_AND_ACCEPTANCE_REGISTER.md](TEST_AND_ACCEPTANCE_REGISTER.md)


## MarketNexa Phase 0 cross-lifecycle status

See [MARKETNEXA_PHASE_0_AUDIT.md](MARKETNEXA_PHASE_0_AUDIT.md) for feature-level evidence and dependencies. These rows extend the module-owned matrix; no whole module is thereby complete.

| Capability | Owner | Status |
| --- | --- | --- |
| Manual market discovery/calendar, applications, submissions, bookings | Mod 2 | **Not implemented in the new app.** Legacy has provider and booking/application metadata plus an Accepted-booking gate for event creation; no equivalent lifecycle exists in the new app, and electronic submission/document/deadline workflow is not evidenced in the legacy code. New-app market records are POS/reconciliation events. Depends on Core tenant access, permissions and audit only; independent of shared inventory, but requires separate milestone authorization. |
| Supplier/item catalog and unit mapping | Mod 2/1 | **Partially implemented.** Masters exist; PO, partial receipts, bills/AP and payments do not. |
| Raw materials, components, finished/resale goods and stock | Mod 1 | **Partially implemented; requires generalisation.** Shared item identity and one balance per tenant/item are locally implemented. General item classes, locations, actual valuation, supply classification and VAR composition remain. Resellers must not need equipment. |
| Universal Cost Library, units and reusable Pricing Profiles | Mod 1/Core config | **Partial / not implemented.** Dated rates and TPL cost exist; reusable definitions, conversions and profile versions do not. |
| Equipment registry, product eligibility and per-machine time/material/waste/yield | Mod 1/3 | **Not implemented.** |
| Preferred Machine First, production approvals and smart queue | Mod 3/Core | **Documented/design only.** Planning drafts exist; no scheduler or execution. |
| Purchasing/replenishment queue | Mod 5 recommendation; Mod 2 owns PO | **Partially implemented as drafts.** No PO conversion or forecast engine. |
| Market prep, POS, reconciliation | Mod 2 + Mod 1 | **Partially implemented.** Reservation, pending sale/review and non-posting closeout are locally tested; full preparation, shared stock, hosted E2E and correction workflow remain. |
| Social imports, online presence, trends and forecasts | Mod 4 | **Not implemented in new app.** Legacy source is evidence only. |
| Customer/online/retail orders | Mod 2 | **Partially implemented.** Order reservation/fulfilment foundation only. |
| Posted accounting/P&L and GST/BAS | Mod 6/7 | **Partially implemented / decision-gated.** Journal drafts and AU advisory monitor exist; no posted ledger, financial statements or BAS. |
| Commercial subscriptions, billing and entitlements | Core | **Not implemented.** Architecture approved in D-13; `module_key` is authorization scope, not a commercial entitlement. No billing, activation or payment functionality is enabled. |

**Commercial classification:** Core identity, tenant isolation, API/database authorization, exact arithmetic, atomic idempotent audit, licensing/permission separation, PostgreSQL transaction authority, connector secret isolation, signature validation and no duplicated stock/revenue are invariants. Rates, units, profiles, equipment, GST, identifiers, thresholds, roles, workflows, licence plans, provider connections and sync scopes are tenant-configurable. AAMAZ values are tenant defaults only. External integrations, customer storage connectors, self-hosted deployment, offline POS, advanced forecasts and subscription billing are future optional capabilities.

## Owner addendum — service, shared inventory and scheduling requirements

| Feature | Owner / dependencies | Status | Evidence / decision gate |
| --- | --- | --- | --- |
| Shared physical inventory for retail, online, markets, bundles, GBM, services and production | Mod 1 / Core; Mod 2 source events; Mod 3 actual consumption | **Verified implemented locally for existing stock write paths; broader source workflows remain partial** | Migration 037 provides one tenant item UUID and canonical balance/movement identity; multiple commercial products link explicitly. Existing order reservation/fulfilment, market allocation/approval, stocktake and adjustment RPCs resolve the shared item. No cost valuation was selected or implemented. No source workbook mapping/live backfill. |
| Reusable Custom Stocktake Builder and location scopes | Mod 1; Core permissions/audit | **Templates designed only; selected-product sessions partial; location/transfer foundation implemented locally** | Migration 038 provides tenant locations and transfers; only Owner/Admin manage locations or post transfers, with API/PGlite permission coverage. Template scopes for products/supplies/consumables/categories/groups/locations, reuse/versioning and D-18 count approval remain unimplemented. |
| Service usage and count reconciliation | Mod 2 service events; Mod 1 stocktake/movements | **Designed only** | Count usage after known inflows, direct POS/bundle issues, transfers, returns, prior service use and closing count. Matching service quantities are evidence, not proof. Unattributed differences require Owner/Admin approval with mandatory comment; post as one inventory adjustment or explicit service use. D-08 policy is approved; implementation remains. |
| General service catalogue, pricing and recipe/consumable usage | Mod 2 service transaction; Mod 1 item/movements; Mod 3 equipment when required | **Not implemented** | One paid service event owns revenue; service consumptions are separate from product sales. Tenant-configurable price, labour, equipment, multiple consumables, expected/actual usage and cost. |
| Market closeout sections for products, services, consumables, tender, fees and variances | Mod 2; shared inventory / Mod 1; reporting / Mod 4 and Mod 6 | **Partially implemented for product/tender closeout; service sections are planned** | Close references source service transaction and never rebooks revenue; explain variance without fabricated inventory. |
| General equipment eligibility and operator-aware scheduler | Mod 3 + Mod 1 product/process data; Core policy | **Documented/design only** | Tenant-defined capabilities, eligible products/tasks, machine-specific duration/material/waste/yield, Preferred Machine First, roster, maintenance and approved fallback. AAMAZ 56-day roster is tenant configuration. |
| Sales-versus-service demand and market service profitability reports | Mod 4 read model + Mod 1/2/3 source facts | **Not implemented** | Separate direct product sales from service usage and actual consumable cost; both may contribute to physical replenishment demand. Forecast stays advisory. |

## Owner-approved architecture review status — 10 Nov 2026

The approved requirements below are not implementation claims. See the acceptance register and D-34–D-42 for gates.

| Feature | Owner module / dependencies | Current status | Evidence / remaining work |
|---|---|---|---|
| Guided product setup with optional components and variants | Mod 1; Core tenant config | **Partially implemented** | Product/TPL and explicit VAR catalog exist. Vendor-friendly draft setup with component decision and incomplete recipe is not verified end to end. |
| Nested reusable components and subassemblies | Mod 1/3; canonical inventory | **Partially designed** | Recipe catalog and plan drafts exist. Need cyclic graph prevention, shared component balances, missing-component production suggestions and actual consumption. |
| Variant-specific physical balances | Mod 1; Core UUID identity; stocktake/POS | **Planned, approved requirement** | Migration 035 VAR rows have no inventory UUID; migration 037 links product rows only. Need tenant-selected aggregate/per-variant mode, mapping/conversion, no duplicate parent/child units and Quick-count reconciliation. |
| Variant price, recipe, availability and replenishment | Mod 1; Mod 2 POS; Mod 3 jobs; Mod 5 queues | **Documented; not implemented** | Inheritance/override versioning, job pinning, tracked/made-to-order/trial states and per-location targets remain. |
| General units, pack conversions and Cost Library/Pricing Profiles | Mod 1, Core rates/units | **Partial foundations** | Effective rates, TPL costing and some supplier conversions exist; universal dimensions, precision/conversion snapshots and shared-batch allocation do not. |
| General equipment and multi-stage operations | Mod 3; Mod 1 products/recipes/materials | **Documented only** | Existing printer-related settings do not prove Template→Vendor Equipment→Operating Setup→Operation, eligibility, stage actuals, or safety constraints. |
| Quality, failure reasons and approved rework | Mod 3; stock/recipe/jobs | **Not implemented** | Need accepted/rework/scrap/pending quantities, reasons, exact shortfall recovery, immutable audit and quality reporting with sample sizes. |
| Safety-first Preferred Machine First scheduler | Mod 3; Core permissions; equipment/staff/maintenance | **Not implemented** | Advisory suggestions only; safety/maintenance/commitments override optimization; no physical auto-start. |
| Trial lifecycle and replenishment recommendations | Mod 1/3/5; Mod 4 read models | **Documented only** | New→Learning→Established, both unit and cost caps, independent stock availability/replenishment, min/max and expiring override are not implemented; formulas remain open. |
| Three-mode Full/Quick/Custom stocktake | Mod 1; locations, variants, audit | **Partial selected-line foundation** | Reusable templates and approval not implemented. Full/custom count configured identities; Quick aggregate variance cannot be guessed across VARs. |
| Reporting for direct sales and service consumption | Mod 4; Mod 1/2 source events | **Not implemented** | Separate retail quantity/revenue from service usage/cost; both can inform total physical demand. Social/forecast records remain advisory with provenance. |

### D-06 correction acceptance status

The Australian monitor remains **partially implemented**. The source review found two uncovered issues: duplicate assessment POST can report `snapshot_persisted: false` after locating the existing snapshot, and SQL guards use database-session `CURRENT_DATE` while API checks use tenant-local date. See the Phase 0 audit and test register. No tax activation is approved by these changes.

## Autonomous validation status update — 10 November 2026

This table supersedes earlier Stage 1 status wording. Local testing does not mean production acceptance.

| Feature | Owner | Dependencies | Current status | Evidence and remaining decisions |
| --- | --- | --- | --- | --- |
| Canonical shared physical inventory identity | Mod 1; Core owns tenant identity/security | Tenant UUIDs, explicit units, product mapping | **Verified implemented locally (synthetic only)** | Migration 037 and existing stock RPCs use immutable inventory item UUIDs. 28 PGlite identity assertions pass; historical TPL/SKU/VAR/pricing identities remain. No live mapping. Hosted Supabase/PostgREST remains unverified. |
| Tenant stock locations and approved transfers | Mod 1; Mod 2 consumes allocation interfaces | Canonical item identity, Owner/Admin permissions, audit | **Partially implemented; local Stage 1 validation passed** | Migrations 038–039, API, Stock Control UI, 50 PGlite assertions and independent PostgreSQL races. One default location per tenant; locations are Owner/Admin managed; granted staff may submit transfers; Owner/Admin posts. Hosted RLS/transport remains a release gate. |
| Order and market stock reservations by location | Mod 1 authoritative availability; Mod 2 order/market source records | Canonical item, location balances, shared reservation accounting | **Verified locally for tested flows; production acceptance pending** | Migration 039 checks the selected default location and combines outstanding sales-order and market commitments before reservation. Independent PostgreSQL competing reservation tests passed. Other locations and user-selectable fulfillment locations are not implemented. |
| Stocktake templates, variant reconciliation and correction | Mod 1 | Location balances, D-34 variant mode, approved D-08/D-18 rules | **Planned; design prepared only** | Full/Quick/Custom specifications and proposed migration/API stages are in the latest handover and roadmap. No Stage 2 migration or workflow is implemented. D-34 and separate Stage 2 authorization remain gates. |
| Synthetic costing demo baseline | Mod 1 demo only | Effective-dated synthetic rates | **Verified demo behavior** | Seeded rates are effective from 2026-01-01 so dated sample estimates can resolve historical rates. Demo tests pass 8/8. No real tenant price/rate data is changed. |

The checked local regression set: 336 Python tests passed; full database PGlite suite exited 0, including 28 shared-identity and 50 location/transfer assertions; frontend build passed; barcode 7/7 and demo 8/8 passed; lint exited 0 with existing React hook/effect warnings. Independent PostgreSQL coverage and the hosted validation limit are detailed in the test register and current handover.

## Stage 2 implementation status — 16 November 2026

| Feature | Owner | Dependencies | Status | Evidence and remaining work |
| --- | --- | --- | --- | --- |
| Parent-selected aggregate or variant tracking | Mod 1; Core tenant security | Canonical physical identities, variants, locations | **Partially implemented** | Migration 041 and PGlite enforce one active tracking mode per parent and create canonical variant identities. Unsafe switches with balances/history fail closed. Non-posting conversion preview, exact per-location reconciliation and safe conversion remain missing. |
| Full/Quick/Custom stocktake sessions | Mod 1 | Locations, tracked identities, permissions | **Partially implemented** | Migrations 040–043; 29 workflow checks in PGlite cover Full, Quick, Custom, versioned template reuse, discrepancy reconciliation, submission, approval/rejection, stale conflict/recount, posting and closure. No independent PostgreSQL race evidence. |
| Stocktake template management | Mod 1 | Tenant isolation, immutable revisions | **Partially implemented** | Create/revise/archive API and UI; sessions preserve their selected revision. Explicit duplicate action and UI selection for variant/category/item-class scopes remain incomplete. |
| Stale stocktake protection | Mod 1 | Movement revisions, reservations, location balances | **Partially implemented** | Posting rechecks location revision and reservation quantity; migration 044 lets Owner/Admin return stale reviewed evidence for a new immutable submission. UI/API stale visibility for reservation-only changes and independent concurrent writer tests remain. |
| Linked stocktake corrections | Mod 1 | Posted stocktake history, immutable movement ledger | **Planned / incomplete** | Header contains correction reference field, but no correction-creation RPC/API/UI or linked compensating stocktake flow is implemented. |
| Stocktake browser interaction tests | Mod 1 | Backend API, authenticated test harness | **Not implemented** | Build passes, but no dedicated browser-level Stocktakes flow test exists. |

## Current Stage 2 continuation status — 16 November 2026

This addendum supersedes the Stage 2 rows immediately above where they said conversion, linked correction workflow or browser tests were not implemented.

| Feature | Owner | Dependencies | Current status | Evidence / remaining work |
| --- | --- | --- | --- | --- |
| Tracking-mode conversion | Mod 1; Core tenant authorization | Variant identities, location balances, reservation and transfer ledgers | **Partially implemented; synthetic PGlite/API/UI coverage** | Migration 045 adds preview and atomic Owner/Admin conversion. Exact per-location allocations are mandatory; reverse conversion rolls up existing balances. Preview and execute block reservations, pending transfers, active stocktakes, shared physical identities and inconsistent totals. 14 PGlite assertions pass. No independent PostgreSQL concurrency or valuation workflow is included. |
| Posted-stocktake correction | Mod 1 | Closed posted source, immutable movements, current stock/reservation check | **Partially implemented; synthetic PGlite/API/UI coverage** | Migration 046 creates a correction recount linked to original stocktake lines/movements. Original evidence is immutable; one correction may post per original movement; retries/stale conflicts roll back. UI can start a linked correction from closed history. 14 PGlite assertions pass. |
| Aggregate stale feedback | Mod 1 | Variant/location/global revisions and reservation snapshot | **Verified locally for mocked/read-model paths** | FastAPI compares current aggregate-observation variant revisions and reservations; Quick stale state disables approval and offers return for recount. Backend regression passes. Hosted PostgREST read permissions remain unverified. |
| Stocktake browser workflows | Mod 1 | React stocktake UI; synthetic API/Auth fixtures | **Partially verified (mocked browser only)** | Playwright passes 7 cases for Full/Quick/Custom, Staff submission, Admin approval/post/close, Owner recount/reject, stale Quick feedback, Staff denial and correction start. The browser suite does not exercise the real FastAPI/Supabase stack. |

Stage 2 is **not formally accepted** until requested independent-connection PostgreSQL races (posting, adjustments, reservations, transfers, recount and corrections) have passed and the Owner reviews the local result. Hosted Supabase remains a separate release gate. No Stage 3 work is authorized.

## Local PostgreSQL acceptance evidence — 16 November 2026

The previous database-concurrency blocker is resolved for the local synthetic Stage 2 slice: PostgreSQL 17.12, exact target \`127.0.0.1:5432/marketnexa_stage2_test\`, migrations through 048, 43/43 full concurrency checks, and five correction-race repeats (40/40). This verifies independent local database sessions and the listed Mod 1 flows only. Hosted Supabase/PostgREST, live data, production posting and Stage 3 remain unverified or unauthorized.

### Owner acceptance preview status — 16 November 2026

| Feature | Owner | Dependencies | Current status | Evidence / remaining work |
| --- | --- | --- | --- | --- |
| Stage 2 Stocktakes owner walkthrough | Mod 1 | Synthetic catalog, role workflow, local browser | **Partial — browser-local simulator only** | `frontend/src/lib/stocktakeDemo.ts` provides local synthetic state and `Stocktakes.tsx` exposes a role-switchable UI preview. Playwright exercises the visible demo. It is not wired to FastAPI, Supabase Auth/PostgREST or PostgreSQL; the roles are not accounts. Connected API/database acceptance remains a separate environment task. |


## Administration foundation review — 16 November 2026

| Feature | Owning module | Current status | Evidence / dependency |
| --- | --- | --- | --- |
| Business identity and profile fields | Core Administration | **Partially implemented** | Migration 001 stores legal/trading names, country, currency and timezone. BusinessSettings UI/API does not expose these fields; displayed AUD/Perth values are hardcoded. Authenticated clients have SELECT, not UPDATE, on businesses. |
| Contact, address, invoice defaults | Core Administration | **Partially implemented** | Migration 002, migration 036, backend/main.py and frontend/src/components/BusinessSettings.tsx support ABN/contact/address/invoice prefix/due-days/notes. |
| GST registration safety | Core / Mod 7 | **Partially implemented; registration remains disabled by default** | Migration 036 changes defaults to unregistered and provides effective-dated monitoring; alerts do not activate tax. Verified registration evidence and complete transaction source data remain gates. |
| Country and administrative regions | Core Administration | **Planned** | No verified country/region selector or Australian states/territories list found in the inspected settings UI. |
| Persistent tenant logo | Core Administration | **Planned** | No business-logo upload/storage flow or tenant logo metadata found in application source. Storage API is not running in the stopped environment. |
| User membership listing and permission administration | Core Administration | **Partially implemented; A2 LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING** | Owner formally accepted the connected local synthetic A2 evidence on 17 Nov 2026. Owner/Admin can list; only Owner invites and mutates roles/access; Staff cannot enumerate users. Hosted validation remains outstanding. |
| Shared templates and business documents | Core + source-owning module | **Planned** | Invoice prefix/due-day/note fields are settings only. No common template revision, document snapshot, renderer, numbering allocator or private generated-file system found. Depends on later Mod 2 sources and tax/accounting gates. |




## A1 implementation evidence — 16 November 2026

| Feature | Owning module | Current status | Evidence / remaining gate |
| --- | --- | --- | --- |
| Editable legal/trading names, ABN, business contacts, address, country, region, currency, timezone and invoice defaults | Core Administration | **Implemented; local automated verification passed** | FastAPI GET/PATCH uses the joined existing profile rows; migration 049 provides an atomic Owner/Admin RPC and audit event; BusinessSettings UI exposes the fields. Needs connected local browser acceptance. |
| Australian region and ABN validation | Core Administration | **Implemented; local automated verification passed** | AU subdivisions use ACT/NSW/NT/QLD/SA/TAS/VIC/WA; international regions remain free-form. ABN checksum is verified when supplied; ABN remains optional. |
| Explicit GST registration | Core / Mod 7 | **Existing separate guarded workflow preserved** | General profile PATCH excludes GST fields; migration 049 rejects unknown tax activation keys. Registration activation remains in the verified tax-monitor path only. |
| A1 business-profile audit | Core Administration | **Implemented; connected Owner API verification partial** | The connected Owner audit API returned changed-field names without profile values. Full browser audit review is blocked by mixed-content local profile data; see the latest acceptance addendum in TEST_AND_ACCEPTANCE_REGISTER.md. |
| New-business registration/welcome wizard and resumable onboarding | Core Administration | **Not implemented; intentionally outside A1** | Existing onboarding endpoint accepts invitations after authentication; no new-tenant creation flow was found. Needs separate design/security approval. |
| Business logo upload | Core Administration | **Planned; outside A1 authorization** | No Storage service or logo workflow added. |
| Shared business-document templates | Core + source-owning module | **Planned; outside A1 authorization** | No invoice/quote/statement/receipt/credit-note renderer or document lifecycle added. |

## Six-workstream source coordination — 17 November 2026

| Feature | Owner | Dependencies | Current status | Evidence / remaining work |
| --- | --- | --- | --- | --- |
| Reviewed private source handover, issues and stacked draft PRs | Core Platform | Private remote verification, path-level source review, isolated tests, domain-owner review | **Partially implemented** | `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md` and `docs/MARKETNEXA_CODEX_TASK_BOARD.md`; PRs #32, #33 and #35 are drafts and unmerged; issue #34 tracks cross-module contracts; issue #36 tracks C3 Support. C3/C1 dirty work remains unpublished. C5 implementation remains authorization-gated. |
| Independent QA queue and source-specific QA outcomes | Core coordination + Codex 6 QA | Published commit, declared schema baseline, independent synthetic tests and linked issue/PR evidence | **Partially implemented** | QA findings for PR #33, PR #35 migration 049 provenance and C3 source boundaries are published. Task Board defines QA-01–07 and changed-SHA retest rules. No six-session execution, automated scheduling, full-chain QA, hosted validation or QA pass for the board package is claimed. |

### A1 connected acceptance status — 16 November 2026

Migration 049 and connected Owner API checks succeeded against the preserved local project. A1 remains **not accepted**: local AAMAZ profile data was not wholly synthetic, the test restore returned HTTP 422, Admin/Staff identities are absent, and browser acceptance was stopped. Do not run further writes against that profile until the Owner approves a recovery plan.

## Owner-approved updates — 17 November 2026

- **A1 Business Profile & Settings:** LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING. The earlier paragraph about a blocked restore describes the preserved mixed-content original AAMAZ local profile; it remains a separate recovery issue and does not invalidate the independent two-tenant synthetic acceptance.
- **A2 Users & Permissions:** LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING. This supersedes the 17 Nov “Owner review pending” wording. No hosted or production validation is implied.
- **Business data export/restore:** **Planned, architecture approved; not implemented.** Core capability, tenant-scoped, versioned, encrypted export/import of one business's data and associated business files. Exclude application software, server configuration, authentication secrets and all other tenants. Dependencies include file/object storage, manifest/schema compatibility, encryption/key custody, restore validation, identity mapping and controlled cutover. No live backup/import has run.
- **Local-to-hosted pilot migration:** **Planned, not implemented.** AAMAZ Creations and Smiddy's 3d Prints may later run independent local installations and migrate business data only to each business's own hosted tenant. Smiddy's data has not been accessed; neither pilot has been installed. Full offline operation is unverified.
- **A3 persistent tenant logo:** remains **Planned**; readiness work only, pending separate stage authorization and a selected private local/hosted storage approach.
- **Workstream ownership:** Codex 5 is designated owner for Inventory & Stock Control; readiness assessment is in progress and implementation is not authorized yet. Codex 3 remains Help & Support, operator console, monitoring and recovery. This assignment does not change module ownership or authorize inventory code changes.

## Migration-package compatibility correction — 17 November 2026

The shared physical inventory behavior is locally verified only against C1's dirty candidate migration 037. A separate synthetic replay using the committed PR #32 version and an existing legacy movement fails at the metadata backfill because the append-only movement trigger rejects updates. The candidate adds a trigger-aware metadata-only backfill, but it is an unpublished edit to a migration already in Git history. Therefore the implementation remains locally evidenced while the published source package is **blocked for upgrade compatibility and independent QA**. No downstream module may treat PR #32 as migration-ready for populated legacy history.

## Shared physical inventory migration status — 17 November 2026

The shared physical inventory feature remains **implemented locally; published migration compatibility correction awaiting independent QA**. PR #32 now contains correction commit `d63fff023518d22fc915bd96974d6c54f7ae76e8`; synthetic checks verify historical row preservation, audit preservation, trigger rollback/restoration and successful backfill. This does not make unpublished location/stocktake migrations 038–048 part of the published baseline, and it does not authorize stock posting, merge or deployment. Migration 049 remains source-unverified.
