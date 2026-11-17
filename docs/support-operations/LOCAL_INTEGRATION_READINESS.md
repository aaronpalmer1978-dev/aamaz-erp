# Support MVP local integration readiness

**Updated:** 17 November 2026 (Australia/Perth)
**Branch:** `codex/support-operations-publish`; isolated publication package based on reviewed Core commit `19c8c3fa3b7591e613fe9e49e06feb8df8be4a4b`.
**Scope:** synthetic local development, read-only migration inventory and integration preparation. No support/Core integration or migration allocation is approved by this document.

## Current published baseline revalidation — 17 November 2026

The current Task Board and coordination guide identify `codex/market-event-pos` at `19c8c3f` as the reviewed shared development base. The Core auth contract remains: verify Supabase JWKS with RS256/ES256, configured issuer, `authenticated` audience and required JWT claims; use UUID `sub`; resolve active business membership and business server-side; bind business routes through `require_business_role`. This is the provisional tenant integration contract for Support and must be revalidated by Codex 1 during integration review.

Draft PR #32 (`03c4fadd`) is not merged or accepted as an integration baseline. It publishes the migration-037 milestone only; the Task Board records a synthetic legacy-history upgrade failure in the committed migration and a blocked independent-QA gate. Codex 1's 038–048 source remains unpublished and must not be consumed as an approved dependency. The local Support adapter in this package remains synthetic-only and does not use Core authentication, tenant tables, or database grants. It is not mountable into the ERP application.

## Current implementation boundary

The Support MVP is a standalone local FastAPI application, Vite support pages and disposable PGlite fixture. It covers tenant-owned tickets, requester/Owner visibility, assigned operator work, lead queue management, customer replies, private operator notes, transitions, retries, transactional fixture audit, help articles and lead-managed announcements. Tenant and operator tokens use distinct synthetic audiences. The fixture has support-only tables and no ERP client or production credentials. The pages are not mounted into the ERP shell; the operator demonstration is not a production security boundary.

Diagnostic grants, reads and consent are not implemented. Attachments, AI, real notifications, external messaging and billing remain absent. Tests verify diagnostic routes are absent/denied; they do not prove a positive consent workflow. This preserves the approved no-operator-default-access boundary. Do not infer authorization to add diagnostic routes from a successful ticket test.

## Read-only Core and migration compatibility findings

The historical contract comparison is in [CORE_INTEGRATION_REVIEW.md](CORE_INTEGRATION_REVIEW.md). It first compared committed Core checkpoint `6f1b7fed`; the addenda below record later read-only checks. The currently reviewed coordination base is `19c8c3f`; Codex 1's later migration/API work is not a reviewed committed integration baseline.

| Location inspected | Filename inventory exposed | Finding |
|---|---|---|
| Codex 1 local `codex/market-event-pos` worktree, observed HEAD `03c4fad` | Migrations 001–048; 038–048 were uncommitted and 044–048 untracked at the read-only inspection. | Dependency inventory only; not an accepted integration baseline. |
| Historical committed checkpoint `codex/development-accelerator` at `6f1b7fed` | Through `202611090037_shared_physical_inventory_identity.sql` | Earlier reference, superseded by the current Task Board's shared development base for auth review. |
| Older local `main` checkout | Partial legacy inventory | Not the current Core reference. |

Migration compatibility conclusion: do not create, rename, apply, or allocate a Support migration. Codex 1's current uncommitted inventory occupies 040–048. The inspected 044–048 changes are stocktake/inventory-only and add no `support_*` objects, so no direct Support object-name conflict was found. They remain uncommitted dependencies, not an approved integration baseline. Do not reference stocktake data/RPCs from Support or allocate 049. Revalidate all dependencies against an Owner-reviewed checkpoint and target migration ledger. This pass inspected the authorized files read-only and did not copy or modify Codex 1 work.

The inspected 044–048 files define stocktake/inventory-only structures and RPCs; no direct `support_*` collision was found. The review is static and does not replace full schema replay, migration-ledger validation or final checkpoint review. The local fixture uses its own `support_local` schema and is not an integration migration; its tables, functions, roles, seed IDs and SQL adapter are prototype-only.

### Migration review addendum (current Codex 1 working tree)

At the read-only inspection, Codex 1's local `codex/market-event-pos` tree had committed HEAD `03c4fad` and migrations through 048 visible; 038–048 were uncommitted and 044–048 were untracked. The latest Task Board continues to classify these changes as unpublished. This is dependency evidence only, not an accepted source baseline.

The inspected current contents are: `044_stocktake_stale_review_return` revises the v2 stocktake review RPC; `045_tracking_mode_conversion` adds immutable inventory tracking-conversion evidence and preview/convert RPCs; `046_posted_stocktake_corrections` adds three immutable stocktake correction tables, RLS and correction/posting audit RPCs; `047_stocktake_post_idempotency_serialization` wraps legacy/v2 posting commands with tenant-keyed advisory transaction locks; `048_stocktake_correction_lock_order` serializes correction creation after role/permission precheck. These files define no `support_*` objects, so no direct proposed Support object-name conflict was found. They remain uncommitted dependencies, not an approved integration baseline. Do not reference stocktake data/RPCs from Support or allocate 049. Revalidate against a reviewed Codex 1 checkpoint and target migration ledger.

