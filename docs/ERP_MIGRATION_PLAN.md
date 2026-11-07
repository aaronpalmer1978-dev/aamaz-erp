# ERP source-data migration plan

Status: plan only. Temporary XLSX copies were exported locally for structure review; a targeted pass read only validation source choices and affected headers. No transaction rows were transformed, uploaded, or imported to the ERP. Raw exports remain local and are not in the repository. This plan is for a separately approved migration using sanitized fixtures until explicit live-migration approval is given.

## Source-to-target mapping

| Source area | Candidate target | Migration rule to validate |
| --- | --- | --- |
| Sellable Products Master, Product Configurations, Product Configuration Dimensions/Options/Printer Rules, Configured Component Variants | business_products, product_configuration schemas | Preserve source SKU and legacy ID separately; normalize whitespace/case for matching; do not merge on name alone. Map dimensions/options as child records with stable source keys. |
| Printable Components Master, Hardware Master, Filament Master, Packaging Master, Product BOM, Product Build Lines, Reusable Builds, Product Templates | components, BOM lines, build templates | Preserve parent/component references and source row IDs. Validate units, quantities, alternate components, yield and cost behavior before import. |
| Suppliers, Supplier Catalogue, Stock Purchases | suppliers, supplier_items, purchase orders/lines/receipts | Match with reviewed Supplier ID and Legacy Supplier ID, not name alone; preserve supplier-specific SKU. Exclude account numbers and payment credentials from trial fixtures and initial migration scope until a separate security design is approved. Separate order, receipt, supplier invoice and payment only after lifecycle rules are confirmed. |
| Stock Movements Log, Stock Control, Stocktake Sessions/Lines, Market Stock Allocation | inventory movements, locations, stocktakes | Reconstruct balances from movement history only after movement sign, unit, location, adjustment and costing rules are reconciled. Never load both opening balance and full historical movements without a cutover design. |
| Customer Details, Online Order Intake, Active/Completed Orders, Market Sales/Batches, Order Activity Log, Fulfilments | customers, orders/lines, order events, fulfilments | Match customers using reviewed identifiers; preserve guest/cash-market sales without manufacturing customer identities. Deduplicate orders using source IDs, not dates/amounts alone. Active Orders has customer/contact/address, order-line price/GST/total, deposit/payment flags, status, fulfilment/shipping/tracking and personalization/instruction fields; map them only after lifecycle, stock, GST/accounting, permission and retention rules are approved. Do not copy live rows into fixtures. |
| Invoices/Lines/Payments, Credit Notes/Lines, Refunds, Customer Credit Ledger, Payment Reconciliation | invoices, receipts, credits/refunds, allocations | Keep invoice, payment, refund and credit as separate source events. Reconcile document totals and payment allocations; do not post opening balances as both documents and balances. |
| Finance Activity Log, Account Statements, Production Cost Approvals | accounting evidence and approved journals | Map only after chart of accounts, tax treatment, accrual basis and correction policy are approved. Retain source references and attachment/evidence identifiers. |
| Social Import Log, approved export records, ERP Export and Export Contract | social import batches, products/posts/campaign links, review/audit events | Import only contract-valid approved rows; retain batch/record IDs and source hash. Never import raw social exports or unreviewed sentiment as ERP facts. |

The first product-master slice maps only the observed `SKU`, `Legacy SKU`, `Product Name` and `Category` headers. The app stores canonical uppercase SKU plus legacy SKU separately and rejects duplicate canonical SKUs within one business. Live duplicate reconciliation and category validation remain migration-time decisions; no workbook rows or values have been imported.

The supplier-directory foundation maps only observed Supplier ID, Legacy Supplier ID, Supplier Name, Website, Contact Name, Email, Phone and Active? structure. It uses synthetic fixtures and is owner-only. Account numbers, tax, payment and purchasing events are excluded; source duplicate reconciliation remains a reviewed migration task.

The customer-directory foundation maps observed Customer ID and Legacy Customer ID to separate source identifiers; Customer Type to the exact sampled values Individual, Business, Internal or Personal; Customer Name, Business Name, Email, Phone, both address lines, Suburb, State, Postcode and Country to owner-only contact fields; and Active? to a reversible active status. It excludes Trusted Customer? until its consequences and permissions are defined, and excludes Notes, orders, credit, invoices, balances and tax. Audit snapshots retain only source IDs, type and status; customer names, contact and address values are not copied into the audit record. Customer source/legacy IDs are case-insensitively unique within a business, but all live matches and duplicates need a reviewed mapping queue before migration. This is a field plan only; no customer data has been imported.

The targeted [lookup rules audit](ERP_LOOKUP_RULES.md) records all exported validation choices and target column headers. Keep the source value and source range in migration staging; do not collapse workflow-specific status subsets or category lists into a single target enum without a reviewed crosswalk. Dropdown options are not proof of an authorized transition. Customer `Account Customer?`/`Account Status`, payment-purpose choices, deposit flags and product stocktake behavior need explicit mapping decisions before import. The `PACKAGING` recipe source/validation discrepancy must be resolved before BOM migration.

## Inventory-unit source crosswalk (header-only)

This crosswalk is based on headers and validation choices only. The `AAMAZ ERP Master.xlsx` local snapshot is dated 29 October 2026; no stock, purchase, product or customer row values were read. Source unit labels are evidence for migration design, not permission to populate units or combine stock identities. The replacement's `track_stock` flag defaults false; an Owner must explicitly reconcile each product before enabling it. No source `Track Stock?` or stocktake field is imported automatically, and tracking requires an explicit base unit.

