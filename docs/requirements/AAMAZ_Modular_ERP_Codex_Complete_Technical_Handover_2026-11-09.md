# AAMAZ CREATIONS — MODULAR ERP, ACCOUNTING & INTELLIGENCE
## Complete business-rules and technical implementation handover for Codex

**Version:** 1.0 — 9 November 2026
**Audience:** Codex / software engineering, database, QA and product design
**Purpose:** Preserve AAMAZ's established business decisions while building a modular, potentially licensable ERP and Xero-like accounting platform.
**Status:** Product specification and historical design evidence. **NOT** a certification that any particular legacy or new function works.
**Owner's latest instruction takes precedence:** Core + Modules 1–7 below; **Module 8 intentionally unassigned**. GBM standard prize cost limit **$1.20** (supersedes $1.00). No live financial/stock posting until transaction rules are verified.

> **Codex: read this entire document before writing code.** Compare each statement with the current repository, Supabase migrations, exported Apps Script sources and workbook schemas. Mark `CONFIRMED_REQUIREMENT`, `VERIFIED_LEGACY_BEHAVIOUR`, `IMPLEMENTED_NEW_APP`, `PROPOSED_DESIGN`, or `NEEDS_OWNER_DECISION`. Never confuse a requirement with proven implementation. Preserve all already-working code and restrictions. Never modify the LIVE Sheets ERP, run scripts from a recovery copy, or activate production stock/financial posting without explicit approval.

---

# 0. Executive architectural decisions

1. **Product strategy:** AAMAZ is the first tenant/customer; design for later multi-business licensing without forcing a premature public SaaS rollout. Business-specific defaults are configuration, not universal code.
2. **Core Platform is required and not a paid module.** Modules are independently enabled/disabled by entitlements, but depend on shared identity, audit, configuration, master-data, event and transaction infrastructure. A disabled module must not compromise data integrity.
3. **Module 1 — Production & Inventory:** base package; stock control, products, manufacturing basics, cost estimates, barcode labels. Do not mistake it for Module 3 smart automation.
4. **Module 2 — POS & Business Transactions:** sales channels (market, online, manual), orders, invoices, payments, returns/refunds, purchasing/receiving, stocktakes and bank reconciliation. Marketing label **“POS”**; subtitle **“Markets, Sales, Purchasing & Reconciliation.”** Online orders are in Mod 2; external store connectors can be later add-ons.
5. **Module 3 — Production Automation:** Smart Print Queue, scheduling, capacity, roster-aware planning and automated recommendations; requires Mod 1 and relevant order signals from Mod 2 where used.
6. **Module 4 — Social Intelligence & Trends:** social import, attribution, scoring, review, trends, controlled insight export; no direct financial or inventory writes.
7. **Module 5 — Purchasing Automation:** suggestions, reorder workflows and automation on top of **Mod 2's purchasing records**, with inventory signals from Mod 1; no second purchase-order ledger.
8. **Module 6 — Accounting & Financial Reports:** double-entry ledger, chart of accounts, A/R, A/P integration, P&L, balance sheet, cash flow and close controls; consumes authoritative Mod 2 transaction events, does not duplicate them.
9. **Module 7 — GST & BAS:** Australian tax configuration, tax coding, BAS workpapers and reports; depends on the accounting transaction foundation. **Do not claim ATO lodgement or bank-feed integrations until built and authorised.**
10. **Module 8 — UNASSIGNED.** Legacy Maintenance combines equipment maintenance and platform testing/backup/recovery. Platform security, audit, backup and recovery belong in **Core**; printer/equipment maintenance may belong in Mod 1/3 or a future module. Do not name, price or build Mod 8 until scope is approved.
11. **Non-negotiable separation:** commercial transaction processing (Mod 2), ledger posting (Mod 6), tax treatment (Mod 7) are distinct bounded contexts with well-defined contracts. The absence of Mod 6/7 must not corrupt sales or inventory. Likewise, Mod 6/7 should be able to process imported opening balances and approved events without duplicating operational records.
12. **Migration:** existing Google Sheets + Apps Script remains LIVE until separately approved cutover; new application is built/tested in isolation.

# 1. Evidence and source-of-truth hierarchy

**Authority order:** (1) latest explicit owner decisions; (2) approved decision register/specifications; (3) actual current workbook data and script behavior; (4) earlier handovers/examples; (5) proposed engineering design. When sources conflict, **report** conflict, never silently resolve it. Accounting/tax policies require owner/accountant approval where indicated.

**Existing source material (read-only unless expressly authorised):**

| System | Identifier / reference | Intended use |
|---|---|---|
| LIVE Master ERP spreadsheet | `[redacted workbook ID; original remains in owner-provided handover]` | operational workbook, read-only analysis |
| Master ERP Apps Script project | `[redacted Apps Script project ID]` | legacy source export |
| Social Intelligence Apps Script project | `[redacted Apps Script project ID]` | social source export |
| Maintenance Apps Script project | `[redacted Apps Script project ID]` | maintenance source export |
| Social Intelligence workbook (historical) | `[redacted workbook ID]` | verify current workbook identity |
| Business Maintenance Workbook | `[redacted workbook ID]` | audit, backups, recovery readiness |
| Business Google identity | `[redacted business Google identity]` | use business account only for project work |
| Local new-app workspace | `AAMAZ-Development/aamaz-erp` | inspect actual Git repo and branch |

These IDs are **sensitive configuration references**: do not publish in customer-facing UI, hardcode them in the new app, or embed them in publicly distributed templates. The current conversation has prior handovers and historical archive `AAMAZ_ERP_Full_Backup_20261020.zip`; October archive is **not** necessarily current November source. Export all three live Apps Script projects separately with `clasp clone <scriptId>` in separate folders; **never** `clasp push` to legacy projects. Export scripts and inspect workbook schema independently (source export does not include spreadsheet cell data). Scrub secrets/PII before repository commits.

