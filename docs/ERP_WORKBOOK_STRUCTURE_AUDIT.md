# AAMAZ workbook structure audit

Reviewed 7 November 2026 (Australia/Perth), using read-only XLSX exports from the signed-in Google Sheets account and header-only/live formula-search checks. This report contains workbook structure and header-level metadata; it excludes transaction-cell values, customer details, financial records, raw workbook exports, and script contents.

## Scope and handling

- The two source workbooks were exported to a temporary inspection directory so their package structure could be read locally. The structural parser read worksheet names/visibility, cell references, formula elements, validation metadata, defined-name metadata, and package part counts; it did not inspect cell values. Later targeted passes read only header labels for validation target columns, the referenced `ERP Lists` source cells, literal options embedded in list validations, and row-1 headers in the hidden Master backup tabs. The lookup choices are in [ERP_LOOKUP_RULES.md](ERP_LOOKUP_RULES.md); hidden header schemas are summarized below.
- No transaction rows were read from hidden worksheets. In the local export, only row-1 column headers were read for the eight hidden Master tabs; no record values or row counts were retained. Their names, visibility, cell-reference extents, and validation metadata were also inspected. They are migration backups, not evidence of approved current business rules.
- The export files remain only on the local machine and are not part of the repository. The raw copies are in `C:\Users\aaron\AppData\Local\Temp\AAMAZ_SourceWorkbookInspection_04877ebc410946cabc5a77041cb15d6f`; the Social export also remains in Downloads as `AAMAZ Social Media Intelligence (1).xlsx`. A cleanup command was rejected by the environment policy, so I did not try another deletion route. No Apps Script project code was executed, no Sheet was changed, and no live data was imported to the ERP.
- This is an export snapshot. Apps Script can write calculated values into cells, and export conversion may not preserve Google Sheets formula behavior. Source-code execution paths are analyzed separately in [ERP_SCRIPT_AUDIT.md](ERP_SCRIPT_AUDIT.md).

## Snapshot summary

| Workbook export | Worksheets | Visible / hidden | Formula elements in export | List validations | Defined names | Charts / pivots / external links / macros |
|---|---:|---:|---:|---:|---:|---|
| AAMAZ ERP Master.xlsx | 126 | 118 / 8 | 0 | 124 | 55 | 0 / 0 / 0 / 0 |
| AAMAZ Social Media Intelligence.xlsx | 26 | 26 / 0 | 0 | 0 | 0 | 0 / 0 / 0 / 0 |

The Google Sheets UI inventory previously recorded 117 visible and eight hidden Master tabs, and 26 visible Social tabs. The XLSX snapshot contains 118 visible and eight hidden Master tabs, including a blank visible `Sheet3` entry that was absent from the earlier UI inventory. Excel export names longer than 31 characters are truncated (for example, some long configuration/report tab names); the existing UI inventory in [ERP_WORKBOOK_DISCOVERY.md](ERP_WORKBOOK_DISCOVERY.md) remains the readable source-name list. Treat the extra blank `Sheet3` and one-tab count difference as unresolved workbook/export drift and reconcile before migration.

Both XLSX snapshots had zero `<f>` formula elements. A live Google Sheets Find and replace search was also run in each workbook with **All sheets**, **Also search within formulas**, regular-expression search enabled, and the pattern `^=`. Both searches returned “There are no entries matching `^=`.” This is direct workbook-level evidence that the search found no formula text beginning with `=`; it still does not rule out values calculated and written by Apps Script. No Apps Script function was executed.

The Master workbook's hidden backup schemas were inspected from header rows only. The records were not opened or copied. The headers show historical structures for market reconciliation, variant configuration, stock balances, sales history, manual production, stock movements, stocktake lines, and the ERP audit log. This identifies the entities present in the backups but does not approve them for migration.

