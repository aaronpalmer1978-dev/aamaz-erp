# AAMAZ ERP — Decisions Required

Updated 9 November 2026 (Australia/Perth). This is the active list of unresolved business decisions that affect implementation, acceptance testing, or live operation. Recommendations are safe defaults for review, not approvals. When answered, move each item to [BUSINESS_RULES_REGISTER.md](../BUSINESS_RULES_REGISTER.md) and mark it resolved here.

## Evidence reviewed

- The complete [AAMAZ modular ERP technical handover](AAMAZ_Modular_ERP_Codex_Complete_Technical_Handover_2026-11-09.md).
- All three exported Apps Script projects: 92 source files (73 Master ERP, 16 Social Intelligence, 3 Maintenance); archive SHA-256 `E324FE12E2EA36FDF6D2EF76937503E0D72B4A85777EDE8F7AF6AE9555300F72`. Findings and inspection limits are in [ERP_SCRIPT_AUDIT.md](../ERP_SCRIPT_AUDIT.md), [ERP_WORKBOOK_DISCOVERY.md](../ERP_WORKBOOK_DISCOVERY.md), and [ERP_TRANSACTION_RULE_MATRIX.md](../ERP_TRANSACTION_RULE_MATRIX.md). The exports do not prove deployed script versions, live triggers, collaborator permissions, or current workbook values.
- The six maintained registers: [roadmap](../MASTER_DEVELOPMENT_ROADMAP.md), [feature matrix](../MODULE_FEATURE_MATRIX.md), [business rules](../BUSINESS_RULES_REGISTER.md), [database architecture](../DATABASE_ARCHITECTURE.md), [legacy migration matrix](../LEGACY_MIGRATION_MATRIX.md), and [test/acceptance register](../TEST_AND_ACCEPTANCE_REGISTER.md).
- Current FastAPI code and Supabase migrations 001–034. Migrations 033–034 add TPL promotion and tenant-configurable identifiers; local PGlite tests use disposable synthetic data. No shared Supabase schema was changed.

## Already decided — not questions

- **Products and identifiers:** TPL is a costing/manufacturing family; promotion creates the sellable parent SKU; VARs hold physical options. Parent SKU is the market-sale identity; physical VAR mix is recorded at stocktake. VAR suffixes are `a…z`, `aa…az`, etc. Tenant-specific identifier formats use immutable UUID relationships and atomic sequences; AAMAZ defaults are AAZ, TPL, CMP and FIL namespaces. Do not create a SKU for every VAR.
- **Costing and pricing:** batch estimates use actual good yield, filament, electricity, optional labour and per-product extras. Rates are configurable. The Owner chooses a suggested margin/markup price or enters a manual price; no default margin is assumed. Estimates are not inventory valuation.
- **Market and purchasing permissions:** Managers/Staff may enter market sales; separate Owner/Admin approval is required before stock deduction. The solo Owner can enter and approve their own sale. Owner controls market close/reversal. Owner/Admin or a member with an Owner grant may create events. Owner creates POs; Admin approval requires an explicit grant; Owner or a specifically granted receiver records multiple partial receipts.
- **Stocktakes and corrections:** Full, Products-only and Supplies-only scopes; blank differs from zero; draft before posting; selected variances receive the agreed review; later corrections link to compensating events. Returns require Owner/Admin review and only inspected resellable goods return to available stock. Negative stock is blocked by default.
- **GBM:** token sales are revenue-only, non-stock transactions excluded from Product Trending. Physical token custody is a new operational ledger; custody events create no extra sale revenue. Prize deductions are separate and occur once. The $1.20 per-business eligibility threshold is not valuation; approved exceptions preserve actual cost, retail RRP and shared physical stock identity.
- **Modular scope:** Core and Modules 1–7 are approved; Module 8 remains unassigned. Mod 2 owns PO/receipt records; Mod 5 may recommend purchases but must not create a second purchasing ledger. Social Intelligence is advisory and cannot post stock or money autonomously.
- **Initial user:** AAMAZ starts with the Owner as the only user. Do not require staff grants for the initial single-user flow; keep authentication, tenant isolation and audit controls.

## Blocking Now

