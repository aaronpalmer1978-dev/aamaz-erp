# Future support implementation integration package

**Updated 16 November 2026.** Assignment 3 added a local synthetic MVP; this file inventory distinguishes present prototype files from future Core integration surfaces. The Administration-first support plan is in [ADMINISTRATION_SUPPORT_READINESS.md](ADMINISTRATION_SUPPORT_READINESS.md). Use the concise [INTEGRATION_CHECKLIST.md](INTEGRATION_CHECKLIST.md) only after the Owner names a reviewed Core checkpoint. The committed-Core comparison and inventory are in [CORE_INTEGRATION_REVIEW.md](CORE_INTEGRATION_REVIEW.md) and [LOCAL_INTEGRATION_READINESS.md](LOCAL_INTEGRATION_READINESS.md). Hybrid architecture is approved direction; exact policies and production integration remain subject to further Owner review. Read with [READINESS_REVIEW.md](READINESS_REVIEW.md) and [MVP_HANDOVER.md](MVP_HANDOVER.md).

## Recommended phased scope

| Phase | Pilot-critical scope / work unit | Exit gate |
|---|---|---|
| 1. Local text-ticket foundation | Tenant-owned ticket/messages/status/history; requester + Owner visibility; separate assigned operator queue, private notes and manual resolution/reopen; transactional audit/idempotency; static reviewed FAQ | Real API/DB/browser positive/negative tests and native races; operator identity model reviewed; no ERP diagnostics, attachments or external sends enabled |
| 2. Monitoring and incident readiness | Sanitized telemetry, independent uptime/status, named primary/fallback, safe notification outbox, complete backup verification and restore/rollback tabletop | Approved provider/region/cost/data terms and coverage, measured AAMAZ targets, alert/communication fallback, isolated transport acceptance; requires separate service authorization |
| 3. Optional pilot controls | Quarantined attachments; exact Owner-consented diagnostic broker with approved fixed adapters | SO-03/04 settled; FILE/DIA suites pass; default-off flags independently enabled only after review; text pilot may omit both |
| 4. External pilot go/no-go | Accepted actual ERP pilot scope, hosted isolated Auth/PostgREST/storage tests, partner agreement and support terms, operational recovery evidence | Owner records onboarding authorization; Smiddy's remains unprovisioned until then |
| 5. Commercial expansion | Delegated sharing, routing automation, analytics, SLA calendars/reporting, integrations and service tiers | Measured workload, approved retention/coverage/commercial terms; later implementation/release authority |

Phase 1 is locally prototyped in this branch only. This does not satisfy its Core integration exit gate; it uses isolated fixture identities/storage rather than Core Platform identity, RLS and migration contracts.

Phase 2 is a separate workstream but must pass before Phase 4; Phase 3 optionality is not permission to accept uncontrolled attachments or ERP screenshots via email. Monitoring/incident readiness cannot be deferred merely because ticket UI works. Basic support is Core and must not be repurposed as Module 8 or blocked by optional ERP module entitlements.

## Current local prototype files and later integration targets

