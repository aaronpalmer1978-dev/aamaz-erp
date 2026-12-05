# MarketNexa Requirements & Decisions Library

**Status: Draft consolidation for Owner review, 17 November 2026.** This is not the authoritative approved version until the Owner reviews it. It summarizes evidence; it does not replace or rewrite original requirements, registers, decisions, handovers, issues or pull requests.

**Evidence baseline:** published coordination records reviewed on 17 November 2026, private-repository records and the Owner-discussion recap in [SOURCE_REGISTER.md](SOURCE_REGISTER.md). The recap is explicitly pending PR #39 Owner acceptance and is not retrospective proof that the repository contained those historical discussions. See the [Owner Discussion Reconciliation addendum](OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md). A separate uncommitted coordination worktree was observed and left untouched.

## Classification labels

Every substantive requirement is tagged with one or more labels:

- **Owner-approved policy** — the cited source states the requirement is approved. Where that source is a recap, preserve its pending-acceptance provenance separately; this draft does not become authoritative until Owner review.
- **Previously discussed direction requiring source reconciliation** — a topic is referenced, but its exact prior decision or source is missing, conflicting or insufficient to call approved.
- **Technical specification outstanding** — behavior, contracts, data model or acceptance detail is undefined.
- **Genuine Owner decision required** — a business choice remains unresolved; a recommendation is not approval.
- **Professional/accountant/legal approval required** — qualified review or confirmation is needed before affected live behavior.
- **Implementation or QA blocker** — an approved or proposed requirement is not implemented, integrated or independently accepted. This does not create a new policy question.
- **Future enhancement** — optional or deferred capability that does not block safe independent work.

A topic can carry several labels. Separate settled rules from open parts. Tenant configuration and AAMAZ examples are not global product policy. A test result is evidence only within its stated scope.

## Library map

| Area | Documents |
|---|---|
| Business policies | [Accounting & valuation](business-policies/ACCOUNTING_AND_VALUATION.md), [refunds & returns](business-policies/REFUNDS_AND_RETURNS.md), [subscription licensing](business-policies/SUBSCRIPTION_LICENSING.md), [Founding Partner pilots](business-policies/FOUNDING_PARTNER_PILOTS.md) |
| Module requirements | [Variant inventory & inheritance](module-requirements/VARIANT_INVENTORY_AND_INHERITANCE.md), [manufacturing & equipment safety](module-requirements/MANUFACTURING_AND_EQUIPMENT_SAFETY.md), [universal units](module-requirements/UNIVERSAL_UNITS.md), [Support & Operations](module-requirements/SUPPORT_AND_OPERATIONS.md) |
| Platform rules | [Tenant isolation & authority](platform-rules/TENANT_ISOLATION_AND_AUTHORITY.md) |
| Financial compliance | [International taxation](financial-compliance/INTERNATIONAL_TAXATION.md), [international currencies](financial-compliance/INTERNATIONAL_CURRENCIES.md) |
| Offline operations | [Offline and emergency extensions](offline-operations/OFFLINE_AND_EMERGENCY_EXTENSIONS.md) |
| UI/UX | [Approved direction and unresolved details](ui-ux/MARKETNEXA_UI_UX_DIRECTION.md) |
| Technical specifications | [Cross-module contracts](technical-specifications/CROSS_MODULE_CONTRACTS.md) |
| Outstanding decisions | [Open decisions, gates and blockers](outstanding-decisions/OPEN_DECISIONS_AND_BLOCKERS.md), [Shared Codex Decision Requests](CODEX_DECISION_REQUESTS.md), [Development Monitor contract](DEVELOPMENT_MONITOR_CONTRACT.md) |
| Evidence | [Source register and evidence gaps](SOURCE_REGISTER.md) |
| Reconciliation provenance | [Owner Discussion Reconciliation addendum](OWNER_DISCUSSION_RECONCILIATION_2026-11-17.md) |

The reconciliation addendum is a source-labelled supplement to the topical pages. Its pending-acceptance status applies across every recap-derived requirement; do not claim this library is authoritative before Owner review.

## Conflict and history rules

Later explicit Owner-approved amendments and addenda control over earlier conflicting wording. D-series and SO-series IDs are preserved. For example, the approved variant rule permits aggregate parent tracking or separately tracked physical variants; it supersedes earlier universal parent-only stock wording. Original sources stay intact.

Codex may propose and track a request; only the Owner can approve business policy. A Monitor status or implementation/QA result cannot approve policy. Do not duplicate a previously approved decision. Existing unanswered D/SO items remain in their source registers unless a cross-workstream request needs a linked CDR entry.

## Review boundary

Documentation only. No application behavior, migration, test, CI workflow, production system, existing Codex worktree or scheduled automation is changed here. Open and unverified items remain visible until Owner review.
