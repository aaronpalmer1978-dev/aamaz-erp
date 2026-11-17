# Shared Codex Decision Requests

**Status:** Shared intake contract, draft for Owner review. Codex 1–6 may propose/update requests. **Only the Owner can approve business policy.** A Codex may record an explicit Owner decision with its evidence/date but cannot originate approval.

## Current queue

No new CDR entries were raised by this library task. This does not mean there are no unresolved questions. Existing D-series matters remain in `docs/requirements/DECISIONS_REQUIRED.md`; Support SO-series matters remain in the Support Operations decision queue and are indexed in [OPEN_DECISIONS_AND_BLOCKERS.md](outstanding-decisions/OPEN_DECISIONS_AND_BLOCKERS.md). Link those records; do not create a second request for the same policy.

## Linked existing unresolved decisions (canonical records; not duplicate CDRs)

| Topic in this library | Existing IDs to follow |
|---|---|
| Accounting/tax/refunds/stored value | D-05, D-06A, D-06B, D-07, D-33, D-38 |
| Variants/manufacturing/units | D-24, D-26, D-34, D-35, D-36, D-37, D-40, D-41 |
| Hosting/licensing/UI choices | D-12, D-13, D-14 |
| Support & Operations | SO-01 through SO-10 in `docs/support-operations/DECISIONS_REQUIRED.md` |
| International tax/currency and offline emergency extension | Source-reconciliation gaps only; no approved decision scope was found. Do not create a CDR until the prior requirement and exact choice are identified. |

These source records remain authoritative for their existing IDs. The Monitor should read them as linked decision sources; their inclusion here does not create new CDRs or alter status.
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