**Repository history to verify, not assume:** React + TypeScript (Vite), Python 3.14/FastAPI, PostgreSQL/Supabase; backend files `main.py`, `auth.py`, `access_management.py`, `users.py`, `user_profiles.py`, `invitation_onboarding.py`. Milestone 1.8 secure profiles commit historically `b269b...`; Temporary Roles Option 3 chosen (temporary roles **and** module permissions). Historical SQL files include `202611060001_initial_foundation.sql`, `002_business_configuration.sql`, `003_users_permissions.sql`, `004_access_management_rpc.sql`, `005_invitation_acceptance.sql`, `010_user_profiles.sql`. Verify exact names, state and tests.

# 2. Core Platform — required foundation (not a paid module)

**Responsibilities:** business/tenant registration, identity/authentication, user profiles, invitations, secure onboarding, roles and granular permissions, temporary roles, module entitlements, business settings, time zone/currency, numbering/ID allocation, shared file/attachment handling, audit log, notifications, secure jobs, backup/restore, operational diagnostics, error tracking, import/export framework, feature flags, integrations framework, shared reporting primitives, global search, UI shell/navigation, API versioning and data migration infrastructure.

**Security:** all data business-scoped (`business_id`); enforce RLS and server-side permission checks, never just hidden menu controls. No Supabase service-role key in frontend. Access token claims alone are not sufficient for dynamic revocation; check current effective permissions. Use least privilege, separation of duties, audit sensitive reads/changes, CSRF/XSS/input validation, rate limits, secret rotation, secure signed URLs for attachments. Test cross-business access denial and object-level authorisation.

**Temporary roles — approved direction:** Option 3 = temporary roles plus module-level permission management. Preserve existing source restrictions. Owner-controlled assignment, expiry, revocation, reason and audit; earlier design specified view-only initially and max 30-day assignment, **verify latest source before hardcoding**. Permission endpoint concept `/permissions/me`. A user with a module entitlement does not automatically have permission to post money, alter inventory or approve exceptions.

**Entitlements vs authorisation:** `tenant_entitlements` determine which modules a business can access; `user_permissions` determine what an individual may do within enabled modules. Dependencies enforced at enablement and runtime; grandfathered records remain readable/exportable under an explicit policy if a module is disabled. **No automatic data deletion or broken journals on module downgrade.** Licensing/pricing rules are future decisions, not invented here.

**Core audit:** append-only business event log with event ID, source system, source record, actor, tenant, timestamp, before/after or field-level change, correlation ID, idempotency key, approval reference, reversal link and reason. Business-local display time Australia/Perth by default; UTC stored internally.

**Backups/recovery:** backups of data and attachments, integrity verification, restore drills, protected/pre-change backups, explicit recovery sign-off. Legacy design: weekly and maintenance backups, monthly/annual archives; target retention 12 weekly, 12 monthly, 7 annual, no unapproved automatic deletion, quarterly/annual recovery tests. Historical recovery `RCT-97574944-A` remained `Not Tested`; creating a copy is not proof of safe isolation. Platform backup/audit belong in Core, **not** a paid Module 8.

**UI principles:** responsive Windows/Android/PWA; polished dialogs/popups with dropdowns, minimal manual entry, accessible controls; navigation grouped Finance, Production, Inventory & Products, Market Sales, Admin & Navigation, filtered by entitlements + user permissions. Do functional completion before final ERP-wide visual tidy. Existing Apps Script golden rule: full replacement files, stable live filenames without pack numbers, archive legacy names with `ZZ_Archive_`; for new app provide complete files and migrations, not isolated snippets.

# 3. Module 1 — Production & Inventory (base package)

## 3.1 Catalog and identities

- Sellable SKUs: **single sequential `AAZ-xxxxx` sequence** across all sellable categories; not separate category-specific prefixes. Example `AAZ-00003` Multi Fidget. Legacy GBM/business-print/Cricut SKU generators may exist and require mapping, not replication.
- Manufacturing family `TPL-xxxxx` groups physically identical production; example `TPL-00249` Multi Fidget. Printable components `CMP-xxxxx`, filament `FIL-xxxxx`; optional variant identities as found in source. **Commercial identity is not physical inventory identity.**
- Categories locked: `3D Printed Items`, `Cricut Items`, `Business Prints`, `GBM Prize`, `GBM Consumable`, `Giftware`, `Custom Prints`, `Misc Items`, `Others`.
- GBM prize subcategory/tier: `Minor`, `Major`, `Grand`. Other previously used subcategories include Kids Games, Pet Products, Keychains, Home Decor, Flexi, Personal, Business, Other; verify active controlled list.
- Component types: `Base`, `Topper`, `Body`, `Insert`, `Accessory`, `Hardware`, `Build`.
- `Active?` and `Show in Order Form?` are distinct. Online form shows only active, order-form-enabled sellables; manual order selection must include all eligible products, not just online-visible products.
- Product lifecycle supports `Draft`, ideas/costing capture, `Continue Costing`, production-ready/active; no sellable SKU allocation assumptions without checking existing generator.

## 3.2 BOM and production models

A sellable finished item can require many printed components and purchased hardware items; each plate has time, grams/material/color, runs, yield and printer. Multi-plate and multi-run builds must compute final unit cost from **finished build yield**, not number of plates. Support batch yield, multi-colour (up to four in prior workflow; printer-specific maximum may be lower), packaging extras and optional labour. Hardware purchase packs convert to per-unit cost (e.g. pack of 100 magnets = 50 sets if two magnets per set). Support finished assemblies and nested BOMs with cycle detection.

