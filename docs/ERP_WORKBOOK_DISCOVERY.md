# AAMAZ source workbook discovery

Reviewed 7 November 2026 (Australia/Perth). Both Google Sheets links opened in the connected Edge profile as the AAMAZ Creations account. Inspection was read-only. No cells, formatting, visibility, scripts, or workbook settings were changed, and no workbook export or live-data import was made.

## Access and inspection limits

The connected Google Sheets UI was available in this session. The master workbook exposes 117 visible tabs and eight hidden migration-backup tabs. The social workbook exposes 26 visible tabs and no hidden tabs. Both workbook Named ranges panels showed no defined named ranges.

The tab inventories below are complete. Formula and validation inspection was sampled, not exhaustive: Google Sheets rendered its grid as a canvas, and no Sheets API connector was available. The Data validation panel showed no rules for the sampled ranges on Social Product Trending, Product Configurations, Product BOM, Stocktake Lines (`I2`), Stock Purchases (`F:F`), and Suppliers (`I:I`). These samples do not establish that every tab/range is free of validation rules. A sample dashboard cell did not expose a usable formula. No blanket formula crawl was performed.

The hidden master tabs are named VAR_MIG_BACKUP_1011214408_0, VAR_MIG_BACKUP_1011214411_1, VAR_MIG_BACKUP_1011214413_2, VAR_MIG_BACKUP_1011214415_3, VAR_MIG_BACKUP_1011214417_4, VAR_MIG_BACKUP_1011214419_5, VAR_MIG_BACKUP_1011214422_6, and VAR_MIG_BACKUP_1011214423_7. Their contents were not inspected because the UI exposes them through an unhide action, which would change workbook state. The Apps Script editor was available for the social workbook. Script execution was not attempted; only the setup file’s visible description and the ERP receiver’s visible declaration and function surface were reviewed. Other script files are inventoried below but have not been audited line by line.

## Workbook inventory

### AAMAZ ERP Master — 117 visible tabs

Operations Dashboard; Social Product Trending; ERP Social Campaign Audit; ERP Campaign Register; Social Approved Evidence; Social Forecast Signals; Social Integration Log; Market Stock Evidence; Product Configurations; Product Configuration Dimensions; Product Configuration Options; Product Configuration Printer Rules; Configured Component Variants; Discount Codes; Discount Usage; Market Event Reconciliation; Social Intelligence; Social Unlinked Messages; Social Posting Planner; TEST - Snake Large Trending Audit; Weekly Intelligence Report History; Market Product Enquiries; Market Product Enquiry Reviews; Market Stock Reconciliation; Product Stock Variants; Stocktake VAR Allocations; VAR Master Colours; Product Templates; Template Build Links; Template Printer Profiles; Production Requirements; Published Print Schedules; Production Downtime; Production Files; Component Printer Profiles; Active Orders; Print Queue; Smart Print Queue; Production Schedule; Weekly Print Board; Stock Control; Demand Forecasting; Market Sales; GBM Market Counts; Market Stock Allocation; Sales Dashboard; Finance Dashboard; GBM Rotation Dashboard; Cost & Margin Health; Sales History; Market Sales Batches; Completed Orders; Invoices; Invoice Payments; Customer Returns; Refunds; Markets; Market Providers; Market Bookings; Market Events; Market Stall Payments; Market Provider Credits; Market Calendar; Customer Details; Online Order Intake; Sellable Products Master; Production Cost Approvals; Manual Production Register; Printable Components Master; TEMP Component Profile Audit; Reusable Builds; Hardware Master; Filament Master; Packaging Master; Product Build Lines; Product BOM; Stock Movements Log; Suppliers; Supplier Catalogue; Stock Purchases; Order Fulfilments; Carrier Register; Carrier Services; Order Intake Sources; Order Communications; Order Activity Log; Account Statements; Printers; Printer Profiles; Printer Material Compatibility; Printer Maintenance; Roster; Production Log; Product Trending; Recommended Stock; Market Forecast; Product Forecast Statistics; Product Cost Matrix; Product Price History; Market Trend Opportunities; Trend Tests; Stocktake Sessions; Stocktake Lines; Migration Map; ERP Audit Log; Invoice Lines; Credit Notes; Customer Credit Ledger; Credit Note Lines; Finance Activity Log; Payment Reconciliation; Product Structure Lists; Settings; ERP Lists; Reusable Builds Master; Template Print Plates; Template Costing Extras.

