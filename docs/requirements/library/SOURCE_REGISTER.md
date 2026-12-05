# Source Register and Evidence Gaps

**Reviewed:** 17 November 2026 (Australia/Perth). This register shows what evidence supports the consolidation and what could not be established.

## Primary requirements and decision evidence

| Source | Use and limit |
|---|---|
| `AGENTS.md` | Product direction, architecture guardrails and explicit 10 Nov approvals. It cites a Phase 0 audit filename absent from this tree. |
| `docs/requirements/MARKETNEXA_Master_Requirements_2026-11-09.md` | Product, accounting, Australian tax, security, licensing, reliability and UI/UX requirements plus owner addendum. Contains proposals and older wording; not every sentence is approved. |
| `docs/requirements/MARKETNEXA_MILESTONE_2_REQUIREMENTS_AMENDMENT_2026-11-10.md` | Explicit Owner-approved product/service/bundle, shared inventory, stocktake, variance, transfer and accounting boundary clarification. Documentation-only. |
| `docs/requirements/DECISIONS_REQUIRED.md` | Active D-series approved rules, open Owner/professional decisions and gates. Recommendations are not approvals. |
| `docs/requirements/AAMAZ_Consolidated_Business_Decisions_2026-11-09.md` | Historical D-05/D-06/D-07, security and operational decisions; contains a 10 Nov supersession notice. |
| `docs/requirements/MARKETNEXA_FOUNDING_PARTNER_PLAN.md` | AAMAZ/Smiddy's roles, subscription and pilot boundaries. Planning only; no agreement, account, grant, data use or implementation authorized. |
| `docs/requirements/MARKETNEXA_PHASE_0_FINAL_APPROVAL_AND_MILESTONE_1_HANDOVER.md` | Historical phase gate and delivery context, not current feature authorization. |

## Registers and module specifications

Reviewed all six maintained registers: `docs/MASTER_DEVELOPMENT_ROADMAP.md`, `docs/MODULE_FEATURE_MATRIX.md`, `docs/BUSINESS_RULES_REGISTER.md`, `docs/DATABASE_ARCHITECTURE.md`, `docs/LEGACY_MIGRATION_MATRIX.md` and `docs/TEST_AND_ACCEPTANCE_REGISTER.md`.

Also reviewed `docs/ERP_MODULE_ARCHITECTURE.md`, `docs/ERP_TRANSACTION_RULE_MATRIX.md`, `docs/ERP_VARIANT_DISCOVERY.md`, `docs/ERP_HANDOVER_RECONCILIATION.md`, `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md`, `docs/MARKETNEXA_CODEX_TASK_BOARD.md` and `MARKETNEXA_CODEX_HANDOVER.md`. The coordination board, acceptance register and handover were reread at published baseline `7a502c8b2e8e400d2fe24c32e6a4038b0806a026`, which adds the migration-package review status to the `e98506a` QA/queue refresh. Read Support & Operations specs from the separate Support publication worktree and PR #37 (architecture, decision queue, readiness, pilot, incident, API/UI, database and acceptance). Those files were not copied or edited.

## Owner-discussion reconciliation source

