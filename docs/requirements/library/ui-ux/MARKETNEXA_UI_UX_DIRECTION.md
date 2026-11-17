# MarketNexa UI/UX Direction

**Status:** Draft consolidation for Owner review. The current Owner request identifies this direction as approved; detailed navigation, appearance and module placement are not all final decisions.

## Approved product direction

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Design MarketNexa primarily for market vendors, with a path from a simple starting workflow to a growing business. Do not make complex ERP language the default for new vendors. | Current Owner request; Master Requirements §22 |
| **Owner-approved policy** | The primary dashboard should surface actionable market work: upcoming markets/deadlines/bookings/payments, stock shortages, production/purchasing needs, market preparation, reconciliation, recent performance, trends and growth indicators. | Master Requirements §22 |
| **Owner-approved policy** | Use clear forms, searchable selectors, guided workflows and concise validation messages; support desktop and mobile responsive layouts. | Master Requirements §22 |
| **Owner-approved policy** | Preserve MarketNexa platform branding and AAMAZ Creations attribution. Present the selected business identity only within its authorized tenant context. A reseller must not configure production equipment to use the product. | Founding Partner Plan; Support Architecture; `AGENTS.md` |

## Navigation is a design baseline, not a final locked sitemap

| Classification | Direction or unresolved detail |
|---|---|
| **Previously discussed direction requiring source reconciliation** | The Master Requirements list Dashboard, Markets & Events, Products & Inventory, Suppliers & Purchasing, Costing & Pricing, Production & Replenishment, Sales & POS, Social & Business Intelligence, Finance & Accounting, and Business Settings & Administration. The source labels this a proposed navigation; no separate final sitemap approval was found. |
| **Genuine Owner decision required** | D-14: if selectable colors/themes are added, decide per-user versus business-wide scope. Module 8 remains unassigned and no theme scope is approved for initial release. |
| **Technical specification outstanding** | Before any theme work, define accessible contrast, keyboard operation, persistence scope and behavior when a theme/module is unavailable. |
| **Future enhancement** | Optional themes/appearance customization may be considered later; the default theme must remain usable without Module 8. |
| **Implementation or QA blocker** | No statement in this library establishes that all required journeys, breakpoints or accessibility criteria have passed product acceptance. Build status must be sourced from the feature/test registers, not inferred from this direction. |

**Sources:** [Master Requirements §22](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [D-14](../../DECISIONS_REQUIRED.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md), Support Architecture in [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36).
