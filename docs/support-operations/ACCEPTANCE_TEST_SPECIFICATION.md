# Automated security and workflow acceptance specification

**Two evidence levels apply.** The test IDs below remain Core integration acceptance requirements; local synthetic coverage and exact run results are recorded in [MVP_HANDOVER.md](MVP_HANDOVER.md). Those local results do not establish production identity, hosted PostgreSQL/PostgREST behavior, ERP privilege separation or diagnostic-consent enforcement. Existing ERP/accelerator results do not count as support integration coverage. Cross-reference [DATABASE_SPECIFICATION.md](DATABASE_SPECIFICATION.md), [API_AND_UI_SPECIFICATION.md](API_AND_UI_SPECIFICATION.md) and [OPERATOR_DIAGNOSTIC_SPECIFICATION.md](OPERATOR_DIAGNOSTIC_SPECIFICATION.md).

## Fixtures and layers

Use disposable local databases only under a future implementation authorization. Two synthetic businesses A/B share display labels but have different UUIDs; each has Owner, Admin and ordinary member; include a shared user with different roles per tenant, inactive member/business, unassigned/assigned agent, lead, security reviewer and disabled operator. All contacts use `.invalid`; no real Smiddy's identity/account/data. Fixed fake clock supports exact boundaries; random unique resource IDs and isolated keys prevent previous tests from masking cross-tenant rejection. Each denied operation has an own-scope positive control and asserts both response and durable effects.

Layers: Pydantic/state-machine unit tests; FastAPI with verified identity overrides and mocked transport; actual PostgreSQL grants/RLS/functions/storage metadata; independent native PostgreSQL connections for races; browser→real local Auth→API→PostgREST/storage integration. Mock identities/auth stubs do not establish real token transport or provider configuration. A separately authorized disposable hosted rehearsal is a later external-onboarding gate, not authorized here. Never connect CI to production/shared Supabase.

