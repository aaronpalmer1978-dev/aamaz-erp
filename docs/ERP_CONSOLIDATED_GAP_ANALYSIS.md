# AAMAZ ERP consolidated gap analysis and development plan

Updated 7 November 2026 (Australia/Perth). This is the current, dependency-ordered plan for replacing the operational workflows in the AAMAZ Master ERP, Social Intelligence and Maintenance Apps Script projects.

## Evidence and scope

- The user-provided `AAMAZ_All_AppsScript_Source.zip` was verified at `C:\Users\aaron\AAMAZ-Development\AAMAZ_All_AppsScript_Source.zip`. SHA-256: `E324FE12E2EA36FDF6D2EF76937503E0D72B4A85777EDE8F7AF6AE9555300F72`. It contains 92 files: 73 Master ERP, 16 Social Intelligence, and 3 Maintenance. The full inventory and source-specific findings are in [ERP_SCRIPT_AUDIT.md](ERP_SCRIPT_AUDIT.md).
- The ZIP was read as source code only. No Apps Script function, trigger, setup, repair, test, or migration was executed. The archive is not proof that these are the deployed project versions. Workbook formulas, named ranges, hidden-sheet contents, live data, effective sharing, other collaborators' triggers, and deployed-version correspondence are outside this ZIP audit.
- The user's pasted **Stock, Sales & Accounting Transaction Rules** are the target requirements. The ZIP is evidence of old implementation behavior, not an instruction to reproduce it. Where the two differ, the target requirement governs the new ERP. Questions left open in the supplied rules remain open here.
- [ERP_TRANSACTION_RULE_MATRIX.md](ERP_TRANSACTION_RULE_MATRIX.md) is the detailed event-level reference: stock/money timing, observed old-system behavior, authorizer evidence, audit/idempotency, reversal and replacement-system status. [ERP_MIGRATION_PLAN.md](ERP_MIGRATION_PLAN.md) separately governs any future data conversion.
- A read-only structural scan of temporary XLSX snapshots is documented in [ERP_WORKBOOK_STRUCTURE_AUDIT.md](ERP_WORKBOOK_STRUCTURE_AUDIT.md). It found 124 Master list validations, all lookup-backed rules referencing `ERP Lists`, 36 inline lists, no formula elements in either export, and a blank extra `Sheet3` absent from the earlier UI inventory. A live Google Sheets search across All sheets with formula search enabled and regex `^=` returned no matches in either workbook. The eight hidden Master backups were reviewed by header row only and map to market reconciliation, variant configuration, stock balance, sales history, production output, movement, stocktake and audit structures; no transaction values were read. Raw exports are not in the repository.
- A targeted pass captured dropdown option values and affected headers in [ERP_LOOKUP_RULES.md](ERP_LOOKUP_RULES.md), without reading transaction rows. It surfaced workflow-specific status subsets, broader inline subcategory options, customer account/trust fields, and the Product Build Lines `PACKAGING` validation gap. Treat these as legacy choices to reconcile, not approved target enums or permissions.

## Current application state

The new ERP has draft, unmerged foundations for temporary access, products, suppliers, customers, business and operational audit, inventory movements, order reservation/fulfilment, Admin-reviewed stocktake, and non-posting recipe/production planning. P3c supplier item references are in draft PR #18. P7a procurement planning drafts are implemented and committed as `03b1236` on `codex/procurement-plan-drafts`, with handoff commit `e4ff2c1`, and open as [draft PR #24](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/24) stacked on #23. The owner-only plans snapshot supplier/product and unit conversion, but do not place orders, receive goods, or post stock/money. On initial PR checks, all three push checks passed; three pull_request checks were 3 passed, 2 in progress and 1 queued. P2c printable Code 128 labels for active internal product SKUs are implemented in [draft PR #20](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/20), under **Inventory & Products → Print Stock Barcodes**; labels have adjustable dimensions and do not change stock or money. These feature branches are not deployed and do not change shared Supabase. Stock posting remains default-off. There is no complete market POS, packaging, purchase order/receiving, production execution, invoice/payment, posted general ledger, GST/BAS, or tested Social Intelligence import workflow.

