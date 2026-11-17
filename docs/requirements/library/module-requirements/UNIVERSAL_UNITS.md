# Universal Units and Conversion

**Status:** Draft consolidation for Owner review. Current rules cover exact quantities and selected validated conversions, not a complete universal unit catalogue.

| Classification | Requirement or open point | Source |
|---|---|---|
| **Owner-approved policy** | Keep physical quantity identity consistent across products, components, production, stocktake and service use. Use exact internal decimal precision and immutable source snapshots; dimensional errors must not silently create or consume stock. | D-41; D-34; `AGENTS.md` |
| **Technical specification outstanding** | D-41 asks which base units, dimensions and pack conversions are supported for mass, length, volume, area, count, time and energy; what precision and rounding points apply; and how incompatible dimensions are rejected. No complete universal conversion matrix was found. | D-41 |
| **Previously discussed direction requiring source reconciliation** | A canonical dimension/base unit and conversion snapshot per receipt/recipe/production event is a recommendation in D-41, not a completed Owner-approved conversion schema. | D-41 |
| **Genuine Owner decision required** | Approve the tenant-configurable unit/pack choices and any AAMAZ cross-category unit matrix before broad stock/costing acceptance. Current AAMAZ defaults are limited to verified filament/hardware units. | D-41 |
| **Implementation or QA blocker** | Issue #34 identifies universal UOM/conversion precision as a shared contract before dependent posting. Selected supplier/recipe conversions do not prove a complete cross-category model. | Issue #34; D-41 |
| **Future enhancement** | Provider-specific conversion catalogs are optional. They cannot bypass dimension checks or snapshot integrity. | D-41 |

**Safe continuation:** current validated units may continue within their tested scope. Broad multi-industry inventory, conversion and costing acceptance waits for the matrix, contract and relevant tests. This is not a reason to reopen approved stocktake/transfer authority.

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [ERP Transaction Rule Matrix](../../../ERP_TRANSACTION_RULE_MATRIX.md).
