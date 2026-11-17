# Tenant Isolation and Authority

**Status:** Draft consolidation for Owner review. Tenant isolation is a core platform invariant; local implementation evidence is not hosted/production acceptance.

## Approved invariants

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | Every business-owned record and file is tenant-scoped. Use immutable tenant-scoped UUIDs for relationships; displayed SKUs/aliases are not foreign keys. | D-series; Master Requirements §19.1; `AGENTS.md` |
| **Owner-approved policy** | Derive tenant and actor from verified authenticated membership context. Enforce permissions in both API and database/RLS; never trust a client-supplied tenant ID by itself. Deny by default. | Master Requirements §19.1; `AGENTS.md` |
| **Owner-approved policy** | Sensitive actions, financial changes, permission changes and stock events are auditable. Mutations and audit are atomic; retries are idempotent; corrections link to prior effects. | Business Rules Register; `AGENTS.md` |
| **Owner-approved policy** | Licence entitlements do not replace roles/permissions and cannot be the sole security barrier. Cancellation cannot silently destroy protected business/compliance data. | D-13; Master Requirements §19.4 |
| **Owner-approved policy** | AAMAZ is the first tenant, not the global template. Tenant-specific identifiers, tax, currency, units, roles, thresholds, equipment and workflows are not hardcoded platform defaults. | `AGENTS.md`; D-series |

## Support and partner authority

| Classification | Requirement |
|---|---|
| **Previously discussed direction requiring source reconciliation** | Support specifications record no default operator access to business records; any exceptional read is explicit, purpose-bound, least-privilege, time-limited, revocable and audited. No operator grant gives write/post authority. Confirm this direction against final Owner-approved Core contracts before external rollout. |
| **Owner-approved policy** | A Founding Partner invitation or subscription classification alone does not create a tenant, grant user access, expose another tenant or bypass approval. Use separate business identities and records. |
| **Owner-approved policy** | A reseller must not need production equipment; Modules 1–7 boundaries and Mod 2 purchasing ownership remain as recorded. |

## Approved stock and service authority preserved by this library

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | D-08: never auto-accept an unexplained shortage/surplus or apply a numeric tolerance. Owner/Admin review with a mandatory comment selects one effect: inventory adjustment by default, or service consumption only when explicitly identified and approved. Never create a sale, duplicate movement or both effects for the same quantity. | D-08; Milestone 2 amendment §5 |
| **Owner-approved policy** | D-18: staff with permission may save counts; authorized staff may submit non-posting counts. Only Owner/Admin may approve, post, reject or return stocktakes and service-consumable postings. | D-18; Milestone 2 amendment §5 |
| **Owner-approved policy** | D-30: every tenant starts with one default location and may configure additional locations. Authorized staff may request/submit transfers, which are non-posting; only Owner/Admin may approve/post. Transfers debit/credit atomically, preserve tenant total, are audited and create no revenue. | D-30; Milestone 2 amendment §5 |
| **Implementation or QA blocker** | Location/transfer policy is approved; hosted, independent-session concurrency and full integration evidence remain separate gates. Do not re-ask the approved permissions because tests or deployment are incomplete. | D-30; current registers |
## Current evidence and gates

| Classification | Status |
|---|---|
| **Implementation or QA blocker** | Local synthetic A1/A2 and module tests have bounded passes. Hosted Auth/PostgREST/RLS, final cross-tenant transfer/stock contracts and complete integration are not established by those results. |
| **Implementation or QA blocker** | PR #32 is a scoped 037 correction pass; PR #33 has scoped master-data passes; PR #37 has passing CI after its fix but QA-05 retest is pending; PR #38 combined integration remains blocked. |
| **Technical specification outstanding** | Issue #34 still tracks API/database semantics and tests for inventory writes, UOM, service usage, POS/tender and accounting events. |

**Safe work:** synthetic tenant tests and read-only source review. Do not weaken RLS or permissions, process partner/business data, or treat a local test pass as hosted acceptance.

**Sources:** [AGENTS.md](../../../../AGENTS.md), [Master Requirements](../../MARKETNEXA_Master_Requirements_2026-11-09.md), [Business Rules Register](../../../BUSINESS_RULES_REGISTER.md), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [coordination status](../../../MARKETNEXA_CODEX_TASK_BOARD.md).
