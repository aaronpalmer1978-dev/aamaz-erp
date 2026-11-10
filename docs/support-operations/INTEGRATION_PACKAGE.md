# Future support implementation integration package

**Documentation package only.** The hybrid architecture is approved direction; exact policies and implementation remain subject to later authorization. No files named below exist merely because they appear in this inventory. Read with [READINESS_REVIEW.md](READINESS_REVIEW.md) and the linked technical specifications.

## Recommended phased scope

| Phase | Pilot-critical scope / work unit | Exit gate |
|---|---|---|
| 1. Local text-ticket foundation | Tenant-owned ticket/messages/status/history; requester + Owner visibility; separate assigned operator queue, private notes and manual resolution/reopen; transactional audit/idempotency; static reviewed FAQ | Real API/DB/browser positive/negative tests and native races; operator identity model reviewed; no ERP diagnostics, attachments or external sends enabled |
| 2. Monitoring and incident readiness | Sanitized telemetry, independent uptime/status, named primary/fallback, safe notification outbox, complete backup verification and restore/rollback tabletop | Approved provider/region/cost/data terms and coverage, measured AAMAZ targets, alert/communication fallback, isolated transport acceptance; requires separate service authorization |
| 3. Optional pilot controls | Quarantined attachments; exact Owner-consented diagnostic broker with approved fixed adapters | SO-03/04 settled; FILE/DIA suites pass; default-off flags independently enabled only after review; text pilot may omit both |
| 4. External pilot go/no-go | Accepted actual ERP pilot scope, hosted isolated Auth/PostgREST/storage tests, partner agreement and support terms, operational recovery evidence | Owner records onboarding authorization; Smiddy's remains unprovisioned until then |
| 5. Commercial expansion | Delegated sharing, routing automation, analytics, SLA calendars/reporting, integrations and service tiers | Measured workload, approved retention/coverage/commercial terms; later implementation/release authority |

Phase 2 is a separate workstream but must pass before Phase 4; Phase 3 optionality is not permission to accept uncontrolled attachments or ERP screenshots via email. Monitoring/incident readiness cannot be deferred merely because ticket UI works. Basic support is Core and must not be repurposed as Module 8 or blocked by optional ERP module entitlements.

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
| `supabase/migrations/<allocated>_support_foundation.sql` | Tenant tables/keys/indexes, safe projections, RLS/grants/fixed commands/audit/idempotency/outbox; no existing migration rewrite |
| `supabase/migrations/<allocated>_support_operator_boundary.sql` | Non-public control schema, scoped server identities, operator capability commands, execute-only grants |
| Later `<allocated>_support_attachments.sql`, `<allocated>_support_diagnostics.sql` | Optional independent tables/commands/privileges/feature gates after acceptance decisions |
| `tests/test_support_*.py`, `tests/database/support-*.test.mjs`, synthetic support fixtures | API/model/SQL grants/atomicity/races; adapt existing final test convention rather than assuming these exact paths |
| `frontend/tests/support*`, `operator-console/tests/*`, future browser integration harness | Tenant switch/leak/accessibility/workflow and real Auth boundary tests |
| Later deployment/worker configuration, vault and monitoring manifests | Separate operational authorization; no real keys or provider identifiers in fixtures |

This is an inventory, not application scaffolding. Reserve actual migration timestamps/sequence names only after Codex 1 commits and final integration baseline is reviewed. **040–043 are occupied by active uncommitted Stage 2 work; support must not reuse them.** No assumption that the next safe number is 044. No support foreign keys to draft stocktake tables in the text-ticket foundation.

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

Authorize **local synthetic Phase 1 support implementation only**, against a named reviewed committed ERP baseline, in an isolated branch/worktree with agreed file ownership. Scope: additive ticket/operator schemas and fixed command boundary, tenant Help UI and separate operator console, synthetic tests and local checkpoint commits. Require policy/identity contract review before affected behavior is accepted. Keep diagnostic record access, attachments, external delivery/providers, real tenant/partner onboarding, hosted changes, live data, posting, production deployment, push and merge outside that authorization unless explicitly added later.

The current assignment does not request routine confirmation to finish documentation. It completes the specifications and records this next scope so the Owner can authorize concrete implementation separately.

## Package validation

Required documentation checks: seven new documents present; relative Markdown targets resolve; fenced diagrams/examples balanced; no SQL/Python/TypeScript implementation files or migration created; staged paths confined to this directory; `git diff --cached --check` passes; review proposed-versus-approved policy wording and Stage 2 clarification. No application/security suites are claimed as executed. Local checkpoint commit and clean-worktree result are reported in chat, avoiding a self-referential commit hash inside the commit's own document.