### AAMAZ Social Media Intelligence — 26 visible tabs

Sheet1; Dashboard; Import Log; Raw Facebook Lifetime; Raw Facebook Daily; Raw Instagram; Posts Master; Social Post Link Audit; Post Performance; Campaign Register; Social Post Register; Social Sync Settings; Social Pack Audit; Social ERP Sync Log; Social Export Review; ERP Product Catalog; Social Interest Scores; ERP Social Link; ERP Campaign Requests; ERP Campaign Request Audit; Audience Analysis; Campaign Analysis; Product Interest; Weekly Social Intelligence; ERP Export; Export Contract.

### Script inventory visible in Apps Script editor

AAMAZ_Social_Intelligence_Standalone_Setup.gs; AAMAZ_Social_Importer.gs; Social_CSV_Importer_HTML.html; AMAZ_Social_Import_Integrity_Audit.gs; AAMAZ_Social_Engine.gs; AAMAZ_Social_Sidebar_Navigation.gs; Social_Intelligence_Sidebar.html; AAMAZ_Social_ERP_Receiver.gs; AAMAZ_Social_Intelligence_OneShot_Engine.gs; AAMAZ_Social_Interest_Scoring.gs; AAMAZ_Social_Post_Linking.gs; AAMAZ_Social_Post_Linking_HTML.html; AAMAZ_Social_Metric_Diagnostic.gs; AAMAZ_Social_Metric_Diagnostic_HTML.html.

The setup-file header says it is intended only for the separate social workbook, creates schema without erasing existing data, and leaves CSV import disabled until actual export headers are validated. The sidebar identifies the workbook as standalone and says it does not write to ERP. The ERP receiver declaration says the social workbook owns campaign ID allocation, receives ERP campaign requests, and allocates IDs under its own processing logic; the visible function surface includes a request processor using a lock and an audit sheet. These statements are code comments/UI, not runtime integration tests. No scheduled triggers, deployments, external services, or actual script executions were inspected.

## Business process and observed structures

The master workbook is organized around a product-driven, made-to-order and market-sales operation:

- Product definition and configuration: Sellable Products Master, Product Configurations, configuration dimensions/options/printer rules, configured variants, reusable builds, templates, printable components, hardware, filament, packaging, Product Build Lines, and Product BOM.
- Production: requirements, files, printer profiles and compatibility, queue/schedule/print board, production log/downtime, cost approvals, and reusable build/plate data.
- Inventory and purchasing: stock control, stock movement log, stocktakes/allocations, suppliers/catalogue, purchases, demand forecasts and market stock allocation/reconciliation.
- Sales and fulfilment: online order intake, active/completed orders, market sales/batches, markets/events/bookings/providers, fulfilments/carriers/communications/activity, invoices/lines/payments, returns/refunds, credits, statements, and payment reconciliation.
- Reporting and governance: operations/sales/finance dashboards, cost and margin health, forecasts/trending, settings, ERP audit log and finance activity log.

Representative schema observations from header rows:

- Product Build Lines includes build-line ID, build ID, parent SKU/name, and line number.
- Product BOM begins with BOM ID, parent SKU/name, and source-build identifiers.
- Stock Movements Log begins with movement ID, legacy movement ID, movement date, item SKU, and item name. Quantity/sign, movement reason, valuation, and balance behavior were not established.
- A subsequent read-only header pass found Stock Movements Log also has item type, stock unit, movement type, `Qty Change`, `Qty Before`, `Qty After`, standard/actual cost at time, value change, reference type/ID, channel, market event/order/production/purchase IDs, notes and creator/timestamp fields. This confirms candidate ledger linkage and snapshot fields, but not sign semantics, calculation formulas, lookup values, location policy or valuation behavior.
- A UI-only formula sample of the first visible movement record showed literal cell values (not formulas) in `Qty Change`, `Qty Before` and `Qty After`. Other visible `Qty Change` cells included both positive and negative values, but movement-type/sign pairs were not reconciled. The sampled cells reveal no calculation rule, and their displayed values were not recorded.
- Stock Control begins with `Item SKU`, `Item Name`, `Item Type`, `Stock Unit`, `Category`, and `Sub Category`; a following header begins `Current...` but its full label and the rest of the columns were not captured in this pass. The tab contains live product rows, none of whose values were copied into this document or a fixture.
- Stocktake Sessions headers include stocktake date/type/status, template/output file IDs, started/approved by, approval timestamp and notes. Stocktake Lines include stocktake/item identifiers, type/SKU/name/unit, system/physical/counted quantities, variance, adjustment movement IDs, count actor/time, line number, category/subcategory, system quantities at start/post, movement ID, status, timestamps and variance explanation. The existence of these fields does not establish approval transitions or when adjustments post.
- Suppliers has headers `Supplier ID`, `Legacy Supplier ID`, `Supplier Name`, `Website`, `Contact Name`, `Email`, `Phone`, `Account Number`, and `Active?`. The active column has no validation rule in the whole-column sample; accepted values and transition behavior remain unverified. The workbook contains supplier contact and account-number fields; no values were copied, and account details are excluded from ERP development fixtures and initial migration scope pending a separate security decision.
- Stock Purchases headers begin `Purchase ID`, `Purchase Date`, `Supplier ID`, `Supplier Name`, `Supplier Invoice / Receipt`, `Item Type`, and `Item SKU`. The sampled first visible rows were blank. The `Item Type` whole-column validation sample had no rules. Receipt, cost, tax, payment, partial-receipt and approval semantics were not established.
- Active Orders begins with order ID, legacy order ID, order-line ID, and order type.
- Sellable Products Master begins with SKU, legacy SKU, product name, and category.
- Invoices begins with invoice ID, legacy invoice ID, order ID, and customer ID; Invoice Payments begins with payment ID, legacy payment ID, payment date, and invoice ID.
- Customer Details begins with customer ID, legacy customer ID, customer type, and customer name. No customer values are reproduced here.
- A read-only header pass on Customer Details confirmed the columns Customer ID, Legacy Customer ID, Customer Type, Customer Name, Business Name, Email, Phone, Address Line 1, Address Line 2, Suburb, State, Postcode, Country, Trusted Customer?, Active?, Notes, Created At, and Updated At. The sampled Customer Type dropdown offers Individual, Business, Internal, and Personal; Trusted Customer? and Active? offer Yes/No. These labels and choices were read from validation controls only. Their business meanings, status transitions, and any trusted-customer consequences are not established. No customer rows were read, exported or copied into this repository.

The social workbook separates raw Facebook/Instagram imports, import batches and integrity checks, post identity/performance, campaigns, product links, review/audit states, weekly intelligence, and ERP export. The Export Contract tab visibly defines required, conditional, and optional fields and validation/approval expectations. Sample rows describe required export version, ISO week, SKU, post type, review status, approval metadata and source batch/record identifiers; metrics include views/clicks and reviewed-only sentiment/message fields. The ERP Export tab begins with export-record ID, export version, ISO week year/week and SKU. These are interface-contract cues, not a verified production integration.

## Workflow-to-ERP mapping and current gap

