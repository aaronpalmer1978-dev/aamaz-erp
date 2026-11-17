# MarketNexa UI/UX Direction

**Status:** Draft consolidation for Owner review. The detailed D6 visual review approvals are recorded in an **Owner-discussion recap — pending PR #39 Owner acceptance**. The recap contains no screenshot-level specifications. See the [reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md).

## Approved product direction

| Classification | Requirement | Source and evidence status |
|---|---|---|
| **Owner-approved policy** | Design MarketNexa primarily for market vendors, with a path from a simple starting workflow to a growing business. Do not make complex ERP language the default for new vendors. | Current Owner request; Master Requirements §22 |
| **Owner-approved policy** | The primary dashboard should surface actionable market work: upcoming markets/deadlines/bookings/payments, stock shortages, production/purchasing needs, market preparation, reconciliation, recent performance, trends and growth indicators. | Master Requirements §22 |
| **Owner-approved policy** | Use clear forms, searchable selectors, guided workflows and concise validation messages; support desktop and mobile responsive layouts. | Master Requirements §22 |
| **Owner-approved policy** | Preserve MarketNexa platform branding and AAMAZ Creations attribution. Present the selected business identity only within its authorized tenant context. A reseller must not configure production equipment to use the product. | Founding Partner Plan; Support Architecture; `AGENTS.md` |
| **Owner-approved policy** | Detailed visual reviews D6.1 Orders/Quotes/Invoices, D6.2 Suppliers/Purchasing, D6.3 Manufacturing/Production, D6.4 Accounting/Finance, D6.5 Intelligence/Reporting, D6.6 Workforce/Payroll and D6.7 Help/Support were approved. The design/feel should be understood without repeatedly restating functionality. | PR #39 reconciliation recap; pending Owner acceptance; historical transcripts unavailable |
| **Owner-approved policy** | Applying the visual direction preserves existing workflows, calculations, permissions, subscription boundaries, financial rules and feature behavior. | PR #39 reconciliation recap; pending Owner acceptance |

## Approval scope and remaining detail

| Classification | Direction or unresolved detail |
|---|---|
| **Previously discussed direction requiring source reconciliation** | The recap records approval of the D6.1–D6.7 reviews, but no historical transcript or screenshot-level specification is available. Do not invent color, spacing, typography, layout, navigation or other visual details. The approval itself is not converted into a new policy question. |
| **Previously discussed direction requiring source reconciliation** | The Master Requirements list Dashboard, Markets & Events, Products & Inventory, Suppliers & Purchasing, Costing & Pricing, Production & Replenishment, Sales & POS, Social & Business Intelligence, Finance & Accounting, and Business Settings & Administration as proposed navigation. The recap does not change that status into a final sitemap approval. |
| **Genuine Owner decision required** | D-14: if selectable colors/themes are added, decide per-user versus business-wide scope. Module 8 remains unassigned and no theme scope is approved for initial release. |
| **Technical specification outstanding** | Before any theme work, define accessible contrast, keyboard operation, persistence scope and behavior when a theme/module is unavailable. No visual values are supplied by this recap. |
| **Future enhancement** | Optional themes/appearance customization may be considered later; the default theme must remain usable without Module 8. |
| **Implementation or QA blocker** | Visual approval is not evidence that required journeys, breakpoints or accessibility criteria have passed product acceptance. Build status comes from feature/test evidence, not this direction. |

**Sources:** [Owner Discussion Reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md), [Master Requirements §22](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [D-14](../../DECISIONS_REQUIRED.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md), Support Architecture in [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36).
