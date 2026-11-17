# Offline Operations and Emergency Extensions

**Status:** Draft consolidation for Owner review. The repository does not define an approved offline transaction or emergency-extension policy.

## What is established

| Classification | Requirement or limit | Source |
|---|---|---|
| **Future enhancement** | Offline POS synchronization is explicitly listed as a future capability, not initial-release scope. Self-hosting, offline operation and paid subscription activation are also future capabilities. | Master Requirements §26; Business Rules Register; Module Architecture |
| **Owner-approved policy** | Local-to-hosted pilot planning treats each installation and database independently and moves only an authorized tenant's business data. This architecture is explicitly not evidence of offline support. | Business Rules Register; Database Architecture; roadmap |
| **Owner-approved policy** | Do not claim offline capability until Auth, email, object storage, licensing/configuration and update dependencies are enumerated and exercised. Financial, stock and tax invariants still apply in every supported mode. | Database Architecture; `AGENTS.md` |
| **Owner-approved policy** | Approved subscription lifecycle includes a 7-day payment recovery period, then 30-day read-only grace and 90-day inactive retention; trial/cancellation paths have their own documented timing. These are subscription lifecycle rules, not an offline or emergency extension. | D-13 |

## Missing policy and specification

| Classification | Open matter | Safe continuation |
|---|---|---|
| **Previously discussed direction requiring source reconciliation** | The current request names offline operations and emergency extensions, but no previous conversation, approved extension authority, scope, trigger, duration or exact requirement was present in the reviewed sources. | Preserve as a source gap; do not treat an undocumented extension as approved. |
| **Genuine Owner decision required** | If an emergency extension is intended, decide what is extended (licence, authentication, device lease, transaction queue or support access), who can authorize it and under what trigger. The source contains no answer. | Continue online-only operation and offline architecture discovery. No emergency access or override is granted. |
| **Technical specification outstanding** | Offline POS would need device identity, allowed transaction types, queue encryption, local authorization/expiry, replay/idempotency, conflict handling, duplicate prevention, stock availability, audit continuity and recovery behavior. No such contract is approved. | Do not queue or replay stock, financial or tax postings. Non-posting drafts/research may continue. |
| **Professional/accountant/legal approval required** | If offline behavior can affect accounting, tax, customer commitments or statutory records, qualified review of the exact jurisdiction and retention implications is needed before activation. | Keep any local scenarios synthetic and non-posting. |
| **Implementation or QA blocker** | No offline synchronization or emergency-extension implementation/acceptance evidence was found. | Do not infer support from local testing, profile setup, subscription grace or self-hosting proposals. |

The phrase “emergency extension” may refer to a prior discussion unavailable here. No CDR is created because the object and decision alternatives are not evidenced; reconcile the original source first. Once specified, use the shared CDR format and do not duplicate D-13 where its approved subscription timing already applies.

**Sources:** [Master Requirements](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [D-13](../../DECISIONS_REQUIRED.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Database Architecture](../../../DATABASE_ARCHITECTURE.md), [ERP Module Architecture](../../../ERP_MODULE_ARCHITECTURE.md).
