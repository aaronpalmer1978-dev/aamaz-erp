# AAMAZ ERP product and variant discovery

Updated 9 November 2026 (Australia/Perth). This combines source-system evidence with the Owner's confirmed TPL → parent SKU → VAR lifecycle. The stocktake mix is confirmed; continuous per-VAR balances and production rules remain open.

## Evidence and boundary

- Read-only workbook inspection covered the Master ERP and Social Intelligence workbooks, including visible tabs, the accessible hidden-tab headers, validations, formula presence, named ranges, and relevant product/stock/production structures. The source files and sanitized counts are described in [ERP_WORKBOOK_DISCOVERY.md](ERP_WORKBOOK_DISCOVERY.md) and [ERP_WORKBOOK_STRUCTURE_AUDIT.md](ERP_WORKBOOK_STRUCTURE_AUDIT.md). Raw workbook exports and transaction values are not in this repository.
- Static Apps Script inspection used the user-provided `AAMAZ_All_AppsScript_Source.zip`. No script, trigger, setup, repair, or migration was run. The ZIP is evidence of exported code, not proof of which version is deployed. See [ERP_SCRIPT_AUDIT.md](ERP_SCRIPT_AUDIT.md).
- The Owner has confirmed the target identity sequence below. This is a new-app requirement and intentionally differs from the old script's one-step TPL-to-sellable promotion. Market sales stay on the parent SKU; stocktake records the physical VAR mix and reconciles it to the parent quantity sold. Continuous per-VAR balances, price inheritance and production details remain unresolved.

## Owner-confirmed product creation and production flow

1. **Viability estimate:** create an unsaved estimate using a working product name (for example, Spiders), print time, filament type and amount. Include batch output so the estimate divides total print/material cost by good units. Add optional labour, hardware, packaging and other costs per batch or per finished item, and notes about any other viability considerations. Calculate batch cost, unit cost and an editable suggested RRP with current effective business rates. Save the estimate as a generated `TPL-<number>` to revisit or start another estimate. A TPL need not become a product.
2. **Create the sellable parent SKU:** when the Owner decides to sell the product, enter the fuller product/manufacturing details: product name, print time, filament type, number of colours and filament usage for each colour. This action creates one parent `SKU-<template number>` while retaining its TPL link and cost history. The generated number root is shared across the lifecycle: `TPL-101` becomes `SKU-101`.
3. **Add variants beneath the SKU:** add only real physical colour/configuration choices with stable `VAR-<template number>-<suffix>` IDs (for example, `VAR-101-a`). Suffixes generate `a` through `z`, then `aa`, `ab` through `az`, continuing alphabetically. The root remains `101` at every level. A product with 14 VARs still has one sellable SKU, not 14 SKUs. Do not generate every possible combination.
4. **Add printer-specific profiles:** record print time and filament usage separately for Snapmaker, Creality Hi Combo and any further printer models. Keep a “not made yet”/untested status with blank measurements until a real print establishes them; never reuse one printer's profile for another.
5. **Market demand and stocktake:** market sales remain aggregated at the parent SKU and never become separate VAR sale lines. During stocktake, record the physical VAR breakdown; reconcile its net change to the parent-SKU market quantity sold, allowing separately recorded production, returns or adjustments to explain other changes. Use the reconciled mix to inform demand forecasting and smart-print scheduling.

The TPL-to-SKU conversion preserves the TPL history and creates a linked parent product; it does not rewrite or delete the old record. The parent SKU is the sole sellable/catalog SKU; VAR IDs are child configuration and physical-mix identifiers, not additional market-sale SKUs or sale lines. Stocktake counts the physical VAR mix and reconciles it to the parent-SKU sales quantity. Whether those VAR counts carry forward as persistent sub-balances between stocktakes remains to be designed. Price/tax inheritance, variant-specific cost overrides and BOM inheritance remain open.

## Workbook inventory and observed representation