**None.** The TPL-to-SKU milestone and non-posting product/pricing and market-reconciliation work can continue. A decision below gates only the affected behavior; do not treat a working screen or local test as approval for live stock or accounting posts.

## Required Before Testing

These can wait while independent schema, UI and synthetic tests proceed. Resolve each before accepting tests for the affected exception or workflow.

### D-04 — Purchase receipt exceptions | Core, Mod 2, Mod 5 | **Medium**

- **Question:** May a receiver accept over-delivery, damaged goods, substitutions, or a supplier price/quantity mismatch? Who approves each, and how is an already-recorded receipt corrected?
- **Current ERP:** Legacy `Master-ERP/01_Inventory_Purchasing.js`, `INVENTORY_RecordStockPurchase`, records received stock, pack conversions and weighted-average cost; it is not a PO/AP lifecycle and has no reliable duplicate-invoice guard. New app has supplier/procurement-plan foundations, not a complete PO/receipt ledger. See [audit § transaction findings](../ERP_SCRIPT_AUDIT.md).
- **Agreed:** Owner creates; Admin approval needs an explicit grant; Owner or granted receiver may receive; multiple partial receipts leave the balance open; supplier bill/payment is separate.
- **Recommendation:** Reject excess quantity by default; quarantine damaged/substituted items pending authorized review. Revise an unreceived PO with an audit record; correct a posted receipt through a linked adjustment. **Alternatives:** define a tolerance or route every exception to Owner; either changes cost, stock and supplier commitments.
- **Priority / continue safely:** Medium. Yes for ordinary PO drafts and partial-receipt tests; keep exception acceptance disabled.

### D-08 — GBM shortage and action authority | Mod 1, Mod 2; later Mod 6/7 | **High**

- **Question:** Must an unexplained prize shortage keep the event open, or may an authorized person close it with a separately recorded loss/damage variance? Who may approve allocations, dispense/count posting, shortage exceptions and corrections?
- **Current ERP:** `Master-ERP/05_Markets_GBM.js`, `MARKETS_GBM_SaveMarketCount` and `MARKETS_GBM_PostEvent`, can synthesize a machine load when counts exceed available opening quantity; the legacy path can mark a short count Posted without a movement. No explicit role gate was found. The new app has no complete GBM workflow. See [ERP_GBM_RULES.md](../ERP_GBM_RULES.md).
- **Agreed:** Loading/returning is a location transfer; dispensing deducts shared prize stock once; loss/damage is separate; tier-only totals must not fabricate SKU, load or cost. The $1.20 exception is Admin-approved until further permission mapping.
- **Recommendation:** Block unexplained shortages; allow only a separately reasoned and authorized loss/damage event. Start GBM stock actions Owner-approved. **Alternatives:** leave the event open until reconciled, or let an Owner-approved exception close it with a linked loss movement and visible variance.
- **Priority / continue safely:** High. Yes for synthetic cost previews, draft counts and denial tests; no successful GBM close/deduction acceptance test on guessed rules.

### D-09 — Social import privacy and approval | Core, Mod 4 | **High**

- **Question:** Which Facebook CSV columns/raw fields may be retained, for how long, and which fields (comments, messages, names or contact details) must be excluded? Who approves an import, product attribution and controlled ERP export?
- **Current ERP:** `Social-Intelligence/AAMAZ_Social_Importer.js` recognizes `fb-csv-v1` Daily/Lifetime exports, hashes imports, detects repeats and stages raw rows. It has no new-app retention rule. The new app has no Social importer. Existing Social scoring consumes approved rows/links, but its approval authority is not a new-app permission model. See [audit § Social](../ERP_SCRIPT_AUDIT.md).
- **Agreed:** Manual CSV import is the intended initial path; Social is advisory, human-reviewed and cannot write stock, sales, POs, print jobs or journals. Preserve the handover’s provenance and raw-staging requirement; do not upload live data until retention and allowed fields are settled.
- **Recommendation:** Make the initial import Owner-approved, exclude private messages/direct contact fields, and configure a documented retention period before live upload. **Alternatives:** retain encrypted raw files for a chosen period to enable reprocessing, or retain only approved fields/metrics and require a fresh source export to reprocess.
- **Priority / continue safely:** High. Yes for synthetic/sanitized parsing and validation; no live Social file retention or export until answered.