| Source workflow | ERP modules and likely entities | Current repository state |
| --- | --- | --- |
| Business setup and access | Businesses, settings, memberships, permissions, invitations, profiles, access audit | Authentication, business settings, users/permissions, onboarding APIs exist; access UI and cross-business profile policy remain incomplete. Temporary view access is implemented on the current feature branch, disabled by default. |
| Product master/configuration/BOM | Products, product configurations, components, BOM lines, reusable builds, templates | Product identity table, tenant-scoped API, owner CRUD/archive UI and transactional audit are implemented on `codex/product-master-foundation`. Only the four observed Sellable Products Master identity headers are mapped so far; configuration, components, BOM, builds and templates remain unimplemented pending rule discovery. |
| Stock and stocktake | Inventory items, movements, locations/market allocations, stocktake sessions/lines | No operational inventory schema or API/UI yet. Source ledger and stocktake field structure is now clearer, but sampled movement balance cells are stored values rather than visible formulas; movement-type/sign pairs, lookup values, locations, posting/approval rules, negative stock and valuation remain unknown. |
| Purchasing | Suppliers, supplier catalogue, purchase orders/lines, receipts, supplier invoices/payments | Owner-only supplier identity/contact directory is implemented on `codex/supplier-directory-foundation`; it excludes account numbers, tax and purchase events. The source purchase-register headers are visible, but receipt, tax and payable rules remain unknown. |
| Sales and fulfilment | Customers, orders/lines, order events, fulfilments, invoices/lines, receipts/payments, credits/refunds | Owner-only tenant-scoped customer identity/contact directory is implemented on `codex/customer-directory-foundation`. Order intake, fulfilment, invoices, payments, credits and refunds remain unimplemented pending lifecycle and tax/accounting decisions. |
| Production | Work orders, requirements, machine/material assignments, schedules, output/scrap, downtime | No operational production schema or API/UI. |
| Accounting/GST/BAS | Accounts, journals/entries, reconciliations, tax periods, BAS workpapers | No accounting ledger or tax calculation. Must wait for accounting/tax decisions and source reconciliation. |
| Business intelligence/social | Posts, imports, approved evidence, campaigns, forecast snapshots, export batches | Placeholder only. Social workbook has a separate Apps Script and export contract; no tested ERP receiver or import contract exists in this repository. |
| Audit | Business events and security/access audit | Existing audit storage is for access management only; no general operational audit UI. |

## Migration and reconciliation plan

The separate plan is in ERP_MIGRATION_PLAN.md. It covers field mapping, sanitization, duplicate handling, opening balances, trial imports, reconciliations and rollback. No source rows have been imported or copied into the repository.

## Business/accounting questions to resolve

1. Which spreadsheet columns are authoritative when duplicate or conflicting product, customer, supplier, order, price, stock, invoice or payment records exist?
2. What are stock movement types and their quantity signs, units and location rules? When do stocktake counts become approved adjustments, who approves them, how should negative stock behave, and which valuation method applies?
3. Are product costs based on actual material/time, approved standard cost, or another policy? How do reusable builds and configured variants affect cost?
4. How are GST-inclusive/exclusive prices, rounding, tax codes, credits/refunds, BAS periods and cash/accrual treatment determined? Do not infer from spreadsheet labels.
5. Which supplier contact fields should be maintained in ERP, and who may view/edit them? Should supplier account numbers be stored at all, and if so, under which separate permissions and controls? Are purchase orders, receipts, supplier invoices, tax and supplier payments distinct lifecycle events? What are the approval threshold and evidence requirements?
6. Which order states require approval, and when should an order produce stock commitment, fulfilment, invoice and payment records?
7. What do Internal versus Personal customer types mean operationally? What does Trusted Customer? control, who may assign it, and should customer notes be retained? What business process drives Active? changes? Keep trust decisions and notes out of the ERP until these are defined.
8. Should profile/contact data remain account-global or become business-scoped employee records?
9. What exact social-export approval gate and importer format are authoritative? The workbook contract points to approval metadata but no tested ERP import exists.
10. Should temporary grants become effective again after a suspended membership is reactivated if the grant has not expired or been revoked?
