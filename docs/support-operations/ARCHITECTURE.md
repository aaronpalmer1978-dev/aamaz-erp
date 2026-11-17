# MarketNexa support and operations architecture

Design date: 10 November 2026 (Australia/Perth). **Planned; documentation only.** No support feature, account, migration, provider connection or operating service is created by this package.

## Authority and evidence

The assignment approves the hybrid direction: in-app support, a separate operator console and technical operations; separate platform roles; no automatic operator access to tenant business records; explicit, consent-based, time-limited, least-privilege audited exceptional access. Detailed controls below are proposed engineering contracts. Policy choices are tracked in [DECISIONS_REQUIRED.md](DECISIONS_REQUIRED.md); recommendations are not approvals.

## Permanent platform and tenant identity boundary

MarketNexa is the universal multi-business ERP platform. AAMAZ Creations is its founding business and first pilot tenant, using the same authentication, tenant isolation, permissions, configuration and product architecture as every other business. AAMAZ's 3D printing, filament costing, GBM tokens, Cricut products, business printing and market-stall workflows are tenant-specific requirements or optional configurable capabilities; they are not mandatory platform concepts, global defaults or reasons for privileged access. Do not hardcode AAMAZ identity, business settings, tax/currency values, roles, module grants, workflow bypasses or operator exceptions into Support.

Smiddy's 3D Prints is a proposed independent second pilot, not an AAMAZ branch or subsidiary. It has no active tenant/account in this support plan. No account creation, data access or onboarding is implied. An eventual onboarding requires its own Owner authorization and separate business identity, users, permissions, settings, records and support scope.

Platform identity and tenant presentation are distinct: present MarketNexa with the approved platform brand/logo, and show the currently selected business's own name/logo only within its authorized tenant context. Generic support articles and notices use tenant-neutral terminology; a business-specific guide or configuration is explicitly scoped and permission-checked. Use configurable modules and business settings for country, units, currency, tax, documents and branding. Preserve the support security boundary: no tenant-to-tenant visibility and no operator access to business data without a separately approved, exact, audited capability. This is permanent development guidance, not authorization to redesign or change code at this checkpoint.

Workstream isolation was verified in the original Codex 3 checkout on branch `codex/support-operations`. Codex 1 and Codex 2 used separate worktrees; this Support design did not modify either workstream. The current publication package is prepared from the shared reviewed base in a separate Codex 3 worktree.

This older checkout contains the authentication/settings/users foundation and six migration files, not the active Stage 2 implementation. Read-only evidence from Codex 1 includes root `AGENTS.md`, `MARKETNEXA_CODEX_HANDOVER.md`, approved requirements/amendment, decision register, founding-partner plan and six development registers (roadmap, module matrix, business rules, database architecture, legacy migration matrix, test/acceptance). Codex 2's uncommitted coordination and pilot-readiness records were inspected read-only. No applicable AGENTS.md exists in this checkout or the checked ancestor locations. The other worktree's guidance informs this design; the assignment's explicit boundary takes precedence over its general instruction to update canonical registers/root handover.

Current Owner instruction that Codex 1 is implementing Stage 2 supersedes historical documents calling it design-only. Older records also contain superseded open business decisions. Use current approved classification: AAMAZ recovery **targets** are 24-hour RPO/RTO, quarterly restore tests, annual comprehensive exercise and 12 weekly/12 monthly/7 annual backups. Hosting/provider/cost/capability remain unresolved D-12 matters. Founding Partner licence architecture is approved direction; Smiddy's has no active tenant or individual agreement. Support scope, staffing and service levels are not thereby approved.

## Three connected systems

| System | Responsibility | Boundary |
|---|---|---|
| In-app Help & Support | Search FAQs/knowledge base; submit support, bug or feature tickets; replies, safe attachments, history, release and maintenance notices | Current tenant and verified user context; tenant-visible messages only |
| MarketNexa Operator Console | Triage, assignment, onboarding checklist, tenant lifecycle metadata, incidents, releases, feedback and service health | Separate operator identity/authorization; no business ledger, inventory or customer-record browser |
| Technical operations | Telemetry, alerts, incident command, backup verification, restore drills, release/rollback | Sanitized signals; infrastructure privileges distinct from support roles |

Recommend a small native ticket domain integrated with the existing FastAPI/PostgreSQL foundation, a separately routed/deployed operator frontend with a separate API audience, and established external telemetry/status tooling. Do not fork MarketNexa or build a custom monitoring stack. A hosted helpdesk remains an alternative after data-residency, API, isolation, export and cost review. Native MVP avoids copying ERP context into a second customer directory, but creates an explicit maintenance obligation; revisit build-versus-buy before implementation.

Help & Support belongs to Core, not unassigned Module 8. Keep support available for access/recovery questions independently of optional ERP modules and billing. Suspended/inactive accounts need a separately verified out-of-app recovery channel; never bypass membership checks to expose their ticket history. Its identity and entitlement policy requires approval.

