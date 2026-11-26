# Shared Codex Decision Requests

**Status:** Shared intake contract, draft for Owner review. Codex 1–6 may propose/update requests. **Only the Owner can approve business policy.** A Codex may record an explicit Owner decision with its evidence/date but cannot originate approval.

## Current queue

One request remains Awaiting Owner for the exact emergency-extension caps identified in the PR #39 reconciliation recap. The prior Package A stocktake-session authority request is now assigned `CDR-20261126-001` and Approved against the existing request and Owner evidence below; it is not reopened. Neither item reopens the recapped extension flow or D-13 subscription lifecycle. Existing D-series matters remain in `docs/requirements/DECISIONS_REQUIRED.md`; Support SO-series matters remain in the Support Operations decision queue and are indexed in [OPEN_DECISIONS_AND_BLOCKERS.md](outstanding-decisions/OPEN_DECISIONS_AND_BLOCKERS.md). Link those records; do not create a second request for the same policy.

### CDR-20261117-001 — Emergency offline-extension caps

- **Requesting Codex / affected modules:** Requirements Librarian, cross-workstream one-off assignment (no Codex 1–6 workstream number was supplied); Core subscription/licensing, hosted PWA/offline operations and POS.
- **Description of the decision:** Set the maximum duration per emergency extension, the permitted frequency, and the cumulative allowance. The emergency mechanism and its boundaries are stated as approved in the PR #39 recap, whose provenance remains pending Owner acceptance; only these caps remain open in that recap.
- **Existing approved rules checked:** Published D-13 rules: 7-day payment recovery, 30-day read-only grace and 90-day inactive retention; tenant roles and permissions; no bypass of stock or audit controls. The 14-day offline entitlement and module paid-through/expiry limits are stated in the recap and remain pending Owner acceptance. See [offline requirements](offline-operations/OFFLINE_AND_EMERGENCY_EXTENSIONS.md) and [reconciliation addendum](OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md). This request does not duplicate or replace D-13.
- **Why the decision is necessary:** Implementation cannot safely choose how long, how often or how much emergency extension a tenant/device may receive without an Owner-set policy boundary.
- **Options:**
  - A — Set a restrictive finite profile for per-event duration, frequency and cumulative allowance. Consequences: tighter entitlement-abuse limits, with a greater chance a legitimate extended incident needs online recovery before access resumes.
  - B — Set a less restrictive finite profile for those same limits. Consequences: more continuity during prolonged incidents, with greater exposure to repeated or longer use of emergency access.
- **Recommendation (proposal only):** Choose explicit finite values for all three limits and require Support verification for each incident; do not supply defaults in implementation before the Owner decides.
- **Development blocked:** Yes, emergency-extension issuance and offline client acceptance only. Hosted online operation and unrelated module work are not blocked. Priority: Medium (proposed based on this limited blocked scope).
- **Safe work that can continue:** Hosted online workflows, entitlement design that enforces the existing 14-day/module-expiry ceiling, challenge/signature protocol design, and non-production synthetic tests that do not enable emergency access.
- **Priority / date raised (Perth):** Medium (proposed) / 17 November 2026.
- **Review target date (optional):** None set.
- **Owner decision / approval date / evidence:** Pending.
- **Final status:** Awaiting Owner.
- **Implementation references:** None. Track implementation and QA links here after separate authorization and delivery.

### CDR-20261126-001 — Stocktake-session creation authority (existing request; resolved)

- **Requesting Codex / affected modules:** Codex 7 coordination; Codex 1 Core/API/database; Codex 5 Inventory / Stock Control.
- **Description of the decision:** Whether D-18's tenant-configurable stocktake-entry grant includes creating Full/Quick/Custom sessions, or whether session creation is Owner/Admin-only while authorized Staff count and submit existing sessions. This entry formalizes the already-existing request at Issue #34 comment #7182967103; it is not a second request.
- **Existing approved rules checked:** D-18 permits configurable stocktake-entry and submit grants, and Owner/Admin retain approval/post authority, but did not settle session-creation authority. The request identified the source mismatch between legacy FastAPI and the v2 creation RPC. Preserve all other membership, module/action, location, RLS, audit and idempotency controls.
- **Why the decision was necessary:** The V2 create API and database RPC needed one policy-authorized role rule before connected Package A acceptance.
- **Options:**
  - A — Owner/Admin create; authorized Staff count and submit after an authorized session exists; Owner/Admin review, approve, post and create linked corrections. **Approved.**
  - B — Session creation follows the tenant-configurable `inventory_products.create` grant, including Staff when granted. Not selected.