| Current Codex 3 prototype files (present in this branch) | Role / integration status |
|---|---|
| backend/support_app.py, backend/requirements-support.txt, tools/support/local.py | Standalone loopback FastAPI prototype and ephemeral launcher; do not mount into backend/main.py |
| tests/fixtures/support/schema.sql, seed.sql | Synthetic-only disposable schema/seed, no migration number, not suitable for hosted application |
| tools/support/store.mjs, package/lock and database test | PGlite adapter and RLS/lifecycle tests; replace adapter with reviewed Core repository/RPC contract |
| tests/test_support.py, tools/support/browser.spec.mjs and browser server/config | Offline API and Playwright synthetic coverage; keep all .invalid/fixed synthetic identities |
| frontend/support-local.html, support-operator.html, src/support-main.tsx, src/components/support/* | Local synthetic demo entry points, excluded from the production Vite build. The demo operator page shares the local origin and is not a production operator security deployment; future Core integration needs a separately authenticated operator application/origin and an explicit production build configuration. |

These are current files only in Codex 3's branch. They are not approved to copy wholesale into Codex 1's worktree. Review each contract and adapt to the selected committed Core baseline.

## Proposed future file inventory

| Surface / proposed paths | Contract and ownership |
|---|---|
| `backend/support/models.py`, `tenant_routes.py`, `service.py`, `repository.py`, `policy.py` | Strict request/response DTOs, tenant/context checks, fixed commands and fresh safe projections; fit final backend import convention during integration |
| `backend/support/operator_auth.py`, `operator_routes.py`, `diagnostics.py` | Separate issuer/audience/capabilities; no tenant impersonation; fixed diagnostic registry only |
| `backend/support/notifications.py`, `attachments.py` | Optional worker leases/dedupe and quarantine/storage broker; no vendor dependency until authorized |
| Existing `backend/main.py`, settings/auth wiring | Mount new tenant/operator routers and independent default-off flags; do not broaden existing JWT audience or permission grants; Codex 1 owner review required |
| `frontend/src/components/support/*`, `frontend/src/lib/supportApi.ts` | In-app components and tenant-scoped cache/draft lifecycle from API/UI spec |
| Existing frontend app/navigation/auth context | Small mount only against final committed shell, preserve Codex 1 Stage 2 UI; no old App snapshot copying |
| `operator-console/` app, its package/lock/config and `src/*` | Separate build/origin/auth callback; no service secret in VITE variables; operator API only |
| `supabase/migrations/<unallocated>_support_foundation.sql` | Tenant tables/keys/indexes, safe projections, RLS/grants/fixed commands/audit/idempotency/outbox; no existing migration rewrite. Reviewed committed checkpoint ends at 037. Current Codex 1 worktree has 038–048 uncommitted, including 044–048 stocktake/inventory changes. Treat 040–048 as unavailable; no Support version is allocated pending reviewed checkpoint and target ledger. |
| `supabase/migrations/<allocated>_support_operator_boundary.sql` | Non-public control schema, scoped server identities, operator capability commands, execute-only grants |
| Later `<allocated>_support_attachments.sql`, `<allocated>_support_diagnostics.sql` | Optional independent tables/commands/privileges/feature gates after acceptance decisions |
| `tests/test_support_*.py`, `tests/database/support-*.test.mjs`, synthetic support fixtures | API/model/SQL grants/atomicity/races; adapt existing final test convention rather than assuming these exact paths |
| `frontend/tests/support*`, `operator-console/tests/*`, future browser integration harness | Tenant switch/leak/accessibility/workflow and real Auth boundary tests |
| Later deployment/worker configuration, vault and monitoring manifests | Separate operational authorization; no real keys or provider identifiers in fixtures |

This is an inventory, not application scaffolding. Reserve migration timestamps/sequence names only after Codex 1 commits and the final integration baseline is reviewed. **040–048 are unavailable to Support; 044–048 are stocktake/inventory work.** No Support number is allocated; 049 is not reserved. No support foreign keys to stocktake tables in the text-ticket foundation.

### Current Codex 1 inventory addendum

Read-only inspection of `codex/market-event-pos` at `03c4fad` confirms migrations through 048, with 038–048 uncommitted and 044–048 untracked. Treat 040–048 as unavailable to Support. Migrations 044–048 are stocktake/inventory changes with no direct `support_*` object-name collision; details and auth/API observations are recorded in [LOCAL_INTEGRATION_READINESS.md](LOCAL_INTEGRATION_READINESS.md). They remain uncommitted, so revalidate against an Owner-reviewed checkpoint and target migration ledger. Support migration version remains unallocated; 049 is not reserved.

## Required contract sign-offs and dependencies

1. Baseline: choose a safe committed Codex 1 checkpoint; compare latest auth, effective permissions, migrations, audit and application shell against this review. Keep this older support branch's source out of integration. Obtain only the reviewed documentation patch in a separately authorized integration task—no merge/cherry-pick is performed here.
2. Tenant identity: active business/membership on every request, requester/Owner access, existing module roles never imply operator capabilities. Settle safe view versus API-only SELECT strategy with actual RLS tests.
3. Operator trust: approved issuer/audience/MFA claims and revocation/epoch source; dedicated DB broker identity with execute-only functions; no database-wide service credential in console or ordinary support service.
4. Audit: keep support internal/security details outside `business_access_audit` and generic `business_audit_events` projections. Reconcile safe event conventions and optional Owner activity links with canonical owner later; do not add internal note bodies to ERP history.
5. Transactions/storage/workers: specify retry retention, version headers, same-tenant FKs, assignment/revoke lock order, outbox delivery guarantees, scanner and byte/object recovery boundaries. No provider call inside a database transaction.
6. ERP diagnostics: separate approval for each final read adapter; wait for committed Stage 2 schema/APIs and review data sensitivity. No generic SQL/HTTP proxy or inventory/financial posting path.
7. Testing: Codex 2 later owns any accelerator adapters; do not edit its files. Request actual browser/Auth/PostgREST and native concurrency evidence for enabled support features; no substitution with stale mocks.

## Decision review and recommended pilot defaults

The existing [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md) remains unresolved, with no silent approvals. Recommendations sharpen the safe pilot boundary:

| Decision | Pilot recommendation / implementation gate |
|---|---|
| SO-01 / SO-07 | Explicit agreed Perth support hours and named primary/fallback; no 24/7/SLA promise; manual reviewed public notices and approved incident authority |
| SO-02 | Requester and current Owner only; no Admin-wide visibility or participant sharing initially; Owner-only recent-step-up consent |
| SO-03 | Attachments/diagnostics off for text MVP; later five files/10 MiB, proxy downloads, read-only exact-resource grants ≤1 hour/fresh consent if approved |
| SO-04 | Synthetic-only until class-specific retention/deletion/hold schedule approved; no live uploads or automatic purge; do not borrow Social/commercial timelines |
| SO-05 | Native ticket domain, managed monitoring shortlist, provider/region/cost and operator identity review before any connection/purchase |
| SO-06 | Agreed partner scope/support/data terms and explicit onboarding permission; no account or partner data created in this package |
| SO-08 | Manual customer/Owner confirmation or reasoned lead closure; explicit reopen, no automatic timeout; nonsensitive notifications only if approved |
| SO-09 | Defer contractual SLA clocks/remedies, commercial automation and richer analytics until staffed/measured |

Engineering choices still requiring contract review: operator identity provider/assurance claims, safe projection/direct REST strategy, scoped DB connection transport, audit store availability, idempotency retention and worker/scanner deployment. These are implementation prerequisites, not newly invented approved business policies. Approved AAMAZ 24-hour RPO/RTO and retained backup generations are preserved; capability/cost evidence remains missing.

## Next authorization requested for a future task

The local Phase 1 prototype is complete. The next task is **integration implementation planning** against a Core checkpoint named by its owner. This review makes no code changes, creates/applies no migration and does not authorize integration. After policy decisions and a file-level integration design are accepted, request separate implementation authority. Keep diagnostic record access, attachments, external delivery/providers, real tenant/partner onboarding, hosted changes, live data, posting, production deployment, push and merge outside that authority unless explicitly added later.

## Package validation

Required documentation checks: relative Markdown targets resolve; no SQL/Python/TypeScript implementation files or migration created for this review; documentation distinguishes the reviewed committed baseline from reserved/uncommitted Stage 2 work and says Support migration version is unallocated; Owner decisions remain proposals. Application/security tests are not re-claimed by this read-only integration review. No commit is authorized.
