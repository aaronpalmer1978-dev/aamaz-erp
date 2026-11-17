# Support & Operations MVP handover

Updated: 17 November 2026 (Australia/Perth). Publication branch `codex/support-operations-publish`, based on the Task Board's reviewed shared baseline `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`; source work remains preserved in the original dirty `codex/support-operations` worktree at `b0a36f3c019526b3a34ec77e4fd45c554882df4f`. This handover describes a local synthetic package only; it is not a Core integration or production-readiness claim.

## Implemented in the local synthetic prototype

- FastAPI tenant ticket submission, listing, detail, customer reply and supported state transitions.
- Requester sees own ticket; active synthetic Owner sees tenant tickets. Other active tenant roles see no colleague tickets in this pilot policy.
- Separate operator audience and operator table. Assigned agent reads/updates the assigned ticket; lead may view/assign the synthetic queue. No operator principal is a tenant membership.
- Private operator notes are separate internal messages. Tenant projection and RLS omit them and internal events. Customer replies and status reasons are explicitly customer-visible.
- Version checks, required idempotency key for every POST, key/payload binding, atomic ticket/message/event/retry effects and test of audit-trigger rollback.
- Tenant/business/ticket relationship constraints, tenant RLS and role-based read predicates in a disposable fixture. No support schema migration was allocated. The current Task Board says PR #32 is a draft migration-037 milestone, blocked on legacy-history QA; Codex 1's later migrations 038–048 remain unpublished and are not an integration baseline.
- Standalone synthetic Help & Support and operator demo pages, responsive at desktop/mobile. They are not mounted into the real ERP AuthGate or operator identity system. The publication branch leaves them out of the production Vite build; they are exercised only by the local synthetic browser harness.
- Published synthetic help articles and tenant-visible notices; operator announcement drafts with lead-only publish/retract and audited fixture commands. These are local demo data only; no external customer notification is sent.
- Deferred routes/features absent: attachments, ERP diagnostic reads, AI, customer notifications, external messaging and billing.

## Current security boundary and limits

The local app accepts only separate support-tenant and support-operator HS256 audiences using distinct 256-bit random launch keys. The launcher prints one-hour tokens tied only to seeded synthetic IDs. Server is explicitly opt-in and binds loopback. The PGlite SQL adapter owns a synthetic local database and only has support fixture tables; no ERP client, Supabase URL/key or ERP table grants are present. Request shape is allowlisted, the process pipe accepts structured DTOs rather than arbitrary SQL, data path must be under a temporary marketnexa-support-* directory, and the launcher deletes it on exit.

These controls make this a local demonstration, not production authentication. Do not reuse HS256 secrets, seeded identities, development middleware, the support_local roles or local HMAC token generation in a hosted app. Core integration must derive tenant actor from the existing verified JWT and live membership, with production database actor context protected from client set_config. A separate platform operator issuer/audience and revocation source must be selected. Operators must never receive tenant ERP access automatically.

The socket test harness permits connection calls only inside Python's captured original socket.socketpair frame while its wrapper sets a thread-local construction flag, and only to loopback. Regression tests exercise socketpair plus denied ordinary external and loopback connection calls; those attempts still raise. The API's separate opt-in test middleware allows local testclient; actual local server binds 127.0.0.1. This is test containment, not an OS sandbox or a substitute for reviewing dependencies/process privileges.

## Exact local validation results

Commands run from repository root unless noted:

| Command | Result |
|---|---|
| `py -3.14 -m pytest -q tests/test_security.py tests/test_support.py --tb=short` | **PASS, 53 tests.** Core offline socket-denial and synthetic Support API coverage. |
| `npm test` from `tools/support/` | **PASS, 9 tests.** PGlite schema/RLS/lifecycle/idempotency/audit rollback and content authorization. |
| `npm run test:browser` from `tools/support/` | **PASS, 1 Playwright test.** Synthetic tenant/operator workflow, private-note separation, cross-tenant denial and mobile layout. Loopback API/Vite ports 8013/5174. |
| `npm run build -- --outDir <temporary-output>` from `frontend/` | **PASS.** Main ERP build only; local Support and operator demo HTML are excluded from the production bundle. |
| `npm run lint` from `frontend/` | **PASS, exit 0, 9 warnings** in existing Core components; no Support component warning. |
| npm audit --audit-level=high from tools/support/ | Not run as a release audit; npm install reported 0 current package vulnerabilities at install time. Recheck on integration. |