**Owner-prioritized next outcome (7 November 2026):** a usable operational path to price products, control stock, and run market events and sales. Implement costing/pricing, inventory, and market event/sale/takings reconciliation as a connected workflow ahead of lower-priority placeholders. The legacy scripts defer market stock change until a later reconciliation; the confirmed target requires stock deduction at sale posting. The Owner confirms both user-entered target gross margin and markup suggestions, plus manual price entry, with no assumed percentage; role-group defaults stay and the Owner may grant extra individual permissions without role elevation. Use synthetic local data for posting validation. Exact market action defaults/grants, second approval, event allocation treatment, void/partial-sale behavior and tender/accounting policy remain decisions; do not infer them or enable shared posting. This worktree currently has no Docker/Supabase CLI or local Supabase stack, so a runnable authenticated preview must be established without shared credentials.

The latest committed implementation `8684c6c` on `codex/sales-order-history-pagination` is open as [draft PR #23](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/23). It adds read-only, tenant-scoped keyset pagination to P4a sales-order history; all six database/backend/frontend checks passed on stack head `e37bf18`. P7a commits `03b1236` and `e4ff2c1` are based on that head and open as [draft PR #24](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/24); its three push checks passed and pull_request checks were still 3 passed, 2 in progress and 1 queued at creation. P5a is in draft PR [#22](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/22) against P3d PR [#21](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/21), stacked on P2c barcode draft PR [#20](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/20). P5a saves dated, immutable plans against an exact recipe version and shows exact direct-line quantities; nested expansion, unit conversion, capacity, stock reservation and execution remain out of scope. It does not post stock or money. PR #20 adds print-only internal-SKU barcodes and is stacked on P3c draft PR #18 and P6a draft PR #17. P3d adds append-only, tenant-scoped, effective-dated GST and costing assumptions with matching API/database authorization, and has no posting effect. Accounting audit events remain owner-only and value-redacted. No journal-posting RPC or `posted` status exists. Full Supabase/PostgREST transport, authenticated browser end-to-end and physical barcode printer/scanner validation remain outstanding.

Earlier draft PRs and implementation details are summarized in [ERP_BACKLOG.md](ERP_BACKLOG.md) and [PROGRESS.md](PROGRESS.md). Draft PRs are review artifacts only; no branch is merged or deployed by this plan.

## Consolidated gap analysis

| Workstream | Observed in the exported projects | Confirmed target behavior | Main gap and safe boundary |
| --- | --- | --- | --- |
| Stock and item identity | Master ERP has Stock Control, movement history, weighted-average purchase costing, adjustments, stocktakes, variants and shared stock helper functions. Several callers use different posting moments; some have no stable replay key or approval check. | Stock Control is authoritative; every posted change has a source-linked movement; reservations do not change on-hand; negative stock is blocked; corrections are linked and append-only. | Complete shared SKU/variant/location identity and reconcile every posting path. Keep each posting command default-off until its permission and database/API enforcement are tested. |
| Sales and fulfilment | Manual orders do not reserve physical stock; fulfilment changes status without deducting it. Quick Sale deducts immediately. Market POS records the sale first and waits for reconciliation to move stock. | Orders reserve without reducing on-hand; fulfilled units deduct once; Market POS deducts at sale post; invoice/payment/history must not repeat stock deduction. | Order reservation and fulfilment foundations are draft work. Market stock post, packaging-at-Packed, returns and channel-wide sale reconciliation remain incomplete. Market posting authorizer and any second approver are unresolved. |
| Invoicing and payments | Invoice draft/review/manual-send queue exists; payment supports partial receipts and linked reversals. The paths use sheet writes, not an atomic ledger; “Recorded” does not mean bank-cleared. | One invoice per Order ID; inclusive retail prices show GST separately; prepare/review/send are separate; decimal money; receipts, allocations and corrections are auditable. | No new-ERP invoice, payment, credit/refund or bank-clearing lifecycle. Do not infer deposits, clearance, revenue recognition or refund policy. Email and financial posting stay disabled pending permissions and accountant decisions. |
| GST and accounting | Source uses JavaScript `Number`, `/11` GST calculations, a 10% default, estimated build costs and weighted-average purchase cost. No full tax-code model, GL, AP/AR double entry, BAS engine or Xero connector was found. | Applicable taxable supplies use 10%; support taxable/GST-free/input-taxed/out-of-scope; use decimal arithmetic and balanced entries; distinguish estimates from valuation. | Basis, tax attribution, rounding, chart, account mappings, inventory valuation, capitalization, revenue/COGS timing, clearing, refunds and periods require accountant/business decisions. P6a drafts may validate setup but must never imply posted balances. |
| Manufacturing and recipes | Build and BOM structures support PRINT/HARDWARE/BUILD; sellable BOMs also use PACKAGING. The queue falls back between two recipe sources; neither minimum schema contains units. Production completion adds output, but the inspected call path does not issue consumed materials. A legacy resolver substitutes quantity 1 for missing/zero/negative quantity. | Versioned recipes; explicit identity/units; actual components/materials consumed at an approved event; output, failed work, scrap and rework traceable; estimated costs separate from actual valuation. | Recipe catalog is draft-only. Confirm canonical BOM source, units/conversions, yields, reusable-build stock meaning, material profiles, consumption timing and production permissions before execution/posting. Reject invalid quantities; do not copy the legacy fallback. |
| Market and GBM | Market takings compare cash/EFTPOS to recorded sales and record variance notes; no bank settlement journal. GBM prize quantities can move stock at event close, but shortages may still leave the event posted. Token custody and trending treatment are not established by source. | Market stock moves at sale post; tenders/provider settlement remain separate. GBM prizes use sellable stock; reusable tokens are separate and excluded from product sales trending. | Market posting and settlement controls are incomplete. Resolve authorizers, shortage behavior, partial counts, void/reversal, token custody and prize RRP implementation. |
| Social Intelligence | CSV imports are hash/batch logged and resumable; posts start unreviewed, exports require review/approval, and scoring reads approved data. The receiver creates Draft campaigns. A scoring connection names an old Master ERP Test Copy. | Social metrics/forecasts are advisory evidence and cannot create stock, sales, money or production events directly. | No tested multi-tenant ERP integration. Agree permitted fields, tenant/product mapping, review authority, retention and versioned import contract before importing. |
| Security, audit and maintenance | Many old mutation handlers rely on project/workbook sharing instead of explicit role checks. Audit is spread across several sheets and sometimes best-effort. Maintenance records tests/backups and schedules checks, but its backup comparison does not verify scripts, permissions, external dependencies or restoration. | Enforce business isolation and permissions in API and database; transactional audit and linked corrections; privacy-aware retention; backup/restore evidence. | Keep effective permissions explicit; do not equate a UI stamp or actor field with approval. Add restore drills, migration evidence and safe handling of repair/reset functions. The connected trigger view is not complete proof of all collaborators' triggers. |

The event-by-event authorizer, audit and correction details are in the transaction matrix. Where the source has no role check, the matrix says so; it does not guess who could invoke a deployment. The only explicitly confirmed replacement-system approval assignment in the supplied rules is Admin approval for stocktake variances. Other approvers require owner/accountant direction. The owner also confirmed that GST and costing assumptions must be changeable over time and that stock labels need printable barcodes; these are configuration/printing requirements, not authorization to post stock or money.

## Dependency-ordered development plan

Each milestone stays on a feature branch, uses synthetic fixtures and runs API, database and UI validation appropriate to the change. “Posting” below means an irreversible business stock or financial event, not creation of a draft record.

### 0. Preserve and review existing draft stack

Keep existing stacked PR bases intact; refresh CI and resolve review failures without loosening access control. Do not merge or deploy. Keep feature gates off. Confirm the M1.9 API/database tests before any later access feature is enabled.

**Acceptance:** branch ancestry is preserved; database/API/UI checks pass on the intended head; no shared Supabase or live workbook changes.

### 1. P6a complete — draft accounting foundation

P6a is implemented on `codex/accounting-draft-foundation` in commit `b4a3679`; the audit and plan were committed first in `52da76d`. Draft PR [#17](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/17) is stacked on #16. Do not seed account codes, invent accounting mappings, update balances, create a posted state, or add a post RPC. Writes remain restricted through the existing finance permission policy. A draft revision or void retains history and audit evidence.

**Acceptance:** exact decimal-string input; balanced-to-cent validation in API and database; business isolation and direct-write denial; append-only revisions; idempotent commands; sanitized errors; audit rollback; owner-only value-redacted audit filters for accounting-account and journal-draft events; no GL balance or stock effect; no production/shared database use. Accepted locally with 165 backend tests, 208 database assertions across base/recipe/accounting suites, frontend build and six passing CI jobs. Full Supabase/PostgREST transport and browser end-to-end validation remain outstanding.

### 2. P3c — supplier item catalogue and pack conversion (non-posting)

P3c is implemented on the current feature branch. It records supplier item references, explicit purchase and inventory units, and a positive conversion factor. The database enforces same-tenant supplier/product links, active parent records, one inventory unit per product, duplicate rejection, owner-only RLS, and transactional audit. It deliberately stores no price, tax, PO, receipt or stock data. See the milestone acceptance/validation record in [ERP_BACKLOG.md](ERP_BACKLOG.md).

**Acceptance:** owner-only API/UI/database boundaries; synthetic unit/tenant/duplicate/audit tests; no stock or financial side effects. Future receipt lines must snapshot the conversion in effect when received.

### 2a. P7a — procurement planning drafts (non-posting)

P7a is implemented, locally validated and committed as `03b1236` plus handoff `e4ff2c1` on `codex/procurement-plan-drafts`, based on P4c head `e37bf18`; it is pushed and open as [draft PR #24](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/24). At PR creation, all three push checks passed; pull_request checks were 3 passed, 2 in progress and 1 queued. Owners can create immutable, idempotent planning drafts from active supplier/product mappings. Each line snapshots the reference and purchase-to-inventory conversion and calculates a planning quantity with exact numeric arithmetic. This is not a purchase order and is not sent to the supplier.

**Acceptance:** enforce tenant/owner boundaries in the API and database; deny direct table writes; validate unique active items and positive exact quantities; snapshot source identity and conversion; make duplicate retries safe and changed retries conflict; audit transactionally; prove no stock, cost, price, tax, AP, cash or journal effect.

**Owner-confirmed rules:** Owners create purchase orders; an Owner may grant a selected member additional purchasing access without changing that person's role; Admin approval requires an explicit approval grant; partial receipts are allowed and leave the unreceived balance open. **Still open:** who may physically receive goods, approval thresholds, and supplier invoice/GST/payment workflow. Build PO authorization and explicit grants next; keep receipt posting gated until the receiving rule is explicit and enforced in the API and database.

### 3. P2c/P2d — stock barcode labels and explicit stock classification

P2c is implemented in [draft PR #20](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/20); P2d adds owner-managed stock classification. The print-only label workflow encodes the selected internal SKU as Code 128, shows the SKU/product name, lets the operator choose quantities and label dimensions, and uses browser print preview. Product data is read through the existing backend `inventory_products` view permission using bounded tenant-scoped pagination. Only active products explicitly marked stock-tracked appear in stocktake selection or barcode printing. Existing products default to untracked; no workbook flag is inferred. Database triggers require tracked products for balances, movements, stock-backed order lines and stocktake lines. Classification does not enable posting.

**Acceptance:** synthetic products verify exact barcode payload-to-SKU agreement; require a base unit for stock classification; audit the flag; enforce API and database scope; reject untracked stock operations; allow explicit owner reconciliation of legacy stock; preserve selectable counts, adjustable dimensions and print-only behavior. The label media and scanner should be verified on a physical printer before operational use.

### 4. P3d — effective-dated GST and costing assumptions (non-posting)

Implemented locally on `codex/effective-dated-rates` with append-only versions and a business-configuration screen. Preserve an existing configured GST rate; otherwise use 10% as the initial applicable taxable GST rate. Keep GST-free, input-taxed and out-of-scope classifications separate. Effective-dated filament/material estimates, electricity tariff, printer draw and optional labour rates preserve earlier versions and record actor, reason and effective date. This configuration does not calculate transaction tax or create any stock or financial posting.

**Acceptance:** exact decimal-string API/database inputs; tenant and Business Configuration authorization in API and RLS; append-only history and idempotency; synthetic effective-date selection and unit/rate validation; no change to historical transactions and no stock/ledger effect. Local validation: backend 189 passed; disposable database suite 261 assertions passed; frontend build and lint passed (five existing unrelated warnings). Invoice use, BAS, GST rounding, attribution and valuation remain gated on accountant review.

### 5. Resolve the market POS authorizer, then complete sale-post stock handling

The target event is clear, but the authorizer is not. Until the owner confirms who may post and whether a second approval is required, implement no enabled market posting path. Once confirmed, atomically record sale, one stock movement and audit; reject shortages; make replay harmless; keep cash/EFTPOS/provider settlement independent; reverse through linked events.

**Acceptance:** synthetic market sale-to-stock reconciliation, duplicate/retry, shortage, tenant, permission, approval, audit rollback and reversal tests; default-off gate remains off outside synthetic testing.

### 6. Complete packing and shared stock identity

Define which SKUs/locations are physically stock-tracked and how component, variant, packaging and sellable identities share stock. At Packed, deduct only recorded packaging use. Fulfilment remains the single finished-stock deduction for an order; invoices, payment and Sales History cannot deduct again.

**Acceptance:** explicit unit conversions; idempotent packed event; append-only movement; unused packaging retained; order/reservation/fulfilment/pack reconciliation; correction does not edit a posted movement. Confirm packing and fulfilment permissions before enabling.

### 7. Purchasing and receiving

Separate purchase order, partial receipt, supplier invoice/AP and supplier payment. Receiving changes stock once. Supplier bills and payments affect accounting only after tax, account and approval rules are approved. The Owner confirmed Owners create POs; an Owner may grant individual members extra purchasing access without promoting their role; Admin approval requires an explicit grant; partial receipts leave the remaining balance open. Who may physically receive goods remains unresolved.

**Acceptance:** synthetic PO-to-receipt quantity/cost reconciliation, duplicate invoice and partial receipt handling, tenant isolation, additive member grants, explicit Admin approval, transactional movement/audit and linked correction. Implement non-posting PO/approval lifecycle; keep receipt posting disabled until the receiver role is confirmed.

### 8. Production execution

Use the canonical versioned recipe model to plan jobs, reserve/issue materials, record output and handle failed or partial prints, scrap and rework. Confirm whether reusable builds are physical stock and when actual consumption occurs. Keep estimated labour/electricity/material costs separate from valuation; no WIP/COGS posting without accountant approval.

P5a now provides an immutable, non-posting production plan draft against a selected recipe revision. It previews direct requirements without expanding nested builds or applying conversions. Continue from this foundation only after the listed production decisions are resolved.

**Acceptance:** synthetic BOM input/output/yield reconciliation; idempotent job issue/completion; failure, return-to-stock and scrap cases; capacity/permission checks; atomic movements and audit; linked reversals.

### 9. Complete order-to-invoice-to-payment and market settlement

Implement one invoice per Order ID, explicit draft/review/send states, reviewed-before-send, receipts and allocations, credit/refund corrections, and separate market tenders/settlements. Preserve stock boundaries. Do not send email or post financial entries until the relevant permission and accounting policy is approved.

**Acceptance:** decimal reconciliation from order to invoice to partial/full receipt; GST shown separately on inclusive prices; no repeated stock movement; linked correction/reversal; idempotent references; no overpayment/deposit/clearing behavior until decided.

### 10. Posted accounting, GST and BAS

Only after accountant sign-off, map approved operational events to balanced journals with atomic posting, immutable source linkage, period control and linked reversal/replacement. Build GST workpapers and BAS reconciliation from approved tax-coded events. Treat Xero connectivity as a separate approved integration, not as a substitute for ledger correctness.

**Acceptance:** accountant-approved chart and policy fixture; exact ledger/AR/AP/stock valuation reconciliation; balanced trial balance; tax-code/rounding and BAS period reconciliation; permission and maker/checker tests; reversal and closed-period tests. Keep real postings disabled until separately approved and deployed.

### 11. Social Intelligence integration

Keep the import advisory and review-gated, with source hash, contract version, tenant mapping and retention. Do not let imported trends generate operational events automatically.

**Acceptance:** approved/sanitized export fixture, source-hash replay protection, schema validation, duplicate and correction handling, tenant-safe product linking, audit redaction, and proof no stock/money/production event is generated.

### 12. Maintenance, migration and release readiness

Build backup/restore drills, maintenance audit evidence, source-to-target field mapping, cleanup and duplicate queues, opening-balance reconciliation, trial imports and rollback. Keep original Sheets read-only and raw customer/financial data out of GitHub.

**Acceptance:** synthetic restore and migration rehearsals with row counts and financial/quantity reconciliations; documented rollback; explicit live-migration approval before any real data is loaded.

## Decisions that remain open

1. **Permissions and approvals:** market sale posting and second approval; stock adjustments/write-offs; packing; fulfilment; purchasing receipt actor (PO creation, additional member grants, Admin approval grant and partial receipts are confirmed); production issue/completion; invoice prepare/review/send; payment, refund and reconciliation; finance draft creation; period close. Do not infer these from the old UI, source actor fields or workbook sharing.
2. **Inventory/product semantics:** shared SKU identity across AAZ/CMP/FIL/TPL, variants, components, packaging and GBM; tracked-item selection; locations and ownership; reservation expiry/backorders; transfers; shortage exceptions (negative stock remains blocked).
3. **Production:** canonical recipe source; item base units and pack conversions; yield; material profile; reusable-build physical stock; consumption timing; failed print, scrap and rework treatment; authorization.
4. **Purchasing:** receiving authority, approval thresholds, supplier invoice/AP, tax treatment and payment process. Partial receipts are allowed and leave the remainder open.
5. **Accounting:** cash/accrual basis; chart codes/mappings; GST tax attribution and line-versus-invoice rounding; deposits; clearing accounts, processor fees and settlement; inventory valuation; labour/electricity capitalization; revenue/COGS timing; refunds/overpayments; BAS periods; period close and correction policy. The owner has confirmed that statutory/tax and costing rates must be editable over time; historical rate selection, tax-code treatment and accounting use still require accountant review.
6. **Market/GBM:** partial event behavior, event close approver, token custody/recovery, prize RRP implementation and reporting exclusions.
7. **Social/maintenance:** import authority/allowed fields/retention and tenant mapping; backup target/retention and restore acceptance.
8. **Barcode labels:** P2c prints adjustable Code 128 labels for the internal AAMAZ SKU. Verify the exact physical label media, printer and scanner compatibility with a sample before operational use.

## Safety boundary

Source Sheets are read-only references. Do not execute exported scripts against them, copy live rows into the ERP, change shared Supabase schema/data/privileges/auth settings, perform live migration, apply destructive database changes, deploy, merge, enable real stock/financial posting, or create paid resources without the required explicit approval. Continue all unblocked development on feature branches with synthetic data and disposable local databases.
