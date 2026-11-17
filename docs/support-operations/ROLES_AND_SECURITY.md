# Roles and security

**Planned controls, 10 November 2026.** Hybrid separation and exceptional-access principles are approved by the assignment. Specific roles, durations, quotas and policies below are proposals pending the decisions listed in [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md).

## Authorization matrix

| Principal | Proposed support authority | Explicit limit |
|---|---|---|
| Tenant Owner | Tenant ticket oversight; consent/revoke diagnostic grants; manage approved support delegates | No platform/operator role; cannot consent for another business |
| Tenant Admin | Tenant-wide ticket handling if approved | No exceptional-access consent by default; delegation requires a separate decision |
| Tenant Staff / other member | Own tickets and explicitly shared participant threads | Cannot see colleague tickets, internal notes or platform tenant directory by default |
| Support agent | Assigned/team ticket content and customer replies | No tenant business records, account activation, grant approval or global exports |
| Support lead | Team triage, reassignment, ticket escalation and approved onboarding commands | No automatic business data or infrastructure access |
| Platform operations | Sanitized service health, release/incident tasks and infrastructure duties explicitly assigned | No routine ticket-body or ERP-data browsing |
| Security reviewer | Access/security audit investigation and grant oversight | Evidence access separately scoped and logged; no routine customer support access |
| Platform access administrator | Operator provisioning/revocation and role assignment | Cannot grant themselves tenant consent; privileged changes reviewed |

One pilot person may hold multiple explicitly provisioned platform capabilities; document the separation-of-duties limitation. MFA and recent step-up authentication are required for operators; use separate operator sessions/audience, short sessions and managed recovery. Disable an operator centrally and invalidate sessions and grants immediately. Tenant roles, commercial licence classifications and operator permissions are separate dimensions. Founding Partner never means platform access.

## Tenant enforcement

1. Verify signature, issuer, audience, expiry and subject; derive authorized tenant from live active membership, not a submitted tenant ID/JWT role string. Recheck membership and business status on reads, writes, search, subscriptions and delivery.
2. Authorize action and resource together. Queries use tenant filters; RLS enforces the same policy for direct database access. Apply deny-by-default grants to tables, views, functions and storage. Privileged service credentials remain server-only and do not replace authorization.
3. Enforce same-tenant parent references in the database. Scope caches, object keys, search indexes, realtime topics, exports and idempotency keys to tenant and visibility. Opaque IDs are not access controls. Unauthorized foreign IDs receive a consistent non-enumerating response.
4. Operator reads use a separate server-authorized scope with minimal columns. Never expose a service-role client to the console. Every sensitive view/download/export is audited. Tenant content is omitted from public health/status endpoints.
5. Paginated queries have bounded limits and cursor scope. Reports suppress small-cohort/identifiable cross-tenant detail; global feedback is sanitized and reviewed before sharing.

## Exceptional diagnostic access lifecycle

Default is no ERP-data access. First investigate safe telemetry or customer-provided synthetic reproduction. If insufficient:

1. Agent requests access from an assigned ticket: named operator, tenant, purpose, resource UUIDs/field allowlist, read action, start/end and customer explanation. No wildcard scope or grantable stock/accounting mutation.
2. Current tenant Owner views the exact scope and expiry, authenticates recently and explicitly consents. Ticket text, email reply or partner agreement is not a consent token. Proposal: maximum one hour, shorter when possible; renew through fresh consent, never silently extend.
3. The broker checks operator status/assignment, tenant/member/Owner status, active consent, resource tenant, server UTC time and action on **each** request. No impersonation session, password sharing or general SQL console. Return only approved fields, mask unrelated people and disable bulk export.
4. Record request, consent, grant activation, every read/denial, revocation and expiry in protected audit. Show the Owner grant history and a clear revoke action. Sensitive ticket/ERP payloads do not belong in that audit.
5. Revoke immediately on Owner request, ticket closure, operator reassignment/removal, business suspension or security incident. Expiry is evaluated synchronously; a cleanup job is housekeeping only. No cached result or signed URL may outlive authorization. Prefer brokered downloads for revocable data.
6. Fail closed if consent validation or audit persistence is unavailable. Notify the Owner of use/end without exposing internal notes. Retain a scoped evidence record under the approved retention policy.

