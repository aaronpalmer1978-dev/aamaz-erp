# FastAPI and frontend implementation specification

**Core integration interfaces remain proposed.** A separate local synthetic implementation now exists in `backend/support_app.py` and `frontend/src/components/support/SupportPanel.tsx`; it is not mounted in Core and does not implement the production authentication, persistence or consent contracts below. Follow [DATABASE_SPECIFICATION.md](DATABASE_SPECIFICATION.md) and [OPERATOR_DIAGNOSTIC_SPECIFICATION.md](OPERATOR_DIAGNOSTIC_SPECIFICATION.md). Version contract: support API v1; retain the existing `/api/business/{business_id}` convention. Responses are purpose-built projections, not database rows.

## Common transport contract

Tenant routes require the existing verified authenticated JWT plus live active business/membership; enforce own-ticket/Owner policy at both API and database. Operator routes use the separate operator verifier, recent MFA and capability/assignment checks. CORS origin separation assists browser security but is not authorization. Use bearer authorization headers, TLS and no access tokens in URLs/local logs; any future cookie-based operator session requires CSRF protection. Every response carries a safe `X-Correlation-ID`; accept only a bounded validated incoming value or generate one.

Request models forbid extra fields and explicit null where not allowed. UUIDs, priorities/kinds/statuses are validated enums. Tenant bodies never accept business_id, actor_id, requester_id, operator_id, role, assignee, internal visibility or audit fields. Proposed rate limits: 10 creates/hour/user and 50/hour/business; 30 replies/hour/user; byte/file reservations as specified. Configurable limits remain subject to pilot policy/measurement, and return 429 with Retry-After. Security reports have a verified alternate route, not a rate-limit bypass.

Mutation headers: `Idempotency-Key` on POST commands; `If-Match: "<version>"` on existing-ticket transitions, replies and assignment changes. Create returns 201 and ETag; successful commands return 200 with ETag/new projection; attachment preparation may return 201, scan processing 202. Repeat idempotent commands return the same resource reference with `replayed:true` and fresh authorized projection; if current state is no longer visible, deny rather than return cached sensitive content. GET uses no-store for tickets/diagnostics. Collection default 25/max 100 with opaque authenticated cursor bound to principal, tenant, filter and sort `(updated_at,id)`; expired/altered cursor yields 422. Time fields use ISO 8601 with offset, rendered in user's chosen timezone.

Error shape: `{error:{code,message,correlation_id,fields?}}`. Use 401 missing/invalid authentication, 403 recognized principal lacks route capability, 404 missing or inaccessible object without enumeration, 409 version/idempotency/state conflict, 413 payload too large, 415 unsupported media, 422 validation, 428 missing expected-version header, 429 limit, 503 disabled/unavailable dependency. No raw SQL/provider errors, tenant-existence hints or internal note text. A foreign business context returns the standard tenant denial before querying ticket data. Disabled attachments/diagnostics return 503 feature_disabled; UI hides unsupported controls.

## Tenant endpoints

Prefix `T = /api/business/{business_id}/support`.

| Method / path | Request / result | Authorization / atomic effects |
|---|---|---|
| GET T/capabilities | supported features, own/tenant-wide visibility, limits, policy version | Live tenant; no operator capability projection |
| GET T/tickets | filters kind/status, cursor/limit; safe list | Requester/Owner filter applied before pagination/count; no global counts |
| POST T/tickets | subject, kind, category, customer_impact, requested_priority, body | Active member allowed submit; creates ticket + first customer message + event/outbox; server priority starts p3 except restricted security routing |
| GET T/tickets/{id} | ticket summary, customer messages/history, current version | Requester/Owner; no internal notes, assignment identities or protected security evidence |
| POST T/tickets/{id}/messages | body | Visible active ticket, requester/Owner; customer visibility forced; status rules in database spec |
| POST T/tickets/{id}/close | reason? | Requester/Owner on resolved ticket; closes and revokes grants atomically |
| POST T/tickets/{id}/reopen | reason 3–2000 | Requester/Owner on resolved/closed; returns triaged; old grants remain revoked |
| GET T/articles | query/category/cursor | Published public/authorized tenant articles only; generic synthetic examples |
| GET T/notices | release/maintenance, relevant audience | Published only; no draft or internal incident text |
| GET T/diagnostic-requests/{id} | immutable operator/purpose/scope/window/version | Owner only; request belongs to tenant; no broad ticket readers |
| POST T/diagnostic-requests/{id}/decision | decision approve/deny, scope_hash, approved_end, expected request version | Owner recent step-up; no scope enlargement; append consent/grant/audit atomically |
| GET T/diagnostic-grants | active/history with safe use evidence | Owner only; tenant-scoped pagination |
| POST T/diagnostic-grants/{id}/revoke | reason | Current Owner; idempotent revoke, audit, no new access |

Attachments (optional): `POST T/tickets/{id}/messages/{message_id}/attachments` reserves filename/declared MIME/byte count and returns opaque attachment ID; `PUT T/attachments/{id}/content` streams bytes through broker; `POST T/attachments/{id}/complete` schedules verification/scan; `GET T/attachments/{id}` reports safe status; `GET T/attachments/{id}/content` streams clean file after audit. Upload only to one's just-created message while permitted; adding bytes does not change message visibility. No direct arbitrary URL upload/fetch (SSRF) and no direct object-key input. Permission is rechecked at every step. Add an authorized redact/delete request path only after SO-04 defines authority; no ordinary DELETE ticket endpoint.

