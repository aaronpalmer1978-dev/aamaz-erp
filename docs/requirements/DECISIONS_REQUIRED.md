# AAMAZ ERP — Decisions Required

Updated 17 November 2026 (Australia/Perth). This file remains the active technical/business decision list; the Owner-approved MarketNexa Requirements & Decisions Library at PR #39 exact head f4f9e78337343c4b6839e35a039a34835512cdd9 is the authoritative approved policy reference for its stated scope ([approval comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040)). Do not reopen those approved rules because implementation details remain open. CDR-20261117-001 remains Awaiting Owner in the canonical [shared CDR register](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/codex/marketnexa-requirements-library-20261117/docs/requirements/library/CODEX_DECISION_REQUESTS.md); this reference does not duplicate or resolve it. PR #39 still has two non-blocking Low documentation corrections assigned to its owner.

## Evidence reviewed

- The complete [AAMAZ modular ERP technical handover](AAMAZ_Modular_ERP_Codex_Complete_Technical_Handover_2026-11-09.md).
- The newer [Consolidated Business Decisions and Implementation Handover](AAMAZ_Consolidated_Business_Decisions_2026-11-09.md), which supersedes earlier policy assumptions where it is explicit.
- All three exported Apps Script projects: 92 source files (73 Master ERP, 16 Social Intelligence, 3 Maintenance); archive SHA-256 `E324FE12E2EA36FDF6D2EF76937503E0D72B4A85777EDE8F7AF6AE9555300F72`. Findings and inspection limits are in [ERP_SCRIPT_AUDIT.md](../ERP_SCRIPT_AUDIT.md), [ERP_WORKBOOK_DISCOVERY.md](../ERP_WORKBOOK_DISCOVERY.md), and [ERP_TRANSACTION_RULE_MATRIX.md](../ERP_TRANSACTION_RULE_MATRIX.md). The exports do not prove deployed script versions, live triggers, collaborator permissions, or current workbook values.
- The six maintained registers: [roadmap](../MASTER_DEVELOPMENT_ROADMAP.md), [feature matrix](../MODULE_FEATURE_MATRIX.md), [business rules](../BUSINESS_RULES_REGISTER.md), [database architecture](../DATABASE_ARCHITECTURE.md), [legacy migration matrix](../LEGACY_MIGRATION_MATRIX.md), and [test/acceptance register](../TEST_AND_ACCEPTANCE_REGISTER.md).
- Current FastAPI code and Supabase migrations 001–036. Migrations 033–036 add TPL promotion, tenant-configurable identifiers, VAR catalog and the tax registration monitor; local database tests use disposable synthetic data. No shared Supabase schema was changed.
- Australian GST monitoring references checked 9 November 2026: [ATO Registering for GST](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/registering-for-gst) and [ATO Goods and services tax ruling GSTR 2001/7](https://www.ato.gov.au/law/view/document?LocID=%22GST%2FGSTR20017%2FNAT%2FATO%2Ffp19%22). ATO page says last updated 23 May 2025; validate the published rule pack again before production use.

## Multi-tenant classification

Apply these labels to each approved rule and recommendation below. AAMAZ is the first tenant, not the global template.

- **CORE INVARIANT** — mandatory safety/integrity property, not tenant-disableable: immutable internal UUID relationships; tenant isolation; server/database authorization; exact decimal amounts; append-only audit; idempotent atomic transactions; corrections linked to prior effects; no silent duplicate stock/revenue or fabricated movements; no unapproved live posting.
- **TENANT-CONFIGURABLE POLICY** — each business chooses its own rates, tax settings, identifier formats, roles/grants, thresholds, location/stocktake workflow and approval rules within Core safeguards.
- **AAMAZ TENANT DEFAULT** — the setting seeded for AAMAZ only; never a hardcoded behavior for other businesses. Mark any recommended but unanswered AAMAZ value **PROPOSED, NOT APPROVED**.
- **FUTURE OPTIONAL CAPABILITY** — supported later if a tenant needs it; not required for the initial release.

## Already decided — classified, not questions

- **CORE INVARIANT — identity and transaction integrity:** all relationships use immutable tenant-scoped UUIDs; displayed identifiers are aliases, never foreign keys. Identifier allocation is atomic and tenant-unique. Transaction lines snapshot the selected product/variant identity, description/options, price and tax at the time; archive referenced variants, preserve linked corrections, never rewrite posted history or reuse an issued identifier.
- **TENANT-CONFIGURABLE POLICY — identifiers and costing:** businesses configure formats/sequences, rates, printer profiles, tax settings and approval thresholds. Estimate cost uses actual batch good yield, material, electricity, optional labour and per-product extras; estimate is distinct from inventory valuation. Price methods are selectable and no margin percentage is universal.
- **AAMAZ TENANT DEFAULT — identifiers/pricing:** AAZ sellable sequence, TPL manufacturing family, CMP components and FIL filament; AAMAZ costing defaults are tenant data. The Owner may select a suggested price or set a manual price; no target percentage is preselected.
- **AAMAZ TENANT DEFAULT — GST registration:** AAMAZ is currently not GST registered. Do not charge GST, issue documents labelled Tax Invoice, or enable GST journals/BAS until registration and effective date are verified. Australian GST rate/rules belong to the jurisdiction rule pack for registered tenants; 10% is not an AAMAZ collection setting while unregistered.
- **CORE INVARIANT / TENANT-CONFIGURABLE POLICY — tax compliance monitor:** the rules engine uses immutable, effective-dated jurisdiction versions and tenant-specific registration status, entity/group/activity facts, evidence coverage and optional warning thresholds. Legal thresholds are distinct from business warnings. Alerts are advisory only; they cannot register a tenant or activate tax collection, invoices or returns. Turnover must use the jurisdiction's legal definition and fail to `needs_review` when evidence is incomplete.
- **AAMAZ TENANT DEFAULT — product identity:** TPL is the viability/manufacturing family; accepted products receive an independently sequenced parent SKU; physical VARs append an alphabetic suffix to the configured TPL number. Variants remain under one parent market SKU. Other tenants may use a different configured root or omit manufacturing-family identifiers.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — VAR identity (updated 10 Nov 2026):** a variant remains grouped under its parent commercial product/SKU, but a physically distinguishable VAR that the tenant chooses to track separately must have its own canonical physical inventory UUID and balance. The tenant may instead configure aggregate parent tracking. Never duplicate the same units in both parent and VAR balances; no automatic option combinations. Full/custom counts require the configured tracking granularity. A Quick aggregate discrepancy cannot be guessed across variants and remains non-posting until reconciled. This supersedes the prior universal parent-only continuous stock rule; it does not require every variant to receive a separate commercial SKU.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-04 receipt exceptions (resolved 9 November):** receipts and corrections remain tenant-scoped, atomic, idempotent and audited. The Owner approves any excess quantity, damaged/substituted delivery, or price/quantity discrepancy; no automatic tolerance is enabled. Hold unapproved or damaged goods out of available stock. Owner creates POs; Admin approval requires an explicit grant; Owner or a specifically granted receiver records partial deliveries. Draft POs may be revised with an audit record; accepted receipts are corrected through linked compensating movements, not silent edits. Other tenants configure their approval route/tolerances within Core safeguards.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-08 unexplained variance:** no unexplained shortage or surplus is auto-accepted and no numeric tolerance is used. Owner/Admin review with a mandatory explanatory comment chooses one effect: inventory adjustment by default, or service consumption only when explicitly identified and approved. Never fabricate a sale, duplicate a movement, or post both classifications for the same quantity. The approved movement and any correction are linked, idempotent and audited.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-09 Social privacy:** imports are tenant-isolated, auditable, replay-protected and advisory. AAMAZ imports approved performance metrics only, excludes private messages/contact details, retains raw source data for 12 months, and begins with Owner approval. Non-personal historical aggregates may have a separate retention policy.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-15 online reservations:** reserve available quantities atomically without reducing on-hand; allow backorders and create linked production or purchasing demand according to an explicit product supply setting; do not auto-release that demand; reservations do not auto-expire; fulfilment deducts once and cancellation releases only unfulfilled reservations.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-16 production automation:** failed/partial jobs create linked retry drafts; retries need approval before production release. Smart scheduling may schedule approved jobs onto eligible printers/slots using tenant-configured capabilities and operating limits, but never starts a physical printer or overrides confirmed commitments without authorization.
- **CORE INVARIANT / AAMAZ TENANT DEFAULT — D-17 supplier bills:** require PO + accepted receipt + supplier bill matching; price, quantity, freight and tax discrepancies require Owner review before payment or financial posting. Inventory valuation, landed-cost capitalization and GST remain accountant-gated.
- **CORE INVARIANT — sales, inventory and audit:** one approved stock effect per source event; reservations reduce available quantity but not on-hand; corrections are linked; count blanks differ from zero; no negative stock silently; no customer sale or prize deduction is duplicated.
- **AAMAZ TENANT DEFAULT — market/purchasing roles:** Managers/Staff enter market sales pending Owner/Admin approval; sole Owner may enter and approve; Owner controls market close/reversal. Owner/Admin or an Owner-granted member creates market events. Owner creates POs; Admin approval requires an explicit grant; Owner or specifically granted receiver accepts partial receipts.
- **TENANT-CONFIGURABLE POLICY — stocktakes and exceptions:** businesses choose Full, Products-only and Supplies-only stocktake profiles and their role defaults, while Core preserves blank-vs-zero, audit, tenant checks and correction integrity.
- **AAMAZ TENANT DEFAULT — D-18 stocktake/service-use approvals:** staff with permission may enter and save counts; authorized staff may submit; only Owner/Admin may approve, post, reject or return stocktakes and service-consumable postings. Submission is non-posting. Other action-specific role defaults remain open only where not otherwise approved.
- **CORE INVARIANT / TENANT-CONFIGURABLE POLICY / AAMAZ TENANT DEFAULT — D-30 locations/transfers:** tenant isolation, audit, no stock effect from location setup, and atomic non-revenue transfers are core. Each business configures additional locations and grants. AAMAZ starts with one default location; only Owner/Admin may create, rename/edit or deactivate locations. Authorized staff may view and request/submit transfers; Owner/Admin alone reviews and posts.
- **AAMAZ TENANT DEFAULT — returns and corrected GBM model:** returns require review and only inspected resellable goods return to available stock. A GBM customer pays $3 for one play; record one operational play sale when paid. Reusable physical coins are operating equipment, not merchandise or stored-value vouchers; custody issue/insertion/recovery/loss/replacement creates no additional sale. Deduct the actual prize once; if exact prize identity is unknown, reconcile by tier without inventing item-level movements. Do not create an unused-token liability ledger by default. The $1.20 GBM cost ceiling is a tenant-configurable eligibility rule, not valuation; exceptions preserve actual cost, retail RRP and shared stock identity.
- **AAMAZ TENANT DEFAULT — D-12 recovery targets:** design for 24-hour RPO and 24-hour RTO, quarterly restore tests, an annual comprehensive exercise, and 12 weekly/12 monthly/7 annual backups. These are targets; validate infrastructure capability and cost before promising them.
- **AAMAZ TENANT DEFAULT — D-18 invitations:** Owner-only invitations and account activation/deactivation initially. Do not invite a second user until security acceptance tests pass. Sensitive actions deny by default; explicit grants are additive, audited, tenant-scoped and revocable; temporary grants expire.
- **CORE INVARIANT — module boundaries:** Core and Modules 1–7 are the approved architecture; Module 8 stays unassigned. Mod 2 owns purchasing transactions and Mod 5 may only recommend them. Social Intelligence cannot autonomously post stock or money.
- **CORE INVARIANT — commercial licensing safety:** licence entitlements remain separate from staff roles/permissions; tenant isolation and access security never depend solely on subscription status; cancellation does not silently destroy business or compliance data, which remains protected and exportable under the approved retention policy.
- **TENANT-CONFIGURABLE POLICY — licensing:** per-business plan, module/bundle entitlements, included/additional active-user limits, billing interval, effective-dated prices and retention workflow are commercial configuration, not AAMAZ-specific code constants.
- **AAMAZ TENANT DEFAULT — provisional commercial assumptions:** Core $19 AUD/month per business, three named users included, $5 AUD per additional active user/month and annual billing equal to ten monthly payments. Module/bundle prices remain provisional; these are planning assumptions, not an active licence or offer.
- **FUTURE OPTIONAL CAPABILITY — licensing and extensions:** subscription billing, payment processing, licence activation, optional connectors, interface themes and module bundles are future implementation. Entitlements cannot remove historical records.
- **AAMAZ TENANT DEFAULT — initial access:** AAMAZ starts with one Owner user. Preserve authentication, isolation and auditing; do not require staff grants for the Owner’s initial workflow. Other tenants configure their own role-group defaults and individual grants.

## Historical Phase 0 preapproval gate — resolved 9 November 2026

**Resolved:** the Owner approved Phase 0 and authorized local synthetic Milestone 1 work on 9 November 2026. That approval did not authorize a later feature milestone or live operation. Current blocking-decision status is recorded in the MarketNexa review section below; no business decision blocked Milestone 1.

## Required Before Testing

### D-06A — AAMAZ facts needed for a conclusive Australian GST monitor | Core, Mod 2, Mod 7 | **Critical for AAMAZ operational acceptance**

- **Question:** Has AAMAZ's legal entity been confirmed as a standard business or a qualifying non-profit; should turnover be assessed on a standalone basis or with related entities/GST group scope; and does AAMAZ carry on taxi/limousine/ride-sourcing or claim fuel tax credits? Supply the accountant/ATO-reviewed classification and any effective dates. The decision is about documented facts and scope, not whether to register now.
- **Current ERP:** Legacy `ORDERS_CreateManualOrder` uses JavaScript `/11` for GST-inclusive totals in the inspected order path (`docs/ERP_SCRIPT_AUDIT.md`, customer order row); no legacy script calculates statutory current/projected GST turnover or registration eligibility. New migration `202611090036_tax_registration_monitor.sql` and `backend/tax_monitor.py` store these profile facts and return `needs_review` when entity/group/activity inputs are unknown. Mod 2 sales and other relevant supply records do not yet feed complete monitor evidence. UI offers dashboard status/alerts; no outbound email/push notification delivery is implemented.
- **Previously agreed:** AAMAZ is not GST registered; no GST is charged and no Tax Invoice/GST journal/BAS is enabled without verified registration and effective date. Australian GST monitoring is required, but alerts do not cause registration or collection. The system must not use gross sales or profit in place of legally defined turnover.
- **Recommendation:** Keep AAMAZ profile facts `unknown` until verified by the Owner/accountant, then save the source and effective date; keep assessment as `needs_review` until all required turnover months and transactions reconcile. Never assume the nonprofit threshold or standalone-group treatment.
- **Alternatives:** Guessing standard/nonprofit or related-entity scope can select the wrong legal threshold or omit turnover; assuming no special activity may miss an independent registration trigger. A non-conclusive monitor is safer but provides no below-threshold assurance.
- **Priority / continue safely:** Critical for a conclusive AAMAZ live assessment; synthetic rule tests and source-event bridge development can continue without an answer. Do not claim “below threshold” until all facts and evidence pass completeness checks.
- **Multi-tenant classification:** **CORE INVARIANT** missing classification/scope/activity/evidence cannot be treated as zero or below threshold. **TENANT-CONFIGURABLE POLICY** legal entity class, related-group scope, evidence mapping, warning amounts/fractions and notification recipients/channels by jurisdiction. **AAMAZ TENANT DEFAULT** Australia; not GST registered; entity/group/activity facts remain unknown; no early-warning amount or notification channel is configured. **FUTURE OPTIONAL CAPABILITY** automated related-entity data aggregation, external ATO data retrieval and email/push delivery after deduplication and delivery audit are designed.

These can wait while independent schema, UI and synthetic tests proceed. Resolve each before accepting tests for the affected exception or workflow.

### D-33 — Gift-card and prepaid-service-voucher stored-value policy | Mod 2, Mod 6, Mod 7 | **High before stored-value workflow testing or production**

- **Question:** What tenant-configurable rules apply to expiry, transferability, partial redemption, refunds/cancellation, lost credentials, breakage/unredeemed balances, and tax/revenue timing at issue versus redemption? Which actor may issue, adjust, redeem exceptionally or cancel them, and what evidence is required?
- **Current ERP:** No gift-card balance ledger, prepaid-voucher entitlement, redemption RPC or stored-value accounting workflow was verified in the Apps Script exports or current application schema. The Milestone 2 proposal requires a separate issue, balance, redemption and cancellation lifecycle.
- **Previously agreed:** Gift cards and prepaid service vouchers are not ordinary product bundles. Issuance and redemption must not recognize the same revenue twice; vouchers track service entitlement/fulfilment; tax/accounting treatment follows approved policy; all balance-changing actions must be tenant-isolated, atomic, idempotent and audited.
- **Recommendation:** Keep stored-value products disabled until accountant/legal review defines liability, tax point, expiry, refund and breakage rules. Use separate immutable issue/redemption/cancellation events with a derived balance; never edit a balance directly.
- **Alternatives:** Configure expiry/breakage only after legal review; offer no expiry where required; defer gift cards and vouchers while launching ordinary bundles/offers. Guessing treatment risks double revenue, misstated liability or unlawful expiry.
- **Priority / continue safely:** High before stored-value workflow testing or production. Yes: fixed bundles, discounts, mix-and-match and ordinary product/service POS can proceed independently. No stored-value issue/redemption may be enabled without policy approval.
- **Classification:** **CORE INVARIANT** no duplicate revenue, immutable audit, no direct balance edits, tenant isolation and exactly-once redemption. **TENANT-CONFIGURABLE POLICY** offer rules, expiry where lawful, refunds, approval, tax and accounting. **AAMAZ TENANT DEFAULT** no stored-value workflow enabled until rules are approved. **FUTURE OPTIONAL CAPABILITY** automated payment-provider issue/redemption and cross-channel wallet support.

### D-08 — Unexplained stock variances | Core, Mod 1, Mod 2, Mod 6 | **Resolved Owner decision — 10 Nov 2026**

- **Status:** Approved. No unexplained stock shortage or surplus is automatically accepted; there is no automatic numeric tolerance.
- **Approved rule:** Stocktake displays expected quantity, counted quantity and variance. Owner/Admin may approve a variance only after review and with a mandatory explanatory comment. Classify it as an inventory adjustment unless Owner/Admin explicitly identifies and approves it as service consumable usage. Post exactly one effect. Never create a sale from a variance or post both an adjustment and service usage for the same quantity.
- **Correction:** Preserve the posted record. Correct through a separate linked, audited movement with reason and approval.
- **Prior legacy evidence:** `Master-ERP/05_Markets_GBM.js` could synthesize loads and could mark a short count Posted without a movement. That behavior is rejected for the new system.
- **Implementation status:** Business policy is resolved; stocktake and service reconciliation workflows remain unimplemented/partial. Do not enable posting until Owner/Admin authorization, idempotency, audit, denial and correction tests pass.
- **Classification:** **CORE INVARIANT** no automatic acceptance, no fabricated transaction, no duplicate posting, tenant isolation and audit. **TENANT-CONFIGURABLE POLICY** item scopes and evidence capture. **AAMAZ TENANT DEFAULT** Owner/Admin review with mandatory comment. **FUTURE OPTIONAL CAPABILITY** variance analytics and advisory classification.

#### Resolved policy test gate — D-09 Social import privacy and approval | Core, Mod 4

- **Status:** **Resolved by the approved consolidated handover.** This is retained here only as evidence and an implementation/acceptance gate, not as an open question.
- **Current ERP:** `Social-Intelligence/AAMAZ_Social_Importer.js` recognizes `fb-csv-v1` Daily/Lifetime exports, hashes imports, detects repeats and stages raw rows. It has no new-app retention rule. The new app has no Social importer. Existing Social scoring consumes approved rows/links, but its approval authority is not a new-app permission model. See [audit § Social](../ERP_SCRIPT_AUDIT.md).
- **Approved rule:** Import approved performance metrics only; exclude private messages and personal contact details; retain imported source data for 12 months; Owner approves imports initially. Social remains advisory and cannot write transactions.
- **Implementation gate:** Existing importer recognizes `fb-csv-v1`, hashes imports, detects repeats and stages raw rows. The new app still needs parser/retention/access controls and tests before live imports. Validate source headers against a sanitized fixture; no further owner policy answer is needed.
- **Classification:** **CORE INVARIANT** tenant isolation, provenance, replay protection and no autonomous operational posting. **TENANT-CONFIGURABLE POLICY** allowed fields, retention, privacy exclusions and import/export approvers. **AAMAZ TENANT DEFAULT** approved metrics only, exclude messages/contact details, 12-month source retention, Owner approval. **FUTURE OPTIONAL CAPABILITY** scheduled imports and additional social platforms.

### D-10 — Social combined-score formula | Mod 4 | **Medium**

- **Question:** What exact formula should combine engagement volume and engagement rate within the comparison period selected by each business? The period is tenant-selected with no fixed default; Daily and Lifetime snapshots must remain separate.
- **Current ERP:** `Social-Intelligence/AAMAZ_Social_Interest_Scoring.js` scores approved rows and product links; the handover lists historical weights totaling 100%, but normalization/denominators are unspecified. Lifetime values are cumulative snapshots, not daily metrics. New-app scoring is absent.
- **Agreed:** Use a balanced combination of engagement volume and rate, display each independently, allow the business to select the comparison period (no fixed default), keep Daily and Lifetime separate, preserve prior AAMAZ weights, and treat missing metrics as unknown. Do not infer sales from engagement.
- **Recommendation:** Report the raw volume and rate for the tenant-selected period; leave authoritative combined rankings disabled until the formula is specified and tested. **Alternatives:** normalize by page, reach, period, or cohort; each changes ranking interpretation.
- **Priority / continue safely:** Medium. Yes for raw metric reports and import tests; do not publish normalized cross-window rankings.
- **Multi-tenant classification:** **CORE INVARIANT** retain raw source measures, treat unknown as unknown and do not combine unlike periods. **TENANT-CONFIGURABLE POLICY** metric weights, formula and comparison period. **AAMAZ TENANT DEFAULT** preserve approved historical weights as tenant data; no authoritative combined score until formula approval. **FUTURE OPTIONAL CAPABILITY** cross-business benchmarking.

#### Resolved policy test gate — D-15 Online reservations and backorders | Mod 1, Mod 2

- **Status:** **Resolved by the approved consolidated handover.** No additional business answer is required.
- **Current ERP:** Legacy `Master-ERP/02_Orders_Intake.js` records orders without a physical stock reservation. Migration `202611060016_sales_order_stock_lifecycle.sql` adds reservation foundations. The approved consolidated handover now defines backorder, expiry and release behavior; implementation and tests remain.
- **Approved rule:** Accept orders exceeding available stock; reserve available quantities atomically; create linked production or purchasing demand according to product supply type; do not automatically release demand; reservations do not expire automatically; release through authorized cancellation, fulfillment or explicit manual release.
- **Implementation gate:** Legacy order intake does not reserve stock. The new reservation lifecycle remains incomplete and must be tested for concurrency, idempotency, fulfillment and cancellation before use. This gate does not re-open the approved policy.
- **Classification:** **CORE INVARIANT** never over-reserve, alter physical on-hand on reservation, or deduct twice. **TENANT-CONFIGURABLE POLICY** supply type, grants and any future expiry behavior. **AAMAZ TENANT DEFAULT** allow backorders with linked demand; no automatic release or expiry. **FUTURE OPTIONAL CAPABILITY** automated expiry and supplier-backed availability promises.

#### Resolved policy test gate — D-16 Production retry and smart-queue authority | Mod 1, Mod 3

- **Status:** **Resolved by the approved consolidated handover.** No additional business answer is required.
- **Current ERP:** `Master-ERP/06_Production_Execution.js`, `06_Production_Queue.js` and `06_Production_Scheduler.js` contain execution, retry and schedule behavior with inconsistent stock outcomes; the audit found a completion path that adds output without issuing actual inputs. The new app has costing/plan foundations but no tested production execution or smart scheduler.
- **Approved rule:** Failed/partial production automatically creates linked retry drafts; drafts require approval before release. Smart Scheduling automatically schedules approved jobs onto eligible available printers/slots using configured capabilities and operating limits; it never starts physical printers or overrides confirmed commitments without authorization.
- **Implementation gate:** Production execution and the smart scheduler are not verified in the new app. Validate actual material use, successful yield, failed quantity, authorization, and idempotent completion before enabling stock effects. This gate does not re-open the approved automation policy.
- **Classification:** **CORE INVARIANT** actual successful output and consumed inputs are audited once; failures do not become finished stock; no duplicate posting. **TENANT-CONFIGURABLE POLICY** machine capabilities, availability, operating limits and automation grants. **AAMAZ TENANT DEFAULT** linked retry drafts with approval before release; automatic scheduling of approved jobs only; no physical start or unauthorized commitment override. **FUTURE OPTIONAL CAPABILITY** machine telemetry and automatic printer start.

#### Resolved policy test gate — D-17 Supplier bill matching and receipt cost variance | Mod 2, Mod 6, Mod 7

- **Status:** **Matching and exception authority resolved by the approved consolidated handover.** Financial treatment remains open under D-05/D-06B; this entry is an implementation gate, not an unresolved matching decision.
- **Current ERP:** Legacy `INVENTORY_RecordStockPurchase` records receipt cost/weighted average, but no AP, tax, invoice match or journal. New app has no supplier bill/AP workflow; its accounting support is draft-only (`backend/accounting.py`, migration `202611070019_accounting_draft_journals.sql`).
- **Approved rule:** Three-way match PO + accepted receipt + supplier bill. Price, quantity, freight and tax discrepancies require Owner approval before financial posting or payment. Duplicate-bill prevention and auditable exceptions are mandatory.
- **Implementation gate:** The new app has no supplier bill/AP workflow. Match behavior can be implemented and tested synthetically. Inventory valuation, landed-cost capitalization and GST remain accountant-gated by D-05/D-06B; no live AP/payment posting.
- **Classification:** **CORE INVARIANT** duplicate bills cannot create duplicate receipts or bypass audit/idempotency; PO, receipt, bill and payment remain distinct. **TENANT-CONFIGURABLE POLICY** match settings and approval routes within that control. **AAMAZ TENANT DEFAULT** three-way match and Owner approval of discrepancies. **FUTURE OPTIONAL CAPABILITY** invoice capture and supplier feeds.

### D-23 — Variant option dictionaries and valid combinations | Core, Mod 1 | **Resolved in part — base catalog approved; shared dictionaries optional**

- **Question:** Should dimensions and values (colour, size, material) be product-specific entries, shared tenant lookup lists, or both? Who may add shared values and approve valid combinations?
- **Current ERP:** `Product Configurations`, dimensions/options and `Product Stock Variants` contain structured options; legacy code permits explicit selected pairs and does not generate every Cartesian combination. Migration 035 now implements a tenant-scoped VAR catalog with normalized explicit options and unique combinations per parent; reusable shared dictionaries are not implemented.
- **Agreed:** Add only real combinations; preserve option/slot order when it changes physical production; never generate every theoretical combination automatically.
- **Resolution:** Explicit product-scoped values and only vendor-offered combinations are approved and partially implemented. No further decision blocks that catalog. Shared lookup dictionaries may be deferred.
- **Priority / continue safely:** Low for optional shared dictionaries. Yes; catalog work continues with explicit combinations.
- **Multi-tenant classification:** **CORE INVARIANT** unique normalized option combination per parent and no automatic Cartesian generation. **TENANT-CONFIGURABLE POLICY** lookup lists, dimensions, values and editor permissions. **AAMAZ TENANT DEFAULT (PROPOSED)** Owner manages any shared values; use explicit product-scoped combinations initially. **FUTURE OPTIONAL CAPABILITY** shared reusable option dictionaries and localization.

### D-26 — Variant recipe/material overrides and inheritance | Mod 1, Mod 3 | **Partially resolved — principle approved; implementation choices open**

- **Question:** For the approved same-base-recipe model, how are sparse VAR changes to ingredients/components/quantities layered and versioned; how do parent and variant prices/costs/production settings inherit or override; and which authorized tenant role approves edits? When does a material process change require a separate manufacturing configuration?
- **Current ERP:** Legacy build-line/BOM/printer-profile fields are not a complete verified override workflow. New migration 018 has parent-product recipe versions/lines; migration 035 has VAR catalog but no inventory link or recipe/price override. No production execution exists.
- **Previously agreed:** The variant is the same parent/base manufacturing recipe with changed ingredients/materials/components or configured quantities; avoid duplicating the whole recipe. A material process difference uses a separate manufacturing configuration. Parent price may be inherited or individually overridden. Recipe edits apply to future production, and an in-progress job stays on its pinned revision.
- **Recommendation:** Use immutable base recipe revisions plus explicit sparse variant overrides, resolved into a complete immutable recipe snapshot when a job is released; version price separately and show the selected effective price. Owner/Admin controls protected configuration. This is a design recommendation, not a finalized schema or approval of specific roles for every tenant.
- **Alternatives:** full recipe copy per VAR is easier to resolve but duplicates maintenance; one complete recipe per variant supports independence but weakens shared parent semantics; process-specific configuration is required when steps/equipment materially differ. Implicit current-value inheritance risks changing historic jobs.
- **Priority / continue safely:** High before recipe/production acceptance; product/variant catalog, pricing UI and synthetic non-posting data can continue. No production consumption or live inventory conversion until the resolution and job pinning pass tests.
- **Classification:** **CORE INVARIANT** immutable recipe/transaction snapshots and no duplicate consumption. **TENANT-CONFIGURABLE POLICY** variant overrides, price inheritance, approval actions and process configuration. **AAMAZ TENANT DEFAULT** parent SKU groups VARs; SKU/TPL provides common recipe; VAR provides actual options and permitted differences; unknown values remain unset. **FUTURE OPTIONAL CAPABILITY** automated recipe-difference recommendations.

### D-30 — Tenant-configurable stock locations and transfers | Core, Mod 1, Mod 2 | **Resolved Owner decision — 10 Nov 2026**

- **Status:** Approved. Every tenant starts with one default stock location and may enable additional locations. Names and operational use are tenant-configurable.
- **Approved rules:** Quantities are tracked by location; tenant total is the sum of location quantities. Transfers are stock movements between locations, never sales or revenue. Existing single-location businesses continue through their default location without extra workflow.
- **Location permissions:** Only Owner/Admin may create, rename/edit or deactivate a location. This is an AAMAZ default and implemented role restriction; a tenant may configure who can request transfers but cannot grant location-management capability to Staff through a transfer grant.
- **Transfer workflow:** Authorized staff may prepare and submit a request. Submission does not change stock. Only Owner/Admin may approve and post. Validate source availability and tenant/location identity; debit source and credit destination atomically; preserve the tenant total; prevent duplicate posting; retain full audit. Owner/Admin may reject/return for correction.
- **Current implementation:** Forward migration 038 adds tenant locations, balances, transfer workflow and audit; FastAPI and Stock Control UI enforce the permission boundary. Synthetic API and PGlite permission tests cover Owner/Admin management and Staff/Manager denial. Migration 037 remains unchanged.
- **Implementation gate:** Local acceptance is in progress; independent-session PostgreSQL concurrency and hosted Supabase/PostgREST evidence remain required before production enablement. The policy itself is no longer an open Owner question.
- **Classification:** **CORE INVARIANT** same-tenant references, atomic paired effect, audit, no duplicate stock, unchanged tenant total. **TENANT-CONFIGURABLE POLICY** additional locations and names. **TENANT DEFAULT** one default location for every new business. **FUTURE OPTIONAL CAPABILITY** specialized warehouse/vehicle/machine workflows.

## Required Before Production

These decisions do not block isolated development. They must be approved before live financial, tax, recovery, or multi-user operation.

### D-05 — Accounting basis, valuation and period close | Mod 1, Mod 2, Mod 6, Mod 7 | **Critical**

- **Question:** Cash or accrual reporting; FIFO, weighted average or another inventory method; revenue/COGS recognition points; treatment of labour/electricity, WIP, scrap and rework; chart mapping and period-close authority?
- **Current ERP:** Legacy purchase intake uses weighted-average cost but has no double-entry stock ledger. New `backend/accounting.py` and migration `202611070019_accounting_draft_journals.sql` support balanced drafts only; there is no posted ledger.
- **Agreed:** Decimal money, balanced double entry, estimates distinct from actual inventory value, complete audit and no unapproved posting.
- **Recommendation:** Have the business accountant approve the complete policy; keep journals and P&L draft/reconciliation-only. **Alternatives:** cash/accrual, FIFO/weighted average and different recognition/capitalization rules materially change tax, stock and profit.
- **Priority / continue safely:** Critical. Yes for balanced draft journals and synthetic reconciliation; no live valuation, opening balance, COGS or GL posting.
- **Multi-tenant classification:** **CORE INVARIANT** exact decimal arithmetic, balanced journals, transaction links, immutable posted entries and linked corrections. **TENANT-CONFIGURABLE POLICY** accounting basis, valuation method, recognition timing, accounts, capitalization and close controls. **AAMAZ TENANT DEFAULT:** none approved for posting until accountant sign-off. **FUTURE OPTIONAL CAPABILITY** accountant-specific reporting packs and automated close workflows.

### D-06B — Registered-period tax treatment and BAS policy | Mod 2, Mod 6, Mod 7 | **Critical**

- **Question:** If/when AAMAZ becomes registered, what tax attribution and rounding level, cash/accrual BAS basis, reporting period, reviewer/approver, adjustment/amendment process and tax-invoice controls should apply? Which accountant-approved rule version and registration evidence will establish the effective date?
- **Current ERP:** `backend/business_rates.py`, `backend/product_costing.py` and migrations `202611060002_business_configuration.sql`, `202611070021_effective_dated_business_rates.sql`, `202611080029_product_price_versions.sql` and `202611090036_tax_registration_monitor.sql` provide pricing, effective rates, registration monitoring and guarded collection activation. Legacy `ORDERS_CreateManualOrder` uses numeric `/11` in an inclusive-price path but does not establish a new-app rounding policy. New app has no complete transactional tax ledger/BAS.
- **Previously agreed:** AAMAZ is currently not registered; do not charge GST, issue tax invoices or activate GST journals/BAS. For taxable supplies, Australia's configured GST rate is 10%; GST-free, input-taxed and out-of-scope classifications must remain distinct; historical tax snapshots are immutable. Registration alerts are advisory only.
- **Recommendation:** Keep AAMAZ unregistered and collection off until verified registration details/effective date and explicit authorized activation. Before later tax invoices or BAS, obtain accountant approval for rounding, attribution, basis, period and corrections; support workpaper preview first. Australian rule references: [ATO GST registration](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/registering-for-gst) and [ATO GSTR 2001/7](https://www.ato.gov.au/law/view/document?LocID=%22GST%2FGSTR20017%2FNAT%2FATO%2Ffp19%22). Re-verify current law before production use.
- **Alternatives:** Different rounding, cash/accrual basis and adjustment paths materially alter invoice and BAS results; choosing without accountant advice risks inaccurate tax reporting.
- **Priority / continue safely:** Critical before registered-period live tax handling. Yes for non-posting monitor, synthetic calculations and draft workpapers; no live tax invoice, GST journal, BAS sign-off or lodgement.
- **Multi-tenant classification:** **CORE INVARIANT** explicit effective-dated tax snapshots, tenant isolation, balanced/audited posting and no alert-driven activation. **TENANT-CONFIGURABLE POLICY** registration status/effective dates, jurisdiction rules, tax classes, rounding, BAS period/review and activation controls. **AAMAZ TENANT DEFAULT** not registered; no GST charged; 10% applies only to taxable supplies after verified effective registration and authorized activation; BAS rules are not yet approved. **FUTURE OPTIONAL CAPABILITY** electronic tax/BAS lodgement through an approved connector.

### D-07 — Refund limits, chargebacks and uncleared receipts | Mod 2, Mod 6, Mod 7 | **High before live refund/settlement processing**

- **Question:** What numerical limits (if any) apply to Owner and delegated-staff refunds, and how should chargebacks/disputed or uncleared receipts be held, reviewed and cleared? This is not a question about deposits, partial payments, overpayments or manual reconciliation, which are already specified.
- **Current ERP:** Legacy `Master-ERP/03_Finance_Invoices.js`, `03_Finance_Payments.js` and `03_Finance_Credits.js` include invoice/payment/credit operations, but do not establish an atomic new-app ledger or complete authorization policy. New app has no complete invoice/payment/refund/bank lifecycle.
- **Previously agreed:** Allow deposits and partial payments; hold overpayments as unapplied customer credits; initially reconcile cash, EFTPOS, bank transfers and provider settlements manually; record provider fees separately; permit refunds by Owner or explicitly authorized staff within tenant-configured limits. One invoice per Order ID; prepare/review/send are separate; inspected returns only may restock.
- **Recommendation:** Keep refunds, chargebacks and settlement changes as draft/review records until limits and dispute states are mapped. Owner-only operation remains the safe AAMAZ path; do not infer a numeric ceiling. **Alternatives:** define fixed monetary/percentage limits or grant-scoped limits; without clear dispute states, a payment may be mistaken for cleared funds.
- **Priority / continue safely:** High before live refund or settlement processing. Yes for synthetic draft flows, partial receipts, unapplied-credit states and manual reconciliation records; no live invoice send, refund, provider/bank action or journals.
- **Multi-tenant classification:** **CORE INVARIANT** receipt, refund and settlement are distinct, traceable, idempotent, audited and separate from stock. **TENANT-CONFIGURABLE POLICY** refund limits, approver/grant routes, fee treatment, dispute/chargeback states and clearing rules. **AAMAZ TENANT DEFAULT** Owner-only initial use, manual settlement reconciliation, separate provider-fee record, deposits/partial payments allowed, overpayments unapplied. **FUTURE OPTIONAL CAPABILITY** payment-provider/bank feeds and automated settlement matching.

### D-11 — Integrated accounting architecture | Core, Mod 2, Mod 6, Mod 7 | **Architecture approved — 10 Nov 2026**

- **Status:** Owner approves a complete integrated, Xero-style accounting system as a core MarketNexa architectural requirement, not a CSV-only or external-integration substitute.
- **Approved scope:** General ledger and chart of accounts; double-entry; P&L, balance sheet and financial reports; invoices/payments, bills/expenses, A/R and A/P; bank accounts/reconciliation; inventory valuation and COGS; service-delivery costs; stock adjustments, losses and write-offs; configurable tax/GST; accounting periods/locks; reversals, audit, roles and permissions.
- **Approved transaction invariants:** POS revenue once; component costs and service consumables not duplicated; stocktake variances distinct from service usage; transfers create no revenue and preserve total value; journals balance and post idempotently; operational approval and financial-posting permissions remain distinct; all records are tenant-isolated and auditable.
- **AAMAZ tax default:** Not GST registered. Do not charge GST or issue GST tax invoices unless registration and effective date are verified and updated. Other tenants configure their own tax status/rules.
- **Current implementation:** Tenant account catalog and balanced journal drafts exist; there is no posted general ledger, accounting event bridge, AR/AP, bank reconciliation or complete statement workflow. Architecture approval is not proof of implementation or authority to post.
- **Remaining gates:** D-05 remains open for accounting basis, valuation/COGS timing, WIP, period close and account mapping. D-06B remains open for registered-period tax/BAS policies; D-07 for payment/refund/settlement exceptions. Resolve accountant-dependent rules before relevant live postings.
- **Classification:** **CORE INVARIANT** balanced, idempotent, tenant-isolated audited entries and linked corrections. **TENANT-CONFIGURABLE POLICY** chart, tax, valuation method, periods and approval roles within safeguards. **AAMAZ TENANT DEFAULT** currently unregistered; no GST collection. **FUTURE OPTIONAL CAPABILITY** external accounting connectors; these cannot replace the core ledger.

### D-12 — Hosting, customer storage and verified recovery capability | Core, all modules | **High before production; no Milestone 1 blocker**

- **Question still open:** Which hosting provider/region/budget is selected for first production, which customer-connected file providers/scopes are supported, what retention/legal-hold policy applies, and whether/when self-hosting is offered with its security, update, support and licensing commitments? How will encryption keys, identity mapping and safe cutover/rollback be operated?
- **Current ERP:** The supplied Maintenance/Maintenance_Engine.js makes workbook copies and partial comparisons; its recovery copy is marked Not Tested. No verified new-app restore drill, hosted deployment selection, customer-storage connector or self-hosted package exists.
- **Previously agreed:** Retain 12 weekly, 12 monthly and 7 annual backups; do not automatically delete without approval; run quarterly restore tests and one annual comprehensive exercise. AAMAZ target RPO/RTO is 24 hours. Managed cloud/PostgreSQL, customer-connected file storage, and optional customer-owned hosting remain candidate deployment models; Drive/OneDrive is not the transactional database.
- **Owner-approved portability requirement (17 Nov 2026):** A business backup/export and restore transfers one tenant's business data and associated business files independently of application software. It excludes code, installation files, server configuration, authentication secrets and other tenants. It must preserve relationships, history and financial integrity, and provide encryption, version compatibility, tenant isolation, verification and controlled cutover. This is an approved architecture requirement, **not an implemented capability**. Local AAMAZ and Smiddy's installations are planned independent pilots; later import moves business data only to that business's own hosted tenant. No pilot or migration is authorized now.
- **Recommendation:** Keep PostgreSQL as transactional authority and design a tenant-scoped, versioned, encrypted business-data package with manifest, integrity checks, staged import, explicit destination tenant mapping and rollback. Defer provider selection, customer file connectors, self-hosting and production promises until cost/security/recovery review. Do not purchase resources or start pilots here.
- **Alternatives:** Whole-system image restore alone does not meet the required per-business portability; using a file provider as the primary database is not acceptable. Supporting managed and self-hosted operation at launch increases security, upgrade, support and recovery burden.
- **Priority / continue safely:** High before production cutover, hosted pilot migration or any recovery promise. Architecture and synthetic design can proceed; live cutover, paid hosting and customer-data migration cannot.
- **Multi-tenant classification:** **CORE INVARIANT** no cross-tenant export/restore; integrity, authorization, audit, encryption and verified restore are required; application/auth secrets are excluded. **TENANT-CONFIGURABLE POLICY** storage provider/scopes, approved retention within legal safeguards, deployment options and restore roles. **AAMAZ TENANT DEFAULT** 24-hour RPO/RTO target and 12 weekly/12 monthly/7 annual backups; provider not selected. **FUTURE OPTIONAL CAPABILITY** customer-managed file storage and self-hosting.
### D-18 — Delegated permissions | Core, Mod 1–7 | **Partially resolved — stocktake approval approved 10 Nov 2026**

- **Approved stocktake workflow:** Request → Full/Partial/Custom count → staff save quantities → authorized staff submit for approval → Owner/Admin review → approve and post, or reject/return for correction. Pre-post is a non-posting preview. Staff submission never authorizes a deduction.
- **Approval and correction:** Only Owner/Admin may approve and post final stocktake variances or service consumable postings. Owner/Admin may reject/return. Prevent duplicate posting, write audit, preserve the submitted snapshot, and correct a posted transaction only through a linked audited adjustment.
- **Current implementation:** Selected-line stocktake foundations exist, but the authorized workflow is not complete and posting is default-off. The current Admin-only gate must not be treated as proof that the full Owner/Admin workflow is implemented.
- **Remaining open scope:** Exact role-group defaults and per-member grants for other actions remain to be confirmed where not already resolved (including write-offs, returns, price overrides, production start/retry, invoice/send, refunds and financial close). Do not block stocktake design on these separate action decisions.
- **Priority / continue safely:** Stocktake approval policy is resolved; implementation, API/database enforcement and acceptance evidence are required before stocktake/service-usage posting or staff access.
- **Classification:** **CORE INVARIANT** authorization at API/database boundaries, tenant isolation, audit and no posting on submission. **TENANT-CONFIGURABLE POLICY** stocktake-entry and submit grants; final approver remains Owner/Admin. **AAMAZ TENANT DEFAULT** Owner-only initial membership with Owner/Admin final approval. **FUTURE OPTIONAL CAPABILITY** additional approval chains, without weakening Owner/Admin final authority unless separately approved.

## Future Enhancements

These have safe defaults or no initial-release dependency. Do not let them block current milestones.

### D-03 — Second approver for high-value corrections | Core, Mod 1, Mod 2 | **Low**

- **Question:** Beyond the agreed review rules, should high-value or high-quantity write-offs require a second approver? If so, what threshold?
- **Current ERP:** Legacy stock adjustments require a reason but no named role approval (`Master-ERP/01_Inventory_Stock.js`); new workflow supports audited, permissioned review. The initial tenant has one Owner.
- **Agreed:** Selected stocktake variances receive the agreed review; returns need Owner/Admin review; corrections are linked and audited.
- **Recommendation:** Keep Owner/Admin review and no extra threshold for the single-Owner initial release. **Alternative:** threshold-based second approval improves separation of duties but can delay corrections.
- **Can development continue safely?** Yes; revisit if multi-user operations or accounting controls require it.
- **Multi-tenant classification:** **CORE INVARIANT** corrections remain authorized, auditable and linked. **TENANT-CONFIGURABLE POLICY** second-approver thresholds. **AAMAZ TENANT DEFAULT** no extra second approver for the initial sole Owner. **FUTURE OPTIONAL CAPABILITY** high-value maker-checker thresholds.

### D-13 — Commercial packaging, subscription lifecycle and Founding Partner terms | Core, Modules 1–7 | **Partially resolved — lifecycle policy approved; selected implementation/commercial terms remain open**

- **Question:** Which exact modules are included in the 14-day trial; what annual-renewal and price-increase notice lead times apply; which payment provider and retry cadence will be used; what module/bundle contents, prices, dependencies and discounts are offered; what legal-retention/hold and deletion-notice workflow applies; and what notice, cure and remedy apply if a Founding Partner does not meet its agreed participation responsibilities? Separately, what public acknowledgement wording/consent is approved, and will sales commission or future ownership participation be offered?
- **Current ERP:** No commercial entitlement or billing service exists. The handover proposes module dependencies and says no automatic deletion or broken journals on downgrade, but pricing and exact bundles are open.
- **Agreed:** One subscription per tenant; three enabled users included; bill additional enabled users but not disabled users; Core features are Administration, permissions, basic catalogue, simple costing, customer directory, basic reports and CSV import/export; selectable modules with essential shared dependencies included; individual modules and discounted bundles; monthly and annual billing with configurable annual discounts; automatic renewal with customer-controlled cancellation; advance annual-renewal notifications; immediate prorated upgrades; downgrades at paid-period end; renewal-only price increases with advance notice and protection of existing agreements; historical pricing; duplicate-charge prevention. Trial is 14 days with three enabled users and selected modules; trial expiry leads to 30-day read-only grace then 90 more days of inactive retention. Paid cancellations retain normal access until paid-through, then the same grace and retention. Failed payment gets seven days of normal access and controlled retries, then read-only grace and inactive retention. Deletion requires advance notice, legal-retention checks and audit. AAMAZ uses Internal. Founding Partner is invitation-only and agreement-bound; Smiddy's 3d Prints is proposed as first partner, not granted access. The complimentary lifetime licence is intended to cover MarketNexa's own current/future modules, premium features, users, managed hosting and services; third-party charges excluded. Agreement must define bespoke work and participation responsibilities. Transfer requires written MarketNexa approval subject to law; no equity or automatic access.
- **Previously recorded pricing:** Core $19 AUD/month, $5 AUD per additional active user/month and annual billing at ten monthly payments remain provisional assumptions. All module/bundle contents, prices and discounts are configurable and provisional. Basic integrations may be included with relevant modules; premium automation and self-hosted support may be separately charged, with amounts provisional.
- **Recommendation:** Defer billing and activation until the commercialisation milestone. Enforce lifecycle and charge idempotency server-side; keep subscription entitlements separate from roles, authorization and tenant isolation; preserve exportable records throughout grace/retention and require an audited, legal-retention-aware deletion process. **Alternatives:** none for the approved lifecycle rules; payment provider, detailed notice/retry schedules, trial module selection, bundle catalog, legal-hold workflow and partner non-participation remedy remain technical or commercial choices.
- **Can development continue safely?** Yes; no AAMAZ workflow dependency. The two-business technical acceptance gate can use synthetic data. Do not onboard, grant access, publish partner attribution, or access/import partner business data before the relevant agreement/authorization.
- **Multi-tenant classification:** **CORE INVARIANT** entitlement is separate from permission; security/tenant isolation never depends solely on subscription status; billing is idempotent; history is preserved; cancellation/deletion obeys protected export, legal-retention and audit rules. **TENANT-CONFIGURABLE POLICY** plan prices, module bundles/dependencies, seat limits, trial module set, billing interval/discount, retry/notice schedules and retention within legal constraints. **AAMAZ TENANT DEFAULT** Internal licence; provisional Core/user/annual assumptions remain as above; no Founding Partner licence is issued. **FUTURE OPTIONAL CAPABILITY** automated billing/payment processing, provisioning, cancellation/deletion workflows, premium automation and self-host support.

### D-14 — Theme preference scope | Core UI; Module 8 unassigned | **Low**

- **Question:** If color selection is added, is it a per-user preference or a business-wide setting?
- **Current ERP:** No verified theme setting in app or audited scripts. The Owner suggested a color choice under Administration for later consideration.
- **Agreed:** Module 8 is unassigned; no theme scope is approved for initial release.
- **Recommendation:** Defer; if implemented in Core, start with a per-user preference. **Alternative:** a shared brand theme ensures consistency but overrides personal settings.
- **Can development continue safely?** Yes.
- **Multi-tenant classification:** **CORE INVARIANT** accessible contrast and keyboard-operable controls. **TENANT-CONFIGURABLE POLICY** appearance preference scope and palette. **AAMAZ TENANT DEFAULT** none approved for initial release; Module 8 remains unassigned. **FUTURE OPTIONAL CAPABILITY** per-user or business branding themes.

### D-19 — Optional lot/serial traceability | Mod 1, Mod 2 | **Low / future enhancement**

- **Question:** Which materials or finished goods, if any, need lot/serial tracking after the initial release?
- **Current ERP:** Legacy purchase/adjustment paths and stock movements are not a complete multi-location lot/serial ledger. New app does not implement lot/serial tracking.
- **Previously agreed:** Blocking negative stock is a mandatory Core invariant and cannot be disabled. Every movement remains auditable and shared physical identity is preserved.
- **Recommendation:** Defer lot/serial tracking until a specific traceability need is identified. **Alternative:** lot/serial controls add receiving, production and stocktake entry and reconciliation work.
- **Can development continue safely?** Yes. Strict negative-stock denial is already decided and does not depend on this question.
- **Multi-tenant classification:** **CORE INVARIANT** block negative stock and preserve movement integrity. **TENANT-CONFIGURABLE POLICY** optional lot/serial scope and capture points. **AAMAZ TENANT DEFAULT** no lot/serial tracking in the initial release. **FUTURE OPTIONAL CAPABILITY** expiry/recall and serialized traceability workflows.

### D-20 — External integrations and customer storage providers | Core, Mod 2, Mod 4, Mod 5–7 | **Low now; required before each connector is enabled**

- **Question:** Which provider should be investigated and delivered first in each domain, and what commercial permissions, regional availability, fees, rate limits, scopes, data retention and read/write actions are permitted? Which customer file-storage provider(s) should be supported, and what exact inclusion in paid modules or premium automation applies?
- **Current ERP:** The new app has no reusable external integration framework or customer file-storage connector. Manual CSV is the initial sales workflow; legacy Social has a draft campaign receiver, but no verified production API connector to the new ERP. Phone-POS CSV headers/API and current provider agreements are not established.
- **Previously agreed/proposed:** Plan OAuth/API authentication, tenant-specific connection settings/scopes, secure secret handling, signed webhook validation, idempotency and retry/failure queues, external-ID mapping, sync logs/reconciliation, read-only versus separately enabled writes, and independent connector switches. Candidate investigation includes Etsy, Shopify, WooCommerce, eBay, Square Terminal, Stripe Terminal, Google Drive, OneDrive, shipping/label providers, Xero, MYOB, QuickBooks, email/calendar, approved social services, barcode scanners, receipt printers and supported POS equipment. PostgreSQL remains the transactional database. AAMAZ manual sales import remains the initial workflow; no external service may be accessed or registered in this documentation task.
- **Recommendation:** Build and security-review the generic integration boundary before provider adapters. Keep new adapters read-only by default; require per-tenant credentials/scopes, signed webhook checks, idempotent event processing, reconciliation and explicit review before any stock, financial or tax effect. Evaluate each provider's current API, permissions, region, fees and limitations before choosing it. Keep file-storage connectors limited to documents, exports and approved backup copies.
- **Alternatives:** Continue manual, versioned CSV (lowest integration risk, more operator effort); add a narrow provider adapter after due diligence (moderate cost); broad simultaneous connectors (higher maintenance and security risk, delays core workflows).
- **Priority / continue safely:** No blocker to Milestone 1 or the manual operational pilot. High before enabling any provider-specific sync or external write. Continue generic architecture and synthetic tests only; do not register developer apps, connect live services or incur charges without separate approval.
- **Multi-tenant classification:** **CORE INVARIANT** credentials, webhooks and sync state are tenant-isolated; validate signed events, enforce idempotency, audit failures and never let an integration bypass permissions or source transaction rules. **TENANT-CONFIGURABLE POLICY** provider, connection, scopes, read/write mode, mappings, sync schedule and enabled state. **AAMAZ TENANT DEFAULT** manual CSV, no active external connections. **FUTURE OPTIONAL CAPABILITY** marketplace, terminal, cloud-file, shipping, accounting, email/calendar, social and POS hardware connectors; premium automation.

### D-21 — GBM slow-moving stock thresholds | Mod 1, Mod 2, Mod 4 | **Low**

- **Question:** What sales window and low/no-sale threshold should identify proposed GBM clearance candidates, and are historical tier targets still current?
- **Current ERP:** Legacy reports expose trending and stock evidence; they do not establish these new selection thresholds. Historical 86/16/4 tier counts are not confirmed as current.
- **Agreed:** Suggestions never allocate automatically; clearance keeps one shared physical stock balance and its actual cost/retail RRP.
- **Recommendation:** Make window, thresholds and tier targets tenant-configurable; require a human to choose SKU, quantity and tier. **Alternative:** fixed thresholds are simpler but misfit seasonal products or another tenant.
- **Can development continue safely?** Yes for manual candidate selection and configuration design; no automatic allocation.
- **Multi-tenant classification:** **CORE INVARIANT** suggestions never transfer or write off physical inventory by themselves. **TENANT-CONFIGURABLE POLICY** sales window, thresholds and tier targets. **AAMAZ TENANT DEFAULT** no automatic allocation; current candidate thresholds and tier targets unset. **FUTURE OPTIONAL CAPABILITY** scheduled clearance-candidate recommendations.

### D-24 — Variant price, cost and tax inheritance | Mod 1, Mod 2, Mod 6, Mod 7 | **Partially resolved — price override allowed; precedence open**

- **Question:** What exact inheritance/clearing precedence applies between parent and VAR for price, cost estimate, tax class and production settings; how are overrides versioned and approved?
- **Current ERP:** Legacy `Product Stock Variants` has a nonnegative RRP override; the new app has parent product price versions only. There is no variant price history or complete transaction path selecting a VAR.
- **Agreed:** Owner confirms a variant may use the parent selling price or override it; POS uses the selected variant's effective price. Historical transaction price/tax/option snapshots remain immutable. A variant may have its own calculated production cost.
- **Recommendation:** Store an explicit inheritance state distinct from null/missing; version overrides separately; snapshot the selected effective values on each sale/job. Treat tenant tax classification as policy with the appropriate transaction snapshot. Avoid silently defaulting a missing value to zero.
- **Priority / continue safely:** High before VAR pricing, tax invoice or production costing acceptance. Yes for catalog and non-posting configuration design.
- **Multi-tenant classification:** **CORE INVARIANT** exact decimals and immutable snapshots. **TENANT-CONFIGURABLE POLICY** inheritance, overrides and approval. **AAMAZ TENANT DEFAULT:** unresolved; do not seed a variant override or tax rule without Owner selection. **FUTURE OPTIONAL CAPABILITY** automatically suggested variant prices.

### D-25 — Personalisation versus reusable VAR | Mod 1, Mod 2 | **Low**

- **Question:** Which customer choices are one-off order instructions (for example, a name or engraving) and which recurring choices justify a reusable, stock/production VAR?
- **Current ERP:** Legacy product configuration supports defined option combinations; no verified order-level personalisation lifecycle was found. New app has no VAR/order-line relationship yet.
- **Agreed:** Do not generate every option combination automatically; only actual physical configurations become VARs.
- **Recommendation:** Keep unique text/one-off instructions on the order line; create a VAR only for a repeatable physical configuration the business chooses to make/stock. **Alternative:** model personalisation as a VAR, increasing catalog count and creating misleading stock identities.
- **Priority / continue safely:** Low. Yes; no personalized order workflow is needed for the initial release.
- **Multi-tenant classification:** **CORE INVARIANT** order-specific data must not create an accidental permanent SKU or stock balance. **TENANT-CONFIGURABLE POLICY** allowed personalization fields and approval/production rules. **AAMAZ TENANT DEFAULT (PROPOSED)** unique text stays with the order; repeatable physical combinations may be explicit VARs. **FUTURE OPTIONAL CAPABILITY** customer-configurable personalization builders.

### D-28 — Social attribution at parent or VAR level | Mod 4 | **Low**

- **Question:** Should an approved post link only to a parent SKU, or may it link to a specific VAR when the post identifies that configuration unambiguously?
- **Current ERP:** Social's ERP Product Catalog summarizes variant text but does not use structured VAR identifiers; new app Social attribution is not implemented.
- **Agreed:** Social signals are advisory; missing/ambiguous identity must not be guessed and Social cannot create stock/sales actions.
- **Recommendation:** Attribute to parent SKU by default and permit a VAR link only for explicitly reviewed, unambiguous evidence. **Alternative:** parent-only attribution simplifies trends but loses clear variant-specific signals.
- **Priority / continue safely:** Low. Yes for parent-only Social import and reporting.
- **Multi-tenant classification:** **CORE INVARIANT** approved provenance and no inferred product identity or sales conversion. **TENANT-CONFIGURABLE POLICY** attribution granularity and reviewer authority. **AAMAZ TENANT DEFAULT (PROPOSED)** parent SKU; allow explicit VAR attribution only after human review. **FUTURE OPTIONAL CAPABILITY** variant-level social trend models.

### D-29 — Barcode payload for VARs | Mod 1 | **Low**

- **Question:** Should labels encode only the parent SKU, or also carry the physical VAR identifier for stocktake/print selection?
- **Current ERP:** New print-only barcode workflow encodes the tracked product SKU. Legacy source stores VAR IDs separately; no confirmed barcode payload mapping was found.
- **Agreed:** A VAR is not an additional market-sale SKU; barcode printing itself must not change stock or sales.
- **Recommendation:** Keep parent SKU as the sole encoded sellable barcode in the first release; later add an optional VAR label with both parent and VAR text when stocktake needs are confirmed. **Alternative:** encode VAR only, which can break parent-SKU scanning and sale reconciliation.
- **Priority / continue safely:** Low. Yes for existing parent-SKU labels.
- **Multi-tenant classification:** **CORE INVARIANT** barcode payload maps unambiguously to a tenant-scoped record and printing has no transaction effect. **TENANT-CONFIGURABLE POLICY** label templates and optional VAR fields. **AAMAZ TENANT DEFAULT (PROPOSED)** parent SKU barcode only. **FUTURE OPTIONAL CAPABILITY** variant barcode/scan workflows.

## Resolution order

D-06A before a conclusive AAMAZ turnover assessment; D-10 before normalized Social rankings; D-05 and D-06B before live valuation, journals, tax invoices or BAS; D-07 before live refund/settlement exceptions; D-12 before production cutover; D-34/D-35/D-36/D-37/D-38/D-40 before the affected variant stock, production, safety and cost acceptance; D-23 shared dictionaries and D-24/D-25/D-28/D-29 before their optional extensions. D-08 variance handling, D-18 stocktake approval, D-30 locations/transfers and D-11 integrated-accounting architecture are approved; implementation and acceptance tests remain. D-01, D-02, D-04, D-09, D-15, D-16, D-17 and D-22 are resolved policies with implementation/acceptance work outstanding, except that the later MarketNexa VAR inventory requirement supersedes any parent-only stock interpretation.

No item here authorizes changes to live Sheets or shared Supabase, production data changes, live stock or financial posting, deployment, destructive migration, paid resources, or merging to `main`.

## MarketNexa current decision status — 10 November 2026

Full audit and historical Phase 0 evidence: [MARKETNEXA_PHASE_0_AUDIT.md](../MARKETNEXA_PHASE_0_AUDIT.md). Existing D-01–D-33 remain active/resolved as marked, subject to the 10 Nov MarketNexa Architecture & Requirements Review below. AAMAZ market/purchasing roles, not-GST-registered status, GBM service/token/prize separation, shared-inventory requirement, variance authority, location-transfer rules, integrated-accounting architecture and no-automatic-machine-start remain approved. The prior universal parent-only VAR stock interpretation is superseded: commercial parent grouping remains, but separately tracked physical variants require their own canonical UUID identity.

### Blocking Now

**None for the authorized Milestone 1 scope.** Phase 0 and Milestone 1 were approved; the shared physical identity milestone is now complete locally. No open business decision blocked that work. Starting another feature milestone requires separate Owner authorization; this is a scope gate, not a missing business rule.

The approved shared physical identity architecture is implemented locally in migration 037 and covered by synthetic tests. Valuation remains unselected, posting remains disabled, and no live mapping/backfill was authorized.

### Required Before Testing

Open decisions gate only affected tests: D-06A conclusive AAMAZ GST assessment; D-10 combined Social scoring; D-33 stored-value vouchers/gift cards; and new D-34 onward variant/manufacturing representation choices. D-08 variance review, D-18 Owner/Admin stocktake approval and D-30 location/transfer behavior are approved policies and now require implementation/acceptance tests, not further policy answers. VAR stocktake is no longer snapshot-only by universal rule; tests must cover tenant-selected aggregate or per-variant identities and the no-guess Quick-count rule. Approved D-04 receipt exceptions, D-09 Social privacy controls, D-15 backorder/reservation behavior, D-16 retry/scheduling behavior and D-17 three-way matching still require implementation and acceptance tests before enabling their workflows. Keep unresolved exceptional/posting paths disabled.

### D-31 — Numeric demand forecast method and confidence | Mod 4 | Medium

- **Question:** What method, historical window, minimum sample size and confidence display should qualify numeric demand forecasts for operational recommendations?
- **Existing ERP:** Forecast/report tabs and Social forecast signals exist in the workbooks/scripts; supplied exports do not establish a validated, approved replacement algorithm. No new-app forecasting workflow exists. See [ERP_WORKBOOK_DISCOVERY.md](../ERP_WORKBOOK_DISCOVERY.md) and [ERP_SCRIPT_AUDIT.md](../ERP_SCRIPT_AUDIT.md).
- **Previously agreed:** Social and forecast signals are advisory, and cannot directly post stock, production, purchasing or money. Market performance and product trending are intended.
- **Recommendation:** Start with transparent historical counts and seasonality summaries, show sample window and missing data, and label estimates. Do not create action-triggering forecasts until back-tested.
- **Alternatives:** Fixed moving average or seasonal model; each needs documented bias, minimum data and validation against holdout history.
- **Priority:** Medium. **Can development continue?** Yes; descriptive reports and synthetic evaluation do not need this decision. Forecast-driven queue actions do.
- **Classification:** **CORE INVARIANT:** no forecast is an operational transaction. **TENANT-CONFIGURABLE POLICY:** window/thresholds once validated. **AAMAZ TENANT DEFAULT:** no approved numeric method yet. **FUTURE OPTIONAL CAPABILITY:** advanced multivariate/external trend forecasts.

### D-32 — Legacy source-row to physical-item mapping | Core, Mod 1, Mod 2 | High before trial import

- **Question:** When source rows appear to represent the same physical item (including retail/GBM identities, product aliases or variants), which should share one physical inventory item, and which should remain separate?
- **Existing ERP:** Legacy workbook has sellable products, TPLs, GBM products, components, filament, configured variants, stock controls and movement history. Migration 037 now provides shared tenant-scoped physical UUIDs in the new schema, but no legacy workbook rows have been mapped or imported. Static audit does not establish that matching names/codes imply physical identity. See [ERP_SCRIPT_AUDIT.md](../ERP_SCRIPT_AUDIT.md), [ERP_WORKBOOK_STRUCTURE_AUDIT.md](../ERP_WORKBOOK_STRUCTURE_AUDIT.md) and [DATABASE_ARCHITECTURE.md](../DATABASE_ARCHITECTURE.md).
- **Previously agreed:** Multiple commercial SKUs may share one physical balance; use immutable UUID relationships; do not duplicate GBM/retail quantities; never merge from names/displayed SKUs alone. The schema rule is implemented. The outstanding decision is how each legacy source row maps, splits or remains unresolved.
- **Recommendation:** Generate a mapping preview with source identifiers, proposed physical item, aliases and quantity/value reconciliation. Require review for each ambiguous group and leave unresolved rows unmigrated.
- **Alternatives:** Explicitly split a source identity into separate physical items, or approve a specific merge with opening-balance reconciliation. Never auto-merge.
- **Priority:** High before trial/live import, not before schema work. **Can local development continue?** Yes, after separate milestone authorization. No trial or live import can proceed until reviewed mapping, units, opening quantity, location, valuation and historical source references reconcile.
- **Classification:** **CORE INVARIANT:** no silent merge or duplicate balance. **TENANT-CONFIGURABLE POLICY:** inventory classifications and how the business groups physical goods. **AAMAZ TENANT DEFAULT:** one item for retail/GBM only where Owner-reviewed mapping proves it is the same physical product. **FUTURE OPTIONAL CAPABILITY:** assisted duplicate matching; recommendations never merge records.

### Required Before Production

Existing policy gates remain: D-05 accounting basis/valuation; D-06B registered-period tax/BAS; D-07 payment/refund/settlement exceptions; D-12 verified recovery capability and hosting choice. D-08 variance approval, D-18 stocktake approval, D-30 locations/transfers and D-11 integrated-accounting architecture are resolved; their implementation and tests must pass before affected workflows are enabled. D-04, D-09, D-15, D-16 and D-17 are resolved policies with implementation and tests still required. D-06A facts are required before conclusive AAMAZ turnover status. D-33 must be resolved before gift cards or prepaid vouchers are tested as a live accounting lifecycle or released. D-13 commercial licensing and D-20 integrations are not required for the initial manual pilot, but are required before the corresponding commercial services are sold or connected.

### MarketNexa open items already represented elsewhere

- **D-13:** exact trial modules, payment provider and operational notice/retry schedules, bundle contents/discounts and legal-hold deletion procedure, plus the Founding Partner non-participation remedy and public acknowledgement/commission/equity terms. Approved lifecycle rules and Internal AAMAZ classification are recorded; this decision does not block Milestone 1.
- **D-20:** external market discovery, online storefront, social or other external connectors; initial manual entry/CSV does not require a provider choice.
- **D-10:** exact combined-score formula; comparison periods are tenant-selected with no fixed default, and raw volume/rate plus Daily/Lifetime values can be shown separately.
- **D-12:** initial hosting model/provider/region/budget, customer file-storage and backup procedures, self-host scope, and recovery feasibility/cost; the current target does not prove a provider can meet it.
- Offline POS and advanced machine integration are optional future capabilities in the MarketNexa handover, not initial-release blockers.

### Classification

For all approved rules and decisions, distinguish **CORE INVARIANT**, **TENANT-CONFIGURABLE POLICY**, **AAMAZ TENANT DEFAULT**, and **FUTURE OPTIONAL CAPABILITY**. AAMAZ identifier formats, GST status/rates, role defaults, costing rates, printer configuration, GBM threshold and market policies must stay in AAMAZ tenant data; they must not become global constants. No new decision above blocks the Phase 0 audit.


## Owner approval record — 10 Nov 2026

The following are approved and must not be re-asked as open business decisions: D-08 unexplained variance handling; D-18 stocktake and service-consumable approval; D-30 tenant-configurable locations and Owner/Admin transfer posting; D-11 full integrated accounting architecture; and service-consumable attribution (unattributed items remain flagged until Owner/Admin classifies them with a mandatory comment). Implementation and acceptance evidence remain outstanding. Detailed accountant policy gates D-05/D-06B/D-07 are not resolved by approval of the accounting architecture.

## MarketNexa universal architecture review — 10 Nov 2026

The Owner requirements below are approved design principles. This documentation review adds no feature implementation or stock-posting authority. AAMAZ remains a tenant profile; rules and operational settings are configurable, subject to Core safety invariants.

### Decisions to settle before affected acceptance testing

#### D-34 — Variant inventory granularity and aggregate-count reconciliation | Core, Mod 1, Mod 2 | **High before variant stocktake/POS testing**

- **Question:** Is aggregate-vs-separate stock tracking configured per parent or per variant, and what controlled workflow converts an aggregate on-hand balance into child VAR balances? How is an aggregate quick-count difference represented when variant balances exist?
- **Evidence:** Migration 035 has variant UUID/options but no inventory link. Migration 037 keys commercial products to canonical physical UUIDs; migrations 038–039 add location balances, transfers and location-aware reservations, but no variant balance/conversion workflow. No live mapping is authorized. Earlier registers treated VAR quantities as snapshots; this newer instruction supersedes that universal rule.
- **Approved rule:** Separately tracked, physically distinguishable variants have distinct canonical inventory identities; parent remains commercial grouping; no duplicate units or guessed allocations. Quick aggregate discrepancy stays unresolved/non-posting until reconciled.
- **Recommendation:** Explicit mode per parent with child VAR identities only when separately tracked; block mixed parent/child balances for the same units. Provide a non-posting conversion preview and require counted/reconciled quantities before activation.
- **Alternatives:** per-variant toggle offers flexibility but creates difficult mixed aggregate math; universal per-VAR tracking adds unnecessary records; parent-only tracking loses variant demand information.
- **Can work continue?** Yes for catalog, pricing design and synthetic architecture. No variant stocktake or stock posting until mode and migration/reconciliation are specified and acceptance tests pass.
- **Classification:** **CORE INVARIANT** one physical unit/balance and no guessed posting. **TENANT-CONFIGURABLE POLICY** granularity and conversion process. **AAMAZ TENANT DEFAULT** preserve parent SKU as sale grouping; explicitly track VAR mix where required for stock/demand. **FUTURE OPTIONAL CAPABILITY** assisted historical mapping.

### D-34 validation status addendum — 10 November 2026

The existing D-34 decision remains open as written above; this is an evidence update, not a second decision. Stage 1 location/transfer validation now passes locally through migration 039, but no variant inventory relation or conversion flow exists. Approved aggregate and separately tracked modes, canonical UUIDs, no duplicate units and non-posting Quick-count discrepancies remain unchanged. Stage 2 implementation still requires separate authorization.

#### D-35 — Variant recipe, price and setting inheritance | Mod 1, Mod 2, Mod 3 | **High before variant cost/production testing**

- **Question:** Which fields use parent defaults versus sparse VAR overrides; how do overrides inherit/clear; which role approves; and what is effective-dated?
- **Evidence:** Migration 018 contains parent-product recipe versions/lines; migration 035 variant catalog has no recipe, price, cost or production-profile link. Historical recipe semantics are not proven by legacy fields.
- **Approved rule:** A VAR uses the same parent/base recipe with configured ingredient/material/component/quantity differences; a materially different process uses a separate manufacturing configuration. Variant price may inherit or be overridden. Existing jobs and transactions preserve their selected immutable snapshot.
- **Recommendation:** Version a base recipe plus explicit sparse variant overrides; resolve into immutable job recipe snapshot at release; version variant price independently and retain transaction snapshots. Unknown settings remain unset.
- **Alternatives:** whole recipe per VAR duplicates maintenance; implicit live inheritance can silently rewrite an in-progress job; separate manufacturing configuration for all variants is overly complex.
- **Can work continue?** Yes for catalog only; production/cost acceptance needs precedence, approval and snapshot rules.
- **Classification:** **CORE INVARIANT** historical snapshots, exact units and no duplicated consumption. **TENANT-CONFIGURABLE POLICY** overrides, approvals and price selection. **AAMAZ TENANT DEFAULT** shared base recipe and parent grouping with explicit color/material configurations. **FUTURE OPTIONAL CAPABILITY** automated override suggestions.

#### D-36 — Manufacturing configuration, stage graph and job pinning | Mod 1, Mod 3 | **High before production execution testing**

- **Question:** What constraints define a materially separate manufacturing configuration; may stages branch/rework/repeat; and what change/cancel workflow applies after job release?
- **Evidence:** Recipe versions and draft plans exist, but no verified stage execution, actual material issue/output or job-revision pinning workflow exists. Legacy queue and printer scripts have inconsistent completion effects.
- **Approved rule:** Support multi-stage operations and retain recipe versions; in-progress jobs do not silently switch revisions; failed partial work preserves usable prior stages/components. Owner/Admin approves rework.
- **Recommendation:** Release a job against an immutable expanded stage/recipe snapshot; revisions apply only to future jobs; stage graph validation prevents cycles and ambiguous output ownership.
- **Alternatives:** lock catalog for all open jobs (operationally restrictive); auto-upgrade jobs (history unsafe); allow arbitrary graph edits (hard to reconcile).
- **Can work continue?** Yes for design and non-posting drafts; no actual stock consumption until job snapshot, transitions and corrections are tested.
- **Classification:** **CORE INVARIANT** one audited input/output effect per event. **TENANT-CONFIGURABLE POLICY** stages, operation constraints and approval grants. **AAMAZ TENANT DEFAULT** no automatic machine start. **FUTURE OPTIONAL CAPABILITY** telemetry/auto-start.

#### D-37 — Equipment eligibility and safety constraints | Core, Mod 3 | **Critical before scheduler testing**

- **Question:** Which capability fields and required evidence establish equipment/material/process compatibility, supervision, lockout and return-to-service authority per industry?
- **Evidence:** Legacy printer maintenance records do not form a universal equipment safety registry. No current generalized equipment template/asset/operating setup or scheduler is implemented.
- **Approved rule:** Equipment model is Template → Vendor Equipment → Operating Setup → Manufacturing Operation. Maintenance, operating restrictions, supervision and safety override optimization; unknown eligibility must not be treated as safe.
- **Recommendation:** Fail closed on missing required compatibility/lockout data; owner-configured approval and safety records; safety lockout prevents schedule suggestion until explicitly cleared.
- **Alternatives:** dimensions-only compatibility (unsafe); universal platform limits (incorrect across industries); advisory warning only (insufficient for hard restrictions).
- **Can work continue?** Yes for architecture; scheduler acceptance and production execution require tenant safety schema/authority rules.
- **Classification:** **CORE INVARIANT** a locked/known-ineligible machine cannot be recommended. **TENANT-CONFIGURABLE POLICY** capabilities, operating limits and supervision. **AAMAZ TENANT DEFAULT** equipment measurements unset until verified. **FUTURE OPTIONAL CAPABILITY** sensor telemetry.

#### D-38 — Shared-batch time, energy and cost allocation | Mod 1, Mod 3, Mod 6 | **High before batch costing/valuation**

- **Question:** How are shared kiln/printer/production setup time, machine energy, labor, overhead, yield and scrap allocated among products in one batch?
- **Evidence:** TPL estimates and effective-dated rates exist; no approved shared-batch allocation or inventory valuation method is selected (D-05).
- **Approved rule:** Estimate by actual good yield and applicable tenant rates; do not equate estimates with inventory value or post a valuation method without approval.
- **Recommendation:** Keep per-run actual pool and output quantities, expose candidate allocation bases and comparisons, and leave valuation posting disabled until accountant approval.
- **Alternatives:** equal unit split; machine-time/energy share; direct material plus proportional overhead. Each can materially alter margin and inventory value.
- **Can work continue?** Yes for cost estimates with disclosed assumptions; no batch valuation/COGS posting until D-05 and this basis are approved.
- **Classification:** **CORE INVARIANT** cost pool reconciles without duplication. **TENANT-CONFIGURABLE POLICY** costing basis/rates. **AAMAZ TENANT DEFAULT** no approved valuation allocation. **FUTURE OPTIONAL CAPABILITY** optimized multi-product batch planning.

### Required before testing or production; not current implementation blockers

#### D-39 — Quality threshold sample sizes and escalation | Mod 3, Mod 4 | **Medium**

- **Question:** What minimum samples, windows and escalation rules qualify quality alerts and lifecycle progression?
- **Evidence:** No quality dataset/engine implemented. AAMAZ 7% is an intended tenant alert setting, not an industry benchmark.
- **Recommendation:** Keep thresholds advisory/configurable, show denominators and sample size, and prevent automatic lifecycle promotion until formulas are approved and back-tested.
- **Can work continue?** Yes for raw yield/failure counts and transparent reporting; automatic thresholds require this decision.
- **Classification:** **CORE INVARIANT** correlate ≠ cause; show sample. **TENANT-CONFIGURABLE POLICY** thresholds and escalation. **AAMAZ TENANT DEFAULT** 7% proposed alert only. **FUTURE OPTIONAL CAPABILITY** validated predictive quality models.

#### D-40 — Material/component substitution safety and approval | Mod 1, Mod 3, Mod 5 | **High before substitute consumption**

- **Question:** When may a material/component be substituted, what compatibility evidence is required, and who approves substitutions before or during production?
- **Evidence:** New app has catalog/recipe foundations but no complete substitution execution. Legacy records do not establish universal equivalence.
- **Recommendation:** No silent substitute; require explicit compatible-item mapping, quantity/unit conversion, reason and authorized approval; snapshot selected substitute on job actuals.
- **Alternatives:** allow vendor-maintained equivalents; require per-job Owner/Admin approval; prohibit substitution. No global equivalence assumptions.
- **Can work continue?** Yes without substitutions; do not consume a substitute under an open policy.
- **Classification:** **CORE INVARIANT** actual material consumed is recorded once and traceably. **TENANT-CONFIGURABLE POLICY** equivalence and approver. **AAMAZ TENANT DEFAULT** no automatic substitution. **FUTURE OPTIONAL CAPABILITY** suggested alternatives.

#### D-41 — Universal units, pack conversion and precision | Core, Mod 1, Mod 2, Mod 3 | **High before cross-category inventory**

- **Question:** Which base units, conversion precision and rounding points are allowed for mass, length, volume, area, count, time and energy, and how are incompatible dimensions rejected?
- **Evidence:** Selected supplier/recipe conversions exist; no complete universal unit/conversion model is verified.
- **Recommendation:** Store a canonical dimension/base unit and immutable conversion snapshot per receipt/recipe/production event; reject incompatible conversions; retain exact internal precision and round only at defined display/settlement boundaries.
- **Can work continue?** Yes within current validated units; broad multi-industry costing/stock acceptance requires this matrix.
- **Classification:** **CORE INVARIANT** dimensional correctness and no silent rounding loss. **TENANT-CONFIGURABLE POLICY** custom units and pack sizes. **AAMAZ TENANT DEFAULT** verified filament/hardware units only. **FUTURE OPTIONAL CAPABILITY** provider-specific conversion catalogs.

#### D-42 — Trial limits, replenishment and availability interaction | Mod 1, Mod 3, Mod 5 | **Medium before automated replenishment**

- **Question:** How do maximum trial units/cost, established lifecycle, made-to-order availability, stock targets and temporary max overrides interact and expire?
- **Evidence:** No complete forecast/replenishment engine exists. Requirement approves balanced trial limits but no final thresholds/formulas.
- **Recommendation:** Treat trial caps and normal min/max as separate versioned controls; temporary override requires reason/scope/expiry and cannot bypass a trial cap; recommendations remain non-posting.
- **Can work continue?** Yes for manual target configuration and draft recommendations; automatic purchasing/production queue actions need policy and tests.
- **Classification:** **CORE INVARIANT** no recommendation silently creates supply or overrides safety. **TENANT-CONFIGURABLE POLICY** targets, trial limits, lifecycle. **AAMAZ TENANT DEFAULT** no numeric trial cap yet. **FUTURE OPTIONAL CAPABILITY** automated calibration.

### Future enhancements

Shared option dictionaries (D-23 extension), predictive quality, advanced forecasting, equipment telemetry, automated variant suggestions, lot/serial tracking, provider integrations and commercial licensing remain optional or separately gated as recorded in the existing decision entries. These requirements do not authorize implementation or reorder the approved six Stage 1–6 sequence.
