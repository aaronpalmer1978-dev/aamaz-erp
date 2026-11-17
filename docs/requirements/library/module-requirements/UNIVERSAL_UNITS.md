# Universal Units and Conversion

**Status:** Draft consolidation for Owner review. The universal-unit direction is an **Owner-approved policy as stated in an Owner-discussion recap — pending PR #39 Owner acceptance**. Numerical precision, rounding and validation details remain technical specifications. See the [reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md).

| Classification | Requirement or open point | Source and evidence status |
|---|---|---|
| **Owner-approved policy** | Provide tenant-managed units and packs/rolls across MarketNexa. Preserve quantity identity across products, components, production, stocktake and service usage. Enforce dimensional compatibility, preserve immutable conversion snapshots, and reject incompatible conversions without silent rounding. | PR #39 reconciliation recap; pending Owner acceptance. D-41/D-34 and `AGENTS.md` also require exact quantities, snapshots and dimensional safety. |
| **Technical specification outstanding** | Define supported dimensions/base units and tenant unit/pack configuration behavior; numerical precision and rounding matrix; conversion validation/rejection behavior; immutable snapshot fields and acceptance criteria. | Incomplete matrix/implementation is not a new Owner policy decision. |
| **Implementation or QA blocker** | Issue #34 identifies universal UOM/conversion precision as a shared contract before dependent posting. Selected supplier/recipe conversions do not prove complete cross-category behavior. | Keep affected broad stock/cost postings gated until contract and evidence are complete. |
| **Future enhancement** | Provider-specific conversion catalogs are optional. They cannot bypass dimensional checks or snapshot integrity. | D-41 |

The direction to provide universal, tenant-managed units is settled in the recap. Existing D-41 history is preserved in the canonical decision register; for this library's classification, the remaining conversion matrix and numerical validation work are technical specification/acceptance gaps, not a request to reopen the overall policy.

**Safe continuation:** current validated units may continue within their tested scope. Broad multi-industry inventory, conversion and costing acceptance waits for the technical matrix, contract and relevant evidence. This is not a reason to reopen approved stocktake or transfer authority.

**Sources:** [Owner Discussion Reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [ERP Transaction Rule Matrix](../../../ERP_TRANSACTION_RULE_MATRIX.md).