**Example validation fixtures (do not treat as current product master):**
- Multi Fidget `TPL-00249`, `AAZ-00003`, 12 finished units per example build.
- Little Archaeologist Play Set: 8 plates, 3 finished products per build, $0.45 packaging per unit, historical estimated unit cost **$21.98**; plate 8 had 3 runs. Preserve distinction between estimate and actual posted cost.
- Mario Statue: 18 printed components, 2 printed hardware parts, 2 magnets per finished product.
- Clicker: base + letter/topper, letters A–Z, 0–9, emoji, color variants.
- Clicker Ball: 17 finished from five plates, 558.41g PLA, 37h print, 12 clickers at $0.04 each per unit, ~3min assembly, sold loose.
- Chuppa Chupps Opener: 19 per plate, 113.22g, 4h48m, keychain $0.10 per unit.
- Toy Egg: 40.01g, 2h53m, yield 1. Pasta Play Set: five plates, 317.43g, 16h44m, yield 1. Snake Eyes product: 208.96g, 14h37m, eyes $0.23/set, yield 1.

## 3.3 Costing engine

**Configurable historical defaults:** PLA $35/kg, PETG $38/kg, TPU $40/kg, ABS $45/kg; electricity $0.19/kWh; printer power 0.10kW; labour $30/hr, recorded in 0.25h increments where configured. Straight prints exclude labour by default; assembly/finishing may add it. Default packaging is **not** universally $0.45; that was used on specific products. Multi-material cost `Σ(grams_i / 1000 × rate_i)`; electricity `hours × kW × tariff`; hardware `qty × unit cost`; assembly/packaging extras per unit. Costs may use estimated standard rates for pricing but **accounting inventory valuation requires an approved method and source of actual costs**. Never use binary floats for money; use decimal arithmetic and documented rounding.

Pricing wizard previews base cost and 50/60/70% suggestions; explicitly distinguish markup-on-cost from margin-on-price. User chooses retail RRP. GST-inclusive retail pricing (10% where taxable), invoice displays GST separately.

## 3.4 Inventory ledger and invariants

- Stock Control = authoritative current balance/view; Stock Movements = immutable auditable source of change. Model `on_hand`, `reserved`, `allocated_to_location`, `available`, and `in_production` distinctly; avoid double-counting across physical locations and commercial SKUs.
- Supplier receipt increases relevant material/finished inventory; manufacturing completion consumes inputs and adds finished goods once; order reservation reduces **available**, not physical on-hand; order fulfilment deducts finished goods once; market POS posting deducts once; approved stocktake variance creates adjustment; returns to sellable inventory only after inspection; damage/loss writes off with approval; transfer changes locations, not total business quantity.
- **Packaging materials** are separately tracked; actual packaging used is deducted on `Packed`, not at order capture, and must not be deducted again at fulfilment. Avoid double-expensing if included in cost estimate.
- Never silently allow negative stock. **Until owner decides override policy, block transactions producing invalid negative on-hand/available.** Check all concurrent reservations/deductions atomically.
- Barcode labels and scan/lookup belong in Mod 1. Barcode encodes stable item/location/lot identity, not a mutable price. Avoid reusing identifiers.
- Inventory adjustment permissions and approvals are configurable; pending owner confirmation, restrict stocktake final approval to Admin. All adjustments need reason, actor and idempotency.
- Physical stocktake workflow: `Save Progress → Review Variances → Post Selected Stock → Close Stocktake`; save does not post; uncounted ≠ zero; post only selected approved rows once; record snapshot/movements since snapshot; closed session cannot silently reopen/edit.

# 4. Module 2 — POS & Business Transactions

**Menu:** `POS` / `Markets, Sales, Purchasing & Reconciliation`. It includes market POS, online and manual/phone orders, invoices/payments, returns/refunds, purchasing/receiving, stocktakes, and **operational bank reconciliation**. Bank transaction matching is here; Mod 6 owns resulting ledger journals and financial statements, Mod 7 tax coding/BAS. Do not create competing sources of truth.

## 4.1 Order and sales states

Proposed canonical lifecycle: `Draft/Captured → Reviewed/Approved → Reserved or Make-to-Order → Production Authorised → In Production → Completed → Packed → Fulfilled/Collected → Closed`; invoicing and payment are **orthogonal state machines** and may occur at different points. Codex must map actual legacy status names/transitions. An order can be invoiced before manufacture; do not force a single linear sequence.

- Online/manual capture does not immediately deduct physical stock. Reserve eligible available finished stock under approved order rules; deduct on fulfilment exactly once. For made-to-order, component consumption occurs under manufacturing events; never deduct finished goods twice.
- Trusted customer flag may authorise print before payment; approval must be explicit, auditable and permission-controlled. Standard payment gate needs verification.
- Invoice policy: **one invoice per Order ID**, lock association. Prepare/review/send are separate. `Reviewed` checkbox/approval gates **optional** email send. Revisions, credit notes and cancellation must not create duplicate invoice IDs or silently overwrite posted documents.
- GST-inclusive RRP and discounts; invoice shows tax separately. Customer order discounts may include unique one-time codes, example `GDAY10` campaign 10%, first 50 uses, one use per customer, codes DM-distributed. Enforce concurrency-safe redemption, expiry/eligibility and audit; social engagement is not a sale.
- Partial payments, deposits, allocations, credit balances, cancellations, replacements, refunds and returns need separate events and reversal semantics. Deposit liability/tax treatment **not approved**; block automated tax/GL treatment until resolved. A refund does not automatically restock a damaged/undelivered item; inspection and separate stock event required.

## 4.2 Market POS and reconciliation

Market event has location (manual entry), event date (default today but **not Sundays only**), weather/conditions `Fine`, `Hot`, `Cold`, `Windy`, `Raining`, `Humid`, `Storm Risk`, `Poor Foot Traffic`, stall fees, provider credits, payment/takings, transaction count, average sale, reconciliation status, GBM counts. Payment method may be optional for quick POS entry in legacy flow, but payment tender and settlement must be captured/mapped for reliable accounting.