### D-10 — Social score normalization | Mod 4 | **Medium**

- **Question:** What denominator and comparison window should normalize scores, and how should the system present a post with both Daily and Lifetime snapshots?
- **Current ERP:** `Social-Intelligence/AAMAZ_Social_Interest_Scoring.js` scores approved rows and product links; the handover lists historical weights totaling 100%, but normalization/denominators are unspecified. Lifetime values are cumulative snapshots, not daily metrics. New-app scoring is absent.
- **Agreed:** Preserve raw values and the stated weights; missing metrics stay unknown, not zero; do not treat Daily and Lifetime as directly comparable or infer sales from engagement.
- **Recommendation:** Report Daily and Lifetime separately; keep normalized cross-post ranking unset until the denominator is approved. **Alternatives:** normalize by page, time period, reach or cohort maximum; each can change rankings and trend interpretation.
- **Priority / continue safely:** Medium. Yes for raw metric reports and import tests; do not publish normalized cross-window rankings.

### D-15 — Online reservation expiry and backorders | Mod 1, Mod 2 | **High**

- **Question:** When should an unfulfilled online/manual order reservation expire, if ever, and may an order be accepted as a backorder when available stock is insufficient?
- **Current ERP:** Legacy `Master-ERP/02_Orders_Intake.js` records orders without a physical stock reservation. The target handover specifies reserve-on-order, fulfil once, release unfulfilled units on cancellation; the new app has reservation foundations in migration `202611060016_sales_order_stock_lifecycle.sql`, but no agreed expiry/backorder policy.
- **Agreed:** Reservation reduces available quantity, not on-hand; fulfilment deducts once; cancellation releases only unfulfilled quantity. Market-event allocation has its own close/cancel lifecycle.
- **Recommendation:** Block quantities above available stock; do not auto-expire a reservation until an Owner cancels or an explicit expiry is configured. **Alternatives:** fixed tenant-configurable expiry, or allow backorders with a separate expected-supply state.
- **Priority / continue safely:** High. Yes for market events and synthetic order tests; resolve before accepting online-order expiry/backorder behavior.

### D-16 — Production retry and smart-queue authority | Mod 1, Mod 3 | **High**

- **Question:** After a failed/partial print, may the queue automatically create or reschedule a retry, or must a person approve a linked retry job? May automation change confirmed queue commitments, or should it only recommend a schedule?
- **Current ERP:** `Master-ERP/06_Production_Execution.js`, `06_Production_Queue.js` and `06_Production_Scheduler.js` contain execution, retry and schedule behavior with inconsistent stock outcomes; the audit found a completion path that adds output without issuing actual inputs. The new app has costing/plan foundations but no tested production execution or smart scheduler.
- **Agreed:** At completion, record actual inputs and actual good output once; failed units are not finished stock; failures/rework are audited; estimates use actual good yield. Do not duplicate output on retry.
- **Recommendation:** Make the scheduler advisory and require Owner approval to release or retry a job; retries reference the failed job and cannot repeat completed output. **Alternatives:** allow configured auto-scheduling/retry with explicit tenant rules and audit; this increases risk of unwanted production and material commitments.
- **Priority / continue safely:** High. Yes for costing, printer-profile setup and synthetic job scenarios; decide before automated queue/retry acceptance tests or stock-changing execution.

### D-17 — Supplier bill matching and receipt cost variance | Mod 2, Mod 6, Mod 7 | **High**

- **Question:** Must a supplier bill match the PO, accepted receipts, or both? Who approves quantity/price/tax/landed-cost differences, and when may those differences change inventory cost versus be expensed?
- **Current ERP:** Legacy `INVENTORY_RecordStockPurchase` records receipt cost/weighted average, but no AP, tax, invoice match or journal. New app has no supplier bill/AP workflow; its accounting support is draft-only (`backend/accounting.py`, migration `202611070019_accounting_draft_journals.sql`).
- **Agreed:** PO creation does not change stock; accepted receipt changes stock once; supplier bill and payment are separate; supplied costs are not approved inventory valuation.
- **Recommendation:** Require PO + accepted-receipt matching, route differences to Owner review, and keep AP/tax/capitalization draft-only until accountant policy is approved. **Alternatives:** two-way PO/bill matching or configurable tolerance; each can accept bills for goods not received or misstate inventory cost.
- **Priority / continue safely:** High. Yes for PO/receipt records and synthetic mismatch cases; no live AP, landed-cost or valuation posting.

