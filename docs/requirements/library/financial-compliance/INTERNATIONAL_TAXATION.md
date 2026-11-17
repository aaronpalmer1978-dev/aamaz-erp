# International Taxation

**Status:** Draft consolidation for Owner review. The repository establishes extensible jurisdiction direction, not a complete international tax policy or approved global rule pack.

## Settled rules

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Jurisdiction, registration status and effective dates are tenant-specific. Historical transaction tax treatment is snapshotted; a monitor alert does not register a business, turn on collection or submit a return. | D-06A/D-06B; Master Requirements §17.4 |
| **Owner-approved policy** | AAMAZ is currently not GST registered. Do not charge GST, issue a GST Tax Invoice or enable GST journals/BAS until registration and effective date are verified and authorized. A profile-country change does not establish registration. | D-06A/D-06B; Business Rules Register |
| **Owner-approved policy** | Tax monitoring uses the jurisdiction's legally defined turnover and returns `needs_review` when required facts or evidence are incomplete. Turnover is not profit or a guessed value. Alerts remain advisory. | D-06A |
| **Owner-approved policy** | Other tenants configure their own verified tax status and jurisdiction rules; AAMAZ's Australian status is not global policy. | D-06B; Master Requirements §17.4 |

## Australia-specific gates

| Classification | Open matter | Safe continuation |
|---|---|---|
| **Genuine Owner decision required** / **Professional/accountant/legal approval required** | D-06A needs verified AAMAZ entity class, standalone versus related-group scope, relevant special activities and effective dates. This is a fact/evidence question, not a prompt to register. | Keep facts unknown and assessment at `needs_review` until evidence is supplied. Synthetic rule tests and source-event integration can continue. |
| **Professional/accountant approval required** | D-06B: if AAMAZ registers, approve tax attribution/rounding, BAS basis and period, reviewer/approver, adjustment/amendment controls, invoice controls and registration evidence/effective date. | Non-posting monitor, synthetic calculations and draft workpapers only. No live tax invoice, GST journal, BAS sign-off or lodgement. |
| **Implementation or QA blocker** | Source records incomplete transaction evidence feeding a conclusive monitor; dashboard alerts do not establish complete sales or other-supply coverage. | Do not claim below-threshold assurance until facts, source coverage and reconciliation pass. |

## International rule packs: source gap

| Classification | Requirement or limit |
|---|---|
| **Technical specification outstanding** | No approved non-Australian jurisdictions, tax classes, registration triggers, rates, sourcing rules, invoice requirements, filing calendars, rounding or correction rules were found in the reviewed evidence. |
| **Professional/accountant/legal approval required** | Before enabling live collection, invoicing or filing in any jurisdiction, obtain qualified local review of the effective-dated rule pack and the business's registration facts. No rate or legal treatment is inferred here. |
| **Previously discussed direction requiring source reconciliation** | The current request includes international taxation, but no prior conversation transcript or jurisdiction list was available. Reconcile any earlier country-specific decision to a cited Owner/professional source before calling it approved. |
| **Future enhancement** | Automated external tax registration data, filing connectors and alert delivery are future capabilities; no connector or filing is enabled by this library. |

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Master Requirements §17.4](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md).