**Market Sales** = transaction detail; **Sales History** = official reporting/trending. A posted market sale updates inventory once and produces one authoritative sales event; flowing into Sales History must **not** create a second sale or stock deduction. Reconcile cash/card/merchant settlements, fees, provider credits, takings and event paid status separately. Historical event `EVT-00000001` and sale `MSL-000163` are audit examples, not hardcoded identifiers. Monthly dashboards separate customer/online/market revenue.

## 4.3 Purchasing and receiving (base transactional functions)

Supplier catalog, purchase requests/POs, line quantities/costs, received quantities, backorders, invoices/bills, returns to supplier, receipt variances, landed costs and approvals. Receiving changes stock once per accepted receipt, not when PO is created. Bill matching and payment are separate. This is **Mod 2**, not Mod 5. Mod 5 adds automation and recommendations over these records. Hardware pack conversions and filament SKU/provider catalogs must preserve supplier SKU and internal `FIL-` identity.

## 4.4 Stocktakes and bank reconciliation

Stocktakes live in Mod 2 workflow while reading/writing Mod 1 inventory ledger. Bank reconciliation lives in Mod 2 as an operational matching workflow (bank imports, transaction matching, exceptions, unreconciled lines), while Mod 6 posts/reconciles accounting journals. Mod 2 must function without an enabled Mod 6 by retaining auditable operational records; later enabling Mod 6 must migrate/backfill **once**, never replay duplicate money.

# 5. Module 3 — Production Automation

**Dependencies:** Mod 1 required; Mod 2 order signals optional/required for order-driven queue workflows. Mod 1 can record basic builds manually; Mod 3 provides Smart Print Queue, production scheduling and automated recommendations. Preserve human override and audit.

**Printers (historical; verify live):**

| ID | Model/nickname | Volume mm | Multi-colour | Historical materials |
|---|---|---|---|---|
| PRN-001 | K1Max / Max | 300×300×300 | No | PLA, PETG, TPU, ABS, PLA-CF |
| PRN-002 | HiCombo1 / AzAz | 260×260×300 | Yes | PLA, PETG |
| PRN-003 | HiCombo2 / Main | 260×260×300 | Yes | PLA, PETG |
| PRN-004 | Sparkx i7 / Sparkie | 260×260×255 | Yes | PLA, PLA Silk, PETG, TPU, PLA-CF |

Smart queue uses due date, paid/trusted production authorisation, materials/colors, printer fit/availability, stock, estimated duration, priority, roster and maintenance. Weekly Print Board uses printer lanes, 30-minute slots, visible 06:00–23:00; **avoid starts 23:00–06:00**, but overnight unattended prints started earlier are allowed. Printer maintenance historical cadence every 14 days, 6-hour windows, staggered. 56-day roster cycle latest confirmed start **20 April 2026**; historical day/night/off windows reflect operator availability, not a blanket prohibition on unattended printing. Market dates can override operator availability. Do not embed the personal roster as a generic SaaS default.

Production execution: start, pause/complete/fail/requeue, partial failures (e.g. 25 batch with 5 failed), material usage, yields, printer events, job references and immutable consumption postings. No duplicate finished goods when requeued or retried. Draft/costing → production-ready → schedule; distinguish estimates vs actuals.

# 6. GBM — cross-module special business process

GBM spans Mod 1 inventory/costing, Mod 2 markets/POS, Mod 3 optional manufacturing scheduling, Mod 6 ledger and Mod 7 GST. **Do not build a separate inconsistent GBM inventory or costing engine.**

## 6.1 Commercial and prize rules

- Tiers `Minor`, `Major`, `Grand`. Fixed **$3.00 GBM prize RRP** in legacy product configuration and **$3.00 customer token/play price** in owner discussion. Do not count both as separate revenue; exact payment event and tax classification must be verified.
- **Latest standard GBM maximum unit manufacturing cost = $1.20** for all tiers; supersedes $1.00. This is **eligibility**, not inventory valuation, not a cost cap applied to actual cost. Cost <= $1.20 normal eligibility; > $1.20 requires authorised manual exception with reason, actor, time, actual cost, amount over limit and quantity/tier. Example historically discussed more-expensive clearance items; retain their actual cost.
- Prize cost uses common Mod 1 engine: filament, electricity, hardware, optional labour, packaging only if used, all plate/runs/components divided by actual finished yield. Cost must never be replaced with $1.20 or $3.00. Tier does not automatically set cost.
- **Pricing safeguard:** assigning a retail product to GBM **must not overwrite its retail RRP, original `AAZ-` identity, TPL manufacturing family, BOM or inventory cost**. GBM and retail commercial contexts can reference same physical finished stock; no duplicate inventory. Retail pricing suggestions 50/60/70% do not override GBM $3 commercial setting.
- **Slow/non-selling stock conversion:** recommend candidates from Sales History, Product Trending, Stock Control (no sales/low sales, excess, discontinued but suitable). Human selects SKU, quantity and tier, sees retail price, available/reserved stock and true cost; over-$1.20 exception requires approval. Allocation is **not** a sale, write-off, manufacture or stock creation. Maintain GBM allocation/location availability so physical stock cannot be promised twice. No customer-order-style GBM reservation was previously specified; reconcile allocation vs reservations with source and owner.

## 6.2 Tokens

Tokens are reusable operating items. Customer pays for token/play, inserts token, machine dispenses prize, operator recovers token for reuse. Track available, issued, inserted/held, recovered, damaged, lost by event/location. Token issue/recovery is not a separate sale and does not create prize trending or repeated COGS. Token losses/replacements have their own expense/asset policy pending accounting confirmation. Never deduct reusable token permanently on every play.

## 6.3 Prize counts and stock