## Operator endpoints

Prefix `O = /api/operator/support`. Operator server never forwards a tenant JWT or pretends an operator is a member.

| Method / path | Request / result | Capability / scope |
|---|---|---|
| GET O/me | operator ID, current capability names, supported features | Operator authentication; no tenant memberships |
| GET O/queue | assignment/team/status/priority filters, cursor | ticket.queue; minimal metadata only within scope; security tickets excluded without clearance |
| GET O/tickets/{id} | ticket with permitted customer/internal content | ticket.read plus assignment or lead team scope; sensitive read audit |
| POST O/tickets/{id}/triage | category, priority, reason, target triaged | ticket.triage and lead/team scope |
| POST O/tickets/{id}/assignments | target_operator_id, reason | ticket.assign; target active/cleared; close old assignment, revoke its grants, create new assignment |
| POST O/tickets/{id}/messages | body, visibility customer/internal | ticket.reply or ticket.note independently; immutable visibility; no body-to-tenant through internal flag mistakes |
| POST O/tickets/{id}/transitions | target status, reason, resolution_code? | ticket.transition; resolve requires customer explanation, lead-only duplicate/spam close; authorized state graph only |
| POST O/tickets/{id}/diagnostic-requests | purpose, resource selectors from registry, requested interval | diagnostic.request plus active assignment; does not grant access |
| POST O/diagnostic-grants/{id}/reads | selector from approved scope, field_set_id | diagnostic.read + live consent; broker fixed result schema; audit before disclosure; no arbitrary query |
| POST O/tickets/{id}/development-links | sanitized reproduction, expected/actual, release, acceptance criteria | ticket.link; local review first, external adapter separately authorized; no copied attachments |
| POST O/tickets/{id}/feature-reviews | sanitized problem/outcome, disposition, rationale | feedback.review; does not authorize feature implementation |
| GET O/onboarding | minimal checklist/status | onboarding.read, scoped prospective tenant metadata; no real partner creation |
| GET O/health-summary | sanitized component/alert/backup freshness | health.read; no SQL, secrets or business records |
| GET O/audit | safe scoped records/cursor | audit.read, separately scoped; no general export in MVP |

Later operator commands for articles, releases, maintenance and public incident updates use draft→review→publish with distinct content.edit/content.publish/incident.publish capabilities and audience validation. Actual tenant activation/suspension and operator provisioning are **not** included in pilot support endpoints; integrate only a separately reviewed existing lifecycle command later. Never turn an onboarding checklist tick into account activation or subscription entitlement.

## Example projections (synthetic only)

Create payload: `{subject:"Synthetic save error",kind:"bug",category:"core",customer_impact:"Demo journey blocked",requested_priority:"p2",body:"Synthetic reproduction at release demo-1"}`. Response ticket fields: `id,business_id,subject,kind,category,priority,requested_priority,status,version,created_at,updated_at`; message fields: `id,author_display_role,body,created_at,redacted`. Use no actor email or unrestricted profile object. Owner history of diagnostic use shows operator label, purpose, field-set/resource reference, time/outcome and revoke status; excludes returned data.

## In-app components and interaction

| Proposed component | State and acceptance behavior |
|---|---|
| `HelpSupportEntry` / `SupportHome` | Core navigation; articles, notices, own history and independent outage route; feature capabilities loaded per business |
| `SupportTicketForm` | Safe-data warning, kind/impact/category, body, optional quarantined files; validation and duplicate-submit protection; preserve unsent local draft only in memory |
| `SupportTicketList` / `SupportTicketDetail` | Scoped pagination, accessible status labels, customer timeline, waiting question, reply/close/reopen; conflict reload preserves user's unsent body for review |
| `SupportAttachmentControl` | Hidden while off; pending/scan failed/rejected/clean states, progress, no premature download |
| `DiagnosticConsentPanel` / `SupportAccessHistory` | Owner-only exact operator/purpose/resources/fields/window, deny/revoke; authoritative server expiry and visible countdown explanation |
| `SupportNoticeList` / `KnowledgeArticle` | Published audience-only content, reviewed versions and timezone-explicit maintenance |

Tenant switch/logout clears queries, in-memory drafts, consent state and downloads; all cache keys include business and user. Abort pending requests and discard late responses from prior context. No cross-tenant localStorage draft or global search cache. Use semantic labels, keyboard focus, readable errors/live status and no color-only priority. The UI checks capabilities for usability; backend/DB remain authoritative.

## Separate operator frontend

Propose `operator-console/` as a separate Vite/React app and origin, with separate auth callback/audience/CORS. Components: OperatorAuthGate (MFA/step-up and revocation), Queue, TicketWorkspace (clearly separated customer reply/private-note composers with explicit submit labels), AssignmentPanel, DiagnosticRequestPanel, ConsentStatus, RestrictedAuditView, HealthSummary and read-only OnboardingChecklist. Later: IncidentWorkspace, PublicationReview and ProductFeedbackReview.

Operator ticket switches clear content and requested scope; no tenant impersonation/business switcher or generic table browser. Confirm customer-visible reply at submission through an explicit visibility label; internal messages cannot be converted to public messages—compose a new reviewed summary. A 401 ends operator session; 403/404 clears cached data; 409 requests reload; 503 never falls back to an elevated service credential. Independent status contact remains available during ERP outage.
