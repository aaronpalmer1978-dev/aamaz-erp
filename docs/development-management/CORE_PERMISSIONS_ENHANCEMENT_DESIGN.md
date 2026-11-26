# Core Permissions Enhancement — requirements and design proposal

**Status:** Owner-authorized design initiation only (Issue #34 comment [#7183040236](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183040236)); no runtime implementation authority is implied. Owner review is required before changing defaults, role rules, or adding permission-grant behavior. This proposal is not the authoritative approved policy.

**Scope owner:** C7 requirements/design. C1 retains its active Package A work and owns shared Core implementation/integration when separately sequenced. This design does not interrupt or duplicate C1's claim.

## Evidence and classifications

| Classification | Evidence / treatment |
|---|---|
| Owner-approved invariant/policy | Owner authority and tenant isolation are protected; module entitlement is distinct from user permissions; deny-by-default at API/database boundaries; audit and financial/stock safeguards remain. Stocktake policy below is unchanged. |
| Previously discussed / current source behavior | `backend/users.py` defines six roles (`owner`, `admin`, `manager`, `staff`, `accountant`, `read_only`), ten module keys and action flags; individual membership overrides exist. These defaults and override semantics are implementation evidence, not a complete Owner-approved MarketNexa matrix. |
| Technical specification outstanding | Effective-permission precedence, server/database/RLS parity, revocation propagation, event history, migration compatibility, cache behavior, and complete action-to-resource mapping require a reviewed contract and implementation evidence. |
| Owner decision required | Proposed defaults and configurable actions below, override precedence, temporary-grant scope/duration, warning/confirmation triggers, protected-action boundaries and application timing of changes. |
| Professional approval required | Existing accountant/legal gates for financial/tax/valuation actions remain; this permissions design cannot grant authority to bypass them. |
| Implementation/QA blocker | Temporary access is feature-flagged off and its SQL remains proposal-only. It is not currently complete authorization; API/RLS gaps in `docs/TEMPORARY_ACCESS_REVIEW.md` remain blockers. |
| Future / unassigned | Module 8 is an unassigned candidate. It has no permission model or package entitlement in this proposal. |

## Source baseline reviewed

- `docs/ERP_MODULE_ARCHITECTURE.md` (Core and Modules 1–7 scope; Module 8 candidate only).
- `docs/TEMPORARY_ACCESS_REVIEW.md`, `docs/proposals/202611060011_temporary_access.sql` (proposal only; not installed/run), `backend/temporary_access.py`, `backend/users.py`.
- `docs/BUSINESS_RULES_REGISTER.md`, `docs/requirements/DECISIONS_REQUIRED.md` (including D-08, D-18, D-30 and financial safeguards).
- `backend/auth.py`, `supabase/migrations/202611060003_users_permissions.sql` and current permission UI references (technical baseline; not an approval source).
- Issue #34 comments [#7182999526](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182999526), [#7182994970](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182994970), [#7183008828](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183008828), and [#7183040236](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183040236).

No complete historical conversation beyond the linked/documented records was assumed. Where the registers say a rule is open, this design leaves it open.

## Existing roles and defaults — evidence, not universal approval

Current source role visibility (`ROLE_DEFAULTS`) is:

| Role | Current visible modules |
|---|---|
| Owner | All current module keys; resolver restores Owner defaults so Owner cannot be locked out. |
| Admin | All current module keys. |
| Manager | Dashboard, Sales/Markets, Production, Inventory/Products, Business Intelligence, Roster. |
| Staff | Dashboard, Sales/Markets, Production, Inventory/Products, Roster, Business Configuration. |
| Accountant | Dashboard, Finance/Accounting, Sales/Markets, Business Configuration. |
| Read-only | Dashboard. |

`default_permissions` currently grants non-Owner view only, except Admin can edit Business Configuration; Owner gets the listed action flags. `business_member_permissions` is applied differently by module: most overrides replace action flags, while Purchasing overrides are additive and approval is constrained. This inconsistency is a technical specification gap, not a settled precedence policy. Module keys are not subscription entitlements. Current temporary grants add view only, are disabled by default, and must not override an explicit permanent view denial.

## Consolidated module/action matrix

The “recommended default” column is a least-privilege proposal for Owner review. It preserves known Owner-approved rules and does not claim the other role defaults are approved. “Owner-configurable” means a proposed capability boundary; protected constraints and separately gated effects cannot be overridden. Every effective grant must remain tenant- and entitlement-scoped.

| Scope | Recommended default (proposed) | Owner-configurable permissions (proposed eligible actions) | Protected / separately gated actions |
|---|---|---|---|
| Core identity, tenant, membership, permissions, audit, configuration | Owner full authority; other roles view only the minimum profile/business context required. | Invite/manage members; edit ordinary tenant settings; manage eligible grants/overrides. | Tenant boundary, identity/authentication, Owner authority, audit integrity, service secrets, entitlement boundary and deny-by-default cannot be waived. Permission administration stays Owner-only unless Owner explicitly approves a constrained delegate model. |
| Module 1 — Production & Inventory | Role-specific view; no write by default beyond existing approved workflows. | Catalogue, recipes/BOM, cost estimates, units, stock views, plans, non-posting corrections and operational actions, each separately classified. | Physical stock effects require approved workflow, authorization, atomic audit, idempotency and linked correction. No negative stock; no permission may authorize valuation/accounting posting without applicable approvals. |
| Module 2 — POS & Business Transactions | View / draft-entry by assigned operational role only; posting disabled absent approved gates. | Events, bookings, reservations, sales entry, order, invoice, payment-status and purchase/receipt actions as separately modeled. | Tender capture, stock deduction, refund/return, receipt exceptions, bank reconciliation or financial posting remain subject to existing policy, separation and implementation gates. Stocktake rule is fixed below. |
| Module 3 — Production Automation | View only by default; equipment/queue is optional and tenant-configurable. | Job preparation, scheduling, dispatch and retry-draft actions may be considered per role. | Physical equipment start, commitment override and stock consumption/output need their approved controls; no permission grants unsafe machine operation. |
| Module 4 — Social Intelligence & Trends | View analyzed, permitted data; no external import/connectors by default. | Import, review/attribute, analyze, export and campaign actions may be separately granted. | Private messages/contact data excluded by approved policy; raw source retention and access rules remain; no insights directly create sales, stock, PO, jobs or journals. |
| Module 5 — Purchasing Automation | View suggestions; draft recommendations only. | Generate/edit purchase recommendations and drafts. | Mod 5 cannot create a second purchasing ledger or bypass Mod 2 PO/receipt authority. No automatic order or payment. |
| Module 6 — Accounting | Accountant/Owner view by default; operational users do not receive journals/posting by role default. | Prepare/review drafts and reports according to accountant-approved policy. | Posting, period close, valuation/COGS, corrections and financial controls remain gated by approved accountant policy, audit and segregation. |
| Module 7 — GST & BAS | View/preparation only for authorized accounting roles. | Prepare/reconcile/export drafts under tenant and professional rules. | Filing/submission, tax treatment and live financial posting require applicable Owner and professional approval. |
| Module 8 — Administration & Workspace candidate | No default access/model; unassigned. | None until module is assigned and specified. | No implied module entitlement or permission from this design. |

### Approved stocktake permissions preserved

Owner Option A [Issue #34 #7182999526](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182999526) resolves the existing creation question: Owner/Admin alone create sessions; authorized Staff may count/save and submit; Owner/Admin review, approve, post, reject/return and create linked corrections. Preserve D-08 variance comment/classification and one-effect rule, D-30 location/transfer policy, tenant/location isolation, audit, idempotency, rollback and negative-stock controls. No matrix default or override can relax those protections. Any replacement requires a separate explicit Owner policy approval.

## Recommended resolution model (proposal; Owner decision required)

1. Evaluate active tenant membership and current session, then module entitlement; lack of either denies access.
2. Start with Owner-approved role defaults for each module/action.
3. Apply an explicit per-member override only for actions designated eligible by Owner policy. Recommend explicit deny to take precedence over all grants; Owner must approve the exact precedence and whether any narrowly protected action can ever be delegated.
4. Apply only eligible, active, in-window temporary grants after permanent policy; recommend temporary access cannot override explicit denies, protected constraints, entitlement or policy gates. Existing temporary-access prototype is view-only and permanent deny wins for `can_view`.
5. Enforce the same result in UI, API, RPC and database/RLS. UI visibility is never authorization. Fail closed on inconsistent/missing policy or entitlement evidence.
6. Preserve Owner access against self-lockout; no grant can confer Owner identity or cross-tenant access.

This ordering is a design recommendation, not currently consistent across existing module implementations, and therefore must not be represented as a shipped contract.

## Grant lifecycle, impact and audit requirements

- **Preview:** before saving a role-default change, member override or temporary grant, show the affected tenant/module/actions and members, prior-to-new effective access, inherited vs direct source, entitlement limits, protected denials and any impacted work. The preview must be calculated by the server from the same policy evaluator used for authorization.
- **Warnings/confirmation:** explain material loss or expansion of access and identify sensitive actions. Require deliberate confirmation for security/financial/stock authority changes. Exact trigger list, confirmation strength, possible second approval and impact thresholds require Owner approval; do not invent them here.
- **Start/expiry:** represent scheduled grants with timezone-aware start and expiry; only active membership and entitlement can yield access. Existing prototype uses `starts_at <= now < expires_at`, requires reason, and caps at 30 days; that cap is implementation evidence/proposal, not settled policy. Store instants consistently (recommend UTC) and render tenant-local time, subject to contract review.
- **Immediate revocation:** revoke must take effect on the next server-side authorization evaluation and invalidate any permission cache/session-derived claim. Exact latency/SLA, active-request behavior and failure semantics require technical specification. Revocation must not delete history.
- **Lifecycle changes:** define cancellation before start, expiry, overlap, repeated grants, role change, member suspension/removal, tenant switch and actor deletion. Current review identified unresolved restoration/overlap and SQL audit-FK issues; fail closed until resolved.
- **Audit:** transactionally record actor, target membership, tenant, action/module, before/after effective access, grant source, reason, start/expiry, creation/change/revoke times and result/correlation ID. Preserve immutable history; avoid credentials or unnecessary personal data. Retention/deletion policy follows existing legal/accountant gates.
- **Restore defaults:** Owner-confirmed operation resets only the selected role's configurable defaults; must preview affected members and preserve protected constraints, explicit individual overrides (unless separately chosen), and audit. Whether restore also clears overrides is an Owner decision.

## Enforcement and compatibility design requirements

- One shared, versioned permission contract must map module/action identifiers to resource/API operations. Unknown, absent, malformed or stale grants deny access.
- Apply tenant, active-member, role, override, grant-window, entitlement, resource ownership and protected-action checks server-side before reads/writes; mirror rules in database/RLS/RPC so direct API calls cannot bypass UI/API checks.
- Avoid permission decisions based on displayed SKU/module labels or client state. Never trust a preview response as authorization.
- Temporary grants stay off until schema/RPC privilege, RLS, API parity, concurrency, revocation and audit behavior pass isolated tests and activation is separately authorized. Do not install `docs/proposals/202611060011_temporary_access.sql` by implication.
- Migration planning must be forward-only and compatible with existing callable contracts. Do not edit historical migrations or change migration 050 in this design task. Preserve old role behavior until a separately approved, tested migration/rollout is ready.
- No hosted/live access or production permissions changes are in scope.

## Grouped Owner decisions for review

These are proposals to bundle for Owner review; no new policy is active until the Owner responds.

| Request | Consolidated question | Recommendation / safe hold |
|---|---|---|
| PERM-01 — defaults and role configurability | Approve the role taxonomy and initial per-module/action defaults, including whether existing `ROLE_DEFAULTS` are adopted, changed or replaced, and which ordinary actions tenant Owners may configure? | Use least privilege and preserve currently approved action rules; keep existing source behavior and do not expand grants pending decision. |
| PERM-02 — individual override and protected authority | Approve grant/deny precedence, eligible actions for individual overrides, delegation of permission administration, and protected actions/invariants? | Explicit deny wins; Owner identity, tenant isolation, entitlements, audit, stocktake final authority and financial/security gates remain protected. Keep permission management Owner-only. |
| PERM-03 — temporary/scheduled grants | Approve whether grants remain view-only or may cover selected actions; eligible actors/targets, max duration, overlapping grants, reason requirements, timezone display, expiry/revocation lifecycle and interaction with role changes/suspension? | Retain default-off, view-only prototype constraints; explicit deny and all protected restrictions win; no activation until technical/security gates pass. Do not treat 30-day cap as approved. |
| PERM-04 — impact warnings and confirmation | Approve which access increases/removals are sensitive, warning details, confirmation method, second-approver rules/thresholds and whether change takes effect immediately or after review? | Preview exact effective impact and require confirmation for security/financial/stock-sensitive grants; leave trigger set and thresholds unset until Owner decides. |
| PERM-05 — lifecycle/audit/restore | Approve audit retention and actor-deletion treatment, restore-default handling of individual overrides, revocation timing expectations and treatment of in-flight requests? | Immutable auditable history; revoke before next authorization evaluation; restore defaults preserves overrides unless expressly selected; technical SLA and legal retention remain open. |

## Technical prerequisites and independent C6 security plan

Before runtime work is proposed for separate authorization: (1) C1/contract owner defines stable action vocabulary and compatibility with existing `module_key`/role/RPC contracts; (2) resolve the API vs RLS temporary-access mismatch, global-profile behavior, grant overlap/role-change/suspension behavior, SQL policy mismatch, revoker deletion/audit constraint, and concurrency/error handling documented in `TEMPORARY_ACCESS_REVIEW.md`; (3) establish entitlement checks at API and DB; (4) specify cache/session invalidation and audit transaction boundary; (5) plan additive forward-only migrations without changing historical files or active Package A migration 050; (6) obtain Owner decisions above and any accountant/legal approvals applicable to finance/tax actions.

C6's later independent plan should test default and override matrix parity; denied direct REST/RPC calls and cross-tenant attempts; inactive/suspended memberships; entitlement-disabled modules; every protected action; start boundary, expiry boundary, timezone and malformed grants; revocation during active/scheduled access and cache invalidation; explicit-deny precedence; role/override changes; concurrent grant/revoke/use; audit atomicity/privacy/rollback; Owner self-lockout prevention; restore-default effects; and regression of Owner Option A stocktake roles. Use synthetic tenants and isolated disposable databases; separately report mocked/PGlite, real PostgreSQL concurrency and any hosted coverage. QA acceptance remains C6-only.

## Package A reconciliation — separate from permissions design

- Owner Option A in Issue #34 #7182999526 **resolves** the stocktake-session creation policy question raised in #7182967103. C1 should attach the approval and a formal CDR ID to the existing request; do not create a duplicate or reopen the policy.
- C6 comment #7182994970 is an **early source/synthetic security PASS** on PR #97 exact head `13f7ef42071bf478106a77586fb6e54abffff4b9`, with PR #84 `f212d7320c3490d0e4dec9fc1599f66e49a03081` as an isolated unmerged overlay. It supersedes the older pending-policy interpretation in C6 clarification #7183008828 only as to the Owner decision. It is not full QA-06 or connected acceptance.
- Remaining Package A prerequisites: C1 must synchronize the CDR record; C5 must rebase/sync PR #99 from old #97 base only under the existing coordination; C6 exact-head follow-up must verify the updated combined source and any overlay applicability; real PostgreSQL concurrency; connected FastAPI/Auth/PostgREST/RLS checks under distinct identities; tenant/location authorization parity; stock-effect rollback/idempotency and audit evidence; combined ordered source/integration review and full QA-06. Migration 049 remains excluded. No persistent stock effect, hosted check, merge or deployment is authorized by the scoped PASS.

## Status and limits

This is a requirements/design package prepared under Owner-authorized design initiation. It does not approve any proposed default, alter D-08/D-18/D-30, establish runtime behavior, enable temporary access, satisfy Package A integration, change migration 050, or authorize implementation, merge, deployment or hosted/live access. Preserve this document as a proposal until Owner review and subsequent explicit implementation authorization.