| Source | Use and evidence limit |
|---|---|
| [Development Management reconciliation comment on PR #39](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940010536), dated 17 November 2026 | Current Owner-discussion recap supplying previously discussed requirements across hosted/offline/licensing, international tax and currencies, refunds, universal units, UI/UX and module boundaries. Provenance status is **Owner-discussion recap — pending PR #39 Owner acceptance**. It records the stated approval classifications but is not retrospective proof that the repository contained the historical conversations. The addendum and topical updates preserve that distinction. |

## Live private-repository evidence

Public unauthenticated access returned 404 because the repository is private. The authenticated GitHub session was used read-only for Issues #34 and #36 and PR #35. Current status was reconciled from those records and linked published refs/comments.

| Record | Evidence and limit |
|---|---|
| [Issue #34](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34) | Inventory API, units, service usage, POS/tender and accounting event contract gaps; open technical dependency, not a new policy decision. |
| [Issue #36](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/36) | Support package, local synthetic evidence, PR #37 head and QA-05; not hosted Support acceptance. |
| [PR #32](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/32) | Head `d63fff023518d22fc915bd96974d6c54f7ae76e8`; QA-03 scoped pass for migration 037 correction only. Other migrations, hosted service and PostgreSQL concurrency remain outside scope. |
| [PR #33](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/33) | Head `fee5811446b4d89b4b1a8b205eb02c10399d0233`; QA-01/02 scoped passes; combined integration/hosted acceptance pending. |
| [PR #35](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35) | Coordination branch head `7a502c8b2e8e400d2fe24c32e6a4038b0806a026`; QA-07 findings at `7e3920c` and `cea6b2d` led to corrections through `8746dc1`, then `e98506a` refreshed QA/queue records and `7a502c8` recorded the migration-package review status. QA-07 remains Corrections Required — Medium pending Codex 6 retest of the exact PR #35 head. The separate coordination worktree had uncommitted changes during the initial inspection and was left untouched. |
| [PR #40](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/40) | At baseline `7a502c8`, PR #40 is a 29-file draft migration package stacked on PR #32 head `d63fff0`, adding migrations 033–036 and 038–048 while inheriting 037 unchanged. Its synthetic sequential PGlite suite reports 706 assertions across 21 scripts through 048; independent review and real-PostgreSQL concurrency remain pending. No replayable 049 SQL was found. This is delivery/QA evidence, not business-policy approval. |
| [PR #37](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/37) | Head `59a279c9dd78df5648d1caec2ff98132e83621c0`; CI correction, 6/6 GitHub checks; QA-05 still awaits independent Codex 6 retest. |
| [PR #38](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/38) | Stacked integration review only; QA-06 remains blocked pending complete source/contracts and independent review. |

GitHub delivery records establish implementation/QA status, not business-policy approval unless an explicit Owner decision is recorded.

## Missing discussion evidence and source gaps

- Historical Codex discussion and detailed D6 visual-review transcripts were unavailable. The PR #39 comment now supplies a current recap with stated classifications; it remains pending Owner acceptance and is not treated as a recovered transcript or retrospective repository evidence.
- `AGENTS.md` refers to `docs/MARKETNEXA_PHASE_0_AUDIT.md`, but that exact file is absent. `docs/AUDIT.md` is different and is not substituted.
- The amendment says a separate Milestone 2 v1.0 candidate should be consolidated, but the candidate artifact was absent; the amendment itself is explicitly Owner-approved.
- The recap establishes international architecture direction, but no jurisdiction-specific approved tax rule pack, approved FX rate source/journal treatment, or technical offline sync contract was found. Professional review and detailed technical specifications remain gates; the recap does not approve rates, registrations, FX accounting or posting behavior.
- The recap records approval of the D6.1–D6.7 visual reviews but provides no screenshot-level visual specifications. Historical review transcripts remain unavailable. Do not invent colors, spacing, type, layout or detailed visual requirements. Theme scope remains separately open under D-14.
- Uncommitted coordination-worktree changes were inspected read-only for status reconciliation only and left untouched. They are not part of the published baseline or this library's source evidence.

## Source hierarchy

1. A later explicit Owner-approved rule or amendment supersedes earlier conflicting wording.
2. A source-labelled Owner-discussion recap preserves its stated approval classification and pending-acceptance status; it is not retrospective historical evidence or authoritative policy until Owner acceptance.
3. Active D/SO records identify open choices and preserve history.
4. Module/technical documents are contracts only where clearly approved; recommendations stay proposals.
5. Issues, PRs and registers report delivery/QA evidence, not new approval by themselves.
6. If evidence is missing, record the gap instead of inventing a default.
