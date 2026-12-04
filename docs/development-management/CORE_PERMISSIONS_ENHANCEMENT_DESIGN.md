# Core Permissions Enhancement — requirements and design proposal

**Status:** Owner approved PERM-01–05 in [Issue #34 comment #7183210356](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183210356). This document records those approved policies and proposes concrete defaults. The exact default matrix and the material choices listed in the single Owner packet below still require Owner confirmation. Technical specification input is requested from C1 at [Issue #34 #7183246393](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183246393); independent design review is requested from C6 at [Issue #34 #7183246976](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7183246976). No runtime implementation authority is implied.

**Scope owner:** C7 requirements/design. C1 retains its active Package A work and owns shared Core implementation/integration when separately sequenced. This design does not interrupt or duplicate C1's claim.

## Evidence and classifications

| Classification | Evidence / treatment |
|---|---|
| Owner-approved invariant/policy | Owner authority and tenant isolation are protected; module entitlement is distinct from user permissions; deny-by-default at API/database boundaries; audit and financial/stock safeguards remain. Stocktake policy below is unchanged. |
| Previously discussed / current source behavior | `backend/users.py` defines six roles (`owner`, `admin`, `manager`, `staff`, `accountant`, `read_only`), ten module keys and action flags; individual membership overrides exist. These defaults and override semantics are implementation evidence, not a complete Owner-approved MarketNexa matrix. |
| Technical specification outstanding | Effective-permission precedence, server/database/RLS parity, revocation propagation, event history, migration compatibility, cache behavior, and complete action-to-resource mapping require a reviewed contract and implementation evidence. |
| Owner-approved policy | Roles: Owner, Admin, Manager, Staff, Accountant, Read-only. MarketNexa supplies recommended defaults; Business Owners can customize eligible permissions by role and module. Owner may grant/deny eligible individual employee permissions; explicit denial overrides grants; permission administration stays Owner-only. Eligible temporary operational actions require reason, start and expiry; Owner selects expiry, automatic expiration and immediate revocation; no universal duration cap. Access changes explain gained/lost rights, affected employees and consequences; sensitive changes require extra confirmation and preserve current approvals. Auditable history is required. Restore recommended defaults without clearing individual overrides unless selected by Owner. |
| Owner decision required | Confirmation of the exact recommended action-level defaults; any exception to protected-action delegation; whether any sensitive permission change needs a second approver and the trigger conditions; legally appropriate audit retention/deletion policy. Bundle these in one Owner review. |
| Professional approval required | Existing accountant/legal gates for financial/tax/valuation actions remain; this permissions design cannot grant authority to bypass them. |
| Implementation/QA blocker | Temporary access is feature-flagged off and its SQL remains proposal-only. It is not currently complete authorization; API/RLS gaps in `docs/TEMPORARY_ACCESS_REVIEW.md` remain blockers. |
| Future / unassigned | Module 8 is an unassigned candidate. It has no permission model or package entitlement in this proposal. |

## Source baseline reviewed

- `docs/ERP_MODULE_ARCHITECTURE.md` (Core and Modules 1–7 scope; Module 8 candidate only).
- `docs/TEMPORARY_ACCESS_REVIEW.md`, `docs/proposals/202611060011_temporary_access.sql` (proposal only; not installed/run), `backend/temporary_access.py`, `backend/users.py`.
- `docs/BUSINESS_RULES_REGISTER.md`, `docs/requirements/DECISIONS_REQUIRED.md` (including D-08, D-18, D-30 and financial safeguards).
- Issue #34 security/entitlement approvals [#6995314903](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995314903) and [#6995374399](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-6995374399) (Workforce Management and Payroll & Wages are distinct entitlements; user permission never creates module entitlement).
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

Use `V` = view; `D` = create/edit non-posting drafts; `O` = ordinary operational action; `S` = submit to a separate review; `R` = review; `P` = post/irreversible effect; `—` = no recommended default. These are MarketNexa recommendations for Owner confirmation, not already approved role policy. **Every permission is also gated by active tenant membership, module entitlement and protected rules.** Explicit individual denial wins over any role or temporary grant. `P` actions have no general role default; where an existing policy explicitly assigns them, that policy governs.

| Module / function | Owner | Admin | Manager | Staff | Accountant | Read-only | Configurable eligible actions | Protected / separately gated |
|---|---|---|---|---|---|---|---|---|
| Core — ordinary business settings and membership directory | V,D,O | V,D,O (ordinary settings only) | V | V (minimum operational profile) | V | V (minimum assigned context) | Ordinary settings, invitation lifecycle, membership activation; never permission administration | Permission administration is Owner-only. Owner identity, auth/session, tenant boundary, entitlement catalogue, service secrets, audit controls and deny-by-default cannot be delegated or overridden. |
| M1 Production & Inventory — catalogue, units, recipes, costing estimates | V,D,O | V,D,O | V,D,O | V | V | V if assigned | Catalogue and estimate create/edit; never infer actual valuation | Tenant-configured units remain scoped. Stock effects, valuation, negative-stock denial and immutable movement history protected by their existing approvals. |
| M1 — plans, reservations, production operations | V,D,O,R | V,D,O,R | V,D,O,S | V (assigned tasks only) | V | V if assigned | Prepare/edit plans; submit where separate review exists; bounded operational actions | Actual input/output/consumption and corrections need authorized, audited, idempotent workflows. Physical machine start/commitment override separately gated. |
| M2 POS & Business Transactions — events, bookings, order/sale drafts and reconciliation drafts | V,D,O,R | V,D,O,R | V,D,O,S | V,D,O,S | V | V if assigned | Draft create/edit, operational entry and submission; separate tender/payment/posting gates | No role default for tender capture, refund, stock deduction, bank/GL posting. Existing event, return, receipt and accounting policies continue to govern. |
| M2 — stocktake | V,D,O,R | V,D,O,R | V | V,O,S only when authorized by tenant permission | V | V if assigned | Only the approved entry/submit grants, with role defaults pending confirmation | **Fixed by Option A:** Owner/Admin create, review, approve, post, reject/return and linked correction; authorized Staff count/save/submit. D-08 and D-30 apply. |
| M3 Production Automation — jobs, scheduling, equipment queue | V,D,O,R | V,D,O,R | V,D,O,S | V (assigned work) | V | V if assigned | Job preparation, schedule draft, retry draft and submit | Equipment dispatch/start, physical execution and commitment override require explicit workflow controls; equipment remains optional/configurable. |
| M4 Social Intelligence & Trends — permitted imports, analysis, attribution, campaigns | V,D,O,R | V,D,O,R | V,D,O | V (approved views) | V | Import, review/attribute, campaign draft and export may be role-configurable | Private messages/contact data excluded; raw data retention policy remains; insights cannot directly post business effects. External connectors need separate approval. |
| M5 Purchasing Automation — suggestions/drafts | V,D,O,R | V,D,O,R | V,D,O | V | V | Generate/edit recommendation and purchasing draft | Mod 5 cannot create/approve a second purchasing ledger; Mod 2 owns PO/receiving source transactions. No automatic order/payment. |
| M6 Accounting — accounts, reports and journal drafts | V,D,O,R | V (no default journal authority) | V (limited operational reports) | — | V,D,O,R (draft/preparation only) | Draft preparation/edit, review and reports per accountant-approved policy | Posting, valuation/COGS, correction, period close and external settlement remain disabled pending applicable professional and Owner gates. |
| M7 GST & BAS — code/report/reconciliation and BAS preparation | V,D,O,R | V | V (limited operational reports) | — | V,D,O,R (prepare/review drafts) | Draft preparation/reconciliation/export only where professional policy permits | Tax treatment, filing/submission and live posting require jurisdictional/accountant and Owner approvals. |
| Support & Operations — tenant-facing help, diagnostics and status | V,D,O,R | V,D,O (tenant administration only) | V (assigned business context) | V (self-service/support content) | V (no financial detail unless separately allowed) | V if assigned | Create/respond to support requests and view permitted status; operator actions only under separate operator identity | Support-operator authority is separate from tenant membership; no tenant role grants operator access to business records. Operator MFA, audit, least privilege, purpose limitation and data minimization remain required. Hosted/live diagnostics need separate approval. |
| Workforce Management — separate subscription entitlement | No action default until module scope and approved action catalogue are specified. | No action default | No action default | No action default | No action default | No action default | Owner-configurable only after module requirements define actions and data boundaries. | Separate entitlement; permission cannot create entitlement. Employment/privacy/legal constraints and payroll segregation apply. |
| Payroll & Wages — separate subscription entitlement | No action default until module scope and approved action catalogue are specified. | No action default | No action default | No action default | No action default | No action default | Owner-configurable only after module requirements and accountant/legal boundaries define actions. | Separate from Workforce Management; no role or bundle implicitly activates it. Pay calculation, approval, disbursement and tax/reporting remain professional and Owner gated. |
| M8 Administration & Workspace candidate | — | — | — | — | — | — | None until assigned/specified | No entitlement or permission implied. |

Recommended operational role posture across this matrix: Owner administers all eligible settings/grants; Admin performs ordinary operational administration but cannot alter permissions or cross protected gates; Manager prepares and submits operational work for review; Staff perform assigned/count-entry tasks and submit where specifically allowed; Accountant prepares/reviews financial drafts without default posting; Read-only views only explicitly assigned modules/data. Support & Operations operator identities use a separate boundary. Workforce Management and Payroll have no action defaults until their action catalogues are defined. The exact table is a proposed default set, not current implementation behavior.

### Action catalogue and recommended role eligibility

For each eligible module/action pair, Owner-configurable role settings should accept only the six approved roles. Recommended baseline follows this table; a dash means no default grant. An Owner may customize eligible entries but cannot make protected operations eligible through the settings UI.

| Action | Owner | Admin | Manager | Staff | Accountant | Read-only | Constraint |
|---|---|---|---|---|---|---|---|
| `view` | Yes | Yes | Only module rows/assignments above | Only module rows/assignments above | Accounting and assigned operational context | Assigned modules only | Field/resource privacy still applies; module view is not blanket data access. |
| `create_draft` / `edit_draft` | Yes | Yes for ordinary drafts | Yes for assigned operations | Only assigned entry workflows | Financial/tax draft preparation | No | Draft only; no stock, payment, tax or ledger effect unless a separate protected action passes. |
| `archive` / `delete_draft` | Yes | Ordinary reversible drafts | Only drafts they own/are assigned, if configured | No default | Own financial drafts, if configured | No | Posted/audited records are immutable; use linked correction. Permanent deletion of business history is protected. |
| `submit` | Yes | Yes | Yes for module workflow | Only where explicitly listed, including authorized stocktake submit | Submit prepared financial/tax draft for review | No | Submission is not approval or posting. |
| `approve` / `reject` | Yes | Only where approved module policy explicitly permits | No default | No | No general default | No | Owner/Admin final stocktake authority is fixed. Financial approval follows accountant/Owner policy. Preserve separation-of-duties rules. |
| `receive` | Yes | Only explicit Owner-granted/configured receiver where existing PO rule allows | No default | No default | No | No | Mod 2 owns receipt events; discrepancy approval/quarantine rules remain. |
| `reconcile` | Yes | Where policy permits | Draft reconciliation only | Enter evidence only if assigned | Prepare financial/tax reconciliation | No | No bank, tender, tax or ledger posting implicit in reconciliation. |
| `export` | Yes | No general default | No default | No | Reports/drafts if configured | No default | Minimize data; tenant boundary and permitted-field rules apply; external/social export separately gated. |
| `post` / `settle` / `file` / `dispatch` | No generic default | No generic default | No | No | No generic default | No | Each is a distinct protected action requiring existing policy, professional approval where applicable, and separate implementation/QA gate. Owner role alone does not bypass policy gates. |
| `manage_role_defaults`, `grant_override`, `revoke_grant`, `restore_defaults` | Yes | No | No | No | No | No | Owner-only by approved PERM-02; preview, sensitive confirmation and audit are mandatory. |
| `schedule_temporary_grant`, `expire_grant` | Yes | No | No | No | No | No | Owner creates grant; system expires at UTC expiry. Every grant has reason, start and expiry. |

Current source has coarse flags (`view/create/edit/delete/approve`, plus Purchasing `receive`). C1 must map this catalogue to API/RPC/resource actions and version/refine flags if required. Do not overload `create` or `approve` to imply an unlisted side effect.

### Approved stocktake permissions preserved

Owner Option A [Issue #34 #7182999526](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7182999526) resolves the existing creation question: Owner/Admin alone create sessions; authorized Staff may count/save and submit; Owner/Admin review, approve, post, reject/return and create linked corrections. Preserve D-08 variance comment/classification and one-effect rule, D-30 location/transfer policy, tenant/location isolation, audit, idempotency, rollback and negative-stock controls. No matrix default or override can relax those protections. Any replacement requires a separate explicit Owner policy approval.

## Effective-access precedence (approved policy plus technical design)

1. Authenticate request and bind it to an active membership in the requested tenant; otherwise deny.
2. Verify that the tenant currently holds entitlement to the requested module/action; otherwise deny. Entitlements and user permissions are independent required checks.
3. Apply protected-action constraints and approved business rules (including stocktake Option A, tenant isolation, financial safeguards and Owner-only permission administration). These cannot be bypassed by defaults or grants.
4. Resolve the selected role's current Owner-configurable module/action defaults.
5. Apply eligible per-member override; an explicit deny overrides role defaults and every temporary grant. An allow only grants an eligible action and never bypasses steps 1–3.
6. Apply eligible active temporary grants, constrained by membership, module entitlement and protected rules. A temporary grant cannot revive an explicit deny.
7. Enforce this same answer at every protected API/service/RPC/PostgREST/RLS boundary. The UI only reflects access and is not authoritative.
8. Preserve Owner access against self-lockout; no grant can confer Owner identity or cross-tenant access.

The precedence of explicit denial and Owner-only permission administration are Owner-approved. The technical authority for a single evaluator and exact request-time consistency is pending C1's contract and C6 review. Do not treat current source as implementing this model uniformly.

## Grant lifecycle, impact and audit requirements

- **Preview:** before saving a role-default change, member override or temporary grant, show the affected tenant/module/actions and members, prior-to-new effective access, inherited vs direct source, entitlement limits, protected denials and any impacted work. The preview must be calculated by the server from the same policy evaluator used for authorization.
- **Warnings/confirmation:** every save shows exact rights gained/lost, affected employees, scope, source/default being changed, operational consequences, entitlement/protected denials, effective-from time and impact on in-progress work where knowable. Mark a change sensitive when it expands permission administration, exposes financial/payroll or support-operator data, enables approve/post/export, or adds stock/equipment effects. Require additional explicit confirmation for sensitive changes while preserving existing action-specific approvals. A second approver is not assumed; its applicability/threshold is in the grouped Owner packet. Introduce no numeric impact threshold.
- **Start/expiry:** temporary grants may cover eligible operational actions, not only view. A grant requires reason, start date/time and expiry. Store instants in UTC and display in tenant-local time. The inclusive-start/exclusive-expiry interval is `starts_at <= now < expires_at`, consistent with the existing resolver. Owner chooses each expiry; there is no universal duration cap. Membership and entitlement are rechecked at use.
- **Immediate revocation:** Owner revocation is effective immediately and does not wait for the scheduled expiry. Proposed technical interpretation: once the revoke transaction commits, every subsequent authorization check denies that grant. Permission decisions should not be cached in long-lived tokens; if short-lived caching is unavoidable, C1 must specify invalidation/maximum stale period and C6 must test that revocation. Work already committed before revocation cannot be undone by revoking access; in-flight mutation behavior must be guarded at the transaction boundary and specified by C1.
- **Lifecycle changes:** overlapping grants are independent additive sources: expiry/revocation of one grant must not erase another valid grant, but explicit denial/protected restrictions win. A role change or suspension/removal disables incompatible grants; reactivation must not silently revive a grant whose lifecycle was terminated. A tenant switch never carries grants. Cancelling a scheduled grant revokes it before its start. C1 to specify transaction/locking representation; test each case.
- **Audit:** transactionally record actor and role, target membership, tenant, action/module, before/after effective access, inherited/direct/temporary source, reason, UTC start/expiry, created/changed/revoked/expired timestamp and actor, confirmation evidence, result/denial, correlation ID and policy version. Preserve immutable history; avoid credentials or unnecessary personal data. Retention duration and deletion/legal-hold rules remain under one Owner review with legal/accountant input as applicable.
- **Restore defaults:** Owner-confirmed operation resets only the selected role's configurable defaults; preview all affected members, differences and consequences; preserve protected constraints and individual overrides by default. Owner may explicitly select removal of individual overrides as a separate confirmed operation, with affected member listing and audit.

## Enforcement and compatibility design requirements

- One shared, versioned permission contract must map module/action identifiers to resource/API operations. Unknown, absent, malformed or stale grants deny access.
- Apply tenant, active-member, role, override, grant-window, entitlement, resource ownership and protected-action checks server-side before reads/writes; mirror rules in database/RLS/RPC so direct API calls cannot bypass UI/API checks.
- Avoid permission decisions based on displayed SKU/module labels or client state. Never trust a preview response as authorization.
- Temporary grants stay off until schema/RPC privilege, RLS, API parity, concurrency, revocation and audit behavior pass isolated tests and activation is separately authorized. Do not install `docs/proposals/202611060011_temporary_access.sql` by implication.
- Migration planning must be forward-only and compatible with existing callable contracts. Do not edit historical migrations or change migration 050 in this design task. Preserve old role behavior until a separately approved, tested migration/rollout is ready.
- No hosted/live access or production permissions changes are in scope.

## One consolidated Owner review — only unresolved business choices

PERM-01–05 are approved; do not reopen them. The following remaining choices are the only business decisions currently identified and should be presented together, after C1/C6 technical/design comments are incorporated. The action-level matrix above is a proposed MarketNexa default recommendation pending confirmation, not runtime authority.

| Owner packet item | Consolidated question | Safe hold |
|---|---|---|
| Confirm recommended action-level defaults | Approve or amend the proposed role × module/action matrix, including which operational actions have defaults versus require per-tenant configuration. | Keep current implementation behavior; do not silently expand an action grant or change a role default. |
| Protected-action delegation and sensitive confirmations | Confirm whether any proposed protected action is delegable at all, and define second-approver triggers/thresholds for high-impact permission changes. Existing Owner-only permissions administration and all approved stock/financial controls remain fixed. | No delegation beyond currently approved policy. Preserve existing approval requirements; extra second approver is not assumed. |
| Audit retention/legal treatment | Confirm audit retention duration and actor-deletion/legal-hold treatment with appropriate legal/accountant advice. | Preserve immutable records under existing retention behavior; do not delete or shorten history as part of implementation. |

No additional business-policy question is currently identified. Technical details are assigned to C1 and C6; missing implementation evidence remains a technical/QA gate, not an Owner decision.

## Technical prerequisites and independent C6 security plan

### Ownership and sequencing

| Work package | Responsible | Dependencies / limits |
|---|---|---|
| Requirements and policy-to-matrix package | C7 | Current design; no application implementation. Publish grouped Owner packet only after C1/C6 comments are folded in. |
| Shared versioned contract and compatibility | C1 (Core/API/database integration owner) | Preserve active Package A/B claims; do not edit migration 050 or historical migrations; specify changes separately; no implementation before Owner review and explicit implementation authorization. |
| Independent security design review and eventual QA | C6 | Review exact design head independently; later implementation QA must be on exact source heads and remains C6-only. No self-acceptance or authorization. |
| Module action mapping | Each module owner; coordinated by C1 | C2 Products/Services/Customers/Suppliers; C3 Support & Operations; C4 POS; C5 Inventory. Map only already-approved operations, identify missing route/action coverage; do not duplicate active claims. |
| Owner/professional review | Owner, with accountant/legal input for relevant financial/tax/retention questions | Confirms only the consolidated open business choices and later implementation authorization. |

### Technical prerequisites before runtime implementation

1. C1 confirms a canonical versioned action vocabulary/evaluator contract, current route/RPC/RLS map, fail-closed behavior and compatibility strategy. Request #7183246393 is awaiting response.
2. C1 resolves design details for UTC/tenant-local time, independent overlapping grants, role/membership lifecycle, revoke/cache/in-flight behavior, atomic audit and retention integration; C6 independently reviews the design. C6 request #7183246976 is pending exact-head review.
3. Complete entitlement × role × module × action enforcement inventory, including direct database/RLS/PostgREST and background/service paths; missing enforcement is a blocker.
4. Resolve the specific existing issues in `TEMPORARY_ACCESS_REVIEW.md`: direct RLS vs owner-only API mismatch, global profile, role-change/suspension restoration, overlap behavior, revoker deletion/audit constraint, privilege/RPC validation and concurrency/error handling.
5. Define additive forward-only migration/API rollout and rollback/compatibility for existing clients. Keep migration 050 unchanged and preserve Owner Option A.
6. Receive the grouped Owner review decisions and any accountant/legal review applicable to financial/tax action boundaries and audit retention.
7. Obtain a **separate explicit Owner authorization for runtime implementation**. The policy approval and this design package alone do not start a code task.

### Implementation acceptance criteria (for a later, separately authorized task)

- One documented, versioned role/action matrix is enforced consistently by UI hints, API/service guards, RPC and RLS/database checks; client-provided role/tenant/action flags never authorize.
- Every decision requires active membership + matching tenant + module entitlement + eligible permission + protected-policy check; missing/ambiguous state fails closed.
- Defaults, role customization, individual allow/deny, reset-defaults and eligible temporary grants follow the approved precedence; explicit deny wins; permission administration remains Owner-only; Owner cannot lock themselves out.
- Effective-access preview lists every affected employee, before/after module/action rights, source and consequences; sensitive changes have approved confirmation; mutation and audit succeed/fail atomically.
- Temporary grants require actor authorization, target, scope, reason, UTC start and expiry; tenant-local display is correct; any eligible action expires automatically with no global cap; revoke is immediate per approved technical semantics; expiry/revoke/lifecycle do not delete audit history.
- Stocktake regression preserves Option A, D-08, D-30 and security rules; no permission grants unauthorized stock/financial effects or bypasses role/tenant/location checks.
- Tests cover all role/action combinations, allow/deny precedence, entitlement absent/expired, direct API/RPC/RLS denial, cross-tenant attempts, schedule boundaries, overlapping grants, revocation/cache/in-flight behavior, role and member lifecycle, audit privacy/rollback, restore defaults, and forward/backward client compatibility.
- C6 independently records exact-head design review, then exact-head security QA for implementation. Synthetic/PGlite and real PostgreSQL concurrency results are reported separately; hosted validation remains separately authorized.

C6's requested independent design plan should test default and override matrix parity; denied direct REST/RPC calls and cross-tenant attempts; inactive/suspended memberships; entitlement-disabled modules; every protected action; start boundary, expiry boundary, timezone and malformed grants; revocation during active/scheduled access and cache invalidation; explicit-deny precedence; role/override changes; concurrent grant/revoke/use; audit atomicity/privacy/rollback; Owner self-lockout prevention; restore-default effects; and regression of Owner Option A stocktake roles. Use synthetic tenants and isolated disposable databases; separately report mocked/PGlite, real PostgreSQL concurrency and any hosted coverage. QA acceptance remains C6-only.

## Package A reconciliation — separate from permissions design

- Owner Option A in Issue #34 #7182999526 **resolves** the stocktake-session creation policy question raised in #7182967103. C1 should attach the approval and a formal CDR ID to the existing request; do not create a duplicate or reopen the policy.
- C6 comment #7182994970 is an **early source/synthetic security PASS** on PR #97 exact head `13f7ef42071bf478106a77586fb6e54abffff4b9`, with PR #84 `f212d7320c3490d0e4dec9fc1599f66e49a03081` as an isolated unmerged overlay. It supersedes the older pending-policy interpretation in C6 clarification #7183008828 only as to the Owner decision. It is not full QA-06 or connected acceptance.
- Remaining Package A prerequisites: C1 must synchronize the CDR record; C5 must rebase/sync PR #99 from old #97 base only under the existing coordination; C6 exact-head follow-up must verify the updated combined source and any overlay applicability; real PostgreSQL concurrency; connected FastAPI/Auth/PostgREST/RLS checks under distinct identities; tenant/location authorization parity; stock-effect rollback/idempotency and audit evidence; combined ordered source/integration review and full QA-06. Migration 049 remains excluded. No persistent stock effect, hosted check, merge or deployment is authorized by the scoped PASS.

## Status and limits

This is an implementation-ready requirements package subject to C1 technical contract input, C6 independent design review and the single remaining Owner review packet. Owner-approved PERM-01–05 and Option A remain settled. This package does not establish runtime behavior, enable temporary access, satisfy Package A integration, change migration 050, or authorize implementation, merge, deployment or hosted/live access. Runtime implementation remains blocked pending those design gates and separate explicit Owner authorization.