| Source item class | Unit/tracking evidence | Target mapping and unresolved point |
| --- | --- | --- |
| Sellable products | `Track Stock?`, `Inventory Behaviour`, `Stocktake Behaviour`, and `Track Stock by Variants?`; no stock-unit field. | Map SKU/legacy identity to the product catalog only after matching review. Do not infer `each`, stock tracking, or variant/shared-stock behavior from product type or stocktake choice. |
| Printable components | `Track Stock?`, component/plate filament quantities in grams; no component stock-unit field. | Recipe material use must carry explicit units. Whether the component itself is a stock item and what unit it uses remain unresolved. |
| Hardware | `Unit Type` choices `Each`, `Grams`, `Metres`, `Millilitres`, `Pack`, `Other`; `Default Pack Qty`. | Preserve the observed unit label as a candidate. Confirm what `Pack` and `Other` mean per item and distinguish inventory units from supplier purchase packs. Do not apply `Default Pack Qty` as a universal conversion. |
| Filament | `Current Stock Grams`, `Reserved Stock Grams`, `Available Stock Grams`; cost fields are per kg. | Grams are the source stock quantity convention; costing units differ. The target should keep stock quantity and costing rate units explicit. No live SKU is assigned `g` by this discovery pass. |
| Packaging | `Stock Unit`, `Current Stock`, and reorder quantity fields; no unit validation rule was observed. | Preserve the source unit label for reviewed mapping. Check each unit for comparability before combining or converting quantities. |
| Product Build Lines / Product BOM | `Qty` / `Qty Per Parent`, but no line quantity unit or conversion field. | New recipe lines require explicit units and conversion metadata. Do not infer `each` or grams from line type. |
| Stock Control / Stock Movements Log | Both carry `Stock Unit`; movements also snapshot quantities before/after and cost/value fields. | Keep the inventory unit with the canonical stock item and snapshot it on each movement. Establish item identity, location and sign/cost reconciliation before migration. |
| Stock Purchases | `Packs Purchased`, `Pack Qty`, `Stock Unit`, `Qty Received`, and landed-cost fields. | Reconcile supplier pack quantity to the inventory unit per supplier item. Preserve purchase and receipt as distinct events; tax/AP/payment treatment and receipt authorization remain gated. |

The current ERP's `business_products.base_unit` is optional owner-entered metadata, not an automated mapping of these source conventions. A broader canonical inventory-item model must resolve shared SKU identity across sellable products, variants, components, hardware, filament and packaging before live stock import or posting.

Active Orders field mapping is not implemented. Candidate order/header fields include source/legacy order identifiers, type, original-order references, date, source and channel; line fields include source line ID, SKU, quantity, unit price and spreadsheet totals; fulfillment includes shipping method/address, packaging, postage, tracking and dispatch; other fields include deposit/invoice/payment flags, status/priority, personalization, instructions and market/event references. Do not assume source totals or GST are correct. Reconcile formulas and representative source documents before defining target calculations. Shipping addresses, customer instructions and personalization may contain private data; minimize and restrict these fields based on an approved retention/access policy.

## Cleaning and duplicate handling

1. Create an approved source inventory with workbook ID, tab, row key, extraction timestamp and source version. Keep raw exports outside GitHub and restrict local access.
2. Work only with sanitized fixtures until the live migration is approved. Remove direct identifiers and values not required to test mappings.
   - For supplier development, use synthetic names and contact details. Never put workbook supplier contact or account-number values into GitHub, tests, or development fixtures.
   - For customer development, use synthetic names, contact and address values only. Never put workbook customer contact or address values into GitHub, tests, or development fixtures.
3. Normalize whitespace, Unicode, case-folded comparison keys and date/time zones in a staging layer while preserving original values for review.
4. Detect duplicate SKUs, supplier/customer names, invoice numbers, order IDs, payments and movement IDs within and across tabs. Do not auto-merge ambiguous matches; produce a review queue with candidate keys and provenance.
5. Validate required fields, foreign references, allowed status transitions, numeric precision, date ordering and document totals. Do not repair formula errors by silently choosing the displayed value.
6. Keep an immutable source-row reference for every accepted target record and a reason/status for every rejected, merged or corrected source row.

## Opening balances and cutover

- Select a cutover date and inventory-count basis only after approval.
- Reconcile physical stock by SKU and location at cutover. Choose either validated historical movements through cutover or approved opening stock balances; do not double count.
- Reconcile open customer invoices/credits/payments and supplier commitments/payables to source documents and statements. Preserve unapplied cash explicitly.
- Reconcile cash/bank, accounts receivable, accounts payable, inventory and equity opening balances to an approved trial balance. The ledger must balance before import.
- Keep tax/BAS opening balances separate from operational document history and have the accountant approve their treatment.

## Trial import and reconciliation

1. Build synthetic/sanitized fixtures and deterministic transformation scripts; no production data or secrets in tests.
2. Load a disposable local database. Run dry-run validation, then import through the same versioned path intended for the eventual cutover.
3. Compare source and target record counts, unique key counts, duplicate/rejected queues, per-SKU quantities, order/invoice totals, payment allocations, outstanding balances and approved accounting totals.
4. Add representative reconciliation tests for each implemented workflow. Every variance must be explained and signed off; tolerance must be explicitly specified for numeric rounding.
5. Repeat the full trial from a clean database and verify idempotency, tenant isolation, audit history and rollback.

## Rollback and live-import gate

- Before any live import, capture an approved database backup and a signed run manifest listing source versions, mapping version, code commit, counts and reconciliation results.
- Import into a new, isolated target or transactionally staged schema where possible. Do not overwrite source workbooks.
- Define stop conditions, backup-restore procedure, duplicate remediation and operator roles before the run.
- On any unreconciled variance or authorization failure, stop before cutover and restore the pre-import target state. Preserve the run log for review.
- Live source-data access/export, import to shared/production systems, production changes, destructive changes and cutover require separate explicit approval.
