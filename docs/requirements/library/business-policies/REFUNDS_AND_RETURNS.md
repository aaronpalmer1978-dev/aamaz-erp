# Refunds and Returns

**Status:** Draft consolidation for Owner review. Established principles are retained. Additional refund eligibility direction is recorded in an **Owner-discussion recap — pending PR #39 Owner acceptance**; D-07 open choices are not answered. See the [reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md).

## Established requirements

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Permit deposits and partial payments. Hold overpayments as unapplied customer credits until authorized application or refund. | D-07 |
| **Owner-approved policy** | Initial settlement reconciliation may be manual. Record provider fees separately. Payments, refunds, customer credits and settlements are distinct, traceable, idempotent and audited; a refund is not itself a stock movement. | D-07 |
| **Owner-approved policy** | Refunds may be made by the Owner or staff with explicit authorization within tenant-configured limits. AAMAZ begins Owner-only; do not invent a numeric delegated limit. | D-07 |
| **Owner-approved policy** | The Owner may delegate action-specific refund permissions with tenant-configured amount limits and eligibility criteria including proof of purchase, reason, condition, category, original tender and timing. Escalate cases outside configured criteria. Discretionary store policy cannot override statutory consumer rights. | PR #39 reconciliation recap; pending Owner acceptance. Exact amounts/values are not supplied. |
| **Owner-approved policy** | Only inspected resellable returns return to available stock. Preserve invoice/order/return source identity and use linked corrections; do not duplicate revenue or inventory. | Master Requirements; Milestone 2 accounting boundaries |
| **Owner-approved policy** | Gift cards and prepaid service vouchers are separate stored-value/entitlement lifecycles, not ordinary bundles. | Milestone 2 amendment §8 |

## Open decisions and gates

| Classification | Open matter | Safe work |
|---|---|---|
| **Genuine Owner decision required** | D-07: numeric refund limits, delegated approval route, chargebacks/disputes and uncleared receipts. This does not reopen approved partial-payment, unapplied-credit or manual-reconciliation rules. | Synthetic draft records, manual reconciliation and non-posting review states may proceed. No live refunds, provider/bank action or settlement journals. |
| **Professional/accountant/legal approval required** | Statutory consumer-rights treatment depends on applicable jurisdiction. Validate local obligations and ensure configured discretionary eligibility does not restrict statutory rights. | Do not treat tenant store policy as a substitute for legal obligations. |
| **Professional/accountant approval required** | D-07/D-05: journal, fee, revenue and settlement treatment must align with approved accounting policy before live posting. | Keep journal previews non-posting. |
| **Genuine Owner decision required** / **Professional/accountant/legal approval required** | D-33: voucher expiry, transfer, partial redemption, refund/cancellation, lost credentials, breakage, issue-versus-redemption tax/revenue timing and exception authority. Accounting/tax/legal treatment needs qualified review. | Ordinary bundles, offers and discounts can continue without a stored-value ledger; keep gift cards and prepaid vouchers disabled until approved. |
| **Technical specification outstanding** | New-app invoice/payment/refund/bank lifecycle and source-event/correction contracts are incomplete. | Design against approved source events; keep live invoice send and financial effects disabled. |
| **Implementation or QA blocker** | No complete new-app invoice, payment, refund or bank lifecycle is evidenced. | Do not relabel an incomplete workflow as a new policy question. |

**Sources:** [Owner Discussion Reconciliation addendum](../OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md), [Consolidated Business Decisions](../../AAMAZ_Consolidated_Business_Decisions_2026-11-09.md), [Milestone 2 amendment](../../MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34).
