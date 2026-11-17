# Support MVP Core integration checklist

**Use only after an Owner-reviewed Core integration checkpoint is named.** This checklist is planning material; it does not authorize implementation, migration allocation, hosted access, deployment, or production use. Keep the Support MVP, tests and handover intact in the isolated Codex 3 worktree until the checkpoint and cross-workstream test plan are agreed.

For Administration onboarding requirements and readiness gates, see [ADMINISTRATION_SUPPORT_READINESS.md](ADMINISTRATION_SUPPORT_READINESS.md).

## Checkpoint and migration gate

- [ ] Record the exact reviewed Core commit and confirm Codex 1's working tree state.
- [ ] Revalidate auth, tenant membership, permission, audit and router contracts at that commit.
- [ ] Review every migration after the last shared baseline and compare with the target database migration ledger.
- [ ] Keep Support's migration version unallocated until the full ledger review; do not assume 049 or any later number is free.
- [ ] Keep diagnostic access/consent, attachments, AI, customer notifications and external integrations disabled unless separately authorized and accepted.
- [ ] Apply the MarketNexa/tenant boundary in [ARCHITECTURE.md](ARCHITECTURE.md): MarketNexa is the platform; AAMAZ is an ordinary founding tenant; Smiddy's remains unprovisioned and independent.
- [ ] Check that support articles/categories/configuration are tenant-neutral or explicitly scoped; do not introduce AAMAZ-only defaults, terminology, bypasses or operator privileges.
- [ ] Keep platform branding/logo distinct from the selected tenant's own name/logo and configuration.

## Authentication and authorization

- [ ] Tenant Support endpoints use Core's verified Supabase JWKS/JWT dependency and live active business/membership context; never trust tenant, user, requester or role identifiers from request bodies.
- [ ] Bind each path business ID to the authenticated active membership before loading ticket data; fail closed on invalid/expired identity or unavailable membership checks.
- [ ] Define requester, Owner, Admin/delegate and inactive-user ticket visibility explicitly; implement the approved matrix in both FastAPI and PostgreSQL RLS/fixed commands.
- [ ] Define a separate platform-operator issuer/session, MFA/step-up, provisioning, capability grants, revocation and session invalidation. Tenant roles never confer operator rights.
- [ ] Prove operator DB/API identities have support-only capabilities and no ERP business-record reads/writes. Keep private notes out of tenant projections, logs and generic audit.

## Database and API registration

- [ ] Add only reviewed additive Support tables, same-tenant composite keys/FKs, RLS, minimal grants, fixed commands, transactional audit and concurrency-safe idempotency.
- [ ] Keep support audit detail in a restricted Support domain; do not reuse stocktake/inventory tables or RPCs and do not expose note/message bodies in broad ERP audit views.
- [ ] Register a dedicated FastAPI Support router and settings/dependencies using the selected Core patterns; keep it separate from inventory routes and stocktake RPCs.
- [ ] Verify create/reply/assignment/transition/retry/audit rollback and cross-tenant denial against PostgreSQL, including direct grants/RLS tests and races.

## UI and operator identity

- [ ] Mount the tenant Help & Support view in the reviewed React shell using active tenant/user context; clear list/detail/draft caches on user or tenant change.
- [ ] Keep requester/Owner views customer-safe; never render operator notes in tenant UI.
- [ ] Build the operator console with its separate identity, origin/session and API policy. Do not expose service credentials in browser code or ship local demo token helpers/pages.
- [ ] Run browser checks for tenant switching, ticket visibility, operator permissions, private-note leakage, keyboard/mobile behavior and deferred-feature absence.

## Acceptance and decision record

- [ ] Codex 2 independently reviews the integration diff and runs the agreed security/workflow regression matrix against synthetic tenants.
- [ ] Record unresolved policy decisions from [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md) with approver, scope, date and evidence. Recommendations remain proposals until explicitly approved.
- [ ] Before an external pilot, require Owner go/no-go plus approved operator identity, ticket visibility, retention/privacy, incident coverage, monitoring, complete backup/restore evidence and pilot terms.

## Safe pilot defaults proposed (not approved)

- Text-only tickets; requester access plus Owner oversight; no implicit Admin-wide history unless expressly selected.
- Separate assigned operator queue and lead-only assignment controls; least-privilege agents; no operator access to ERP business records.
- Diagnostic access and consent, attachments, AI, outbound notifications and integrations remain off.
- Manual customer-confirmed closure; no automatic idle closure or contractual SLA; publish only reviewed help/operational notices.
- Australia/Perth pilot hours with named primary and fallback only after staffing is confirmed; no service provider purchase/configuration before approval.

The current unresolved Owner decisions remain SO-01–SO-10 in [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md); this checklist does not resolve or approve them.