Loading machine = **internal location transfer**, not total-stock deduction. Dispensing = finished stock deduction once, with applicable actual unit inventory cost; unused prizes returned = internal transfer; loss/damage = separate authorised movement. `GBM Market Counts` holds event counts by tier (and SKU if available). Event reconciliation: opening + added − removed − closing − separately accounted loss/damage = dispensed (assuming consistent definitions). If only tier counts exist, **do not invent individual SKUs or costs**; reconcile loading mix or flag unknown/estimated. Historical target mix 86 Minor/16 Major/4 Grand is configurable and not necessarily current.

Track token plays/revenue, prizes by tier/product, true prize cost, approved over-limit/clearance use, machine balance, loss, operating expenses and event profitability. No duplicate $3 revenue when both token sale and prize dispense are recorded. Do not auto-post GST/ledger until transaction classification confirmed.

# 7. Module 4 — Social Intelligence & Trends

**Separate source of social evidence; advisory only.** Initial Facebook CSV imports, later Instagram and optional integrations. AAMAZ's social workbook remains a separate historical source; new app should implement a dedicated bounded context, not spreadsheet-specific coupling.

**Pipeline:** source CSV upload → raw immutable file/row staging with hash and provenance → platform/export-type/header mapping → normalize post IDs, dates, URLs, captions, period/granularity, timezone → dedupe → product attribution → score and trend computation → human review/approval → approved ERP intelligence export → optional forecasting influence. Manual import and future scheduled jobs. Unknown columns, ambiguous post IDs, missing metrics, daily vs lifetime cumulative metrics must be flagged rather than guessed or double counted. Re-import must be idempotent; missing = NULL, not zero. Preserve raw exports and corrections.

**Product attribution:** post can link to multiple `AAZ-` SKUs with fractional weights summing to 100%; General Content has no product. Never attribute 100% of one post's metrics to each product. Manual review queue, audit of edits and mapping confidence. Separate actual enquiries from reactions; protect Messenger/comment PII. Do not infer sales from likes/views.

**Historical locked score weights:** Views 3%, Reach 2%, Reactions 5%, Clicks 10%, Shares 15%, Comments 20%, Product Enquiries 20%, Purchase Enquiries 25% (100%); friend tags excluded. **Normalization and denominators need specification/verification**; avoid comparing unlike daily/lifetime windows. Report raw metrics, reach/engagement/purchase-intent and derived interest separately. Weekly ISO calendar grouping and explicit local timezone; campaign, content-type and hashtag trends.

**Integration direction:** ERP catalog → Social read-only; Social → ERP **approved, validated, idempotent insight records only**; no automatic orders, sales, invoices, inventory deductions, purchase orders, print jobs or financial postings. Social interest may be a bounded tie-breaker for equally eligible production jobs only after owner approval; it must not independently set production quantity. Separate campaign intelligence from product sales and stock. Export reject queue and replay-safe sync.

**Campaign example:** GDAY10, 10% discount, first 50 uses, one use/customer, unique single-use codes distributed by DM; actual discounts are validated in Mod 2, not generated as sales by Mod 4.

**Research extensions:** market trends for 3D-printed products, competitor/product ideas, supplier/filament intelligence. Treat third-party website terms, source quality and provenance explicitly. Social Intelligence is not a source of truth for ERP stock or revenue.

# 8. Module 5 — Purchasing Automation

**Requires Mod 2 purchasing transactions; Mod 1 inventory signals.** Mod 5 may forecast reorder points, supplier suggestions, filament shortages, purchase planning, approval queues, draft POs and price comparisons. **Do not duplicate PO/receipt/bill/payment data models**: Mod 2 owns those records and workflows. Recommendations must show demand inputs, on-hand, reserved, incoming stock, lead times, minimum order quantities, supplier prices and confidence. Human approval before issuing a PO or changing inventory. Supplier sources historically requested: ShapeNerds/ShapeShop, Jaycar, Inkstation; catalog import CSV or Sheet with color, type, supplier SKU, unit/pack size, cost, link, last checked, internal FIL mapping. No unattended website scraping or purchasing without authorisation.

# 9. Module 6 — Accounting & Financial Reports (Xero-like)

**This is a real accounting engine, not merely a dashboard.** Support chart of accounts; double-entry general ledger; journals and reversals; accounts receivable/payable; customer/supplier ledgers; invoices, credit notes, bills, payments, refunds, deposits, overpayments, cash/bank, clearing accounts, merchant fees, expenses, attachments, period locks, adjustments, opening balances, inventory asset/COGS, WIP where approved; P&L, balance sheet, cash flow, trial balance, aged debtors/creditors and audit exports.

**Boundary:** Mod 2 owns the operational order/invoice/payment/purchase/receipt/matching event; Mod 6 subscribes to approved immutable business events and posts balanced ledger journals **once**. No duplicate invoice or bank reconciliation engine. Mod 6 owns chart-of-accounts mappings, GL postings, journal review and accounting reconciliation; Mod 7 owns tax classification/BAS output. Support operating Mod 2 without Mod 6 through a durable outbox and deferred controlled posting/backfill.

**Posting examples — illustrative templates only, NOT approved chart-of-accounts mappings:**

| Approved event | Typical accounting intent | Gate |
|---|---|---|
| Tax invoice issued | Debit A/R, credit revenue and output GST where taxable | revenue recognition/tax timing to approve |
| Customer payment applied | Debit bank/clearing, credit A/R | reconcile tender and clearing |
| Customer prepayment/deposit | Debit bank/clearing, credit deposit liability or other approved account | GST attribution policy unresolved |
| Supplier bill | Debit inventory/expense and input GST where creditable, credit A/P | account/tax code approval |
| Supplier payment | Debit A/P, credit bank | settlement matching |
| Inventory receipt | Recognise inventory asset under approved valuation | avoid double recognition with supplier bill |
| Manufacturing consumption/completion | Transfer raw/WIP/finished cost | capitalization/valuation unresolved |
| Fulfilment/COGS | Debit COGS, credit finished inventory | exact timing unresolved |
| Market card sale | Revenue/GST and merchant clearing, later settlement less fees | avoid duplicate POS/Sales History postings |
| Refund/credit note | Reverse/adjust sales and GST per approved document | restock separate event |
| Stocktake write-off | Inventory adjustment expense/asset | approval and reason |