## Required Before Production

These decisions do not block isolated development. They must be approved before live financial, tax, recovery, or multi-user operation.

### D-05 — Accounting basis, valuation and period close | Mod 1, Mod 2, Mod 6, Mod 7 | **Critical**

- **Question:** Cash or accrual reporting; FIFO, weighted average or another inventory method; revenue/COGS recognition points; treatment of labour/electricity, WIP, scrap and rework; chart mapping and period-close authority?
- **Current ERP:** Legacy purchase intake uses weighted-average cost but has no double-entry stock ledger. New `backend/accounting.py` and migration `202611070019_accounting_draft_journals.sql` support balanced drafts only; there is no posted ledger.
- **Agreed:** Decimal money, balanced double entry, estimates distinct from actual inventory value, complete audit and no unapproved posting.
- **Recommendation:** Have the business accountant approve the complete policy; keep journals and P&L draft/reconciliation-only. **Alternatives:** cash/accrual, FIFO/weighted average and different recognition/capitalization rules materially change tax, stock and profit.
- **Priority / continue safely:** Critical. Yes for balanced draft journals and synthetic reconciliation; no live valuation, opening balance, COGS or GL posting.

### D-06 — AAMAZ GST registration and BAS policy | Mod 2, Mod 6, Mod 7 | **Critical**

- **Question:** Confirm AAMAZ GST-registration status and effective date. For registered periods, what rounding level, BAS basis/period/reviewer and amendment workflow apply?
- **Current ERP:** `backend/business_rates.py`, `backend/product_costing.py` and migrations `202611060002_business_configuration.sql`, `202611070021_effective_dated_business_rates.sql` and `202611080029_product_price_versions.sql` provide settings/pricing foundations. The initial schema’s `gst_registered` default is not proof of AAMAZ status. Legacy finance uses JavaScript numeric `/11` calculations; no new-app tax ledger/BAS exists.
- **Agreed:** GST is configurable; 10% applies to taxable supplies; support taxable, GST-free, input-taxed and out-of-scope; preserve historical rate/tax snapshots. Do not claim ATO lodgement.
- **Recommendation:** Owner/accountant verifies registration dates and approves BAS/rounding policy; produce reviewable workpapers only. **Alternatives:** incorrect dates, rounding or cash/accrual basis can produce invalid invoices and BAS totals.
- **Priority / continue safely:** Critical. Yes for configurable non-posting price previews; no tax invoices, GST journals, BAS sign-off or lodgement.

### D-07 — Customer payment, refund and settlement policy | Mod 2, Mod 6, Mod 7 | **High**

- **Question:** How are deposits, overpayments, processor fees, chargebacks and uncleared receipts handled? What refund limits/approval and bank-reconciliation process apply?
- **Current ERP:** Legacy `Master-ERP/03_Finance_Invoices.js`, `03_Finance_Payments.js` and `03_Finance_Credits.js` include invoice/payment/credit operations, but do not establish an atomic new-app ledger or complete authorization policy. New app has no complete invoice/payment/refund/bank lifecycle.
- **Agreed:** Owner-only initial use; one invoice per Order ID; prepare/review/send are separate; inspected returns only may restock. Market cash/EFTPOS is operational reconciliation only in the first slice.
- **Recommendation:** Keep invoices, receipts and credits in draft/review states; Owner approves sends/refunds; keep bank and ledger actions off pending accountant policy. **Alternatives:** allow delegated approval under grants or maker-checker controls; settlement and reconciliation risk changes accordingly.
- **Priority / continue safely:** High. Yes for non-posting synthetic flows; no live invoice sending, refunds, external payments, bank reconciliation or journals.

### D-11 — GBM token liability, refunds and tax timing | Mod 2, Mod 6, Mod 7 | **High**

