# Support and Operations

**Status:** Draft consolidation for Owner review. Source specifications distinguish recorded direction from proposed controls; unresolved SO decisions remain proposals.

## Direction and safety boundary

| Classification | Requirement | Source |
|---|---|---|
| **Owner-approved policy** | MarketNexa uses the same multi-tenant identity, permission and audit foundation for AAMAZ and other businesses. A partner or support ticket grants no elevated access. | `AGENTS.md`; Support Architecture; Founding Partner Plan |
| **Previously discussed direction requiring source reconciliation** | Support specifications record a hybrid shape: in-app Help & Support, a separate operator console and technical operations; separate operator identity; no default operator access to ERP business records; exceptional access is exact, consent-based, least-privilege, time-limited and audited. The specification says the assignment approved this direction, but no separate historical Owner conversation was available. | Support Architecture; Issue #36 |
| **Technical specification outstanding** | Final Core authentication/tenant integration, ticket visibility, diagnostic-consent RPC, operator identity/MFA/revocation, resource scopes, safe attachments, audit, notification, incident, monitoring and recovery contracts. | Support specifications; Issue #36 |
| **Owner-approved policy** | Support advice must not substitute for professional tax/legal/accounting advice or approve inventory, variance, transfer or financial actions. Existing D-08/D-18/D-30/D-11 authority remains in force. | Support readiness; D-series records |

## Genuine Owner decisions: SO-01–SO-10

The recommendation column in the source is not approval. Do not implement a recommendation as policy without an Owner record.

| ID | Owner decision still required | Gate |
|---|---|---|
| SO-01 | Support coverage, staffing, hours and acknowledgment/update/paging targets | Before external promises or onboarding |
| SO-02 | Ticket visibility and who may consent to exceptional diagnostics | Before authorization acceptance |
| SO-03 | Diagnostic-grant scope/duration/revocation and attachment limits | Keep exceptional access/uploads disabled until controls pass |
| SO-04 | Retention, deletion and legal holds by tickets/messages/files/telemetry/audit class | Before real support-data collection |
| SO-05 | Tooling, host/region, status and observability providers/scopes | Coordinate with D-12/D-20 before connection, purchase or export |
| SO-06 | Pilot agreement, scope, support entitlement and data terms | Before Smiddy's account/invitation or external commitment |
| SO-07 | Incident authority, recovery roles, communication route and publication reviewer | Before live operations/onboarding |
| SO-08 | Notification, closure and reopen policy | Before automated closure or real notices |
| SO-09 | Commercial SLA and reporting commitments | Before contractual commercial expansion |
| SO-10 | Account and privileged Owner recovery authority | Before production recovery procedures |

**Classification for each SO item:** **Genuine Owner decision required.** Where a signed agreement, retention obligation, tax/legal issue or service commitment is involved, add **Professional/accountant/legal approval required** as applicable. Do not invent response times, retention periods or uptime guarantees.

## Implementation and QA status

| Classification | Status |
|---|---|
| **Implementation or QA blocker** | PR #37 publishes a local synthetic Support MVP. Current head `59a279c9dd78df5648d1caec2ff98132e83621c0` has all 6/6 GitHub checks passing after a workflow-only dependency correction; Issue #36 still requests independent Codex 6 QA-05 retest. |
| **Implementation or QA blocker** | The local adapter is synthetic and separate from MarketNexa production Auth/tenant tables. Its tests do not prove hosted tenant isolation, production operator identity or readiness for external support. |
| **Implementation or QA blocker** | External pilot readiness requires supported product journeys, two-tenant hosted isolation evidence, staffed coverage, incident/recovery exercises, accepted retention/terms and Owner go/no-go. Smiddy's remains unprovisioned. |
| **Future enhancement** | Automated monitoring, status-provider integration, advanced diagnostics and contractual support tiers remain future work, individually subject to approved provider scopes and decisions. |

**Safe work:** synthetic workflow/authorization design, templates, non-sensitive generic help articles and isolated tests. No partner contact/data use, production access, account creation or scheduled automation change is included.

**Sources:** Support Operations specs and [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37), [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36), [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34), [DECISIONS_REQUIRED.md](../../DECISIONS_REQUIRED.md).