**Accounting policies NOT YET FINALISED:** accrual vs cash reporting/tax basis; exact revenue recognition and COGS event; FIFO vs weighted-average vs other inventory valuation; treatment of electricity/labour/overhead and print failures; line vs document GST rounding; chart of accounts and numbering; deposits/unredeemed tokens; bad debts; merchant clearing; period close, write-off and approval limits. Do not auto-enable production GL postings until accountant/owner signs off. Keep separate estimated costing, historical inventory value and financial actuals. All posted journals balanced to cent and immutable except documented reversals/adjustments.

# 10. Module 7 — Australian GST & BAS

- GST commonly **10% on taxable supplies**, prices/RRP GST-inclusive; **do not apply GST to everything**. Product/service/supplier tax classifications: taxable, GST-free, input-taxed, out-of-scope, and other necessary supported codes, with tax-effective dates and evidence.
- Tax invoices display GST component separately. For a fully taxable GST-inclusive $3.00 transaction, GST component is approximately $0.27 after correct rounding; **this is an example, not an automatic GBM classification**.
- Implement decimal arithmetic, documented GST rounding at approved line/document level, credit-note and adjustment handling, BAS reporting period locks, tax coding, audit-ready BAS workpapers and reconciliation to ledger, drill-down by source transaction and exportable reports. Support accountant review and amendments/corrections. GST basis, reporting frequency, relevant BAS labels, fuel/other credits, and tax invoice thresholds must be configured/confirmed with qualified accountant and current ATO rules.
- BAS should be **prepared and reviewed**, not claimed as lodged electronically unless separately approved integration and authorisation exist. Do not assume tax advice from legacy scripts. Modules 6/7 separation: Mod 6 stores accounting journal + tax code references; Mod 7 applies tax rules and produces GST/BAS calculations and workpapers, with well-defined posting/adjustment contract.

# 11. Module 8 — deliberately unassigned

**Do not assign a name or feature bundle yet.** Audit legacy Maintenance engine and split its capabilities: (a) Core security, backups, restore, testing evidence, audit, deployment health, system maintenance; (b) Mod 1/3 printer servicing, downtime and scheduling; (c) potential future chargeable features only if approved. Never sell basic data safety or permission auditing as an optional add-on.

# 12. Transaction event matrix — mandatory before coding live posting

The following is a **requirements baseline**, not proof of implemented behavior. `TBD` indicates approval or source verification required. Create a versioned canonical matrix with exact API event, preconditions, affected balances, GL/tax event, permissions, reversal, audit, idempotency and tests.

| Event | Inventory / allocation effect | Money / accounting effect | Status / authority |
|---|---|---|---|
| Product drafted or costed | None | None | cost estimate only |
| Purchase order created | None | None | PO approval TBD |
| Supplier goods received | + accepted materials/finished qty | inventory/AP timing TBD | authorised receiving |
| Order captured | None | None by default | order review TBD |
| Order approved/reserved | available decreases; on-hand unchanged | no revenue merely from reservation | permission + available stock |
| Print job started | no finished goods yet | WIP policy TBD | production authorised |
| Inputs consumed / build completed | − raw/component; + actual good finished units once | WIP/asset valuation TBD | verified yield |
| Packing completed | − actual packaging consumed | packaging cost treatment TBD | authorised packer |
| Customer fulfilled | − reserved finished stock once | COGS timing TBD | authorised fulfilment |
| Invoice created/reviewed | no stock change | posting at approved event TBD | Reviewed required before optional email |
| Invoice emailed | no stock change | no duplicate revenue | reviewed + authorised send |
| Customer payment received | no stock change | bank/clearing vs A/R/deposit | verified tender/allocation |
| Market sale posted | − physical stock once | one sale/GST event only | authorised POS |
| Market Sales → Sales History | no additional stock change | no additional revenue | idempotent projection |
| Market settlement/reconciliation | no stock change | clear merchant/cash/fees | reconciler authority |
| Return inspected/re-sellable | + stock only when accepted | credit/refund separately | approved inspection |
| Refund/credit note | no automatic restock | authorised reversal/tax adjustment | approval TBD |
| Stocktake saved | none | none | draft session |
| Stocktake selected adjustments posted | +/- selected qty once | inventory adjustment TBD | admin pending mapping |
| GBM retail→prize allocation | total physical stock unchanged | none | >$1.20 approval required |
| GBM machine loaded | transfer retail/GBM location only | none | machine loading log |
| GBM token issued/recovered | token location/status only | payment event only once | reusable token |
| GBM prize dispensed | − prize once | COGS/GBM revenue event TBD | event reconciliation |
| Social metrics imported/approved | none | none | no autonomous operational action |
| Suggested PO/production job | none until approved | none | Mod 3/5 advisory |

**Transactional invariants:** stock never double-deducted; no negative available/on-hand without explicit approved policy; no duplicate financial posting; no negative phantom stock on cancelled reservations; all ledger journals balance; all events carry business ID + stable source IDs + idempotency keys; correction uses reversal events not deletion; business permissions checked server-side; posting is atomic with outbox/ledger changes where possible.

# 13. Technical reference architecture — proposed for Codex validation

**Stack:** React + TypeScript (Vite) responsive/PWA; Python/FastAPI services; PostgreSQL/Supabase, versioned SQL migrations; GitHub CI; local dev/test/prod separation. Prefer a **modular monolith initially** with domain boundaries and an outbox, rather than premature microservices. This is an engineering recommendation, not an owner-locked framework decision.

**Suggested backend packages:** `core/identity`, `core/permissions`, `core/entitlements`, `core/audit`, `core/jobs`, `core/files`, `catalog`, `inventory`, `manufacturing`, `transactions`, `markets_gbm`, `purchasing`, `production_automation`, `social_intelligence`, `purchasing_automation`, `accounting`, `tax_bas`, `reporting`. Do not rename existing packages gratuitously; map current code first.