No hosted/production/other-worktree tests were run. PGlite is PostgreSQL-compatible, not hosted Postgres. Browser servers were loopback only with ephemeral fixtures; they shut down at test completion.

Security tests include API and fixture checks for synthetic AAMAZ/Smiddy's identities, tenant IDOR denial, requester/Owner visibility, agent assignment, private-note exclusion, role denial, lifecycle, idempotency, audit rollback, wrong audience, invalid/expired authentication, invalid tenant references and absence of deferred diagnostic routes. Consent is **not implemented**, so there is no consent workflow to claim tested. Tests prove fixture/API behavior only, not Core RLS or operator isolation from real ERP database privileges.

## Changed files in this assignment session

The original dirty worktree remains preserved. The publication manifest is restricted to the following Support-owned paths; `docs/inventory-control/` and the original branch's `frontend/vite.config.ts` change are excluded:

    backend/requirements-support.txt
    backend/support_app.py
    docs/support-operations/ACCEPTANCE_TEST_SPECIFICATION.md
    docs/support-operations/ADMINISTRATION_SUPPORT_READINESS.md
    docs/support-operations/API_AND_UI_SPECIFICATION.md
    docs/support-operations/ARCHITECTURE.md
    docs/support-operations/CORE_INTEGRATION_REVIEW.md
    docs/support-operations/DATABASE_SPECIFICATION.md
    docs/support-operations/DECISIONS_REQUIRED.md
    docs/support-operations/IMPLEMENTATION_ROADMAP.md
    docs/support-operations/INCIDENT_RESPONSE.md
    docs/support-operations/INTEGRATION_CHECKLIST.md
    docs/support-operations/INTEGRATION_PACKAGE.md
    docs/support-operations/LOCAL_INTEGRATION_READINESS.md
    docs/support-operations/MVP_HANDOVER.md
    docs/support-operations/OPERATOR_DIAGNOSTIC_SPECIFICATION.md
    docs/support-operations/PILOT_SUPPORT_PLAN.md
    docs/support-operations/READINESS_REVIEW.md
    docs/support-operations/ROLES_AND_SECURITY.md
    docs/support-operations/SERVICE_OPTIONS_AND_COSTS.md
    docs/support-operations/SUPPORT_WORKFLOWS.md
    docs/support-operations/TECHNICAL_OPERATIONS.md
    frontend/src/components/support/Support.css
    frontend/src/components/support/SupportPanel.tsx
    frontend/src/support-main.tsx
    frontend/support-local.html
    frontend/support-operator.html
    tests/conftest.py
    tests/fixtures/support/schema.sql
    tests/fixtures/support/seed.sql
    tests/test_support.py
    tools/support/.gitignore
    tools/support/browser-server.py
    tools/support/browser.spec.mjs
    tools/support/database.test.mjs
    tools/support/local.py
    tools/support/package-lock.json
    tools/support/package.json
    tools/support/playwright.config.mjs
    tools/support/store.mjs

No ERP production app/API/Auth/RLS contract or existing migration was changed. No Codex 1/2 file was touched. The local support app, synthetic schema and browser harness remain unmounted/unintegrated. Codex 6 must review the exact published commit independently; Codex 3 does not mark its own work QA accepted.

### Current Codex 1 integration inventory addendum

The current Task Board identifies committed base `19c8c3f` and draft PR #32 at `03c4fad`; PR #32 remains blocked on migration-037 legacy-history QA, and Codex 1's migrations 038–048 are unpublished. Read-only contract review confirms the tenant JWT/membership contract, but the local Support adapter does not use it. No Support migration is allocated. See [LOCAL_INTEGRATION_READINESS.md](LOCAL_INTEGRATION_READINESS.md) and [CORE_INTEGRATION_REVIEW.md](CORE_INTEGRATION_REVIEW.md) for exact boundaries.