## Dependency map and integration contracts

```mermaid
flowchart LR
  UI[Existing React tenant shell] --> Help[Help and Support]
  Auth[Core Auth and memberships] --> API[Support API]
  Help --> API
  API --> DB[Tenant-scoped ticket store and RLS]
  API --> Files[Private attachment quarantine]
  API --> Outbox[Transactional notification outbox]
  Operators[Separate operator console and MFA] --> OpsAPI[Operator API and permission checks]
  OpsAPI --> DB
  OpsAPI --> Grants[Consent and expiring support grants]
  Grants --> Broker[Scoped read-only diagnostic broker]
  Broker --> ERP[Existing tenant-authorized ERP read services]
  DB --> Audit[Protected append-only audit]
  ERP --> Signals[Redacted telemetry]
  Signals --> Alerts[External alerting and incident response]
  Alerts --> Status[Independent public status page]
  OpsAPI --> Dev[Sanitized development issue adapter]
  Release[Existing release process] --> Notices[Reviewed releases and maintenance]
```

| Existing surface | Future integration | Dependency/conflict protection |
|---|---|---|
| `frontend/src/App.tsx`, AuthGate and tenant selection | Help entry; tenant-aware history; notification badges | Do not implement against this stale shell; Codex 1 owns UI and business-switching behavior |
| `backend/auth.py` and current effective-permission resolver | Verify JWT, active user/business/membership on every request | Reconcile newer temporary grants and current permission model; no generic operator-to-tenant role mapping |
| Existing business UUID/membership schema | Foreign keys and live authorization | Tenant ID derives from authorized context; display SKU/name never identifies tenant ownership |
| FastAPI router and SQL/RLS/RPC conventions | Separate ticket/operator resources | Future additive migrations; reserve numbers only at integration, never assume 040–043 remain available |
| Mod 1 inventory / Mod 2 transactions / Mod 6 accounting | Optional scoped diagnostics and sanitized links | Read-only, no support-triggered stock, tax, financial or correction posting |
| Core audit and temporary permissions | Shared event conventions; separate support-access grant domain | Do not reuse staff role elevation as operator consent; audit schema compatibility requires review |
| Codex 2 accelerator/readiness | Future tenant/API/storage/concurrency acceptance evidence | Request adapters after final committed contracts; do not change its harness or claim its tests validate support |

## Proposed logical data model

All domain names are conceptual, not migration instructions. Use UUID primary keys, UTC timestamps, explicit versions and tenant-scoped composite foreign keys. Reject a child whose `(tenant_id, parent_id)` does not match its parent even through privileged code.

| Entity | Minimum contract |
|---|---|
| Ticket | tenant, requester, type, category, customer impact, requested and triaged priority, status, assignee/team, version, timestamps, resolution code |
| Message | tenant/ticket, author principal/type, immutable visibility `customer` or `internal`, body, created time, correction/redaction event |
| Attachment | tenant/ticket/message, opaque object key, original filename as untrusted metadata, MIME/size/hash, scan state, uploader, deletion state |
| Ticket event | tenant/ticket, actor, action, previous/new safe metadata, correlation ID, timestamp; append-only |
| Operator and assignment | independent operator principal, scoped capabilities/team, activation/revocation; never a tenant membership |
| Support-access request/grant | tenant/ticket, requesting operator, consenting Owner, exact resource/action allowlist, purpose, start/end, revocation, policy version |
| Incident and ticket link | platform incident; many ticket links each tenant-scoped; separate public summary from restricted investigation |
| Onboarding record | prospective/active tenant reference, checklist evidence and approvals; proposed partner does not imply a created tenant |
| Release / maintenance / article | version, audience, draft/review/published state, author/reviewer, publication window, rollback/correction history |
| Feedback / development link | tenant-private source, sanitized external reference, product review disposition; no copied business records |
| Notification outbox | tenant/recipient/channel, event ID, deduplication key, attempts, delivery outcome; atomic with the domain event |

Assignment and status changes use optimistic version checks; mutation plus audit plus outbox commits atomically. Client retry keys are scoped to tenant, actor and operation, with payload hashes; same key/different payload conflicts. Ticket creation survives notification-provider failure; delivery retries with capped backoff and dead-letter visibility. Authorization is rechecked at delivery, not frozen at enqueue. Do not send an internal note to a tenant through templates, exports, search, analytics or error payloads.

The operator console exposes minimal tenant status metadata and readiness checklists. Business activation/suspension must use the future approved lifecycle command, separate permission, reason and audit; support assignment alone cannot activate an account, alter subscriptions or provision a partner.

## Acceptance boundary

This package is a design, not runtime evidence. Future acceptance requires direct API, database/RLS, private storage, hosted Auth/PostgREST and real browser tests, plus independent-session concurrency and recovery exercises. See [ROLES_AND_SECURITY.md](ROLES_AND_SECURITY.md), [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) and [PILOT_SUPPORT_PLAN.md](PILOT_SUPPORT_PLAN.md).