| Hidden Master export tab | Header-only schema observed | Replacement workflow relevance |
| --- | --- | --- |
| `VAR_MIG_BACKUP_1011214408_0` | Market/event sale, stock item and quantity, movement, exception, status, reversal movement/reason/actor/time | Market-sale stock reconciliation and linked reversal |
| `VAR_MIG_BACKUP_1011214411_1` | Parent/product/template/component identifiers, variants, colour/material slots, cost and RRP overrides | Variant identity and product configuration |
| `VAR_MIG_BACKUP_1011214413_2` | Current, reserved and available quantity; reorder controls; standard/weighted-average cost and stock value | Inventory balances, reservation reconciliation and valuation |
| `VAR_MIG_BACKUP_1011214415_3` | Channel/order/invoice/refund/market references, quantity, price, revenue, GST, cost, profit, packaging/postage, tender and movement references | Sales History and channel-to-stock/finance traceability |
| `VAR_MIG_BACKUP_1011214417_4` | Production attempt/output/failure quantities, material use and movement references | Manual production output and material reconciliation |
| `VAR_MIG_BACKUP_1011214419_5` | Item identity, signed quantity, before/after, unit cost/value, source references, actor/time | Append-only stock movement ledger |
| `VAR_MIG_BACKUP_1011214422_6` | System/physical count, variance, movement, status, count and post-time balances | Stocktake snapshot and adjustment reconciliation |
| `VAR_MIG_BACKUP_1011214423_7` | Timestamp, engine, function, action, status, reference, user and details | Operational audit history |

The Master export contains 55 defined-name entries. All 55 are hidden, sheet-scoped Excel `_xlnm._FilterDatabase` auto-filter names pointing to table ranges; none are reusable business named ranges. The Google Sheets Named ranges panel was empty. The Social export contains no defined names.

The Master export contains 124 list-validation rules: 88 reference-backed rules, all pointing into `ERP Lists`, and 36 inline-list rules whose literal choices are intentionally omitted here. The Social export contains no data-validation rules. This describes input hints and lookup dependencies, not authorization or transaction enforcement.

## Data validation rule inventory

For reference-backed validations, the source range is included without reading the values in that range. Literal inline choice values are omitted. Combined target ranges are kept as exported.

