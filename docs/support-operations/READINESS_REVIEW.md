# Assignment 2 implementation readiness

Review date: 10 November 2026, Australia/Perth. **Specification only; no support implementation or runtime acceptance.** Starting checkpoint: `4dc8263`; branch: `codex/support-operations`; repository: `aaronpalmer1978-dev/aamaz-erp`.

## Isolation and authority

Resume checks found the existing Codex 3 worktree and preserved its prior state. Branch, log and worktree status were checked before edits. No reset, recreation or cross-worktree modification was performed. This document is maintained within the Support documentation package.

**Current coordination baseline update (17 November 2026):** the Task Board identifies committed shared base `19c8c3f` and draft PR #32 at `03c4fad`; PR #32's migration-037 legacy-history QA is blocked. Codex 1 migrations 038–048 remain unpublished dependencies, and no Support migration is allocated. The Core tenant JWT/active-membership contract is a provisional integration reference. This Support source package remains a local synthetic adapter only; it does not claim integration with Core auth, database policies or operator identity.

At the earlier read-only inspection, Codex 1 was on `codex/market-event-pos` at `03c4fad` and Codex 2 on `codex/development-accelerator` at `c4f2107`. Neither worktree was modified. Read-only Git inspection was used for Codex 1's working-tree differences. No hosted system or real customer data was accessed.

## Evidence and contract findings

This support checkout descends from `0e6026a` and lacks many later ERP contracts. `git show 03c4fad:<path>` was used to inspect newer **committed** code without copying it. These findings are static review, not a claim of deployed behavior.

| Contract / source | Observed committed behavior | Support consequence |
|---|---|---|
| `backend/auth.py`, both baselines | JWT RS256/ES256 allowlist, issuer, authenticated audience/role, required exp/iat/sub and UUID subject; live active memberships and active businesses | Reuse verified tenant identity; never accept actor/tenant membership from body; operator identity needs its own verifier/audience |
| `require_business_role` | Verifies requested business against returned memberships and allowed roles | Necessary tenant gate, insufficient for ticket ownership/visibility or operator scope |
| `03c4fad:backend/users.py` | Effective module defaults/overrides, temporary view grants, explicit-denial treatment, Owner protection, module-view/action helpers; purchasing has additive action-specific rules | Do not equate module view with support action permission or extend legacy module CHECK lists casually; support owns explicit capabilities |
| Migration 011 and `temporary_access.py` | Owner-issued membership-bound view grants, optional/default-off feature, bounded interval, revoke, SQL module helpers and audited service-role RPC | Ordinary tenant delegation remains separate; never issue a tenant role/membership to an operator or reuse this grant table for diagnostics |
| Migrations 003–005 | Membership tenant validation; `business_access_audit`; owner-protected privileged access mutations and invitation audit in the same transaction | Reuse atomic audit principles, not support content in the existing access log |
| Migration 012 / `backend/audit_logs.py` at `03c4fad` | `business_audit_events` with entity/action/details; database triggers write transactional history. API Owner-only plus administration-view gate, bounded pagination and changed-field-only projection with fixed entity-type list | Dedicated support events needed for internal/customer visibility and operator identities; no support payload snapshots in broadly readable ERP audit. Existing API cannot automatically display new support types |
| Existing direct Supabase access | RLS/table/function grants are an independent boundary; service credentials bypass ordinary RLS | API-only tenant checks are insufficient. Support broker uses a narrowly scoped DB identity and fixed functions, not general service-role data access |

No `backend/permissions.py` exists at `03c4fad`; permission contracts live in `users.py` and SQL helpers. Do not invent a centralized resolver file as an existing dependency. Account-wide profiles are not a safe source of tenant-managed support identity fields; store only the verified actor reference needed, not duplicated customer directories.

## Read-only current documentation/dependency review

Reviewed Codex 1's `AGENTS.md`, root handover, autonomous progress note, database architecture/test registers, roadmap, current decisions and Milestone 2 amendment; earlier assignment also reviewed all six registers and founding-partner direction. These are working-tree evidence, some untracked or modified, not all present at HEAD. Historical handover/progress still says Stage 2 design-only; Owner clarification controls.

| Uncommitted dependency observed | Treatment |
|---|---|
| `202611100038_stock_locations_and_transfers.sql`, `202611100039_location_aware_stock_reservations.sql` | Newer location contracts absent at `03c4fad`; no runtime or integration claim here |
| `202611100040_stocktake_creation_serialization.sql` | Occupied candidate migration identifier; do not reserve it for support |
| `202611100041_variant_inventory_tracking.sql` | Active Stage 2 identity work; diagnostic resource contracts must wait for final baseline |
| `202611100042_stocktake_templates_and_workflow.sql`, `202611100043_stocktake_workflow_rpcs.sql` | Active Stage 2 workflows/RPCs; do not use earlier proposed numbering or freeze a diagnostic adapter against drafts |
| Modified `backend/inventory.py`, frontend Stock Control/app, associated tests and current registers | Codex 1 owns these surfaces; support shell mount and any stocktake diagnostic adapter need later contract review |
| Codex 2 pilot-readiness docs | Local tests do not establish hosted Auth/PostgREST, final cross-tenant transfer or new support coverage; request later adapters rather than editing accelerator files |