- **Owner-selected option:** A. The prior recommendation field is superseded by the explicit Owner approval below; no new policy recommendation is being made.
- **Development blocked:** No longer blocked by a business-policy question. Connected Inventory acceptance remains conditionally blocked by independent disposable PostgreSQL replay through migration 050, API/direct RPC-RLS parity, tenant/location, audit-rollback and idempotent-retry evidence, and exact-head C6 acceptance.
- **Safe work that can continue:** C1/C5 source integration, non-posting UI, contract validation and synthetic tests; no hosted/production use or persistent stock effects before the remaining gates.
- **Priority / date raised (Perth):** High / 26 November 2026.
- **Review target date (optional):** None.
- **Owner decision / approval date / evidence:** Option A approved 26 November 2026 (Perth), Issue #34 comment #7182999526, in response to the existing request #7182967103. C6 reconciliation: Issue #34 comment #7183096535.
- **Final status:** Approved.
- **Implementation references:** PR #97 head `13f7ef42071bf478106a77586fb6e54abffff4b9`, migration `202611260050_stocktake_create_owner_admin_gate.sql`; C1/C5 integration candidate PR #103 (exact head recorded in Issue #34). This status records policy approval only; it is not independent QA-06, migration deployment, merge, hosted access or release approval.

## Linked existing unresolved decisions (canonical records; not duplicate CDRs)

| Topic in this library | Existing IDs to follow |
|---|---|
| Accounting/tax/refunds/stored value | D-05, D-06A, D-06B, D-07, D-33, D-38 |
| Variants/manufacturing/units | D-24, D-26, D-34, D-35, D-36, D-37, D-40, D-41 |
| Hosting/licensing/UI choices | D-12, D-13, D-14 |
| Support & Operations | SO-01 through SO-10 in `docs/support-operations/DECISIONS_REQUIRED.md` |
| International tax/currency | Architecture directions are recorded in the PR #39 recap; remaining tax-pack/FX details are professional approvals or technical specifications, not a new general Owner decision. See the [topical pages](financial-compliance/INTERNATIONAL_TAXATION.md) and [currencies](financial-compliance/INTERNATIONAL_CURRENCIES.md). |
| Offline emergency extension | CDR-20261117-001 tracks only the genuine Owner choice for duration, frequency and cumulative caps. The recapped mechanism and D-13 subscription lifecycle are not reopened. |

These source records remain authoritative for their existing IDs. The Monitor should read them as linked decision sources; this register adds no duplicate requests for those decisions and does not alter their canonical status.
## Before opening a request

1. Search the Business Rules Register, Decisions Required, approved Milestone 2 amendment, module specifications, this register and existing D/SO entries.
2. Check the latest explicit Owner-approved source and current issue/PR status.
3. If approved already, do not open a request; link the approval and report any implementation/QA blocker separately.
4. If an existing unresolved D/SO item covers it, update/link that item instead of duplicating the policy request. Use a CDR only when shared cross-workstream tracking adds value.
5. Separate the business choice from technical specification, professional review and implementation/QA work.

## Request fields

| Field | Required content |
|---|---|
| Unique decision request ID | `CDR-YYYYMMDD-NNN`; never reuse an ID. |
| Requesting Codex and affected modules | Codex 1–6, owning/affected module names and workstreams. |
| Description of the decision | One specific Owner choice, with scope and trigger. |
| Existing approved rules checked | Decision IDs and source paths checked; state any conflict or why no duplicate exists. |
| Why the decision is necessary | What dependent business behavior cannot safely be selected without it. |
| Options and recommendation | All viable options; mark recommendation as proposal only. |
| Consequences of each option | Policy, user, data, financial/compliance, implementation and reversibility effects. |
| Whether development is blocked | Yes/No/Conditional, blocked scope, priority and dependency. |
| Safe work that can continue | Explicit independent work and controls. |
| Priority and date raised | Use source priority terms Critical/High/Medium/Low when applicable; date in Australia/Perth. |
| Review target date (optional) | Set only when an Owner-approved target or Monitor aging rule exists. |
| Owner decision and approval date | Owner's exact decision/summary and date; leave blank until Owner acts. Include evidence reference. |
| Final status and implementation references | Current status and linked issue/PR/commit/spec/QA references. |

## Statuses

Use only: **Proposed**, **Needs Review**, **Awaiting Owner**, **Approved**, **Deferred**, **Rejected**, **Implemented**.

- Codex may set Proposed, Needs Review or Awaiting Owner and may update facts, options or links.
- **Approved** requires explicit Owner approval evidence and approval date. A professional review does not substitute for Owner approval; record professional approval separately.
- **Deferred** and **Rejected** must cite the Owner decision/evidence. They do not authorize Codex to choose alternate policy.
- **Implemented** requires implementation references. It does not imply Owner approval, QA acceptance or production readiness.

## Entry template

### CDR-YYYYMMDD-NNN — Short decision title

- **Requesting Codex / affected modules:**
- **Description of the decision:**
- **Existing approved rules checked:**
- **Why the decision is necessary:**
- **Options:**
  - A — Consequences:
  - B — Consequences:
- **Recommendation (proposal only):**
- **Development blocked:** Yes / No / Conditional; blocked scope and priority:
- **Safe work that can continue:**
- **Priority / date raised (Perth):**
- **Review target date (optional):**
- **Owner decision / approval date / evidence:** Pending
- **Final status:** Proposed
- **Implementation references:**