## Integration contracts required

1. **Tenant identity:** future tenant routes must use the accepted Core JWT verifier and derive actor from verified `sub`. Revalidate issuer, audience, signature algorithm, live business and membership selection at the selected Core SHA. The current local HS256 tokens are test-only and must be removed from deployable paths.
2. **Tenant ownership:** establish `business_id` only from the active verified Core context; apply membership and ticket-visibility policy on every API request and in database policy. Use same-tenant composite references for tickets, messages and memberships. Never accept actor, requester, tenant or author fields from a client body.
3. **Operator trust:** create a separate platform-operator issuer/session, provisioning and revocation contract with explicit capabilities. A tenant role, support ticket, local operator token or ERP membership must not imply operator status. Operators receive support projections only; the database identity must have no ERP business table reads or writes.
4. **Private messages and audit:** use purpose-built customer and internal projections. Tenant APIs, counts, errors, logs, analytics and browser caches must exclude internal message bodies and operator-only events. Domain mutations and support audit commit atomically; audit failure rolls back the mutation. Keep support detail outside broadly readable ERP audit records.
5. **Core integration surfaces:** future changes likely touch additive support persistence/migration, fixed database commands and RLS/grants, FastAPI support router/repository/policy, main router/settings registration, frontend API client and tenant shell mount, a separate operator application/auth boundary, and API/database/browser regression tests. Exact paths must fit the reviewed Core repository structure; do not copy the local prototype wholesale.
6. **Consent:** if separately authorized, add consent only as a separate high-risk capability: named approver, purpose, exact immutable resource/field scope, tenant and ticket binding, fixed read-only broker, hard server-side expiry, revocation, no widening, and audit of request/decision/grant/each read/expiry/revoke. It must not reuse ordinary tenant temporary access or grant operators general ERP access. Every positive path must have a denial counterpart. This is a future contract, not present behavior.

### Codex 1 API/authentication contract observations

Read-only review of the Task Board's committed shared base `19c8c3f` and Codex 1 `backend/auth.py` found the current auth contract verifies Supabase JWKS with RS256/ES256, `authenticated` audience, configured issuer and required `exp/iat/sub/iss/aud`, then parses UUID `sub`. Business context is loaded from active memberships and active businesses; `require_business_role` binds the requested business path to that verified context. This is the current provisional tenant-auth reference for future Support integration. Inventory posting/API details in Codex 1's unmerged PR/dirty worktree are not an accepted Support dependency.

Support integration must reuse the current accepted tenant verifier/context, never local HS256 tokens or caller-supplied actor claims. Platform operators remain a separate trust domain and cannot inherit tenant roles or the inventory API. Codex 1 has no reviewed platform-operator support contract in this inspection. Support needs its own router/schema/RLS and dedicated command authorization; do not extend `inventory.py`, stocktake RPCs or stocktake idempotency keys for support.

## Security and workflow evidence

The current publication-branch revalidation passed 53 focused Core security + Support API tests, 9 synthetic database tests, one local browser journey, frontend build and lint; exact commands and scope are in [MVP_HANDOVER.md](MVP_HANDOVER.md). Coverage includes synthetic tenant separation, foreign tenant denial, requester/Owner visibility, operator assignment and role checks, private-note exclusion, ticket lifecycle, duplicate retry, invalid/expired/wrong-audience tokens, invalid references, audit writes and rollback, and published/draft help content. The browser uses loopback services only. The synthetic fixture is not evidence of hosted or Core-integrated behavior.

Consent evidence is intentionally limited to tests confirming no diagnostic API is exposed. Future positive consent tests must cover at least: non-Owner request/decision denied; fresh Owner approval tied to exact tenant/ticket/purpose/scope; altered or widened scope rejected; expired/revoked grant denies every read; ticket closure/reassignment/Owner loss revokes according to policy; repeated approval/revoke is idempotent; reads are individually audited; audit/storage failure fails closed; operator token still cannot query ERP directly. These tests require an approved consent policy and separately authorized implementation.

Local fixture/API results are not real PostgreSQL grant/RLS, concurrency, Core authentication, operator identity, service credential, or hosted integration proof. No test used real business records, hosted Supabase, external providers or production credentials. Full command evidence and current modified paths are in [MVP_HANDOVER.md](MVP_HANDOVER.md).

## Remaining Owner decisions and integration gates

- Name a reviewed, committed Codex 1 SHA and authoritative migration inventory/ledger that includes the reported 044–048 work.
- Approve production operator issuer, MFA/step-up, provisioning, capability matrix, revocation and session invalidation.
- Resolve tenant ticket visibility (requester/Owner/Admin/delegates, inactive or departed users) and operator queue/security-ticket scope.
- Keep diagnostic consent disabled until scope, authority, duration, revocation, read audit and incident break-glass policy are explicitly approved.
- Approve data retention, privacy deletion/holds, monitoring and incident responsibilities, provider/region/cost and support coverage before real support data or external pilot onboarding.

Recommended next step: a read-only contract checkpoint against the exact Codex 1 SHA that exposes migrations 044–048 and current API/auth contracts. After that review, record policy decisions and produce a file-level additive integration proposal. Core implementation remains a separate authorization gate. No commit, merge, push, deployment, hosted service or live data access was performed.