No active Stage 2 file was copied or executed. Support ticket implementation can be decoupled from stocktake internals; diagnosis starts with synthetic reproduction and sanitized release/correlation IDs. Exact new stocktake API paths and response fields are deliberately not an approved dependency until committed and reviewed.

## Specification package

| Document | Purpose |
|---|---|
| [DATABASE_SPECIFICATION.md](DATABASE_SPECIFICATION.md) | Tables, keys, lifecycle, RLS, transactions, storage/outbox contracts |
| [API_AND_UI_SPECIFICATION.md](API_AND_UI_SPECIFICATION.md) | FastAPI routes, payloads/errors and tenant/operator components |
| [OPERATOR_DIAGNOSTIC_SPECIFICATION.md](OPERATOR_DIAGNOSTIC_SPECIFICATION.md) | Operator authentication/capabilities and separate consent broker |
| [ACCEPTANCE_TEST_SPECIFICATION.md](ACCEPTANCE_TEST_SPECIFICATION.md) | Automated API/database/browser/security/concurrency cases and release evidence |
| [SERVICE_OPTIONS_AND_COSTS.md](SERVICE_OPTIONS_AND_COSTS.md) | Monitoring/backup options, indicative cost model and verification caveats |
| [INTEGRATION_PACKAGE.md](INTEGRATION_PACKAGE.md) | Future file/migration inventory, phases, decisions and next authorization |
| [ADMINISTRATION_SUPPORT_READINESS.md](ADMINISTRATION_SUPPORT_READINESS.md) | Administration-first onboarding workflow, article taxonomy, safe diagnostics, operations gates and proposed Owner defaults |

The Assignment 1 documents remain the architecture history; these additive specifications refine implementation details. No unresolved SO decision is approved by either package. Recommended pilot reduction: text tickets, requester/Owner visibility, assigned operator queue/private notes, reviewed knowledge articles and manual closure; attachments and ERP diagnostics default off until their respective controls are accepted. Monitoring/incident/recovery readiness remains mandatory before external onboarding.

## Readiness conclusion

### Assignment 3 update — local synthetic MVP

Owner authorized bounded local synthetic development on Codex 3's isolated branch. The local MVP now exists in backend/support_app.py, tools/support/ and tests/fixtures/support/, with isolated tenant and operator UIs. It uses an ephemeral local PGlite fixture with only synthetic support tables; it has no ERP client, Supabase connection, real notification, attachment or diagnostic route. This is not a production integration or migration. Exact files and run results are in [MVP_HANDOVER.md](MVP_HANDOVER.md).

The Windows offline fixture now allows socket.connect/connect_ex only for calls whose immediate caller is the captured original socket.socketpair function, during that same thread-local construction scope, to loopback addresses. It closes the exception in finally; other internet and loopback connections raise. Focused socketpair and blocked-connect tests pass. The API/browser fixtures permit testclient only when SUPPORT_LOCAL_ENABLED=1, and the actual server binds to 127.0.0.1. These test exceptions do not authorize outbound service access.

Local tests cover support API/database/browser behavior. Security evidence is limited to the synthetic fixture's contracts; its HMAC tokens and process-local SQL role adapter are deliberately non-production. Production verifier, platform operator provisioning, Core RLS, hosted storage, rate limits, operational audit, object durability, migration allocation and external isolation remain integration/release requirements. The local MVP is ready for **integration review only**, not production use or real tenant onboarding.

### Current local integration-readiness pass

The MVP now also includes fixture-backed published help articles and lead-managed announcements. Full current backend, database, frontend build/lint and local browser results are recorded in [MVP_HANDOVER.md](MVP_HANDOVER.md). Migration inventory, required future contracts and the consent boundary are recorded in [LOCAL_INTEGRATION_READINESS.md](LOCAL_INTEGRATION_READINESS.md). The Codex 1 worktree at `codex/market-event-pos` was subsequently inspected read-only: migrations 038–048 are uncommitted, 044–048 are untracked, and their current filenames/content were reviewed. Treat 040–048 as unavailable; Support migration number remains unallocated. No other-worktree changes or Core integration were made.

### Read-only Core integration review

The historical Core comparison and 17 November revalidation are documented in [CORE_INTEGRATION_REVIEW.md](CORE_INTEGRATION_REVIEW.md). The Task Board's current reviewed base is `19c8c3f`; its tenant JWT/active-membership contract remains provisional for later Support integration. Draft PR #32 at `03c4fad` remains blocked on the migration-037 legacy-history issue; Codex 1 migrations 038–048 remain unpublished. Support's migration version is unallocated. No Codex 1/2 source or migration was changed, no support migration was created or applied, and no Core integration was performed. The local synthetic Support package is being published for independent source review only; this is not QA acceptance, integration or production readiness.
