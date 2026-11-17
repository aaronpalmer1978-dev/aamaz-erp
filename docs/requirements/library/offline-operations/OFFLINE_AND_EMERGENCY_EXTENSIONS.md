# Offline Operations and Emergency Extensions

**Status:** Draft consolidation for Owner review. The reconciliation source is an **Owner-discussion recap — pending PR #39 Owner acceptance**; see the [full reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md) and [source register](../SOURCE_REGISTER.md). Its stated approval classifications are preserved, but the recap is not retrospective proof that the repository contained the historical discussion. This document does not authorize implementation or production use.

## Product and operating boundary

| Classification | Requirement or limit | Source and evidence status |
|---|---|---|
| **Owner-approved policy** | MarketNexa production is hosted. Local installations are for development and testing only. A hosted PWA may support deliberately limited critical offline work; it is not an independent fully offline ERP. Offline is disabled by default and controlled by the tenant Owner. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | Explicit device registration and authorization, eligible staff, visible pending/synced/failed/conflicted status and last-sync time, and revocation are required. Eligibility considers durable storage/capacity, secure credentials, application compatibility and restart persistence. Unsupported devices remain online-only. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | Unsynced critical transactions should survive crashes, restarts and updates where technically feasible. Warn users and support recovery/export plus audited, idempotent replay and reconciliation. Multiple devices use unique transaction IDs. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | A POS sale is real when goods are handed over, even if a stock-sync conflict is found. Flag the shortage for authorized reconciliation; never silently discard the sale or invent stock. An offline customer order is provisional pending verified central stock and must be disclosed as such. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | Stock and price freshness are separate from licence entitlement. The tenant Owner may shorten those freshness thresholds within platform caps. | PR #39 reconciliation recap; pending Owner acceptance. No threshold values are supplied. |
| **Future enhancement** | Offline POS synchronization is listed as later capability in repository requirements. The recap supports limited critical PWA operation and does not expand this into a fully offline ERP or authorize self-hosted production. | Master Requirements §26 and PR #39 reconciliation recap. |

## Entitlement and emergency extension

| Classification | Requirement or limit | Source and evidence status |
|---|---|---|
| **Owner-approved policy** | Standard offline entitlement is at most 14 days since the last verified valid paid licence and never beyond the relevant paid-through date or module expiry. The tenant Owner may disable or shorten offline access, not extend the platform maximum. Warn before expiry; after expiry block new permitted offline transactions but retain unsynced records for recovery/reconciliation. Expired cached modules cannot be used; preserve appropriate history/export. Do not license by installation count. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | Use signed entitlement snapshots bound to tenant and device. Include tenant/device identity, subscribed modules/functions, issue time, last verified time, per-module paid-through and expiry, licence version and time bounds. The server authorizes online access; limited offline access requires local signature verification and the user's permission. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Owner-approved policy** | Emergency flow: device presents a challenge; the business contacts Support by another channel; an operator verifies business, subscription, incident and scope; a server-held private key signs a bounded device/tenant-specific response code or QR; client validates it with a public key. Never store the private key on a device. It cannot unlock unpaid/expired modules or bypass roles, freshness limits, stock controls or queued-transaction warnings. Reconcile on reconnect. | PR #39 reconciliation recap; pending Owner acceptance. |
| **Genuine Owner decision required** | Set the exact maximum emergency-extension duration, frequency and cumulative allowance. This is tracked once in [CDR-20261117-001](../CODEX_DECISION_REQUESTS.md); no values are inferred here. | PR #39 reconciliation recap; current values are not approved. |
| **Owner-approved policy** | Keep the approved D-13 subscription lifecycle distinct: 7-day failed-payment recovery, then 30-day read-only grace and 90 further days inactive retention. Those periods do not constitute offline entitlement or emergency extension. | D-13; confirmed as a separate boundary in the PR #39 reconciliation recap. |

## Remaining specifications, reviews and blockers

| Classification | Open matter | Safe continuation |
|---|---|---|
| **Technical specification outstanding** | Device qualification; secure credentials and storage; transaction queue scope; unique IDs; local permission checks; signed entitlement snapshot schema and key lifecycle; clock/anti-tamper feasibility; freshness/platform caps; warning and expiry behavior; replay, idempotency, conflicts, audit, recovery/export and reconciliation. | Continue hosted online workflows. Offline design can proceed only within these controls; do not invent test thresholds or transaction guarantees. |
| **Professional/accountant/legal approval required** | Review jurisdictional accounting, tax, customer-record, retention and statutory implications before offline behavior affecting those records is activated. | Keep affected financial/tax effects disabled or non-posting pending review. |
| **Implementation or QA blocker** | No implementation, device-eligibility evidence, hosted offline acceptance or emergency-extension acceptance is established by this documentation. | Do not infer capability from local development, local testing, profile fields or subscription grace. |

The item above does not re-open approved tenant, stocktake, transfer, refund or subscription rules. A physical sale remains a sale while any resulting stock discrepancy follows authorized reconciliation. The remaining Owner choice concerns only emergency-extension caps; technical feasibility and incomplete implementation are separate gates.

**Sources:** [Owner Discussion Reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md), [D-13](../../DECISIONS_REQUIRED.md), [Master Requirements](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md).