**Suggested schema concepts:** `businesses`, `users`, `memberships`, `roles`, `permission_grants`, `temporary_role_grants`, `module_catalog`, `business_entitlements`, `audit_events`, `outbox_events`, `idempotency_keys`, `products`, `sellable_skus`, `manufacturing_families`, `components`, `bom_headers/lines`, `builds/plates/runs`, `printer_registry`, `materials/lots`, `stock_locations`, `inventory_movements`, `stock_reservations`, `orders/lines`, `invoices/lines`, `payments/allocations`, `market_events`, `market_sales`, `gbm_prize_allocations`, `gbm_machine_loads`, `gbm_token_movements`, `gbm_counts`, `purchase_orders/lines`, `goods_receipts`, `suppliers`, `accounting_accounts`, `journal_headers/lines`, `tax_codes`, `bas_periods`, `social_import_batches/raw_rows`, `social_posts`, `social_observations`, `social_product_attributions`, `social_approvals/exports`. These are conceptual entities, **not** instructions to duplicate existing tables.

**Event contracts:** `inventory.received`, `inventory.reserved`, `manufacturing.inputs_consumed`, `manufacturing.completed`, `order.packed`, `order.fulfilled`, `invoice.issued`, `payment.allocated`, `market.sale_posted`, `gbm.prize_dispensed`, `stocktake.adjustment_posted`, `purchase.bill_approved`, `accounting.journal_posted`, `social.insight_approved`. Define explicit event schema/version, source IDs, business ID, amount/currency/tax context, reversal link, causation/correlation ID. Never use mutable Sales History projection as the source event for a second journal.

**Data precision:** PostgreSQL `numeric` for quantities/costs/money; `timestamptz` for events; explicit `Australia/Perth` display timezone; unique constraints `(business_id, source_system, source_event_id, event_type)` and accounting journal idempotency; transaction isolation and row locking for stock/reservations and code redemptions. Support decimal rounding and unit conversions. Audit approval transitions and record revisions.

**Integrations:** Google Sheets migration/import should be read-only, repeatable, mapped and reconciled; no ongoing dual-write by default. Social CSV source hashes. External store connectors and ATO/bank feed integrations are **future add-ons** with explicit contracts, permissions and opt-in; do not invent providers.

# 14. Module dependency and commercial entitlement model

| Package | Core | M1 | M2 | M3 | M4 | M5 | M6 | M7 |
|---|---|---|---|---|---|---|---|---|
| Core | required | | | | | | | |
| M1 Production & Inventory | yes | — | | | | | | |
| M2 POS & Business Transactions | yes | stock integration recommended/needed for stock workflows | — | | | | | |
| M3 Production Automation | yes | required | order signals from M2 where used | — | | | | |
| M4 Social Intelligence & Trends | yes | optional product mapping | optional sales context | optional | — | | | |
| M5 Purchasing Automation | yes | required for stock signals | **required** purchasing source | optional | optional | — | | |
| M6 Accounting & Financial Reports | yes | optional/needed for inventory valuation | required for integrated operational feeds (or approved import adapter) | optional | none | optional | — | |
| M7 GST & BAS | yes | optional | tax source records required | none | none | none | **required** | — |

This is a **proposed technical dependency matrix** consistent with the owner's module descriptions; exact SKU/package pricing and whether Mod 2 can be purchased without Mod 1 require product-owner decision. Do not implement an entitlement lockout that destroys access to historical records or compliance reports. If a tenant lacks M6/M7, M2 invoices still show transaction-level GST fields where required, but no claim of a complete BAS/GL is made.

# 15. Reporting and dashboards

**Core:** operational health, user activity, audit, backups. **M1:** stock balances, shortages, valuation estimate, manufacturing cost, BOM. **M2:** channel sales, market event profitability inputs, reconciliation, open orders, aged operational invoices, purchasing/receiving, stocktake variances. **M3:** queue capacity, printer utilisation, late jobs, maintenance conflicts. **M4:** platform/post/product interest, weekly trends, campaign performance, approval queue, no claimed sales conversion without actual transaction evidence. **M5:** supplier lead times, reorder recommendations, projected stockouts, purchase approval queue. **M6:** P&L, balance sheet, cash flow, trial balance, aged A/R and A/P, financial controls. **M7:** GST codes, BAS workpapers, period variance and tax audit trail.

Historical dashboards were intended to use **Sales History** for totals/trending, Market Sales as transaction detail, Product Trending for demand and Stock Control for supply. In new app, use one canonical posted transaction stream and materialised read models; avoid spreadsheet-style duplicate mutations. Monthly revenue channel breakdown: customer orders vs online vs markets. GBM token counts excluded from normal product trending; GBM prizes included appropriately without double-counting revenue.

# 16. Acceptance tests — minimum automated suite