No emergency bypass of tenant consent is designed. If an Owner cannot consent, continue infrastructure-level diagnosis using redacted signals. Any future break-glass access to business records requires separate policy and authorization; infrastructure recovery credentials must not become a support browsing path.

## Attachments and content

Propose private object storage with quarantine. Authorize upload creation, completion and every download; server chooses a random tenant/ticket object key. Verify actual bytes, size, file signature and allowlisted type, not filename/Content-Type alone. Proposed pilot limits: 10 MiB/file, five files/ticket, PNG/JPEG/plain text/PDF only; reject executables, HTML/SVG, archives and encrypted/unscannable files. Scan before availability, re-encode images/remove metadata where practical, sanitize filenames and force downloads with safe content headers. Scan failures stay quarantined; they never become public attachments.

Short-lived signed links remain bearer credentials until expiry; choose a maximum five-minute validity only if residual exposure is accepted, otherwise proxy every read. Do not put URLs in logs/email. Bind attachment metadata to the same tenant/ticket/message visibility; internal-note attachments never appear in customer exports. Deletion tracks object bytes, metadata, replicas and queued notifications separately.

Warn users before upload to remove credentials, payment data and personal/customer records. Provide a synthetic reproduction template. Render Markdown safely without raw HTML/scripts/remote tracking images. Scrub secrets before external telemetry, development issues or AI tooling; automated detection supplements human review. Disable session replay/body capture by default. Redaction replaces exposed content with a tombstone and records reason/actor without preserving the secret in ordinary audit. Escalate exposed credentials for rotation through authorized incident response.

## Abuse, audit and retention

Proposed configurable controls: per-user and per-tenant creation/reply/upload quotas, IP-level unauthenticated recovery throttles, payload/storage limits, duplicate grouping, spam quarantine and 429 with retry hints. Never let a customer-declared P1 bypass rate limits; route credible urgent reports to a verified escalation path. Only authorized leads change spam disposition; preserve audit and avoid locking a whole tenant out because one user is abusive.

Audit events include actor kind/ID, tenant, ticket/grant/resource reference, action/outcome, UTC time, correlation ID and safe before/after fields. Store outside ordinary mutable ticket content with append-only privileges and restricted exports; protect audit administrators separately. Domain changes fail atomically on audit failure. Do not log tokens, bodies, storage URLs or SQL parameters. Alert on grant failures, bulk reads, unusual export volume, operator role changes and repeated foreign-ID probes.

Support-ticket, attachment, telemetry and access-audit retention durations are **unapproved**. They are not the approved 12-month Social-import rule or commercial inactive-tenant timeline. Require a documented purpose, period, deletion/hold authority and vendor/backups treatment per class before real data collection. Until resolved, synthetic testing only and no automatic deletion of protected records. A deletion workflow verifies requester authority, legal-hold decision, object/index/cache/outbox/vendor removal, audit minimization and backup expiry/redeletion after restore. Do not promise immediate erasure from immutable backup copies.

## Required security evidence

Use synthetic tenants A and B with overlapping display identifiers and distinct UUIDs. Exercise own-tenant positive controls and foreign read/write denial through browser, API, direct REST/RPC, RLS and object storage. Include forged tenant/author/visibility, internal-note leakage via search/export/email/realtime, attachment ID substitution, pending-scan reads, deactivated users, suspended tenants, stale roles and compromised operator sessions. Verify consent cannot be self-approved by an agent, staff cannot approve it, scope cannot expand, exact expiry/revoke takes effect, concurrent reads/closure revoke safely and audit failures prevent access. Test retry conflicts, concurrency, rate limits, XSS/file payloads and restored grants remaining invalid. Mock/PGlite evidence alone does not establish hosted isolation.