| ID | Setup / action | Required assertion / layer |
|---|---|---|
| AUTH-01 | Missing/invalid/expired token, wrong algorithm/issuer/audience/role/UUID subject | 401/403 with no data query/disclosure; API plus real Auth transport |
| TEN-01 | A requester lists/reads/replies; B substitutes A ticket/child/event IDs; shared user switches business | Positive own access; foreign non-enumerating denial and no changed rows/outbox; API + DB + browser |
| TEN-02 | Same-tenant second staff/Admin, Owner, inactive member/business | Only proposed requester/Owner projection allowed; no Admin-wide implicit access; inactive denied immediately; API/RLS |
| TEN-03 | Forge business/requester/author/internal/status/assignee in request | 422/403; server identity retained, no partial message/event; API/DB |
| TEN-04 | Direct anon/authenticated table/function/view access; malicious child FK tuple | No base writes/control access/internal content; safe projection honors RLS and FK rejects foreign parent; actual DB grants/RLS, not mocked |
| LEAK-01 | Internal note/security event through ticket detail/list/search/count/export/email/realtime/errors | No private data or tenant counts in every channel; public positive control visible; browser/API/worker |
| OPS-01 | Tenant token as operator, operator token as tenant, unassigned/disabled agent, forged scope/capabilities | Route/capability/assignment denial; valid assigned access audited; no implicit ERP memberships; API/DB |
| OPS-02 | Operator direct ERP REST/RPC/SQL using support credential; health/audit/onboarding requests | Minimal approved projections only, all ERP writes denied, no general table SELECT; native DB/transport |
| WF-01 | Submit → triage → assign → investigate/private note → customer update → waiting → resolve → close | Expected status/version/history/outbox per command, requester sees only safe history; API/browser/DB |
| WF-02 | Reply while waiting; explicit reopen; stale transition; duplicate/spam close by agent | Waiting resumes; reopen returns triaged; stale 409, lead-only terminal exception; grants never revive |
| WF-03 | Report bug/feature and critical outage | Sanitized dev link/product disposition, no automatic implementation/send; incident escalation and independently reviewed notice; contract/browser tests |
| IDEM-01 | Same key/payload retry; same key/different body; same key across users/tenants | One logical effect for authorized replay, conflict on mismatch, correct isolation and fresh visibility; API/native DB |
| CON-01 | Two connections race same ticket transition/assignment; create same retry key concurrently | One accepted version transition/active assignment and one create; correct conflict/replay; no duplicate events/outbox |
| CON-02 | Inject audit/outbox insert failure during ticket/grant mutation | Entire command rolls back including retry key; failed attempt logged separately where required; actual transaction fault injection |
| FILE-01 | Foreign object/message IDs, forged MIME, oversized bytes, quota race, malicious filename/HTML/SVG/archive/encrypted PDF | Denial/quarantine, no usable object URL, quotas respected atomically; storage/API/scanner integration |
| FILE-02 | Scanner down/fails; replace bytes after scan; orphan upload; revoke during download | No unscanned/changed-byte download, reconcile orphan safely, fresh authorization and access audit; storage integration |
| DIA-01 | Agent request, exact Owner approval, authorized limited read | Immutable scope/hash, one grant, fixed redacted fields, full request/consent/use evidence, no write capability |
| DIA-02 | Admin/agent consent, foreign resource, altered scope/window, Owner loses role, ordinary temporary tenant grant | Denied with no payload/grant; tenant view grant cannot satisfy diagnostic consent; API/DB |
| DIA-03 | Fake clock just before/exact start and expiry; long blocked transaction | Start inclusive/end exclusive from fresh server clock, no scheduler dependence; native DB/clock seam |
| DIA-04 | Independent read versus revoke/close/reassignment/disable; epoch mismatch | No read authorized after invalidation commits; bounded in-flight semantics/evidence match diagnostic spec; native concurrency |
| NOT-01 | Provider failure/timeout/duplicate callback; member removed after enqueue; worker crash after send | Ticket succeeds independently; retry/dead-letter visible; revoked recipient suppressed; logical dedupe and documented possible provider duplicates |
| UI-01 | Switch business/logout while detail/draft/consent fetch pending | Late responses discarded, caches/drafts cleared, no previous-tenant flash; browser |
| UI-02 | Keyboard/screen-reader flow, validation, conflict/503 feedback, XSS Markdown and remote images | Accessible states; no script/tracker execution; no successful-submission claim on failure; browser |
| ABUSE-01 | Multi-user/IP flood, upload race and P1 spam | Enforced configured quotas/429, no whole-tenant privilege escalation; verified urgent alternate route; API/DB |
| REC-01 | Restore ticket DB/objects/Auth/config to isolated target with outbox and old grants | Consistency manifest matches; old grants/sessions invalid; no email/webhook replay; approved RPO/RTO measured; recovery rehearsal |
| OPS-03 | App/status/monitoring component failure, alert primary unavailable | Independent page and fallback acknowledgment; approved notice with no tenant details; tabletop plus later provider sandbox |

## Notification delivery limits

A transactional outbox guarantees durable intent, not mathematically exactly-once third-party email delivery. Worker uses lease/attempt fencing, stable provider idempotency key where available, verified callback identity and unique event/recipient/channel. Test crash before send, after send/before acknowledgment, repeated callback and lease expiry; record residual duplicate risk when provider lacks dedupe. Never resolve that risk by dropping unacknowledged messages silently. UI stores one logical notification regardless of delivery attempts.

## Acceptance and evidence gates

Pilot-critical tests: AUTH/TEN/OPS/LEAK/WF/IDEM/CON/UI and notification behavior for enabled channels. FILE and DIA are mandatory before enabling those capabilities; if off, test route/DB denial and hidden controls. REC/OPS-03 and accepted external product/isolation evidence are mandatory before external pilot onboarding. Commercial SLA clocks, auto-routing and analytics need separate later tests for approved calendars/retention/entitlements.

Future report records baseline/head, schema hashes/config/feature flags, synthetic fixture version, command, actual pass/fail/not-run counts, warnings, layer and evidence reference. A missing/unavailable suite is NOT_RUN, never pass; no xfail/skip used to hide an authorization defect. Any tenant leak, private-note leak, unauthorized read, duplicate mutation or audit-atomicity failure blocks enabling the affected feature. Hosted evidence remains separate from local stubs/PGlite. Run final ERP regression suite after authorized integration; no need to rerun it for this documentation-only assignment.