1. **Tenant/security:** A cannot access B records; temporary role expiry/revocation immediate; disabled module denies actions while preserving permitted historical exports; non-admin cannot approve over-limit GBM or stocktake adjustment.
2. **Stock:** simultaneous reservations cannot oversell; duplicate fulfilment request deducts once; cancellation releases only unfulfilled reservation; market posting deducts once; stocktake uncounted rows untouched; selected rows post once; location transfers preserve total stock; packaging deducts on Packed once; negative-stock attempts fail.
3. **Manufacturing:** multiple plates/runs/yield, hardware packs, material colors, partial failed prints, requeue retries, per-printer compatibility, schedule start cutoff and overnight completion; validate historical product examples and $21.98 case where inputs verified.
4. **GBM:** $1.19 eligible; $1.20 eligible; $1.21 blocked without approval; $1.80 approved exception retains $1.80 inventory cost and original $8 retail RRP; slow-stock allocation creates no new stock; load/return transfers net zero; one dispense deducts once; token recovered without revenue or COGS; tier-only count does not fabricate SKUs; reconciliation variance surfaced.
5. **Orders/finance:** one invoice/order, Reviewed gate for email, trusted print before payment only when authorised, partial/deposit/refund and credit-note states, double-entry balance, duplicate webhook/event dedupe, merchant settlement/fees, no duplicate Market Sales → Sales History → GL revenue, backfill once when accounting module enabled.
6. **Tax:** inclusive GST precision and rounding, GST-free/input-taxed/out-of-scope cases, refunds/credits, mixed tax invoices, BAS period locking and audit trail, no unapproved ATO submission.
7. **Social:** repeat CSV hash idempotent, daily/lifetime separate, missing NULL, multi-SKU attribution totals 100%, ISO week/timezone, score weights 100%, approval gate, no stock/money actions.
8. **Maintenance:** backup integrity and restore isolation; scripts in copied workbook cannot send mail/create triggers/write LIVE; test status remains incomplete until evidenced.
9. **Module boundaries:** Mod 2 works without M6/7; M5 cannot duplicate purchasing ledger; M3 cannot manufacture without required M1 resources; module disable preserves posted history; cross-module events replay idempotently.

# 17. Implementation sequence and required deliverables

**Stage 0 — forensic inventory, no mutations:** inspect repository, branches/commits, migrations, Supabase state, exported three Apps Script projects, workbook sheet schemas, existing tests, and prior decision register. Produce file/function inventory, `implemented vs intended` matrix, risk register and conflict list with source locations. Do not ask the owner to retype already documented decisions.

**Stage 1 — security + Core:** preserve current auth/user/profile/temporary-role restrictions; implement tenant isolation, permissions, module entitlements, audit, idempotency/outbox, migration/test pipeline. Avoid rewriting existing working Milestone 1.8/1.9 code.

**Stage 2 — domain contracts:** approve event-to-stock and event-to-money matrix, state machines, reversal/approval rules, chart-of-accounts/tax policy decision register. Keep irreversible postings off until sign-off.

**Stage 3 — Mod 1 + Mod 2 transactional foundations:** products, physical stock, BOM, costing, receiving, POS, orders, fulfilment, stocktake, invoice review, market/GBM; feature-flag posting until reconciliation tests pass.

**Stage 4 — Mod 6/7 accounting/tax foundations:** chart of accounts, balanced journals, ledger mapping, GST tax codes, BAS workpapers, trial balance and reporting, accountant-approved posting policies. Integrate Mod 2 once, no duplicate GL.

**Stage 5 — Mod 3, Mod 4, Mod 5:** smart queue/roster, social import/approval/export, purchasing recommendations, each with isolated integration tests. Order may vary by business priority; dependencies cannot be skipped.

**Stage 6 — reconciliation, controlled migration and launch:** dual-run comparison (read-only legacy), opening balances, stock quantity/value reconciliation, order/invoice/market/GBM totals, BAS workpapers, backups, restore drill, training/SOP, cutover checklist and explicit owner approval. No automatic cutover.

**For each milestone Codex must deliver:** (a) scope and affected modules; (b) full replacement/new source files with paths; (c) versioned reversible migrations; (d) tests and their actual results; (e) data migration/reconciliation report; (f) security and permission implications; (g) operational rollback instructions; (h) outstanding decisions and owner approval gate; (i) concise next action. Do not claim tests passed unless actually executed.

# 18. Owner decisions still needed (explicitly unresolved)

1. **Accounting:** accrual vs cash, revenue/COGS recognition point, FIFO vs weighted-average, capitalization of labour/electricity, chart-of-accounts codes, merchant clearing, deposits, refunds, tax invoice rounding, BAS basis/frequency and filing workflow.
2. **Inventory:** exact reservation trigger, authorised negative-stock override (default block), stocktake approval role, lot/serial and cost layer policies, stocktake concurrency handling.
3. **GBM:** whether customer buys a token or pays for a play and timing of payment; exact GST classification; whether prizes tracked by exact SKU or tier counts; inventory consumption posting at dispense vs count-close; token accounting, unredeemed token balances; machine/market reconciliation approvals.
4. **Modules:** Mod 2 standalone without Mod 1; entitlement pricing/bundles and historical access on downgrade; Mod 8 eventual scope; optional external connectors.
5. **Social:** final score normalization, daily/lifetime precedence, precise approval/export schema, automatic versus manual import readiness.
6. **Production:** precise printer roster and downtime data, component stock consumption event, partial failure costing and auto-scheduling approvals.

**Do not turn these into unreviewed defaults.** Propose options with impacts, cite evidence from current source and request only the minimum decisions necessary for the next milestone.

---

# 19. Copy/paste execution directive to Codex

> You are implementing the **AAMAZ modular ERP + Xero-style accounting platform** in the EXISTING repository. Read `AAMAZ_Modular_ERP_Codex_Complete_Technical_Handover_2026-11-09.md` fully. Core is required/not paid. Modules 1–7 and their boundaries are the owner's current product structure; Module 8 remains unassigned. Preserve the latest GBM $1.20 cost safeguard, retail price protection, slow-stock prize allocation and reusable tokens. Audit current GitHub code, SQL migrations, all three Apps Script exports and the corresponding workbook schemas before modifying code. Produce a traceable evidence-backed gap analysis, dependency graph, event-to-stock/GL/BAS transaction matrix, permission matrix, proposed data model, unresolved decision register and staged implementation plan. Identify what is verified versus proposed. Preserve existing temporary-role security, provide complete replacement files and migrations with automated tests, and never touch LIVE Google Sheets ERP or activate irreversible stock/financial postings without explicit approval. Begin with Stage 0 and Stage 1; proceed through the roadmap with approval gates, without repeatedly asking for facts already documented.

**End of handover.**