| Workbook tabs / entities | Observed representation | What it establishes |
| --- | --- | --- |
| Master ERP — `Sellable Products Master` | Parent-like sellable catalog with SKU, legacy SKU, product name, category, template link, inventory behavior, stocktake behavior, a stock-by-variant flag, and other configuration fields. The inspected snapshot had 258 records and 246 distinct sellable SKUs. | A product row and its inventory identity are not consistently the same thing. Duplicate/repeated source identifiers need migration review; do not collapse them automatically. |
| Master ERP — `Product Stock Variants` | Three data rows in the inspected snapshot, with three unique variant IDs and two distinct parent product SKUs. Fields include parent/product SKU, variant name/key, up to four colour/filament slots, active state, and RRP override. Primary/secondary variant-type fields were empty in those rows. There is a `Variant ID` separate from the parent `Product SKU`; the sheet does not establish a separate variant SKU field. | Existing finished-stock variants are real records with their own stock identity, but their source identifier is a VAR ID while the parent SKU remains the saleable product reference. A per-variant sellable SKU is not established by this sheet. |
| Master ERP — `Product Configurations`, `Product Configuration Dimensions`, `Product Configuration Options`, `Product Configuration Printer Rules`, `Configured Component Variants` | The inspected snapshot had one configuration, four dimensions, 40 fixed options, and no instantiated configured-component-variant rows. Dimensions use fixed options or filament-colour lookup sources; options may carry a parent value; printer rules have mixed-option/material/profile fields. | Configuration rules and actual configured component records are distinct. The workbook contains a configuration foundation but no current CVAR instances in the inspected rows. |
| Master ERP — `Product Templates`, `Template Printer Profiles`, `Production Requirements` | 259 template records include single-print and built-from-components structures. Variant-related template fields were blank in the inspected data. Printer profiles include batch output/time, material slots and cost inputs. Production Requirements has a `Variant ID` field but no populated records in the inspected snapshot. | Variant-aware production was anticipated in some schema fields, but these rows do not prove a complete variant production flow. Batch production is a first-class costing/production concern. |
| Master ERP — `Product Build Lines`, `Product BOM` | Ten build-line rows and three BOM rows in the inspected snapshot. Headers link parent/child SKUs, line type, quantity, batch quantity, material/colour overrides and source build identifiers. | Recipe/build identity can affect manufacturing consumption. The source does not settle whether a recipe is inherited by variants or overridden per variant. |
| Master ERP — stock, orders, labels and hidden `VAR_MIG_BACKUP_*` tabs | Stock Control and movement records support stock identity and references; market/order/stocktake backup headers retain variant IDs and reconciliation links. The current new-ERP barcode implementation prints a tracked product SKU. | Historical source workflows treated physical VAR identity as relevant to stock and reconciliation; the hidden backup headers are migration evidence only and are not approved import data. |
| Social Intelligence — `ERP Product Catalog` | Eleven rows in the inspected snapshot; `Variants` is a summary field alongside SKU, product description/category, RRP and trend/priority fields. It has no structured variant IDs or dimension records. | Social interest is currently summarized at product/SKU level; variant-level attribution and forecasting are not established. |

No formula cells were found in the inspected exports or in the live Sheets formula-search pass. Product and variant behavior is implemented in Apps Script rather than proven by spreadsheet formulas. Workbook validations are input controls, not authorization rules.

## Legacy script behavior found

The scripts use two different variant concepts, which must not be conflated:

1. **Finished physical stock VAR:** `01_Inventory_StockVariants.js` stores a persistent `Variant ID` beneath a sellable product SKU. A normalized key identifies the product plus its colour/filament configuration. The four material/colour slots are order-sensitive. Specific colours/filaments and a `Mixed / Assorted Colours` mode are supported. Reusing an active product/key is rejected; inactive IDs are not reused. A nonnegative RRP override is stored on the VAR. The VAR row itself has no separately evidenced sellable SKU.
2. **Configured component CVAR:** `01_Inventory_ProductConfigurations.js` defines reusable CFG rules and creates a CVAR only for a configured printable component that exists. Its header explicitly says no theoretical combinations are generated. Dimensions/options and actual component records are separate entities.
3. **Legacy product-group component variants:** `01_Inventory_Products.js` can create selected component SKUs from a printable-component template. A one-dimension group creates the chosen values; when a second dimension is used, explicit selected pairs are required. It does not create the full Cartesian product. Removed selections are deactivated. This path creates/uses child printable-component stock rather than a finished VAR.
4. **Production transition:** production can resolve or create the first finished VAR for an exact configuration. It requires the parent product to have no existing parent-SKU movement quantity before introducing VAR stock, so an existing parent balance must first be reconciled. The resolver does not itself change stock; the separate production posting path does that. It blocks finished VAR creation for a built-from-components product. Required colour slots must be supplied unless the mixed/assorted mode is selected.

The script audit found source identifiers, a derived VAR ID and child component SKUs, but not one unified parent/variant/SKU model. The source’s current physical stock identity is therefore not equivalent to the proposal’s suggested unique sellable SKU for every variant.

## New ERP gap

The current app models a catalog row as `business_products` with one business-unique SKU. Stock balances, stock movements, reservations, fulfilment lines and supplier-product references point to that `product_id`. There is no product-family/variant table, no structured option-combination constraint, and no variant-aware inventory or barcode path. The current order-line model also does not yet provide a complete priced, tax-snapshotted invoice line.

Implementing variants therefore affects the identity at the center of Mod 1 and Mod 2. A schema cannot safely be chosen by simply adding a text `Variant` field: doing so would not settle whether the SKU/product row is the family, the stockable variant, or both.

## Proposed mapping for later implementation

| Workflow | Likely ERP responsibility | Variant decision to preserve |
| --- | --- | --- |
| Shared catalog and options | Core / Mod 1 product identity and structured attributes | Parent description/category versus variant name, option dimensions, allowed values and explicit valid combinations. |
| Price and product cost estimate | Mod 1 | Whether price, estimated cost, tax class and GST-inclusive price are inherited or variant-specific, and how batch output, setup time and per-unit labor affect a variant. |
| Stock, stocktake, barcode | Mod 1 | Parent SKU is the market/stock transaction identity. Record the physical VAR mix during stocktake and reconcile the net mix change to the parent SKU quantity sold; do not create a sale per VAR. Confirm whether variant counts persist as sub-balances, how production/returns/adjustments reconcile, and whether labels need both parent and VAR codes. |
| Recipe and production | Mod 1; scheduling in Mod 3 | Parent recipe inheritance, variant-specific BOM/material slots, configuration snapshots, batch quantities, consumption and output identity. |
| Orders, market sales, invoices and returns | Mod 2 | Order line must identify the selected variant or record a one-off personalization; sale price, tax treatment, description and options need an immutable transaction snapshot. |
| Social trend/import | Mod 4 | Whether source and forecast metrics attach to parent SKU, variant SKU/ID, or both; source workbook currently gives only summary variant text. |
| Supplier catalog/purchasing | Mod 2 / Mod 5 | Whether external supplier items purchase a variant directly or instead map to material/component products. |

## Remaining target design decisions

The following details remain unconfirmed; the identity sequence above is confirmed:

- Keep shared description/category on a parent product. Give each real sellable or stockable variant a stable business-scoped identity and, if confirmed, a business-unique SKU. Do not use names or source row numbers as IDs.
- Store structured option dimensions and allowed values. Reject duplicate option combinations under a parent, and create only combinations the business actually uses; do not generate every possible combination.
- Allow variant-level barcode, price, cost, image and production/BOM overrides only after explicit parent-inheritance behavior is decided. A missing value must not silently turn into zero.
- Keep market sales and parent stock movements at the parent SKU. At stocktake, count actual VAR quantities and reconcile their net change to parent sales, with production/returns/adjustments recorded separately. Confirm whether the VAR counts persist as ongoing sub-balances between stocktakes. A made-to-order configuration may instead consume shared material or component stock; the workbook has both finished VAR and component-CVAR patterns.
- Record one-off personalization on an order line unless it becomes a repeatedly stocked item with its own approved SKU/stock identity.
- Preserve transaction-time SKU, description, chosen options, price and tax snapshots. Archive referenced variants rather than deleting history; flag ambiguous source mappings for review.

