# Support and operations decisions required

**10 November 2026. Recommendations are not approvals.** These support-local IDs do not replace or renumber canonical D-series decisions. No unresolved legal or commercial term is implemented by this package.

## Preserve approved direction

- Three connected systems: in-app support, separate operator console and technical operations.
- Tenant isolation, distinct platform roles and no default operator access to ERP records. Exceptional access is explicit, consent-based, least-privilege, time-limited and audited.
- MarketNexa evolves this repository; AAMAZ is founding business/primary pilot; Smiddy's is a proposed independent partner and has no active tenant.
- AAMAZ recovery targets: 24-hour RPO/RTO, quarterly drills, annual comprehensive exercise and 12 weekly/12 monthly/7 annual backups. Infrastructure capability/cost must be demonstrated; do not ask again whether these targets were approved.
- Founding Partner licence architecture/scope is approved direction, separate from an executed individual agreement and access grant. Third-party fees are excluded; bespoke work/participation and non-participation remedies need written terms. No unlimited custom support or SLA is implied.
- Existing D-08/D-18/D-30/D-11 architecture approvals remain in force; support cannot approve stock, variance, transfer or financial actions in their place.

## Owner decision queue

| ID / decision | Alternatives | Recommendation (proposed) | Gate / safe independent work |
|---|---|---|---|
| SO-01 Support coverage, staffing and targets | Business-hours manual support; extended coverage with fallback; funded 24/7 on-call | Start with explicit agreed pilot hours in Australia/Perth, named primary/fallback, truthful out-of-hours messaging; ratify acknowledgment/update and paging targets | Before external promises/onboarding. Can rehearse templates and queues synthetically. |
| SO-02 Tenant ticket visibility and consent authority | Own-ticket only; tenant-wide Admin oversight; explicit support delegates; Owner-only or delegated diagnostic consent | Own tickets for ordinary members, Owner oversight, scoped Admin ticket capability; Owner-only diagnostic consent initially | Before authorization implementation acceptance. Design matrix/tests now. |
| SO-03 Diagnostic grant and file limits | No diagnostics; scoped read-only broker; broader access (higher risk). Short duration vs task-specific windows; proxy vs short-lived bearer downloads | Read-only broker with exact resource/field scope, maximum one hour/fresh consent, revoke on close/reassignment; proxy sensitive downloads; proposed attachment limits in security document | Before enabling access/uploads. Keep all exceptional access disabled until proven. |
| SO-04 Retention/deletion/holds by data class | Short minimal support retention; longer searchable history; separate attachment and audit schedules | Approve a purpose-based schedule for tickets, messages, files, telemetry, audit and vendor copies, plus authorized hold/deletion/restore handling; no invented duration or legal conclusion | Before real support-data collection. Synthetic-only design/testing can continue. |
| SO-05 Tooling and hosting/provider scope | Native tickets vs managed helpdesk; managed observability vs custom stack; selected host/region options | Native minimal ticket domain; evaluate Sentry, independent managed uptime/status and existing database host features; no custom monitoring stack initially | Align with canonical D-12/D-20 before provider connection/purchase/data export. Offline contract work continues. |
| SO-06 Pilot agreement and support entitlement | Limited pilot assistance; defined service bundle; paid tiers later | Written scope/hours/exclusions/data terms, partner participation, third-party fee treatment, exit/export and no implied feature deadline; preserve approved licence scope | Align with D-13 before Smiddy's account/invitation or external commitment. Synthetic partner scenario remains safe. |
| SO-07 Incident authority, recovery and communications | Solo operator with fallback; split commander/security/comms; preapproved reversible containment versus case-by-case live actions | Name responsible people and approved action boundaries; approve independent contact/status route and publication reviewer; validate complete recovery cost/capability against approved targets | Before real operations/onboarding; D-12 hosting/recovery still gates production commitments. Tabletop allowed. |
| SO-08 Notification and closure/reopen rules | Customer-confirmed closure; timed closure with warnings; mandatory versus optional operational notices | Pilot customer-confirmed/manual reviewed closure, no automatic idle timer, no fixed reopen window; minimal nonsensitive email and configurable routine preferences | Before automated closure/real notices. Implement synthetic state-machine acceptance separately. |
| SO-09 Commercial SLAs and reporting | Best-effort pilot; measured internal objectives; contractual tiers/credits | Pilot scope with explicit coverage, then measure capacity before agreeing formal SLAs/remedies | Phase D contractual gate; no requirement to invent uptime/credit/refund commitments now. |
| SO-10 Account and Owner recovery authority | Provider self-service; Owner/Admin-managed member recovery; independently verified privileged Owner recovery | Members use the identity provider's verified recovery flow; Owner/Admin handles ordinary membership actions; Owner lockout requires an independently verified, dual-control procedure with separate audit. Support agents cannot bypass MFA, promote an operator to Owner or change ownership through tickets. | Before production account-recovery procedures. Synthetic tabletop and article drafting only until approved. |

## Canonical dependencies, not new questions

D-12 still needs provider/region/budget, supported storage and recovery capability/self-hosting scope. D-13 still needs commercial/partner implementation details and deletion/hold procedures; existing subscription lifecycle timelines do not automatically define support-ticket retention. D-20 gates external provider scopes and connectors. Accountant/tax/payment/stored-value and Stage 2 decisions gate their affected ERP behavior, not independent support design. Current Codex 2 evidence reports hosted Auth/PostgREST and final cross-tenant transfer coverage as unverified; these are engineering evidence gaps, not business approvals to waive.

## Decision record template and priority

Record `SO-ID | selected option and exact scope | approver | date/time and timezone | rationale | affected tenant(s) | policy version | prerequisites | implementation task | acceptance evidence | effective date | review date`. Approval of a policy does not itself authorize deployment, paid services, real partner access or live data mutation.

Resolve SO-01/02/04/06/07/10 before real pilot onboarding; resolve SO-03 before enabling its capabilities, SO-05 before service connection and SO-08 before notifications/automation. SO-09 can wait for commercial expansion. The recommendations remain proposals until the Owner records an explicit decision.