| Workbook | Worksheet (XLSX name) | Applies to | Type | Source |
|---|---|---|---|---|
| AAMAZ ERP Master.xlsx | Component Printer Profiles | `D2` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Active Orders | `BO2:BO994` | list | ERP Lists!$BJ$2:$BJ$4 |
| AAMAZ ERP Master.xlsx | Active Orders | `I2:I994` | list | ERP Lists!$G$2:$G$9 |
| AAMAZ ERP Master.xlsx | Active Orders | `AT2:AT994` | list | ERP Lists!$A$2:$A$9 |
| AAMAZ ERP Master.xlsx | Active Orders | `AQ2:AQ994 AS2:AS994 AV2:AW994 BB2:BB994 BU2:BU994 CD2:CD994` | list | ERP Lists!$BQ$2:$BQ$3 |
| AAMAZ ERP Master.xlsx | Active Orders | `AU2:AU994` | list | ERP Lists!$BO$2:$BO$4 |
| AAMAZ ERP Master.xlsx | Active Orders | `Y2:Y994` | list | ERP Lists!$AW$2:$AW$9 |
| AAMAZ ERP Master.xlsx | Active Orders | `BS2:BS994` | list | ERP Lists!$BI$2:$BI$15 |
| AAMAZ ERP Master.xlsx | Active Orders | `AR2:AR994` | list | ERP Lists!$D$2:$D$9 |
| AAMAZ ERP Master.xlsx | Active Orders | `BL2:BL994` | list | ERP Lists!$BP$2:$BP$3 |
| AAMAZ ERP Master.xlsx | Print Queue | `F2:F1000` | list | ERP Lists!$AD$2:$AD$7 |
| AAMAZ ERP Master.xlsx | Print Queue | `X2:X1000 AK2:AM1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Print Queue | `W2:W1000` | list | ERP Lists!$V$2:$V$5 |
| AAMAZ ERP Master.xlsx | Print Queue | `AJ2:AJ1000` | list | ERP Lists!$N$2:$N$5 |
| AAMAZ ERP Master.xlsx | Print Queue | `V2:V1000` | list | ERP Lists!$U$2:$U$3 |
| AAMAZ ERP Master.xlsx | Print Queue | `AS2:AS1000` | list | ERP Lists!$C$2:$C$8 |
| AAMAZ ERP Master.xlsx | Print Queue | `T2:T1000` | list | ERP Lists!$O$2:$O$9 |
| AAMAZ ERP Master.xlsx | Demand Forecasting | `R2:R257` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Market Sales | `T2:T698` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Market Sales | `H2:H698` | list | ERP Lists!$L$2:$L$10 |
| AAMAZ ERP Master.xlsx | GBM Market Counts | `I2:I11 I28:I1000` | list | ERP Lists!$T$2:$T$4 |
| AAMAZ ERP Master.xlsx | GBM Market Counts | `M2:M11 M28:M1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | GBM Market Counts | `U7` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sales History | `F2:F984` | list | ERP Lists!$F$2:$F$7 |
| AAMAZ ERP Master.xlsx | Completed Orders | `AZ2:AZ1000` | list | ERP Lists!$BJ$2:$BJ$4 |
| AAMAZ ERP Master.xlsx | Completed Orders | `AH2:AH1000 AL2:AM1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Completed Orders | `J2:J1000` | list | ERP Lists!$G$2:$G$9 |
| AAMAZ ERP Master.xlsx | Completed Orders | `Z2:Z1000` | list | ERP Lists!$AW$2:$AW$9 |
| AAMAZ ERP Master.xlsx | Completed Orders | `BD2:BD1000` | list | ERP Lists!$BI$2:$BI$15 |
| AAMAZ ERP Master.xlsx | Completed Orders | `AG2:AG1000` | list | ERP Lists!$D$2:$D$9 |
| AAMAZ ERP Master.xlsx | Completed Orders | `AW2:AW1000` | list | ERP Lists!$BP$2:$BP$3 |
| AAMAZ ERP Master.xlsx | Invoices | `AE2:AE1000` | list | ERP Lists!$E$2:$E$11 |
| AAMAZ ERP Master.xlsx | Invoices | `S2:S1000` | list | ERP Lists!$D$2:$D$10 |
| AAMAZ ERP Master.xlsx | Invoices | `T2:T1000 V2:V1000 AX2:AX1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Invoice Payments | `M2:M999` | list | ERP Lists!$BS$2:$BS$3 |
| AAMAZ ERP Master.xlsx | Invoice Payments | `H2:H999` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Invoice Payments | `S2:S999` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Invoice Payments | `N2:N999` | list | ERP Lists!$BT$2:$BT$6 |
| AAMAZ ERP Master.xlsx | Invoice Payments | `O2:O999` | list | ERP Lists!$BR$2:$BR$3 |
| AAMAZ ERP Master.xlsx | Invoice Payments | `V2:V999` | list | ERP Lists!$BU$2:$BU$4 |
| AAMAZ ERP Master.xlsx | Refunds | `P2:P1000` | list | ERP Lists!$BW$2:$BW$5 |
| AAMAZ ERP Master.xlsx | Markets | `E2:E1000` | list | ERP Lists!$AJ$2:$AJ$6 |
| AAMAZ ERP Master.xlsx | Markets | `I2:I1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Market Calendar | `K2:K1000` | list | ERP Lists!$AJ$2:$AJ$6 |
| AAMAZ ERP Master.xlsx | Market Calendar | `H2:I1000 M2:M1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Market Calendar | `P2:P1000` | list | ERP Lists!$AM$2:$AM$9 |
| AAMAZ ERP Master.xlsx | Market Calendar | `L2:L1000` | list | ERP Lists!$AK$2:$AK$8 |
| AAMAZ ERP Master.xlsx | Market Calendar | `N2:N1000` | list | ERP Lists!$AL$2:$AL$10 |
| AAMAZ ERP Master.xlsx | Market Calendar | `J2:J1000` | list | ERP Lists!$AI$2:$AI$6 |
| AAMAZ ERP Master.xlsx | Customer Details | `C2:C998` | list | ERP Lists!$AU$2:$AU$5 |
| AAMAZ ERP Master.xlsx | Customer Details | `W2:W998` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Customer Details | `X2:X998` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Customer Details | `S2:S998` | list | ERP Lists!$BK$2:$BK$5 |
| AAMAZ ERP Master.xlsx | Customer Details | `N2:O998 T2:U998` | list | ERP Lists!$BQ$2:$BQ$3 |
| AAMAZ ERP Master.xlsx | Online Order Intake | `T2:T1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Online Order Intake | `C2:C1000` | list | ERP Lists!$G$2:$G$6 |
| AAMAZ ERP Master.xlsx | Online Order Intake | `P2:P1000` | list | ERP Lists!$AV$2:$AV$7 |
| AAMAZ ERP Master.xlsx | Online Order Intake | `N2:N1000` | list | ERP Lists!$D$2:$D$6 |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `AZ2:AZ1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `BA2:BA1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `BM2:BM1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `D2:D1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `BN2:BN1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `J2:K1000 BB2:BB1000 BO2:BO1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `G2:G1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Sellable Products Master | `E2:E1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `E2:E1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `H2:H1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `J2:J1000 AT2:AU1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `G2:G1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `P2:P1000 U2:U1000 Z2:Z1000 AE2:AE1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `D2:D1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `F2:F1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printable Components Master | `I2:I1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Hardware Master | `D2:D1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Hardware Master | `O2:P1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Hardware Master | `F2:F1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Hardware Master | `E2:E1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Filament Master | `Q2:Q1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Filament Master | `C2:C1000` | list | ERP Lists!$O$2:$O$9 |
| AAMAZ ERP Master.xlsx | Product Build Lines | `AB2:AB990` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Product Build Lines | `F2:F990` | list | ERP Lists!$W$2:$W$4 |
| AAMAZ ERP Master.xlsx | Order Fulfilments | `F2:F999` | list | ERP Lists!$BI$2:$BI$15 |
| AAMAZ ERP Master.xlsx | Printers | `K2:M1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Printers | `H2:H1000` | list | ERP Lists!$AG$2:$AG$7 |
| AAMAZ ERP Master.xlsx | Printer Profiles | `AC2:AC5 G2:H1000 O2:P1000 AC6:AD1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Printer Profiles | `AD2:AD5` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Printer Material Compatibility | `E2:E1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Printer Material Compatibility | `D2:D1000` | list | ERP Lists!$O$2:$O$9 |
| AAMAZ ERP Master.xlsx | Printer Maintenance | `H2:I1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Printer Maintenance | `K2:K1000` | list | ERP Lists!$AH$2:$AH$8 |
| AAMAZ ERP Master.xlsx | Roster | `K2:L1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Roster | `B2:B1000` | list | ERP Lists!$M$2:$M$4 |
| AAMAZ ERP Master.xlsx | Production Log | `AR2:AR1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Production Log | `AQ2:AQ1000` | list | ERP Lists!$AE$2:$AE$5 |
| AAMAZ ERP Master.xlsx | Production Log | `AS2:AS1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Production Log | `G2:G1000` | list | ERP Lists!$AD$2:$AD$9 |
| AAMAZ ERP Master.xlsx | Production Log | `X2:X1000` | list | ERP Lists!$O$2:$O$9 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `D2:D1000` | list | ERP Lists!$Y$2:$Y$8 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `AI2:AI1000` | list | ERP Lists!$AR$2:$AR$10 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `AB2:AC1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `E2:E1000` | list | ERP Lists!$R$2:$R$10 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `V2:V1000` | list | ERP Lists!$AT$2:$AT$6 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `AA2:AA1000` | list | ERP Lists!$AS$2:$AS$9 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `AG2:AG1000` | list | ERP Lists!$AQ$2:$AQ$10 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `F2:F1000` | list | ERP Lists!$S$2:$S$12 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `J2:J1000` | list | ERP Lists!$AN$2:$AN$6 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `AF2:AF1000` | list | ERP Lists!$AP$2:$AP$10 |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | `K2:K1000` | list | ERP Lists!$AO$2:$AO$6 |
| AAMAZ ERP Master.xlsx | Trend Tests | `N2:N1000` | list | ERP Lists!$AR$2:$AR$10 |
| AAMAZ ERP Master.xlsx | Trend Tests | `G2:L1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Trend Tests | `X2:X1000` | list | ERP Lists!$AP$2:$AP$10 |
| AAMAZ ERP Master.xlsx | Credit Notes | `K2:K1000` | list | ERP Lists!$BV$2:$BV$6 |
| AAMAZ ERP Master.xlsx | Credit Notes | `N2:N1000` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Payment Reconciliation | `E2:E1000` | list | ERP Lists!$H$2:$H$8 |
| AAMAZ ERP Master.xlsx | Payment Reconciliation | `F2:F1000` | list | ERP Lists!$BR$2:$BR$3 |
| AAMAZ ERP Master.xlsx | Payment Reconciliation | `L2:L1000` | list | ERP Lists!$BX$2:$BX$6 |
| AAMAZ ERP Master.xlsx | Product Structure Lists | `E2:E1000` | list | ERP Lists!$J$2:$J$3 |
| AAMAZ ERP Master.xlsx | Settings | `B37 B39:B40` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Reusable Builds Master | `F2:F996` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Reusable Builds Master | `C2:C996` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Reusable Builds Master | `G2:G996` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | Reusable Builds Master | `D2:D996` | list | inline choice list (values withheld) |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214415_3 | `F2:F984` | list | ERP Lists!$F$2:$F$7 |

## Complete worksheet structural inventory

`Cell-reference extent` reports the first and last recorded cell addresses in the exported XML; it is a structural span, not a count of business records. Formula dependency columns are based only on formula elements present in the XLSX package.

| Workbook | Worksheet (XLSX name) | Visibility | Cell-reference extent | Formula elements | Validations | Formula sheet dependencies |
|---|---|---|---|---:|---:|---|
| AAMAZ ERP Master.xlsx | Operations Dashboard | visible | A1:D1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Product Trending | visible | A1:O1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | ERP Social Campaign Audit | visible | A1:D2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | ERP Campaign Register | visible | A1:O1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Approved Evidence | visible | A1:AH1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Forecast Signals | visible | A1:P1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Integration Log | visible | A1:J1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Stock Evidence | visible | A1:H257 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Configurations | visible | A1:P2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Sheet3 | visible |  | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Configuration Dimension | visible | A1:K5 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Configuration Options | visible | A1:J41 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Configuration Printer R | visible | A1:L1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Configured Component Variants | visible | A1:K1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Discount Codes | visible | A1:O2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Discount Usage | visible | A1:O1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Event Reconciliation | visible | A1:W1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Intelligence | visible | A1:AJ3 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Unlinked Messages | visible | A1:L1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Social Posting Planner | visible | A1:U6 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | TEST - Snake Large Trending Aud | visible | A1:K51 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Weekly Intelligence Report Hist | visible | A1:J3 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Product Enquiries | visible | A1:M1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Product Enquiry Reviews | visible | A1:K2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Stock Reconciliation | visible | A1:Y28 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Stock Variants | visible | A1:AG38 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Stocktake VAR Allocations | visible | A1:E3 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR Master Colours | visible | A1:B2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Templates | visible | A1:V260 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Template Build Links | visible | A1:E5 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Template Printer Profiles | visible | A1:Z11 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Production Requirements | visible | A1:AG20 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Published Print Schedules | visible | A1:AA16 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Production Downtime | visible | A1:P2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Production Files | visible | A1:O1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Component Printer Profiles | visible | A1:Q53 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Active Orders | visible | A1:CS994 | 0 | 9 |  |
| AAMAZ ERP Master.xlsx | Print Queue | visible | A1:CF1000 | 0 | 7 |  |
| AAMAZ ERP Master.xlsx | Smart Print Queue | visible | A1:BP1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Production Schedule | visible | A1:BP1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Weekly Print Board | visible | A1:M1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Stock Control | visible | A1:U1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Demand Forecasting | visible | A1:V1000 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Market Sales | visible | A1:AF698 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | GBM Market Counts | visible | A1:JA1000 | 0 | 3 |  |
| AAMAZ ERP Master.xlsx | Market Stock Allocation | visible | A1:Q1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Sales Dashboard | visible | A1:E1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Finance Dashboard | visible | A1:E1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | GBM Rotation Dashboard | visible | A1:M1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Cost & Margin Health | visible | A1:U1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Sales History | visible | A1:AW984 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Market Sales Batches | visible | A1:W1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Completed Orders | visible | A1:CA1000 | 0 | 7 |  |
| AAMAZ ERP Master.xlsx | Invoices | visible | A1:BL1000 | 0 | 3 |  |
| AAMAZ ERP Master.xlsx | Invoice Payments | visible | A1:X999 | 0 | 6 |  |
| AAMAZ ERP Master.xlsx | Customer Returns | visible | A1:T1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Refunds | visible | A1:AF1000 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Markets | visible | A1:L1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Market Providers | visible | A1:R1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Bookings | visible | A1:P2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Events | visible | A1:AS19 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Stall Payments | visible | A1:M5 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Provider Credits | visible | A1:O2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Calendar | visible | A1:U1000 | 0 | 6 |  |
| AAMAZ ERP Master.xlsx | Customer Details | visible | A1:Z998 | 0 | 5 |  |
| AAMAZ ERP Master.xlsx | Online Order Intake | visible | A1:AB1000 | 0 | 4 |  |
| AAMAZ ERP Master.xlsx | Sellable Products Master | visible | A1:BQ1000 | 0 | 8 |  |
| AAMAZ ERP Master.xlsx | Production Cost Approvals | visible | A1:L1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Manual Production Register | visible | A1:V2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Printable Components Master | visible | A1:AX1000 | 0 | 8 |  |
| AAMAZ ERP Master.xlsx | TEMP Component Profile Audit | visible | A1:R16 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Reusable Builds | visible | A1:J1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Hardware Master | visible | A1:S1000 | 0 | 4 |  |
| AAMAZ ERP Master.xlsx | Filament Master | visible | A1:T1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Packaging Master | visible | A1:V1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Build Lines | visible | A1:AE990 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Product BOM | visible | A1:W987 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Stock Movements Log | visible | A1:X1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Suppliers | visible | A1:M1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Supplier Catalogue | visible | A1:T1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Stock Purchases | visible | A1:W1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Order Fulfilments | visible | A1:Z999 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Carrier Register | visible | A1:K1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Carrier Services | visible | A1:J1 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Order Intake Sources | visible | A1:H2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Order Communications | visible | A1:W1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Order Activity Log | visible | A1:O1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Account Statements | visible | A1:Y4 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Printers | visible | A1:S1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Printer Profiles | visible | A1:AG1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Printer Material Compatibility | visible | A1:G1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Printer Maintenance | visible | A1:O1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Roster | visible | A1:M1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Production Log | visible | A1:BX1000 | 0 | 5 |  |
| AAMAZ ERP Master.xlsx | Product Trending | visible | A1:AG1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Recommended Stock | visible | A1:W1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Forecast | visible | A1:AG1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Forecast Statistics | visible | A1:U1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Cost Matrix | visible | A1:AK1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Product Price History | visible | A1:M1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Market Trend Opportunities | visible | A1:AL1000 | 0 | 11 |  |
| AAMAZ ERP Master.xlsx | Trend Tests | visible | A1:AA1000 | 0 | 3 |  |
| AAMAZ ERP Master.xlsx | Stocktake Sessions | visible | A1:T1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Stocktake Lines | visible | A1:Y2783 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Migration Map | visible | A1:J1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | ERP Audit Log | visible | A1:K1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Invoice Lines | visible | A1:Q1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Credit Notes | visible | A1:AD1000 | 0 | 2 |  |
| AAMAZ ERP Master.xlsx | Customer Credit Ledger | visible | A1:Q4 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Credit Note Lines | visible | A1:Q1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Finance Activity Log | visible | A1:Q1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Payment Reconciliation | visible | A1:P1000 | 0 | 3 |  |
| AAMAZ ERP Master.xlsx | Product Structure Lists | visible | A1:H1000 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | Settings | visible | A1:G1000 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | ERP Lists | visible | A1:BY1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Reusable Builds Master | visible | A1:L996 | 0 | 4 |  |
| AAMAZ ERP Master.xlsx | Template Print Plates | visible | A1:T32 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | Template Costing Extras | visible | A1:J2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214408_0 | hidden | A1:V28 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214411_1 | hidden | A1:AG38 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214413_2 | hidden | A1:U1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214415_3 | hidden | A1:AW984 | 0 | 1 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214417_4 | hidden | A1:V2 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214419_5 | hidden | A1:X1000 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214422_6 | hidden | A1:Y1502 | 0 | 0 |  |
| AAMAZ ERP Master.xlsx | VAR_MIG_BACKUP_1011214423_7 | hidden | A1:K1000 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Sheet1 | visible |  | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Dashboard | visible | A1:D1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Import Log | visible | A1:P3 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Raw Facebook Lifetime | visible | A1:I23 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Raw Facebook Daily | visible | A1:I3421 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Raw Instagram | visible | A1:I1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Posts Master | visible | A1:L40 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Post Link Audit | visible | A1:F3 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Post Performance | visible | A1:N9944 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Campaign Register | visible | A1:O1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Post Register | visible | A1:O1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Sync Settings | visible | A1:C3 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Pack Audit | visible | A1:D2 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social ERP Sync Log | visible | A1:D1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Export Review | visible | A1:O1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | ERP Product Catalog | visible | A1:K12 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Social Interest Scores | visible | A1:P12 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | ERP Social Link | visible | A1:B2 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | ERP Campaign Requests | visible | A1:R1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | ERP Campaign Request Audit | visible | A1:E1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Audience Analysis | visible | A1:H1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Campaign Analysis | visible | A1:M1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Product Interest | visible | A1:M4 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Weekly Social Intelligence | visible | A1:P1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | ERP Export | visible | A1:AE1 | 0 | 0 |  |
| AAMAZ Social Media Intelligence.xlsx | Export Contract | visible | A1:F17 | 0 | 0 |  |

## Lookup and report implications

- `ERP Lists` is the Master workbook’s central lookup source: 88 validation rules point into its listed cell ranges. The complete target/source pairs are in the validation inventory above. The literal contents are not reproduced; approved values still need comparison to the owner-provided transaction rules before migration.
- Inline validations are spread across product/component/master data, customer/order, payment, production and settings tabs. Their exact values were not read in this privacy-preserving structural pass. They should be separately reconciled to the approved workflow and permissions before coding status enums.
- The exported sheets include Operations, Sales, Finance, GBM, Cost/Margin, Forecast, Weekly Intelligence and Market reports. The XLSX package has no chart or pivot-table parts, formula dependencies, or external-link parts. This does not rule out Apps Script-generated dashboard values, charts constructed at runtime, or external services called by scripts; see the script audit.
- The Social workbook separates raw platform extracts, import logs, post/campaign registers, link and pack audits, ERP sync/review, product interest and analytics, weekly intelligence, export and an export contract. The 0 validation/formula counts in the XLSX export do not replace its script-level import/review/approval rules.
- No validation rule is treated as a permission check. New ERP APIs and database policies must independently enforce the transaction and tenant rules in [ERP_TRANSACTION_RULE_MATRIX.md](ERP_TRANSACTION_RULE_MATRIX.md).

## Reconciliation and next action

The full source archive has been statically audited across Master ERP, Social Intelligence, and Maintenance in [ERP_SCRIPT_AUDIT.md](ERP_SCRIPT_AUDIT.md). The export audit adds a complete per-sheet structural inventory and all exported validation ranges. Before live migration, reconcile the blank `Sheet3`/tab-count discrepancy and compare the current Google Sheets validation option values and any formula-driven cells with the approved transaction rules. Do not import backup tabs or infer approval from dropdowns.
