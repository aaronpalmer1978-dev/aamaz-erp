# International Taxation

**Status:** Draft consolidation for Owner review. International architecture direction is recorded in an **Owner-discussion recap — pending PR #39 Owner acceptance**. There is still no complete approved foreign tax rule pack. See the [reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md).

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
| **Owner-approved policy** | MarketNexa is designed for international operation from the outset, with Australia-first rollout. Jurisdiction-specific rule packs require review and approval for each jurisdiction before use. Tax policies are effective-dated/versioned; transaction history preserves the applied snapshot. Support GST/VAT/sales-tax classes and registration states. Official-source changes are advisory proposals requiring human/professional approval, independent QA and controlled release. Autonomous legal-rule deployment is not permitted. | PR #39 reconciliation recap; pending Owner acceptance. This is architecture direction, not approval of a rate, registration, tax return or country pack. |
| **Technical specification outstanding** | Define rule-pack schema, jurisdiction/rate provenance, registration-state model, effective-date/versioning, historical snapshots, official-source proposal workflow, independent QA and controlled release. The supported jurisdiction list and detailed rules are not yet specified here. | No rule pack, calculation or legal treatment is inferred. |
| **Professional/accountant/legal approval required** | Before live collection, invoicing or filing, obtain qualified local review of the applicable effective-dated rule pack and the business's registration facts. | Applies separately to every jurisdiction and business. |
| **Previously discussed direction requiring source reconciliation** | The recap records prior discussion, but the underlying historical conversation is unavailable. Its provenance remains pending PR #39 Owner acceptance; it does not provide a country-specific policy or technical rule set. | See [Source Register](../SOURCE_REGISTER.md). |
| **Future enhancement** | Automated external tax registration data, filing connectors and alert delivery are future capabilities; no connector or filing is enabled by this library. |

**Sources:** [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Master Requirements §17.4](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md).