## Core integration requirements and decisions

The read-only committed-Core comparison is recorded in [CORE_INTEGRATION_REVIEW.md](CORE_INTEGRATION_REVIEW.md). The current Task Board names `codex/market-event-pos` at `19c8c3f` as the reviewed shared base and confirms the tenant JWT/active-membership contract. Draft PR #32 at `03c4fad` remains blocked because published migration 037 fails the synthetic legacy-history upgrade; it is not an accepted integration baseline. Codex 1 migrations 038–048 remain unpublished, and 049 source provenance is unresolved. Treat unpublished migrations as unavailable dependencies; do not allocate or create a Support migration until Codex 1 publishes a reviewed checkpoint and authoritative ledger. The local MVP is ready for independent source review only, not Core integration, external pilot or production. A future integration must choose a committed baseline and resolve/verify:

1. **Production authentication/operator identity:** tenant JWT uses existing issuer/audience verification and live membership. Select separate production operator issuer/audience/MFA/step-up, provisioning authority, revocation/epoch and session invalidation. Never accept operator role from a tenant claim or local secret.
2. **Ticket ownership/visibility:** decide Owner versus Admin tenant-wide ticket access, delegated participants, shared requester visibility and suspended/inactive account support. Prototype uses requester plus Owner; Admin sees own tickets only.
3. **Operator capabilities:** ratify queue/team/lead scope, agent assignment/write permissions, restricted security tickets, audit read, operator MFA and staffing. Prototype has synthetic agent/lead only.
4. **Diagnostic consent:** remains absent. Any future grant needs separate Owner decision, immutable exact resources/fields, read-only broker, fresh consent, hard server expiry, revocation-on-close/reassignment/disable and audited reads. Must not reuse business_temporary_access or grant operator ERP table access.
5. **Attachment security:** remains absent. Decide limits/retention; implement private quarantine, signature validation, scanning, brokered access, deletion and object backup. No uncontrolled email-file workaround.
6. **Retention:** approve distinct ticket/message/event/idempotency/log/audit schedules, hold/deletion and restore behavior. No live support data or auto-purge until decided.
7. **Monitoring/incident:** choose and authorize provider/region/cost and sanitized data scope; establish named primary/fallback, status route and alert runbooks. Verify full DB+object restore and approved AAMAZ 24h RPO/RTO capability. No provider, alerting or recovery mechanism was implemented.
8. **Core integration boundary:** reconcile existing transactional business_audit_events/business_access_audit, effective-permission and RLS functions, user/business ownership, Core API mounts and React/AuthGate. The current uncommitted 044–048 contents were inspected read-only and are stocktake/inventory-specific; no direct `support_*` object-name conflict was found. Revalidate their dependencies at a reviewed committed checkpoint. Support's version remains unallocated. Keep support data outside ERP operational entities and ensure operator DB identity cannot SELECT private ERP records.
9. **Concurrency/runtime:** replace process-global lock and one-process PGlite subprocess with production-grade async DB pool/command functions; validate PostgreSQL lock ordering, idempotency under concurrent requests, row-level authorization and audit rollback on the selected actual database. Add rate limiting, abuse controls, pagination and safe public error handling.
10. **Frontend integration:** do not deploy same-origin demo operator console. Use separate production origin/build and operator authentication. Mount tenant support in Core shell only after tenant switch cache invalidation, active membership, permission affordance and accessible browser acceptance tests pass.

Current Owner approval covers local synthetic MVP only. Support policy recommendations in DECISIONS_REQUIRED.md remain proposals. No unresolved policy was implemented or silently approved.

## Recommended next authorization

Authorize a contract-review/integration-planning task against Codex 1's **committed** Stage 2 baseline after the Owner confirms a safe checkpoint. Inspect canonical current files and migration sequence read-only, agree production operator identity and ticket visibility, then prepare a file-level additive integration diff and threat-model/test matrix. This local branch is ready for that integration review; implementation in the Core Platform requires its own explicit authorization after review. Keep hosted identity/service setup, real tenants, paid providers, diagnostics, attachments, notifications, push/merge and deployment excluded until separately approved.
