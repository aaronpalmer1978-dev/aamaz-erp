# Operator identity and diagnostic consent

**Separate proposed security domain.** Ordinary tenant permissions, including Owner-issued temporary module-view grants, do not confer platform-operator access; platform capabilities do not confer tenant membership. No ERP record access exists without a valid narrowly scoped diagnostic grant. SO-02/03/05/07 remain unresolved.

## Identity and capability enforcement

Proposed verifier accepts only approved operator issuer/audience, allowed signing algorithms, verified UUID mapping or issuer/subject mapping, expiry and recent authentication/MFA evidence. Exact claim names and assurance validation depend on the selected identity provider and must be settled before operator deployment. Do not weaken the existing tenant audience verifier to accept operator tokens. Platform access administrator provisions operators out of band under reviewed authority; frontend possession of a role string grants nothing.

| Capability | Proposed holder | Scope / explicit denial |
|---|---|---|
| ticket.queue/read/reply/note | Agent | Only assigned ticket/team permission explicitly granted; no ERP-table access |
| ticket.triage/assign/transition | Lead (agent may get limited transition) | Assigned team; restriction changes require security clearance; cannot grant self diagnostic consent |
| diagnostic.request/read | Specifically enabled assigned agent | Request needs ticket; read needs exact live Owner grant plus assignment; no write/export |
| security.ticket.read / security.audit | Security reviewer | Restricted queue/evidence only; access logged; no automatic business data |
| health.read / incident.manage | Operations | Sanitized metrics/incidents; infrastructure credential use separately authorized |
| content.edit / content.publish / incident.publish | Editor / approved reviewer | Public audience reviewed; no ticket-body publication |
| onboarding.read | Lead | Minimal lifecycle/checklist metadata; no activate/suspend/bill action |
| operator.manage | Platform access administrator | Operator provisioning/revocation only; cannot consent for tenants |
| audit.read | Scoped reviewer | Protected safe audit; no customer payload dumps or global export |

Bootstrap has no implicit “all operators” grant. A lead may allocate an unassigned ticket to an eligible agent; agents cannot self-assign a foreign/unscoped ticket. Queue metadata is itself sensitive; tenant names/counts outside allowed scope are denied. Global incident correlation uses safe incident IDs and a separately authorized service, not unconstrained ticket search. Capability changes increment operator authz_epoch and invalidate active grants; revoked/disabled operators are denied even with unexpired JWTs.

## Consent state machine

1. **Request:** assigned operator with diagnostic.request selects fixed resource type/UUIDs/field set and read action, purpose and UTC interval. API resolves ownership server-side without leaking foreign existence. Request is immutable and hashes the canonical scope, operator, business/ticket and requested interval. Proposed maximum one hour; no wildcard or “all customer records.”
2. **Review:** current active Owner of that business performs recent step-up (proposed within five minutes). Show named operator, purpose, records/fields, start/end and revoke instructions. Approve only the exact hash; Owner may shorten the end, not broaden scope. Changed request/version gives 409 and requires fresh review. Deny/cancel never creates a grant. No consent inferred from ticket submission, chat, email or partner agreement.
3. **Issue:** transaction rechecks current Owner authority, operator capability/assignment, active business and open ticket; verifies start/end/window and scope ownership; writes decision, immutable grant, security audit, Owner-safe event and outbox. One request yields at most one grant. Consent approval failure rolls everything back. Grant starts no earlier than approval time; a future start is allowed within approved policy.
4. **Use:** operator calls broker with grant ID and an approved selector. Verify operator issuer/session/MFA, active status/current authz_epoch, environment epoch, assigned ticket, current business and consenting Owner still active/Owner, grant not revoked and `starts_at <= server_now < expires_at`, exact resource/field/action scope and current ownership. Return a fixed, redacted projection only after protected access audit commits. No general SQL, arbitrary object URL, arbitrary endpoint proxy or tenant impersonation token.
5. **Revoke/end:** current Owner can revoke immediately. Closure, reassignment, loss of approving Owner authority, operator capability change/disable, business suspension or security action invalidates access synchronously through checks even if housekeeping has not marked every grant. Store explicit revocation reason/actor/time; scheduled expiry materialization is optional bookkeeping. Renewal is a new request/consent; reopening never revives grants.

No emergency tenant-record bypass is specified. If an Owner cannot consent, operators can examine sanitized infrastructure health or ask for synthetic reproduction. Infrastructure restore authority is separate from support browsing and does not create permanent support grants.

## Data disclosure, concurrency and audit evidence

Broker diagnostic functions have only the minimal ERP read privileges approved for each field set. Registry entry defines version, fixed projection, tenant ownership query, maximum rows, sensitive-field redaction, allowed filters and test IDs. Initial pilot registry should be empty (diagnostics off); first optional adapter may expose safe technical configuration/release metadata only after review. Stocktake adapters depend on Codex 1's final committed 040–043/API contracts and need separate approval; support never calls stocktake submit/approve/post/correct RPCs.

Reads are bounded (proposed max 100 rows/1 MiB and five seconds) with no streaming export. Serialize access decisions with revoke/disable/close using compatible authority/grant locks, bounded transaction time and fresh clock checks after waits and immediately before releasing the result. Record a read receipt before disclosure. Define the guarantee honestly: no **new** read is authorized after revocation commits; bytes already delivered cannot be recalled. In-flight reads are cancelled/revalidated before release where possible, and overlapping completion is recorded. Do not promise that a distributed network can retract an earlier authorized response. No caching or storage link may create a later unaudited access path.

Audit fields: request/grant ID, tenant/ticket, operator verified identity, consenting Owner, immutable scope hash/version, approved interval, decision/revoke reason, authority epochs, correlation ID, server timestamp and each attempted use (selector/field-set version/outcome/row count/result hash where safe). Never include field values, tokens, signed URLs or full queries. Owner-safe view shows consent/use/revoke timestamps and scopes; restricted security audit includes denials and operator authority changes. Failed-read denials use a separate audit transaction so SQL rollback does not erase evidence. Allowed read fails closed if durable audit cannot commit.

Restore procedure increments an environment epoch in a live control store before exposure and disables restored diagnostic grants/operator sessions. A restored database's older epoch alone cannot establish authority; operator auth verifier and broker compare the trusted current environment epoch. Test lost/rolled-back control metadata as a fail-closed condition. Ordinary tenant permission restoration also needs its existing security checks; it cannot activate support access.

## Required negative tests

Tenant token at operator endpoint; operator token at tenant endpoint; forged issuer/audience/MFA; disabled operator with valid JWT; administrator/self-approved consent; stale Owner membership; foreign tenant/resource substitutions; altered scope hash; wildcard fields; start-minus-epsilon, exact start, expiry-minus-epsilon, exact expiry; concurrent revoke/read, close/read and assignment/read; renewed token with revoked grant; privilege change epoch mismatch; provider/audit outage; stale restored grants; ordinary temporary view grant presented as diagnostic grant. Every denial returns no ERP payload and leaves no business mutations.
