# Variant Inventory and Inheritance

**Status:** Draft consolidation for Owner review. Later approved variant rules supersede older parent-only stock wording; unresolved precedence and implementation gates remain distinct.

## Approved policy

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Parent product/SKU remains the commercial grouping. A physically distinguishable VAR that a tenant tracks separately has its own canonical physical inventory UUID and balance. A tenant may instead choose aggregate parent tracking. Never count the same units in parent and child balances. | D-34; Business Rules Register owner addendum |
| **Owner-approved policy** | Only create real vendor-offered option combinations; never generate every theoretical Cartesian combination. Explicit option order matters when it affects production. | D-23 |
| **Owner-approved policy** | A VAR may use the parent/base recipe with configured ingredient/material/component/quantity differences. A materially different process belongs to a separate manufacturing configuration. Parent selling price may be inherited or overridden; the selected effective price and transaction attributes are snapshotted. | D-24/D-26/D-35 |
| **Owner-approved policy** | In-progress jobs and historical transactions retain immutable recipe, option, price and tax snapshots. Future edits do not silently rewrite released work or posted history. | D-24/D-26/D-35 |
| **Owner-approved policy** | A one-off personalization remains an order-line instruction unless it becomes a repeatable physical configuration the tenant chooses to catalogue/stock. | D-25 |

## Still open before variant stock or production acceptance

| Classification | Open matter | Safe continuation |
|---|---|---|
| **Genuine Owner decision required** / **Technical specification outstanding** | D-34: choose aggregate versus separate tracking per applicable parent/item, define controlled conversion from aggregate quantity to VAR balances and reconcile aggregate quick-count differences. Quick-count discrepancies stay unresolved and non-posting until reconciled. | Catalog, pricing design and synthetic architecture can continue; no variant stocktake/posting until conversion and acceptance are specified. |
| **Genuine Owner decision required** / **Technical specification outstanding** | D-35/D-24/D-26: settle parent-versus-sparse-override precedence, clearing/missing-value behavior, versioning, approval roles, effective dates for price/cost/tax/recipe/process fields, and the point where a process requires a distinct configuration. | Catalog-only and non-posting configuration work can continue. Never turn missing into zero or let current parent values alter an existing job. |
| **Technical specification outstanding** | D-26/D-35: resolve a complete immutable recipe snapshot when production is released, including inherited recipe revisions and explicit sparse VAR changes. | No production consumption until revision pinning, transitions and corrections are testable. |
| **Implementation or QA blocker** | Migration 035 provides a tenant-scoped VAR catalogue; migration 037 provides canonical physical identity; current published PR #32 does not provide the VAR-to-physical-item/conversion workflow. Stocktake, production and selected-VAR POS integration are not accepted. | Treat as implementation/integration work, not a reopened decision on whether variants may have separate physical identity. |
| **Implementation or QA blocker** | PR #32 QA-03 is scoped to the 037 correction; PR #33 QA-01/02 are scoped master-data passes. They do not establish complete variant integration or hosted acceptance. | Keep dependent posting and release claims gated. |

## Conflict and history note

Older discovery notes describe parent-SKU sales and VAR quantities as stocktake snapshots, and list a broader set of unresolved questions. The later D-34/35 owner-approved addenda settle physical identity and inheritance principles. Keep those older notes as history; only the remaining choices above stay open.

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [ERP Variant Discovery](../../../ERP_VARIANT_DISCOVERY.md), [Master Requirements owner addendum](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32).