- **Question:** Is revenue recognized at token/play sale, or does an unredeemed amount remain a liability until play/expiry/refund? How are expiry, loss, replacement, refund and GST treated?
- **Current ERP:** `Master-ERP/05_Markets_Reconciliation.js`, `MARKETS_RECON_isNonStockMarketSale_`, classifies GBM token rows as non-stock game revenue; `Master-ERP/04_Intelligence_Trending.js` excludes them from Product Trending. Neither source implements reusable token custody or resolves new-ledger liability/tax treatment.
- **Agreed:** Record token-sale revenue once; custody issue/insert/recovery/loss/replacement creates no additional revenue; prize deduction is separate and one-time.
- **Recommendation:** Implement operational custody only; ask accountant to approve revenue/tax/liability treatment before journals. **Alternatives:** recognize all at sale or defer an approved amount until redemption/expiry; these change revenue, liability and GST periods.
- **Priority / continue safely:** High. Yes for synthetic custody/count scenarios; no token-related journal, tax balance or refund posting.

### D-12 — Backup recovery objectives | Core, all modules | **High**

- **Question:** What maximum data-loss window (RPO) and service-restoration time (RTO) can AAMAZ accept?
- **Current ERP:** `Maintenance/Maintenance_Engine.js` makes workbook copies and partial comparisons; it does not prove code/permission/dependency restoration. The audit records a recovery copy as `Not Tested`. New app restore is not verified.
- **Agreed:** Handover specifies retention of 12 weekly, 12 monthly and 7 annual backups, no unapproved automatic deletion, and quarterly/annual recovery tests.
- **Recommendation:** Set measurable RPO/RTO before production and demonstrate them in an isolated restore drill. **Alternatives:** shorter targets require more frequent backups/faster infrastructure; longer targets accept more data loss/downtime.
- **Priority / continue safely:** High. Yes for synthetic restore drills; no production-readiness claim or live cutover.

### D-18 — Delegated permission matrix | Core, Mod 1–7 | **High before inviting staff**

- **Question:** Before enabling staff for each remaining action, which role groups receive a default and which people need an explicit Owner grant for stock adjustments, returns, price overrides, trusted-customer production release, production start/retry, invoice review/send, refunds and financial close?
- **Current ERP:** The source audit found many mutation handlers rely on workbook/project access rather than explicit role checks. New app enforces tenant and action controls for implemented flows, but not every module workflow exists.
- **Agreed:** Initial AAMAZ use is Owner-only; user groups have defaults plus individually granted extra access; approved market/PO permissions above remain in force.
- **Recommendation:** Preserve the confirmed role-group defaults and additive Owner-grant model; keep only the unresolved actions Owner-only until their defaults/grants are explicitly mapped. Never infer access from a UI button or old sheet role. **Alternatives:** broader defaults expand write/approval risk; explicit per-user grants are narrower; maker-checker adds separation but slows work.
- **Priority / continue safely:** High before granting these actions. Yes for the Owner-only first release and already-confirmed Manager/Staff market entry and PO grants; do not broaden unresolved actions until reviewed.

## Future Enhancements

These have safe defaults or no initial-release dependency. Do not let them block current milestones.

### D-03 — Second approver for high-value corrections | Core, Mod 1, Mod 2 | **Low**

- **Question:** Beyond the agreed review rules, should high-value or high-quantity write-offs require a second approver? If so, what threshold?
- **Current ERP:** Legacy stock adjustments require a reason but no named role approval (`Master-ERP/01_Inventory_Stock.js`); new workflow supports audited, permissioned review. The initial tenant has one Owner.
- **Agreed:** Selected stocktake variances receive the agreed review; returns need Owner/Admin review; corrections are linked and audited.
- **Recommendation:** Keep Owner/Admin review and no extra threshold for the single-Owner initial release. **Alternative:** threshold-based second approval improves separation of duties but can delay corrections.
- **Can development continue safely?** Yes; revisit if multi-user operations or accounting controls require it.

### D-13 — Module packaging and commercial entitlements | Core, Modules 1–7 | **Low**