The key unresolved business choice is still which differences require separate on-hand stock or production output identity and which are choices recorded only on an order. That choice gates variant-aware stock, market sales, labels, pricing and production.

## Decisions still required

These are recorded for the Owner; implementation can continue on independent workflows, but variant-aware stock, pricing and production must not be enabled until the relevant choices are made.

1. **Stocktake persistence and reconciliation:** Parent SKU is the market-sale identity; the physical VAR mix is recorded at stocktake and reconciled to parent quantity sold. Should VAR quantities persist as sub-balances between counts, or remain stocktake snapshots? How should production, returns and adjustments be represented in the reconciliation? Which products are made-to-order and consume shared material/components without finished stock?
2. **Labels:** Parent SKU remains the market-sale identity. Should physical inventory labels show or encode the child VAR ID for stocktake and print-queue selection while retaining the parent SKU visibly?
3. **Valid options and combinations:** Which dimensions/options are reusable and controlled by lookup lists, which are product-specific, and who may create them? Should selected valid pairs be explicit, as in the legacy script, or are there additional constraints? Do not generate all possible combinations by default.
4. **Personalisation:** Which choices are one-off order instructions (for example, a name or engraving) rather than permanent catalog variants? Are any repeated personalisations stocked and assigned VAR IDs?
5. **Price, cost and tax inheritance:** Which values can inherit from the parent and which must be entered per VAR? A blank must remain distinguishable from zero. Confirm sale price, estimated cost, tax class, barcode and image overrides.
6. **Recipe and production:** Does each variant inherit the parent BOM unless explicitly overridden? How do colour/material slot order, batch yield, setup labor and per-unit labor vary? Which configured component combinations are actually stocked or made to order?
7. **Historical and migration identity:** Confirm that order/invoice lines retain the VAR ID, parent SKU, description/options, price and tax snapshot used at the time. Resolve duplicate/ambiguous source mappings for Owner review; do not merge records based on name or row position.
8. **Social attribution:** Should trend signals be attached only to parent SKUs, or to VARs where a source post identifies a variant unambiguously?

## Acceptance and reconciliation gates

Before enabling variant-backed workflows, add synthetic API and disposable-database tests for:

- business-scoped unique variant IDs/SKUs and case-normalized duplicate option combinations;
- valid options only, explicit combinations only, and no automatic full-combination generation;
- parent/variant stock isolation, stock unit, reservations, sale-time deduction, stocktake and linked reversals;
- variant price/cost/tax inheritance and overrides using decimal arithmetic, without treating a missing override as zero;
- BOM inheritance/override and batch input/output reconciliation, including material consumption and failed/rework cases;
- order/invoice snapshot stability after a variant or parent description, price, options or tax class changes;
- archival of referenced variants without hard deletion, tenant isolation and transactional audit;
- sanitized mapping of source AAZ/VAR/CMP/template/build keys, with ambiguous or duplicate records surfaced for review.

Compare representative synthetic workbook scenarios to application results. Do not copy live workbook rows into fixtures, create a live import, or change stock/financial posting settings as part of variant discovery.

## Status and next action

The viability-estimate → TPL → parent SKU → VAR → printer-profile flow is confirmed. The legacy script's one-step TPL promotion is not the new target. P0e-1 now implements batch-cost preview and audited TPL save/list/edit/archive with synthetic API/database/demo tests. Next implement parent SKU creation linked to its TPL, then attached VARs, separate printer profiles and stocktake-mix reconciliation. Keep stock/market posting and smart queue automation disabled until those variant and profile paths pass synthetic integration tests.
