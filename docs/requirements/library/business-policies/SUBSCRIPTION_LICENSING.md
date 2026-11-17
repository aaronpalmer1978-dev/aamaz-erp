# Subscription Licensing

**Status:** Draft consolidation for Owner review. The commercial model and lifecycle direction are approved; entitlement and billing implementation remains future work.

## Owner-approved direction

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | One subscription is per business. Core is required platform foundation and is paid per business. Three enabled users are included; additional enabled users may be billable, disabled users are not counted. Entitlements are separate from roles, permissions and tenant isolation. | Master Requirements §19.4; D-13 |
| **Owner-approved policy** | Core includes administration, permissions, basic catalogue, simple costing, customer directory, basic reports and CSV import/export. Optional modules may be selected individually or in discounted bundles; essential dependencies are included. | D-13 |
| **Owner-approved policy** | Monthly/annual billing and automatic renewal are supported, with customer cancellation. Upgrades are immediate/prorated; downgrades begin at paid-period end. Price increases apply at renewal with advance notice/protection for existing agreements. Preserve price/subscription history and prevent duplicate charges. | D-13 |
| **Owner-approved policy** | Trial is 14 days with three enabled users and selected modules. Trial expiry leads to 30 days read-only grace, then 90 further days inactive retention. Paid cancellation preserves normal access through paid-through date, then the same grace/retention. Failed payment has a 7-day normal-access recovery window before read-only grace and inactive retention. | D-13 |
| **Owner-approved policy** | AAMAZ uses the Internal classification. Founding Partner is invitation-only and agreement-bound; that category grants no account, access or data rights. | D-13; Founding Partner Plan |
| **Owner-approved policy** | Cancellation does not silently destroy business/compliance data. Deletion requires advance notice, legal-retention review and an auditable process. Security and export are not controlled solely by subscription status. | D-13 |

## Provisional assumptions and unresolved choices

| Classification | Matter | Status |
|---|---|---|
| **Genuine Owner decision required** | D-13: exact trial modules, final module/bundle contents and discounts, annual-renewal and price-change notice lead times, payment provider/retry/notification details, legal-hold/deletion workflow and Founding Partner non-participation notice/cure/remedy. | Open; source recommendations are not approvals. |
| **Previously discussed direction requiring source reconciliation** | Core $19 AUD/month, additional enabled user $5 AUD/month and annual billing at ten monthly payments are planning assumptions only. Module prices/bundles are provisional, not offers. | Confirm from an approved commercial record before quoting or implementing. |
| **Professional/accountant/legal approval required** | An individual Founding Partner agreement and legally binding retention/deletion terms require appropriate review and agreement before issue or external commitment. | No agreement or licence grant is present in the source. |
| **Technical specification outstanding** | Provider retries, notice schedules, provisioning, grace enforcement, entitlement enforcement, export/deletion workflow and self-hosting details remain undefined. | Technical design follows approved terms and provider capabilities. |
| **Implementation or QA blocker** | Subscription billing, payment processing, activation, entitlement enforcement and cancellation/deletion workflows are not implemented or authorized by the source requirements. | Do not activate subscription behavior. |
| **Future enhancement** | Billing automation, payment processing, automated provisioning, premium automation and self-hosted support are later capabilities. | They do not block safe independent operational workflows. |

**Sources:** [Master Requirements §19.4](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Founding Partner Plan](FOUNDING_PARTNER_PILOTS.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md).