- **Question:** Can Mod 2 be licensed without Mod 1? What hosted/installed bundles and downgrade read/export access should be sold?
- **Current ERP:** No commercial entitlement or billing service exists. The handover proposes module dependencies and says no automatic deletion or broken journals on downgrade, but pricing and exact bundles are open.
- **Agreed:** Core is required and not paid; Modules 1–7 are the approved structure; Module 8 stays unassigned; preserve historical data and compliance records.
- **Recommendation:** Defer billing; preserve read/export access to historical records after disablement. **Alternatives:** hosted feature bundles are simpler; separately installed modules add packaging/version compatibility obligations.
- **Can development continue safely?** Yes; no AAMAZ workflow dependency.

### D-14 — Theme preference scope | Core UI; Module 8 unassigned | **Low**

- **Question:** If color selection is added, is it a per-user preference or a business-wide setting?
- **Current ERP:** No verified theme setting in app or audited scripts. The Owner suggested a color choice under Administration for later consideration.
- **Agreed:** Module 8 is unassigned; no theme scope is approved for initial release.
- **Recommendation:** Defer; if implemented in Core, start with a per-user preference. **Alternative:** a shared brand theme ensures consistency but overrides personal settings.
- **Can development continue safely?** Yes.

### D-19 — Negative-stock exceptions and lot/serial traceability | Mod 1, Mod 2 | **Low**

- **Question:** Does any item need lot/serial tracking, and should a tightly controlled negative-stock exception ever be allowed?
- **Current ERP:** Legacy purchase/adjustment paths and stock movements are not a complete multi-location lot/serial ledger. New app blocks invalid negative balances by default; lot/serial tracking is not implemented.
- **Agreed:** Block negative stock unless a separate policy is approved; record every movement and preserve shared physical identity.
- **Recommendation:** Keep hard denial and no lot/serial requirement for the first release; add traceability only for an identified operational need. **Alternative:** item-specific lots/serials and approved exception thresholds add significant data-entry and reconciliation overhead.
- **Can development continue safely?** Yes under strict denial; no exception pathway until approved.

### D-20 — External integrations beyond manual CSV | Core, Mod 2, Mod 4, Mod 5 | **Low**

- **Question:** After the first release, which external marketplaces, social platforms, payment providers or supplier feeds should integrate, and should they be read-only or transactional?
- **Current ERP:** Legacy Social has a draft campaign receiver; no verified connector to the new ERP. Phone-POS CSV headers/API are not established. The new import framework is not implemented.
- **Agreed:** Sales are imported manually for the initial workflow; social data is advisory; no automated external action may post money or stock without approval.
- **Recommendation:** Defer connectors; begin with versioned CSV templates, preview, duplicate detection and explicit review. **Alternatives:** direct APIs reduce manual entry but add credentials, mapping, privacy and replay risks.
- **Can development continue safely?** Yes.

### D-21 — GBM slow-moving stock thresholds | Mod 1, Mod 2, Mod 4 | **Low**

- **Question:** What sales window and low/no-sale threshold should identify proposed GBM clearance candidates, and are historical tier targets still current?
- **Current ERP:** Legacy reports expose trending and stock evidence; they do not establish these new selection thresholds. Historical 86/16/4 tier counts are not confirmed as current.
- **Agreed:** Suggestions never allocate automatically; clearance keeps one shared physical stock balance and its actual cost/retail RRP.
- **Recommendation:** Make window, thresholds and tier targets tenant-configurable; require a human to choose SKU, quantity and tier. **Alternative:** fixed thresholds are simpler but misfit seasonal products or another tenant.
- **Can development continue safely?** Yes for manual candidate selection and configuration design; no automatic allocation.

## Resolution order

D-04 before receipt-exception acceptance; D-08 before GBM close/deduction acceptance; D-09 before live Social imports; D-10 before normalized Social rankings; D-15 before online-order expiry/backorders; D-16 before production auto-scheduling/retries; D-17 before supplier bill/AP testing; D-05 and D-06 before live valuation, financial journals, tax invoices or BAS; D-07 before customer payments/refunds/bank settlement; D-11 before GBM financial/tax posting; D-12 before production cutover; D-18 before inviting staff. D-01 and D-02 (variant identity and production good-yield/movement rules) are already resolved and are implementation/test work, not open decisions.

No item here authorizes changes to live Sheets or shared Supabase, production data changes, live stock or financial posting, deployment, destructive migration, paid resources, or merging to `main`.
