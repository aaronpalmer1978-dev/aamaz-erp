# Manufacturing and Equipment Safety

**Status:** Draft consolidation for Owner review. Safety and history invariants are settled; generalized operation details and acceptance remain open.

## Settled direction

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Manufacturing/equipment are optional capabilities. A reseller can use catalog, purchasing, inventory and market workflows without configuring production machinery. Generalize beyond 3D printers; AAMAZ machine roster/settings are tenant data only. | Master Requirements owner addendum; `AGENTS.md` |
| **Owner-approved policy** | Equipment model is Template → Vendor Equipment → Operating Setup → Manufacturing Operation. Safety, maintenance, lockout, supervision and operating limits outrank schedule optimization. Unknown eligibility is not safe. | D-37; Business Rules Register owner addendum |
| **Owner-approved policy** | Never start a physical machine automatically. Preferred Machine First may recommend eligible equipment; required alternatives need approval. In-progress jobs pin the selected recipe/configuration snapshot. Rework requires Owner/Admin approval. | Master Requirements owner addendum; D-16/D-36 |
| **Owner-approved policy** | Failed/partial work preserves usable prior stages/components and creates linked, reviewed retry/rework drafts; no duplicate material/output effect. | D-16/D-36 |

## Choices and technical details still open

| Classification | Open matter | Safe continuation |
|---|---|---|
| **Genuine Owner decision required** / **Technical specification outstanding** | D-36: define what makes a separate manufacturing configuration; permitted stage graph branching/rework/repeats; after-release change/cancel workflow; which role approves transitions and release. | Architecture and non-posting plans can continue; no actual consumption until job snapshot and event corrections are accepted. |
| **Technical specification outstanding** | D-37: specify capability/compatibility evidence, operating limits, supervision, safety lockout and verified return-to-service authority for each supported industry/equipment class. | Fail closed on missing required facts; a locked or known-ineligible machine cannot be recommended. The repository does not define a universal safety standard. |
| **Genuine Owner decision required** | D-40: decide if/when materials or components may be substituted, acceptable compatibility evidence and who approves before/during work. The safe AAMAZ default is no automatic substitution. | Continue without substitutes. Record actual material and selected mapping once; do not infer equivalence from names. |
| **Professional/accountant approval required** | D-38/D-05: shared-batch labor, energy, setup, overhead, yield and scrap allocation affects valuation; obtain accountant approval before valuation/COGS posting. | Disclosed cost estimates are safe; valuation remains disabled. |
| **Implementation or QA blocker** | No generalized equipment registry/scheduler, stage execution, actual material issue/output, failure/rework workflow or job revision pinning is accepted in the reviewed source. | Keep scheduling/production effects disabled until implementation and relevant API/database/device acceptance pass. |
| **Future enhancement** | Sensor telemetry and automatic machine start are future options; automatic physical start is prohibited by the current approved rule. | No telemetry is required for safe manual/non-posting design. |

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Master Requirements owner addendum](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md).
