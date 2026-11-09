# AAMAZ ERP development backlog

Updated 9 November 2026 (Australia/Perth). Completed means implemented and validated on a feature branch, not merged, deployed, or applied to a shared database.

## Current development milestone

The active milestone is the P0 product, pricing and market pilot on `codex/market-event-pos`. This branch now contains the CSV product-create flow, batch pricing and saved current-SKU prices, editable assumptions, market event reservations, pending/approved sales, and non-posting market closeout. Synthetic validation passed locally; the connected stack remains unverified because no disposable Supabase/PostgREST runtime is available. Current changes are still uncommitted at this handoff; commit/push them to update [draft PR #31](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/31), stacked on [draft PR #29](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/29), and refresh CI. Separate drafts include purchase orders/receipts in [PR #30](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/30), purchasing permissions in [PR #27](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/27), inventory units/classification in [PR #26](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/26), product variant discovery in [PR #28](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/28), and earlier module foundations in PRs #20–24. Workbook/script audits, the [transaction-rule matrix](ERP_TRANSACTION_RULE_MATRIX.md) and [gap analysis](ERP_CONSOLIDATED_GAP_ANALYSIS.md) remain the source of truth. No branch is merged or deployed.

**Owner priority:** deliver a usable operational path to price new products, control stock, and run market events and sales. Prioritize end-to-end product costing/pricing, inventory workflows, and market event/sale/takings reconciliation over disconnected placeholders. Use editable, effective-dated GST and cost assumptions and decimal arithmetic. Keep shared Supabase, live data and posting settings unchanged; validate posting only with synthetic local data. Record unresolved role/approval, costing, tender, product-variant and accounting policies rather than inventing them.

**Product identity discovery:** the supplied source uses a sequential `TPL-<number>` Product Template ID as a manufacturing/costing identity. A TPL must be Approved before an explicit action creates a sellable AAZ SKU or a GBM Prize SKU; a template can remain non-sellable. Expected RRP is an estimate on the TPL, while final AAZ price is assigned at promotion. Keep TPL identity, sellable SKU and physical stock identity separate. The legacy system also has finished-stock VAR, configured-component CVAR and child-component SKU concepts; no detailed new variant/inheritance model is approved. See [ERP_VARIANT_DISCOVERY.md](ERP_VARIANT_DISCOVERY.md). Map source headers and TPL links before widening CSV import; preserve existing product and pricing data.

**Package direction confirmed by Owner:** Core Platform is the required shared foundation. Mod 1 is **Production & Inventory** (including stock handling); Mod 2 is **POS & Business Transactions** (market events, online/manual orders, invoices/payments, refunds/returns, purchasing/receiving, stocktakes and bank reconciliation); Mod 3 **Production Automation**; Mod 4 **Social Intelligence & Trends**; Mod 5 **Purchasing Automation** on top of Mod 2 purchasing; Mod 6 **Accounting & Financial Reports**; Mod 7 **GST & BAS**; Mod 8 is a candidate **Administration & Workspace** package with scope not yet confirmed. The POS menu label may be shortened to “POS” with “Markets, Sales, Purchasing & Reconciliation” as its subtitle. Online order processing belongs in Mod 2; connectors may be optional add-ons later. The proposed package boundaries, cross-package acceptance checklist and dependencies are in [ERP_MODULE_ARCHITECTURE.md](ERP_MODULE_ARCHITECTURE.md). “Installable”/licensing mechanics are not implemented: determine later whether that means optional hosted modules, separately deployed bundles, or both. Keep ERP module permissions distinct from commercial entitlements.

**New owner requests:** The barcode tool offers preconfigured label sheets, beginning with the Avery-compatible L7160 A4 grid; physical alignment still needs a test. Product CSV import currently maps SKU, name, legacy SKU and category only. The Owner wants current product/pricing data retained, so expand mapping to current prices and TPL/product lifecycle only after safely mapping source headers. Destination-specific imports remain planned for Social Intelligence and Market Reconciliation; the phone POS CSV schema is still missing. Administration should later support configurable stocktake profiles (all tracked products and supplies, products only, supplies only); workspace colours are a Mod 8 candidate. Do not import live records during development.

**Indicative effort only (single developer, focused full-time weeks; not a delivery promise):** Core 2–4; Mod 1 3–6; Mod 2 8–14; Mod 3 4–8; Mod 4 4–8; Mod 5 3–6; Mod 6 6–10; Mod 7 4–8 plus accountant review; Mod 8 unestimated until scoped. The first price/stock release and market-event slice are smaller vertical releases than complete Mod 1/2 packages. End-to-end Mod 1–7 may take about 9–18 months plus business decisions, integration setup, acceptance and rollout. Calendar duration depends on work cadence and review turnaround.

### P2d — Explicit stock classification for inventory and barcode labels

**Status:** Implemented and validated in commit `cf30522` on `codex/product-base-units`, included in draft PR #26. Migration 026 adds an owner-managed `track_stock` product field. Existing products default to false without inferring workbook values; only active stock-tracked products appear in stocktake selection or barcode printing. Product stock balances, movements, sales-order stock lines and stocktake lines are rejected at the database boundary unless the product is explicitly tracked and has a base unit. Disabling tracking after balance, order or count history is blocked. Stock and financial posting settings remain unchanged and default-off.

**Acceptance criteria:** Require a configured base unit for stock-tracked products; retain before/after audit values; filter stock-only screens and labels using the API; reject untracked stock records in database triggers; allow an owner to explicitly classify legacy stock without backfilling or changing quantities; prevent unsafe declassification after history; test tenant/API/UI query boundaries and synthetic ledger invariants.

**Validation:** Full backend suite `222 passed`; disposable PostgreSQL WASM suite `345 assertions passed` with synthetic fixtures, including the previously omitted stock-unit regression script and 10 new stock-tracking assertions; frontend TypeScript/Vite production build passed; lint exited 0 with five pre-existing warnings in unrelated files; `git diff --check` passed.

**Limits:** Existing products default to non-stock and require owner review before their barcodes or counts appear. Physical label media, printer and scanner compatibility still needs an on-site sample test. Classification does not turn any posting gate on.

### P7b — Purchase orders and delegated purchasing access (in progress)

**Owner-confirmed requirements:** Owners create purchase orders. Owners may grant selected members additional purchasing permissions without changing their role group. Admin approval requires an explicit per-member approval grant. Multiple partial receipts are allowed and keep the remaining balance open. Goods may be received by the Owner or a specifically granted receiver. Add a distinct `purchasing.receive` action rather than overloading edit permission.

**Access foundation:** Implemented and locally validated in commit `337eb8e` on `codex/purchasing-receive-action`; open as [draft PR #27](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/27), stacked on PR #26. The Owner-only panel adds audited, reasoned per-member `purchasing.create`, `purchasing.approve` and distinct `purchasing.receive` grants. Grants are additive to role-group defaults and never elevate a member's role. Approval requires an explicit grant on an Admin membership; receipt requires the Owner or an explicit receiver grant. Python and SQL enforce the receive action, permission changes are owner-only and audited transactionally, and role changes clear all individual purchasing overrides. This is an authorization foundation only: it is not wired to purchase-order creation, approval or a receipt endpoint and does not post stock. Procurement planning remains Owner-only.

**Validation:** Full Python suite `243 passed`; disposable PostgreSQL WASM access/security suite `179 assertions passed`, including receive-only grants, role non-elevation, unauthorized direct permission changes, action scoping, revocation, role-change cleanup and audit rollback. The full disposable database migration/regression suite passed with synthetic data. Frontend TypeScript/Vite production build passed; lint exited 0 with five existing warnings; `git diff --check` passed. Ruff is not installed. No shared Supabase action occurred.

**Acceptance criteria:** Preserve the role-group defaults and add audited, revocable per-member action grants; enforce create/approve/receive authorization in both API and database; Owner-only order creation by default; an additional `purchasing.create` grant authorizes the selected member without Owner elevation; only an Admin with explicit `purchasing.approve` may approve; only the Owner or a specifically granted member may receive goods; snapshot supplier item, unit conversion and order lines; maintain an append-only status/audit history; keep the order non-posting and no external supplier transmission until further authorization; test role isolation, grant/revocation, retries, cross-tenant access and audit rollback with synthetic data.

**Open policy:** Supplier invoice matching, purchase correction approver and AP/GST/payment treatment remain unresolved. Do not enable supplier AP or payment posting until those rules are tested and approved. Partial receipts are confirmed; do not treat them as a blocker.

### P0 — Operational MVP: product pricing, stock and market events (Owner priority)

**Status:** The P0 pilot is in progress on `codex/market-event-pos`. Product master create/edit/archive, product CSV preview/import (SKU, name, legacy SKU, category), batch costing, versioned current-SKU prices, editable rate assumptions, market event stock reservations, sale review/approval, and non-posting event closeout are present. PR #31 contains uncommitted implementation changes pending full stack integration validation and an update to the existing draft. Backend `283 passed`; full disposable PostgreSQL/PGlite migrations and regressions passed, including 41 market assertions; demo workflow tests `6/6`; barcode tests `7/7`; TypeScript/Vite build and diff checks passed. Lint exited 0 with nine warnings, five pre-existing and four in the new market components. The local preview remains synthetic-only and browser-local. Docker, Supabase CLI and a local authenticated Supabase/PostgREST stack are unavailable, so API-to-database browser integration is still a release gate.

**P0a — Batch product cost and price preview:** Calculate material grams and printer time per batch; include setup labour per batch, labour per finished unit and optional packaging/hardware/other costs entered per batch or per unit. Divide by explicit batch yield. Support user-entered target gross margin, markup or GST-inclusive manual price without supplying a percentage default. Apply the selected taxable/GST-free/input-taxed/out-of-scope class and the registered business's effective GST rate. Show the exact effective cost rates used. The preview currently attaches only to an existing current-SKU product row; no parent/variant inheritance is inferred, and results are not persisted.

**Validation for P0a:** Python suite `260 passed`, including 17 new preview math, validation, effective-rate selection, permission and tenant-boundary tests; frontend TypeScript/Vite production build passed; lint exited 0 with five existing warnings in `BusinessSettings.tsx`, `AuthGate.tsx` and `UsersPermissions.tsx`; `git diff --check` passed. No database schema changed or live data was written.

**P0b — Effective-dated current-SKU selling prices:** Migration 029 and the API add a business-scoped append-only selling-price history. Product edit permission is required at the API and database boundary. Price input is GST-inclusive to the cent and one of the confirmed tax classifications; the database derives the effective GST registration and rate for taxable sales, validates idempotent retries and corrections, and writes transactional audit history. A selected price correction appends a linked version; reads return the effective unsuperseded price for an SKU/date. Price setup is catalog configuration only, not an invoice or posting.

**Validation for P0b:** Backend suite `270 passed`; disposable PostgreSQL/PGlite full migration/regression suite passed, including 25 product-price assertions for tenant/action isolation, exact cents, GST snapshots, idempotency, correction history, immutable records, audit rollback and no stock/journal effect; frontend production build passed; lint exited 0 with five pre-existing warnings in unrelated components; `git diff --check` passed. No live or shared database was accessed.

**Local preview:** `frontend/.env.demo` and `npm run dev:demo` start a synthetic-only preview at the Vite URL. Supabase is forced to an unused loopback URL in demo mode even if local credentials exist. Product master, batch pricing, rates, market events and closeout use synthetic values stored in browser-local storage. No real business data is connected. This preview does not validate authenticated API/database integration.

**P0c — Preconfigured barcode sheet layouts:** Implemented and pushed on `codex/market-event-pos` in commits `9c355d4` and `9544c37`, included in draft PR #31. A sheet selector now offers the first A4 Avery L7160-compatible layout (63.5 × 38.1 mm; 3 columns × 7 rows) and the ability to start at a chosen slot on a partly used sheet. The prior adjustable custom-size layout remains. Labels encode the exact internal SKU and do not alter stock or accounting. More sheet codes depend on confirming actual stock codes; plain-paper alignment and a physical label test remain necessary.

**P0c validation:** Barcode payload and sheet-pagination tests cover exact SKU encoding, A4 grid geometry, multi-sheet overflow, partly used sheets and invalid starting positions. The demo now loads only synthetic tracked products and bypasses session lookup only when `VITE_DEMO_MODE=true`; production API auth remains unchanged.

**P0d — Product CSV import and later source-data migration:** A preview/create flow currently imports SKU, name, legacy SKU and category only, flags duplicate/invalid rows, and starts stock tracking off. The Owner confirmed that the existing ERP Sheet remains the live source while the new app is built and that current product data/prices should be kept. Therefore defer the real import until the product/market app is ready; then map TPL IDs, product lifecycle, current prices/tax class and opening stock from a read-only copy, trial-import, compare counts/totals and get a reviewed cutover before switching. Do not commit raw CSV rows or use the live workbook as test input. Later destination-specific import adapters should distinguish Social Intelligence and Market Reconciliation; phone POS headers and permitted Facebook fields/retention remain open.

**P0e — TPL costing template to sellable product lifecycle:** The audited source uses auto-generated sequential `TPL-<number>` templates for manufacturing and costing. A template is not a stocked/sellable SKU by itself. Only an Approved TPL can be explicitly promoted to a sellable AAZ product, a GBM Prize SKU or both; the final AAZ price is selected at promotion, while template expected RRP remains an estimate. Implement separate records and links, preserve TPL estimate and final product price independently, and do not create inventory or sales identity until promotion. The current product master/pricing UI remains one row per SKU and has not implemented this lifecycle.

**P0f — Configurable stocktake profiles and audit corrections:** Add Administration rules for a full count (tracked products and supplies), products-only and supplies-only; product/supply classification and GBM machine/token scope must be explicit. The Owner asked for reopen-and-adjust across transactions, including stocktakes and successful/failed print outcomes, with an audit trail. Preserve every prior version and reason. For an already posted stock or money effect, require a linked compensating movement/reversal and reviewed repost rather than editing the ledger event. Current stocktake is selected-products only; no template profiles, supply classification, token reconciliation or transaction-wide reopen/revision workflow exists.

**Acceptance criteria:** Create a product with explicit stock identity/unit and recipe; calculate batch filament, printer-electricity and labour cost from effective-dated editable assumptions using decimal arithmetic; support batch units, setup labour and labour-per-unit, plus explicitly entered per-batch packaging/hardware/other cost lines; offer both a user-entered target gross margin and markup calculation plus an editable manual price; keep the percentage unset until the user selects it; show the resulting GST-inclusive price by tax classification; reconcile stock balances to movement history; support market-event setup, stock reservations, sale-time deduction, reviewed returns/voids and closeout with separate cash/EFTPOS, fee and variance records; keep accounting postings separate; use idempotency and transactional audit. Define parent/variant identity before variant-level stock, barcode, price/tax, production or order workflows; preserve transaction-time snapshots and archive referenced variants. Test representative batch-cost, pricing, variant, stock and market reconciliation paths with synthetic data.

**Confirmed operating rules:** Event allocations reserve available stock; on-hand reduces only after a Manager/Staff sale is separately approved by an Owner/Admin. Managers and Staff may enter sales by default; Owner/Admin may create events and reserve event stock, and an Owner may grant selected members those specific actions without role elevation. The Owner controls event close and reversals. Owner or a specifically granted receiver may record delivered purchase quantities; Admin PO approval still needs an explicit grant. Returns/voids require Owner/Admin review, and returned stock is not sellable until inspected and marked resellable. Event closeout records cash and EFTPOS separately and records fees/variance separately; it creates no GL/bank posting in this milestone. Role-group defaults remain and Owner-granted individual permissions never elevate a member's role.

**Remaining gates:** Implement market event setup and allocation for Owner/Admin plus Owner-granted members; record Manager/Staff sales as pending and require a separate Owner/Admin approval before stock movement. Implement reviewed return/void and cash/EFTPOS closeout in both API and database before enabling each operation. Product prices currently apply only to existing SKU/product rows. Resolve the variant questions in [ERP_VARIANT_DISCOVERY.md](ERP_VARIANT_DISCOVERY.md) before variant-specific prices, inheritance, stock identity or production requirements. Preserve price/tax snapshots on eventual sales and invoices; do not infer tax rounding or accounting treatment. Supplier AP/GST/payment, provider settlement and accounting mappings remain gated for later modules. Never change shared posting settings; validate with synthetic local data only.

### P1c — Stock quantity unit snapshots and enforcement

**Status:** Implemented and locally validated in commit `3d613c0` on `codex/product-base-units`, stacked on P7a PR #24 and included in draft PR #26. All six GitHub database/backend/frontend checks passed on that head. Migration 025 adds immutable unit snapshots to stock balances, movements, sales order lines, reservation events and stocktake lines. New records require an explicitly configured product base unit; legacy unit fields remain NULL where their historical unit is unknown. Product units cannot be changed once stock, order or count history exists. Stock movement audit details include the unit.

**Acceptance criteria:** Prevent new stock balances, stock movements, sales order quantities, reservations and physical counts without a configured unit; snapshot the unit on each quantity record; reject mismatched or edited snapshots; prevent base-unit changes after these records reference a product; include units in stock screens and audit details; test both allowed setup and blocked legacy/mismatch cases with synthetic data; leave posting controls default-off.

**Validation:** All 8 disposable PostgreSQL WASM regression scripts passed, including 22 new P1c assertions; full backend suite `220 passed`; frontend TypeScript/Vite build passed; barcode payload tests `2 passed`; lint exited 0 with five existing warnings in unrelated components; staged `git diff --check` passed. All six GitHub checks passed on latest head `5e98d75`.

**Limits/decisions:** Existing stock/order/count rows with unknown units remain NULL and cannot be edited or posted through the new guarded paths until a separately reviewed reconciliation supplies their units. This deliberately avoids inferring or backfilling historical units. The feature applies to existing `business_products`; it does not settle which workbook categories share a stock identity.

### P1b — Canonical product inventory units

**Status:** Implemented and locally validated in commit `1ece689` on `codex/product-base-units`, based on `codex/procurement-plan-drafts` head `e4ed724`. It is pushed and open as [draft PR #26](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/26), stacked on PR #24. All six GitHub database/backend/frontend push and pull-request checks passed. Migration 024 adds optional owner-entered product base units, includes changes in product audit snapshots, checks supplier inventory mappings and recipe conversion targets at the database boundary, and requires compatible root/component units for production plan drafts. Product selection screens show configured units. It contains metadata/validation only and does not post stock or money.

**Acceptance criteria:** Normalize and validate explicit unit labels at the API and database; audit changes; prevent unsafe changes once a unit is referenced; keep supplier inventory units aligned; require recipe line unit/conversion target to match the referenced product; reject plans with missing or inconsistent root/component units; calculate direct plan requirements using exact Decimal arithmetic and explicit conversion only; keep unconfigured legacy products visible but unplannable; preserve the P2c stock barcode screen in the branch.

**Validation:** Full Python suite `220 passed`; complete disposable PostgreSQL WASM migration/regression suite passed with synthetic identities and data (`313` assertions across foundation, temporary access, recipes, accounting drafts, supplier mappings, rates, production plans and procurement plans); Code 128 payload tests `2 passed`; frontend TypeScript/Vite build passed; lint exited 0 with five existing warnings in unrelated components; final `git diff --check` passed. No shared Supabase migration or live business data was used.

**Limits/decisions:** Base units are owner-entered and no automatic conversion catalog is inferred. Existing product rows remain null until an owner supplies a unit. A referenced unit cannot be changed in place; a controlled migration would be required. The source workbook has different unit evidence for sellable products, components, hardware, filament and packaging; see the header-only crosswalk in `ERP_MIGRATION_PLAN.md`. The broader canonical inventory-item/shared-SKU model and stock-tracking selection remain unresolved, so no source units are automatically assigned. Nested build expansion, inventory execution and valuation remain separate work. Physical barcode media/printer/scanner compatibility still requires a sample test.

**Next:** Keep shared SKU/variant/location identity and any stock-item crosswalk owner-reviewed; do not infer whether variants/components share a stock item or assign source units to live SKUs. Continue P7b purchase-order and receipt design using the confirmed Owner creation, additive per-person purchasing grants, explicit Admin approval grant, Owner-or-granted receiver, and partial-receipt rules. Receipt posting still needs the end-to-end API/database transaction, idempotency, audit and reversal path to be implemented and validated. Keep live stock and financial posting disabled until that work is tested against synthetic data and approved for the local release.

### P7a — Non-posting procurement planning drafts

**Status:** Implemented, locally validated and committed as `03b1236` plus handoff `e4ff2c1` on `codex/procurement-plan-drafts`, based on P4c stack head `e37bf18`; pushed and open as [draft PR #24](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/24), stacked on PR #23. At PR creation, the three push checks passed; pull_request checks were 3 passed, 2 in progress and 1 queued. The owner-only screen uses active supplier/product mappings, snapshots supplier/product identity and pack conversion, previews exact converted inventory quantities, and saves immutable plans. The API uses the existing owner-only supplier boundary; database RLS/RPC checks active membership, tenant ownership and direct-write denial. Creation is idempotent and writes a transactional, value-redacted audit event.

**Acceptance criteria:** Require one or more unique active supplier-item references; validate positive exact decimal purchase quantities; calculate converted inventory quantity with PostgreSQL numeric arithmetic; snapshot item names, units and conversion; preserve immutable historical plans when the source catalogue changes; enforce owner/business boundaries at API and database; deny direct writes; make identical retries harmless and changed retries conflict; test rollback on audit failure; verify no stock, cost, price, tax, AP, cash, journal or purchase-order side effect.

**Validation:** Full Python suite `218 passed`; full disposable PostgreSQL WASM migration/regression suite passed with synthetic identities and data, including 21 new procurement assertions; frontend TypeScript/Vite production build passed; lint exited 0 with five existing warnings in unrelated components; `git diff --check` passed. Full Supabase/PostgREST transport and authenticated browser integration remain outstanding.

**Limits/decisions:** A planning draft is not a purchase order and is not transmitted. No supplier pricing, tax, approval, receipt, stock movement, AP, payment or accounting is recorded. The owner confirmed that Owners create purchase orders, the Owner can grant additional per-person access without changing a user's group role, Admin approval requires an explicit grant, and partial receipts leave the remainder open. Who may physically receive goods and supplier invoice/GST/payment policies remain open. Actual receipts stay disabled until those rules are enforced and tested.

**Next:** Refresh PR #24 checks and continue with another non-posting dependency while actual purchasing and receiving remain gated.

### P3c — Supplier item catalogue and explicit pack conversions (non-posting)

**Status:** Implemented on `codex/supplier-product-catalog`, commit `73143e8`, stacked above the P6a draft branch. Migration 020, owner-only API and UI store supplier item references, explicit purchase/inventory unit labels and conversion quantities. This catalogue has no purchase prices, tax fields, purchase orders, receipts, stock movements or accounting entries. No source rows are imported. [Draft PR #18](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/18) is open on top of #17. Push checks passed; the pull-request checks were still running at the last check.

**Acceptance criteria:** Tenant-linked supplier/product references; active-parent checks; explicit lower-case unit identifiers; positive exact conversion quantities; one consistent inventory unit per product; duplicate supplier item and duplicate item/unit rejection; owner-only API, RLS and UI matching the existing supplier directory boundary; immutable relationship identity and no hard deletion; transactional audit and value-redacted global audit filtering; synthetic conversion, tenant, direct-access, authorization and audit-rollback tests; prove zero stock or financial effects.

**Validation:** Full Python suite 180 passed; disposable PostgreSQL WASM suite 233 assertions passed, including 24 new supplier-catalogue assertions; frontend TypeScript/Vite build passed. Full frontend lint exited 0 with five existing warnings in unrelated `AuthGate`, `BusinessSettings` and `UsersPermissions` files; no warning was reported for the changed supplier catalogue or audit components. `git diff --check` passed. Full Supabase/PostgREST transport and browser end-to-end testing remain unavailable.

**Limits:** Conversion values are owner-entered reference data and are not used by any receipt or stock posting. This does not define a base stock unit for products that have no supplier mapping. Future receiving must snapshot the factor used on each receipt. Existing supplier directory remains owner-only pending an approved broader permission map. Label formats/stock media are separate and are not part of this milestone.

### P2b — Admin-reviewed stocktake and stale-count protection

**Status:** Implemented and validated in commit `02391be` on `codex/stocktake-approval`; [draft PR #13](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/13) is open stacked on customer-order stock lifecycle PR #12. Stocktake counts do not post. Owners/Admins can create a session and save counts; only an exact `admin` role with inventory approval permission can review, post, close or cancel. Posting remains behind the existing default-off inventory gate, and no authenticated setting path enables it.

**Acceptance criteria:** Select only the products being counted; preserve blank as uncounted and zero as a real count; record the stock balance revision at count time; block stale review and stale posting until recount and fresh Admin approval; post only selected nonzero variances; prevent negative stock and bypasses through direct table writes; write immutable source-linked movements, append-only events and audit in one transaction; enforce tenant isolation, role and module actions in both API and database; test idempotency, rollback and movement-ledger reconciliation using synthetic data.

**Validation:** Python 151 passed; disposable PostgreSQL WASM suite 151 assertions passed, including migration application, Admin/owner boundaries, tenant isolation, stale-count rejection, disabled-gate enforcement, audit rollback, idempotent posting and exact balance-to-ledger reconciliation; TypeScript/Vite build passed; lint exited 0 with five pre-existing warnings outside Stocktakes; `git diff --check` passed. No full Supabase/PostgREST deployment, shared schema change or concurrent live-session test was performed.

**Dependencies/decisions:** Inventory posting stays disabled by default. The UI requires explicit product selection because the business has not confirmed which active products are stock-tracked. The owner confirmed that market stock reduces at POS sale post and that negative stock is blocked. The role/approval matrix for market stock posting remains unspecified; keep that posting unavailable until the authorization rule is approved. Tender, settlement and financial reconciliation stay separate. Keep invoice, payment, GST and accounting postings disabled pending accountant decisions.

### P4a — Quantity-only sales orders and stock fulfilment

**Status:** Implemented and validated on `codex/sales-stock-lifecycle`, based on `codex/inventory-foundation` commit `49040e1`; draft PR #12 is open. This slice captures customer orders without prices, reserves available stock without reducing on-hand, fulfils whole or partial quantities exactly once, and releases outstanding reservations on cancellation. Stock posting remains disabled by default for all businesses; no authenticated path enables it.

**Acceptance criteria:** Customer and product must belong to the active business; orders and lines are quantity-only; reserve checks available stock under a row lock; reservations remain separate from on-hand; fulfilment reduces on-hand and writes source-linked movement, reservation event and audit atomically; cancellation releases only unfulfilled reservations and cannot restock fulfilled goods; every command is idempotent; direct table writes are denied; API permissions and database RPCs enforce the same business/module boundaries; UI exposes capture/review/reserve/fulfil/cancel.

**Validation:** Python 142 passed; disposable PostgreSQL WASM 130 assertions passed; frontend TypeScript/Vite build passed; lint exited 0 with five existing warnings in unrelated components. Tests use synthetic identities and enable stock posting only in the disposable database. No full Supabase/PostgREST stack is available, so RPC transport and real concurrent sessions remain integration gaps.

**Intentional limits and decisions:** No order price, GST, invoice, payment, refund, shipping/address snapshot, production queue, market POS or accounting journal is created. The current role boundary allows owner/Admin only, and Admin requires explicit `sales_markets` action grants; the UI only exposes capture to owners because customer contact access is owner-only. Confirm whether this is the intended staff workflow. The `online` channel is currently an internally captured order type, not a public web checkout integration.

**Next:** P4b is complete in draft PR #16. The current local worktree has begun P6a, a non-posting account catalog and balanced journal-draft foundation. Market POS stock posting remains gated until its authorizer/approval rule is approved; tender, settlement and invoice/payment accounting remain disabled until their policies are approved.

## Completed earlier milestone

### P9a — Business audit history

**Status:** Implemented and locally validated in commit `df8519a` on `codex/business-audit-log`; draft PR [#9](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/9) is open against `codex/customer-directory-foundation`, stacked on PR #8. The first authenticated check view showed 3 successful and 3 in progress; refresh before treating CI as complete. This read-only slice exposes existing product, supplier and customer change events to business owners, with field names only and no before/after snapshots.

**Acceptance criteria:** Owner-only, business-scoped audit list API and UI; tenant filter and RLS remain enforced; bounded pagination and optional entity-type filter; changed-field names only (never snapshot values); actor UUID/action/entity/time displayed; API tests cover owner authorization, tenant scoping and response redaction; frontend build and lint pass. No schema change or live data.

**Why implemented:** It reuses transactional audit events from migrations 012–014 without creating financial or stock postings.

### P9b — Operational audit history

**Status:** Implemented in commit `b66541c` on `codex/operational-audit-history`; draft PR [#14](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/14) is stacked on PR #13. The owner-only business audit view can filter existing transactional records for stock movements, sales orders and stocktakes alongside products, suppliers and customers. No schema or posting behavior changed.

**Acceptance criteria:** Keep the active-business and owner/Administration view checks; filter only the allowlisted event types; expose event actor, action, entity ID and timestamp while never returning audit detail values; reject unsupported entity filters; retain bounded pagination; verify each new event filter and redaction with synthetic API fixtures and run the regression suite/build/lint.

**Validation:** Full Python suite 152 passed; disposable PostgreSQL WASM suite 151 assertions passed on synthetic data; frontend build passed; lint exited 0 with the five existing findings outside the audit view. No live data or shared database was used.

**CI:** When checked after opening PR #14, four checks had succeeded and two were still in progress. Refresh the PR checks before treating remote CI as complete.

**Limits:** Existing transaction records use `stock_movement`, `sales_order` and `stocktake` entity types. This adds a read-only index to those events; it does not prove a full production workflow or replace module-specific ledgers.

## Completed prerequisite milestone

### M1.9 — Temporary view access and database enforcement

**Status:** Implemented and validated in commit 799a1b4 on codex/milestone-1-9-db-enforcement; draft PR #3 is stacked on draft PR #2. Feature flag remains false by default.

**Acceptance criteria**

- Owner-only issue/list/revoke API and UI; no permanent membership role mutation.
- Database RPC re-verifies active owner/target/business, protects against cross-business/self/owner/inactive targets, accepts only valid time windows and exact role/module shapes, and writes audit atomically.
- Database module-view helper honors active business/membership, explicit denials, temporary starts/expiry/revocation, and never grants writes.
- Existing settings API and RLS use the same module key and compatible permanent role defaults.
- Business Settings edits are checked against effective edit permissions in both API and RLS; explicit edit denial blocks both paths.
- Synthetic database tests cover positive/negative RLS, role view-only, expiry, revocation, audit rollback, replay and cross-tenant boundaries.
- API tests and frontend build pass; feature stays default-off until the isolated migration is reviewed and installed in a disposable Supabase environment.

**Remaining limits/decisions:** PostgreSQL WASM is not full Supabase Auth/PostgREST; no disposable Supabase stack or E2E browser test is available. Decide whether a still-valid grant resumes when a suspended member is reactivated. User-profile scope remains open.

## Prioritized milestones

### P1 — Product master and configuration foundation

**Status:** Product identity CRUD, tenant RLS, audit history, API tests, database boundary tests, a synthetic workbook reconciliation fixture, and the owner-facing catalogue are implemented and validated on `codex/product-master-foundation`. Draft PR #5 is stacked on PR #3. Its six CI jobs passed. SKU is trimmed and uppercased and unique case-insensitively per business. Product writes are owner-only under the current permission defaults; archive is soft and products cannot be hard-deleted. Prices, tax, stock quantities and live imports are excluded.

**Why next:** Product SKUs and configuration/BOM keys precede stock, purchasing, production and sales. Spreadsheet structures expose stable SKU/name/category and parent/build identifiers. Avoid money/tax fields until costing and GST rules are approved.

**Acceptance criteria:** Business-scoped product records; unique normalized SKU within one business; tenant RLS; authenticated list/search/detail; safe owner-controlled create/edit/archive; useful audit history; field validation; API and database tests; usable UI; synthetic fixture reconciliation against the observed `SKU`, `Legacy SKU`, `Product Name` and `Category` source headers. No live spreadsheet import.

**Dependencies/decisions:** For live migration, confirm authoritative SKU matching, duplicate conflicts, category lists and whether non-owner users may create/edit products. App records use case-insensitive SKU uniqueness and soft archive; archived SKUs remain reserved. Before broader configuration/BOM, validate component units, quantity and reusable-build behavior.

### P2 — Inventory movement and stocktake vertical slice

**Status:** P2a inventory controls and P2b Admin-reviewed stocktake are implemented on feature branches; P4a adds quantity-only customer-order reservation, fulfilment and cancellation. Draft PR #13 (stocktake) is stacked on PR #12 (sales stock lifecycle), which is stacked on PR #11 (inventory foundation). All migrations remain unapplied to shared Supabase and inventory posting stays default-off. Market POS stock deduction, packaging use and locations/transfers remain open. No live balances or postings are authorized.

**P2a validation:** Python 136 passed; disposable PostgreSQL WASM suite 106 assertions passed; frontend TypeScript/Vite build passed; lint exited 0 with the existing five warnings in unrelated components and none in `StockControl`. Coverage includes disabled-by-default settings for existing/new businesses, API and RLS tenant boundaries, explicit admin approval, idempotent adjustments, negative-stock rejection, linked one-time reversals, movement-to-balance reconciliation, and audit-failure rollback. Posting was enabled only for synthetic businesses inside the disposable test database; no migration was applied to shared Supabase.

**Acceptance criteria:** One business-scoped SKU/location can be counted; Stock Control remains authoritative for on-hand and append-only movements reconcile to balance changes; reservations are separate from physical stock; every mutation has an idempotency key and source reference; corrections use linked reversal/adjustment events; stocktake distinguishes blank from zero, posts only selected variances after Admin approval, handles movements between count and posting, and cannot silently go negative; API and RLS enforce the same permission; audit and movement rows commit atomically; synthetic reconciliation tests cover duplicate events and concurrent updates.

**Target requirements supplied by the owner:** Stock Control is the authoritative current balance; Stock Movements Log is the audit ledger; market sales deduct when posted; customer orders reserve without reducing on-hand and deduct once at fulfilment; cancellation releases remaining reservation; packaging deducts actual use at Packed; stocktake posts selected approved variances and leaves uncounted items untouched; negative stock is blocked until an exception policy is approved; return restock depends on inspection/disposition. These rules govern the new system and do not describe old script behavior where it differs.

**Source conflicts and decisions:** Market source delays stock deduction until a separate reconciliation; order flows have no physical reservation or fulfilment deduction; stocktake posts every counted line without a visible Admin approval/selected-line control; production completion posts output but does not pass material consumption to stock. The new ERP will use the owner-supplied target. Locations, reservation expiry/backorders, count timing and valuation journal treatment remain open; do not create a financial stock valuation posting until accounting policies are approved.

**Next P2 acceptance:** Reservation, fulfilment, cancellation and Admin-reviewed stocktakes are implemented. Market sale stock deduction at sale-post is confirmed, but the role/approval matrix is unresolved; keep it disabled until the owner approves that rule. Then implement packaging use at Packed and production material consumption only after source event semantics and authorization are reviewed. Keep all posting gates default-off and use synthetic test data only.
### P3a — Supplier directory foundation

**Status:** Implemented and validated in commit `c99f7b9` on `codex/supplier-directory-foundation`. Draft PR #6 is open and stacked on PR #5. Owner-only supplier identity/contact CRUD, soft deactivation, tenant RLS and transactional audit are included. Contact values are omitted from audit snapshots. Supplier account numbers, payment details, tax fields and purchasing events are not stored.

**Acceptance criteria:** Tenant-scoped supplier list/search/detail/create/edit/deactivate/reactivate; owner-only API and UI; unique optional source/legacy IDs per business; immutable identity and audit history; synthetic workbook-header fixture; API/database boundary tests; no account-number field or live imports.

**Dependencies/decisions:** Owner-only is the conservative access boundary until supplier-contact permissions are confirmed. Decide whether supplier account numbers should ever be stored and how they would be protected. Existing source IDs and live duplicates require reviewed migration mapping.

### P3b — Customer directory foundation

**Status:** Implemented and validated in commit `f37a336` on `codex/customer-directory-foundation`. Draft PR #8 is open, stacked on supplier directory PR #6; all six CI jobs passed with no base conflicts. Customer rows were not inspected. The owner-only directory covers identity/contact fields and audit; trusted-customer decisions and freeform notes are excluded.

**Acceptance criteria:** Tenant-scoped customer list/search/detail/create/edit/deactivate/reactivate; owner-only API and UI; unique optional source/legacy customer IDs per business; exact observed customer type values represented without assigning operational meaning; contact/address values excluded from audit snapshots; immutable identity and transactional audit; synthetic header reconciliation fixture; API and disposable database tests for authorization, tenant isolation, duplicate identifiers and rollback; no live imports.

**Source discovery:** `Customer Details` headers are Customer ID, Legacy Customer ID, Customer Type, Customer Name, Business Name, Email, Phone, Address Line 1, Address Line 2, Suburb, State, Postcode, Country, Trusted Customer?, Active?, Notes, Created At and Updated At. The sampled type dropdown offers Individual, Business, Internal and Personal; Trusted Customer? and Active? offer Yes/No. No customer rows were read.

**Dependencies/decisions:** Owner-only is the conservative access boundary pending contact-data permissions. `Internal` versus `Personal` has no established business meaning; `Trusted Customer?` may carry security/credit implications; freeform Notes handling is undefined. Exclude trust, notes, credit limits, prices, tax, orders and customer financial balances. Confirm customer identity match and duplicate resolution before migration.

**Validation:** Python 125 passed across the full backend suite; disposable PGlite database suite 85 assertions passed, including migration application, tenant isolation, owner-only RLS, case-insensitive source/legacy ID uniqueness, audit redaction/rollback, immutable tenant identity, deactivation/reactivation, and no hard deletes; frontend build passed; lint exited 0 with the five existing warnings outside CustomerDirectory.

### P3 — Purchasing and receiving

**Acceptance criteria:** Supplier/item catalogue, purchase order lifecycle, receipt events, stock movement linkage, duplicate protection, audit, and reconciled synthetic order/receipt totals. P3c supplies the non-posting supplier item catalogue and pack conversion reference; PO/receipt workflow remains outstanding.

**Source discovery:** `Suppliers` exposes source and legacy IDs, name, website, contact name/email/phone, account number and `Active?`; `Stock Purchases` exposes purchase/date, supplier, invoice/receipt, item type and SKU headers. The sampled supplier-active and purchase-item-type columns have no validation rules. No supplier values are included in the repo.

**Dependencies/decisions:** Supplier directory and item catalogue are owner-only, and account numbers remain excluded. Confirm whether non-owner purchasing roles may view supplier contacts. Decide whether order, receipt, supplier invoice, tax and payment are distinct; approval threshold; partial receipt/backorder behavior; GST treatment. Receipt authorization and stock posting remain disabled until the appropriate role is confirmed.

### P2c — Stock barcode label printing

**Status:** Implemented on `codex/stock-barcode-labels`, commit `82c3582`, based on P3c commit `73143e8`; available as [draft PR #20](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/20), stacked on PR #18 and PR #17. The UI loads active products through the existing `inventory_products` view permission, supports complete bounded pagination, search, selection, per-SKU quantity and adjustable dimensions, then renders browser-printable Code 128 labels from the internal SKU. Printing makes no database write. Local validation is complete; latest head `8a6dab2` has all six GitHub database/backend/frontend checks passed across push and pull_request. Physical printer/media/scanner compatibility still needs a sample test.

**Priority:** Completed after P3c as a non-posting stock workflow. Print labels from internal product SKUs; printing has no stock or money effect.

**Acceptance criteria:** Select one or more active products visible under the existing backend `inventory_products` permission, set a label count per SKU, render a Code 128 barcode containing the exact internal SKU, include product name/SKU text, provide a browser print preview and printer-friendly layout with adjustable label dimensions, and keep the screen usable without exposing supplier/customer details. Reconcile generated Code 128 payloads to synthetic product SKUs; reject unsupported SKU characters instead of silently truncating them. Product loading uses bounded tenant-scoped pagination. Printing only reads product data and creates no database, stock, reservation or accounting event.

**Validation:** Full backend suite 182 passed; disposable PostgreSQL WASM suite 233 assertions passed using synthetic fixtures; Code 128 payload reconciliation 2 tests passed; frontend TypeScript/Vite build passed; frontend lint exited 0 with five existing warnings in unrelated `AuthGate`, `BusinessSettings` and `UsersPermissions` components; `git diff --check` passed. Product pagination is unit tested, and the print component only performs product GET requests. No browser end-to-end print-dialog or physical printer/scanner test was performed.

**Decision to record:** Confirm the physical label stock dimensions/printer and whether scanners read the internal SKU directly. The initial print layout remains adjustable and must not assume a supplier GTIN.

**Scope confirmed by user:** The ERP needs to print barcode labels for stock. The current screen satisfies product SKU labels only. Add labels for other tracked inventory categories after the canonical inventory-item identity and SKU rules are decided; do not merge filament, hardware, components or packaging into product stock by inference.

### P3d — Effective-dated GST and costing assumptions (non-posting)

**Status:** Implemented and locally validated on `codex/effective-dated-rates`; commit `83d205d`; available as [draft PR #21](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/21), stacked on P2c PR #20. At PR creation, 3 checks had passed and 3 were in progress. The append-only tenant rate history preserves the existing configured GST rate, otherwise seeds applicable taxable GST at 10%, and seeds the supplied PLA/PETG/TPU/ABS, electricity, printer draw and optional labour estimates. The business configuration UI supports viewing history and adding effective-dated versions and corrections. Both API and database require business-configuration view and edit permission for changes. These rates are configuration only and create no stock or financial event.

**Priority:** Implement before invoice tax calculation, product costing or production valuation.

**Acceptance criteria:** Provide owner/admin business-configuration controls for future-dated, append-only rate versions; retain the existing default taxable GST rate of 10%, with the supplied taxable, GST-free, input-taxed and out-of-scope classifications; allow later GST-rate changes without rewriting historical versions; configure filament estimates by PLA/PETG/TPU/ABS per kg, electricity tariff per kWh, printer draw per kW, and optional labour per hour using exact decimal strings; record who changed what, when it takes effect and why; validate tenant scope and rate/unit bounds in API and database; no invoice, GST, stock valuation, COGS, journal or other posting is created.

**Limits/decisions:** Cost assumptions remain estimates and do not change inventory valuation or accounting. Existing transactions must snapshot the applicable rate at transaction time. Accountant sign-off on tax attribution, rounding, invoice use and BAS remains required. Owner/admin editing reuses the existing Business Configuration permission; no broader finance role is inferred.

**Validation:** Backend `189 passed`; disposable PostgreSQL WASM database suite `261 assertions passed` across all suites, using synthetic data; frontend production build passed; lint exited 0 with five existing warnings in unrelated components; `git diff --check` passed. Full Supabase/PostgREST transport remains outstanding.

### P4 — Sales order-to-fulfilment-to-invoice-to-payment

**P4a status:** Quantity-only order capture plus reservation/fulfilment/cancellation is implemented in the current branch as described above. It deliberately does not model financial amounts. The customer list remains owner-only, and backend/database access uses the existing `sales_markets` view/create/approve action keys. Confirm this permission mapping before any posting is enabled outside tests.

**Acceptance criteria:** Create and progress an order, reserve/fulfil items under explicit stock policy, issue an invoice with decimal-safe totals, allocate payments, handle controlled credit/refund corrections, and reconcile source and target synthetic fixtures end to end.

**Dependencies/decisions:** The owner supplied the target lifecycle, one invoice per order, reviewed-before-send control, trusted-customer production exception, market POS stock timing and stock reservation/fulfilment rules. Source code has been audited in `ERP_SCRIPT_AUDIT.md`; it differs on stock timing and lacks a server-side role check on several overrides. Invoice numbering is reserved in the source but the new ERP uniqueness model must be designed. GST rounding, deposits, due terms, payment allocation, revenue/COGS recognition, payment clearing and bank reconciliation still need business/accountant decisions. Keep actual financial posting and email delivery disabled until approved.

**Source comparison:** The source has one reserved invoice ID per order, reviewed-before-manual-send and a trusted-customer production release rule. It lacks distinct server-side reviewer/override authorization. Keep email and financial posting disabled pending security and accounting approval.

**Source discovery:** Active Orders spans order identity/type, original-order references and replacement reason; customer and shipping contact/address; product, quantity, unit price, line/order/GST totals; deposits and invoice/payment flags; status/priority/rush/required date; fulfillment, packaging, postage, tracking/dispatch; personalization/customer instructions; and external/market event references. Sampled T2 Line Total had no formula, while Y2 Fulfilment Method showed a dropdown; its validation source and all lifecycle rules remain unverified. Customer/order rows were not copied. Apply privacy/access/retention decisions before storing shipping addresses, customer instructions or personalization data.

### P4b — Product configuration and recipe catalog (non-posting)

**Status:** Implemented and locally validated on `codex/product-recipe-foundation`; [draft PR #16](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/16) is open above PR #14. Migration 018 adds immutable, tenant-scoped recipe revisions and lines; API and UI create/read draft versions; no source rows are imported and there is no production/stock/cost/accounting posting path. The current gap analysis and development sequence are in [ERP_CONSOLIDATED_GAP_ANALYSIS.md](ERP_CONSOLIDATED_GAP_ANALYSIS.md).

**Acceptance criteria:** One canonical, versioned recipe representation for sellable products, printable components, hardware and nested builds; explicit quantity units/conversions and required/optional state; positive-quantity and reference validation; duplicate-line handling; self/cycle rejection; safe retirement/version history; tenant isolation, server/API authorization and transactional audit; synthetic fixture reconciliation against both Product Build Lines and Product BOM; no stock or money postings from recipe edits.

**Source findings:** The code-defined minimum headers for Product Build Lines and Product BOM match: Parent SKU, Line Number, Line Type, Child SKU, Qty, Required? and Notes. Workbook rows may include additional legacy identifiers. Neither minimum schema contains a line-level unit/conversion; sellable product BOM also supports `PACKAGING`. The production queue expands printable components, omits hardware from print requirements, and falls back to Product BOM. A legacy resolver converts missing/zero/negative quantities to one; the replacement must reject invalid populated rows.

**Dependencies/decisions:** Confirm child item identity/base units and purchase-pack conversion; whether reusable builds represent physical stock or recipes only; how required/optional lines, build yield and material profiles work. Keep legacy mapping unresolved and non-posting until confirmed. Editor/planner access must follow the confirmed product-configuration permission policy; do not copy source workbook sharing as authorization.

**Validation:** Full Python regression suite: 157 passed. Disposable PostgreSQL WASM suite: 152 existing assertions plus 21 recipe assertions passed, including migration application, tenant RLS, direct-write denial, immutability, idempotent revisions, precision/unit validation, duplicate handling, cycle rejection, audit rollback and no stock movement. Frontend TypeScript/Vite build passed. Lint exited 0 with five pre-existing warnings in unrelated components; no new recipe warning. No shared Supabase migration or live workbook write occurred.

**Access behavior:** API and database use the existing `inventory_products` view/create actions; the UI exposes recipe editing to owners. No new staff or admin grant was added. Confirm any broader product-configuration role before granting it.

### P4c — Complete sales-order history pagination

**Status:** Implemented as commit `8684c6c` on `codex/sales-order-history-pagination`, based on P5a PR #22, and open as [draft PR #23](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/23). The existing sales-order view was capped at 100 records with no way to reach older orders. The API now returns bounded pages of ten using `(created_at, id)` keyset cursors, and the UI can load older orders. After a stock action, the UI refreshes all currently displayed pages. Order data remains filtered to the active business and existing owner/Admin plus `sales_markets` and `inventory_products` view checks; line and customer display fields are unchanged. At the latest GitHub page check, 4 of 6 PR checks had passed and 2 were still in progress.

**Acceptance criteria:** stable descending keyset pagination with UUID tie-breaker; require both cursor fields and a timezone-aware timestamp; fetch one extra row to determine `has_more`; return a cursor only when another page exists; keep each parent page to at most ten orders so all allowed 100 order lines per record fit the bounded dependent queries; preserve tenant and existing access checks; keep customer-contact fields out of responses; expose an accessible load-older control; refresh the same visible history after reservation, fulfilment, cancellation or new order capture. This is read-only list behavior and creates no business event.

**Validation:** Full backend suite `198 passed`; frontend TypeScript/Vite production build passed; lint exited 0 with the five existing warnings in unrelated `AuthGate`, `BusinessSettings` and `UsersPermissions` components and no `SalesOrders` warning; `git diff --check` passed. No migration or database data changed. The live PostgREST/browser flow has not been exercised in this environment.

### P5 — Production execution

**Acceptance criteria:** Approved BOM/build requirement creates a work order, schedule/material assignment, output/scrap movements and completion audit; capacity/material checks and synthetic reconciliation included.

**Source discovery:** `Product Build Lines` stores parent SKU, line number, `PRINT`/`HARDWARE`/`BUILD` type, child SKU, quantity, required flag and notes; it has no line-level unit or conversion column. Reusable builds validate positive quantities, consolidate duplicate type/SKU lines, reject self/circular references and require active nested builds. Production queue expands printable components and nested builds, ignores hardware for print-job requirements, and falls back from Product Build Lines to Product BOM. A legacy resolver changes missing/zero/negative quantities to one; do not copy that behavior. The completed-job call path does not prove component/material stock consumption.

**Dependencies/decisions:** Establish one canonical, versioned BOM source; reconcile Product Build Lines versus Product BOM; confirm product/item identities, base units, pack conversion, build yield, material profile mapping, and whether reusable builds are physical stock or recipe-only. Confirm when component/material consumption occurs for completed, failed or partial prints and who may authorize the work order. The Apps Script supports schedule and output logs but its completion path does not post material consumption. Record estimated production cost separately from actual stock valuation; keep all recipe work non-posting until these inputs are established.

### P5a — Recipe-backed production plan drafts (non-posting)

**Status:** Implemented in commit `609b08a` on `codex/production-plan-drafts`; pushed with handoff commit `f423a14` and later CI handoff `c4180bd` in draft PR [#22](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/22), based on P3d PR #21. The API and database save immutable, idempotent plans against a specific product recipe revision, quantity and target date; the screen previews direct recipe requirements with exact decimal multiplication and records plan creation in the business audit log. Existing `production` view/create and `inventory_products` view permissions are enforced in the API and database; no new role grant is introduced. The implementation creates no reservation, stock movement, material issue/output, cost or accounting entry. GitHub CI on P5a head `c4180bd` passed all six database/backend/frontend checks across push and pull_request; the PR run had eight warnings and three notices, no failed jobs.

**Acceptance criteria:** Select an active product and exact recipe revision; validate positive quantity with up to six decimal places; save a business-scoped dated plan draft once; preserve the source recipe revision; display direct `PRINT`, `HARDWARE`, `BUILD` and `PACKAGING` requirements with unit, required/optional status and exact multiplied quantities; provide a paged audit-visible list; reject duplicate idempotency misuse, cross-tenant records and unauthorized writes; prove zero stock and journal events.

**Validation:** Backend `196 passed`; disposable PostgreSQL WASM suites `280 assertions passed` with synthetic data, including 19 new production-plan assertions; frontend build passed; lint exited 0 with five existing warnings in unrelated files; diff check passed. The project has no Supabase CLI, Docker or local `psql`, so full Supabase/PostgREST transport and browser-authenticated validation remain outstanding.

**Limits/decisions:** Plans do not expand nested builds, apply stored unit conversions, calculate capacity/material availability, reserve or issue material, record completion/scrap, or link automatically to an order. Confirm base units, yield, shared stock identity, machine capacity, work authorization, consumption timing and failure/rework policy before extending plans to execution or enabling stock effects.

### P6 — Accounting core

**Acceptance criteria:** Approved source events create balanced double-entry journals transactionally; posted entries are immutable; corrections reverse and replace; every posting retains source/audit references; trial balance reconciles in synthetic fixtures.

**Blockers:** Chart of accounts, accounting basis, GST, period close and correction approvals require accountant/business decisions.

### P6a — Configurable account catalog and balanced journal drafts (non-posting)

**Status:** Implemented and locally validated on `codex/accounting-draft-foundation`, based on the P4b recipe branch. Audit and plan commit `52da76d` and implementation commit `b4a3679` are in draft PR [#17](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/17), stacked on PR #16; later docs-only handoff updates are also included. Backend: 165 passed. Disposable PostgreSQL WASM: 153 existing database assertions, 21 recipe assertions and 34 accounting-draft assertions passed. Frontend build passed; lint exited 0 with five existing warnings in unrelated components. All six GitHub CI jobs passed on the current PR head `6788a08`; the pull_request run shows warnings and notices, including Node.js 20 action deprecation warnings and existing frontend lint warnings, but no failed jobs. The PR remains open and marked Draft. The existing owner-only audit screen now filters accounting-account and journal-draft events while exposing changed-field names only.

**Scope:** Business-scoped configurable account definitions with no seeded account codes; decimal-string inputs; exact balanced journal draft versions; idempotency, audit and void history. Drafts do not affect stock, cash, AR/AP or ledger balances. There is no post RPC, posted state, GST mapping, revenue/COGS recognition or opening-balance import.

**Acceptance criteria:** API and database both validate exact cents and balanced totals; tenant and finance-action boundaries agree; direct table writes are denied; revisions/lines are append-only; duplicate commands are safe; audit failure rolls back the transaction; drafts serialize monetary values without binary floats; UI clearly labels work as draft-only; owner-only business audit filters expose accounting account/journal draft event types without values; no live or shared database is used. Local checks and GitHub CI pass; full Supabase/PostgREST transport and browser end-to-end validation remain outstanding.

**Dependencies/decisions:** Account codes, tax/account mappings, cash/accrual, GST rounding/attribution, recognition and posting/period approval are unresolved. Do not seed a chart, activate posting or grant finance actions to additional roles without approval.

### P7 — GST/BAS reporting

**Acceptance criteria:** Reconcile approved tax-coded source events to period workpapers and BAS totals, with evidence, decimal precision, controlled amendments and accountant review.

**Blockers:** GST registration, tax codes, inclusive/exclusive pricing, rounding, adjustments, BAS periods and reporting rules must be confirmed.

### P8 — Business intelligence and social import

**Acceptance criteria:** Versioned, validated import contract with approval gate, batch/source hash, idempotency, product/post linkage audit, and reconciliation against synthetic approved exports.

**Dependencies:** Source audit found hash-based CSV imports, pending/approved export records, single-SKU weekly export candidates and an old Master ERP Test Copy scoring connection. Confirm the new ERP export contract, import scope, retention and tenant mapping. No unreviewed sentiment or raw exports should become ERP facts. Social Intelligence remains advisory and must not create operational postings.

### P9 — Administration, audit and migration operations

**Acceptance criteria:** Business-scoped operational audit search, role-safe invitations and access UI, data-import review queues, backup/restore runbooks and repeatable trial migration reconciliation.

**Dependencies:** Decide global versus business-scoped profiles; inspect migration backup tabs; do not change shared Supabase schema/auth settings unattended.

## Cross-cutting requirements for every milestone

- Tenant isolation and action permissions enforced by API and database.
- Decimal arithmetic for money; no invented GST, accounting or stock policy.
- Transactional audit records, idempotency where events can replay, controlled corrections and meaningful synthetic reconciliation tests.
- Complete files, regression checks and an updated progress note before commit/draft PR.
- Never include live workbook data, credentials, environment files or raw exports in GitHub.
