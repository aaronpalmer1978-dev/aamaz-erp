# Open Decisions, Gates and Blockers

**Status:** Draft consolidation for Owner review, 17 November 2026. Existing D-series and SO-series identifiers remain the records of decision history; this page is an index, not a replacement request queue.

## Genuine Owner decisions

| Existing ID/topic | What remains unresolved | Trigger / safe work | Classification |
|---|---|---|---|
| D-06A — AAMAZ GST monitor facts | Verify entity classification, group scope, special activities and effective dates. | Needed for conclusive AAMAZ threshold assessment; keep unknown facts at `needs_review`. Synthetic rules and source bridge work can continue. | **Genuine Owner decision required**; source-backed accountant/ATO facts may be needed. |
| D-07 — refund/settlement exceptions | Numeric refund limits, delegated route, chargeback/dispute and uncleared-receipt states. | Before live refund/settlement; draft/manual reconciliation remains safe. | **Genuine Owner decision required**. |
| D-33 — stored value | Expiry, transfer, partial redemption, refunds, lost credentials, breakage, issue/redemption timing and exception authority. | Before stored-value testing/production; ordinary bundles/offers continue. | **Genuine Owner decision required**; add professional approval for accounting/tax/legal treatment. |
| D-34 — variant mode | Select aggregate or separate physical tracking per applicable item and a controlled conversion/reconciliation path. | Before variant stocktake/POS posting; catalog/pricing design continues. | **Genuine Owner decision required** and **Technical specification outstanding**. General principles are already approved. |
| D-24/D-26/D-35 — inheritance | Parent/VAR price, cost, tax, recipe and process override precedence/clearing/versioning, approval roles, job snapshot and when to separate a manufacturing configuration. | Before variant pricing/tax/production acceptance; catalog-only design continues. | **Genuine Owner decision required** and **Technical specification outstanding**. |
| D-36 — manufacturing lifecycle | Separate-configuration criteria, stage graph/rework/repeats, post-release change/cancel and approval transitions. | Before actual production consumption; design and non-posting plans continue. | **Genuine Owner decision required** and **Technical specification outstanding**. |
| D-37/D-40 — equipment/substitution | Industry/equipment compatibility evidence and return-to-service authority; if/when material substitutions are permitted and who approves. | Before scheduler/substitution execution; fail closed and continue without substitutes. | **Genuine Owner decision required** and **Technical specification outstanding**. |
| D-41 — universal units | Supported dimensions/base units, pack conversions, precision/rounding and incompatible-unit rejection matrix. | Before cross-category stock/cost acceptance; existing validated units continue. | **Genuine Owner decision required** and **Technical specification outstanding**. |
| D-13 — commercial/licensing details | Trial module set, final packages/prices/discounts, notice timings, payment provider/retries, legal holds/deletion and Founding Partner non-participation remedy. | Before billing, offers, external commitments or production deletion. | **Genuine Owner decision required**. Core lifecycle is approved and is not reopened. |
| D-12 — hosting/recovery | Provider/region/cost, key custody, customer file-storage scope, retention/holds, self-hosting and measured recovery capability. | Before production cutover or external recovery commitments; synthetic portability design may continue. | **Genuine Owner decision required** plus **Technical specification outstanding**. |
| D-14 — appearance | Per-user versus business-wide theme if colors are later added. | No initial-release blocker; default theme must remain usable. | **Genuine Owner decision required**; **Future enhancement**. |
| SO-01–SO-10 — Support & Operations | Coverage, visibility/consent, diagnostic/file limits, retention, tooling, pilot terms, incident/recovery authority, notifications, SLAs, account/Owner recovery. | See [Support & Operations](../module-requirements/SUPPORT_AND_OPERATIONS.md) for each gate and safe synthetic work. | **Genuine Owner decision required**; recommendations are not approvals. |
| Offline emergency extension | What is extended, who authorizes it, trigger, scope, expiry and reconciliation behavior are not present in source. | Online-only work continues. Reconcile source before creating an actionable request. | **Previously discussed direction requiring source reconciliation**; if capability is confirmed, then Owner decision and technical spec are required. |
| Transactional multi-currency | First use cases and accepted settlement/reporting outcomes are not present. | ISO profile fields remain usable; do not infer FX. | **Previously discussed direction requiring source reconciliation**; if confirmed, Owner decision, specification and professional review follow. |

## Professional approvals

| ID/topic | Required review | Safe continuation |
|---|---|---|
| D-05/D-38 — accounting and valuation | Accountant approval of basis, inventory method, COGS/revenue, WIP, scrap, batch cost allocation, close and account mapping. | Non-posting journals, estimates and synthetic reconciliation. |
| D-06B — registered tax/BAS | Accountant approval of attribution, rounding, BAS basis/period, approvals and corrections; verify registration/effective date. | Monitor, synthetic tax calculations and draft workpapers only. |
| D-07 — payment/refund settlement | Accountant review of refund, fee, dispute and journal treatment before live posting. | Draft/manual reconciliation. |
| D-33 — gift cards/vouchers | Accountant and appropriate legal/tax review of liability, timing, expiry, breakage, refunds and terms. | Keep stored value disabled; ordinary bundles continue. |
| International tax/FX | Qualified local tax/legal/accounting review before enabling a jurisdiction's live rules, invoices, filing or FX journals. | No assumed foreign rates or conversions. |
| Founding Partner agreement | Appropriate review of the individual written terms before grant, data-processing commitment or public promise. | Synthetic second-tenant scenarios only. |

These are professional approval gates, not invitations for Codex to choose a substitute policy.

## Technical specifications outstanding

- Issue #34: inventory API/RPC and location-aware posting; universal UOM; service consumables; POS sale/tender/payment; operational-to-accounting event.
- D-24/D-26/D-34/D-35: variant physical mapping, inheritance, conversion, immutable snapshots and job pinning.
- D-36/D-37/D-40: stage graph, safety registry, lockout/return-to-service and substitution contract.
- D-41: universal unit and conversion matrix.
- Support: production Core integration, exact identity/consent/diagnostic/file/audit contracts.
- International tax/FX, offline synchronization and emergency extensions have no approved detailed specification.

## Implementation or QA blockers (not new business questions)

| Current evidence | Status |
|---|---|
| PR #32 at `d63fff0` | QA-03 scoped pass for the migration 037 populated-history correction only. Full migration package, hosted behavior and PostgreSQL concurrency are not accepted. |
| PR #33 at `fee5811` | QA-01/02 scoped passes; combined integration/hosted acceptance remains pending. |
| PR #35 at `7e3920c` | QA-07 Corrections Required — Medium in current published record because board/handover and PR summary lagged linked QA evidence. Local coordination corrections were not published in the reviewed snapshot. |
| PR #37 at `59a279c` | Six CI checks pass after Support dependency fix; QA-05 still awaits independent Codex 6 retest. Support remains synthetic/local. |
| PR #38 at `9af4424` | Stacked draft review; QA-06 blocked pending complete source/contracts and independent review. |
| Accounting/tax/refunds, variant/stocktake, production, UOM, support | Incomplete implementation or test coverage is an implementation/QA gate; it does not reopen the approved architectural or safety policy. |

## Future enhancements

Offline POS sync, automated subscription/billing, connector automation, self-hosting, provider-based tax filing, telemetry/auto-start and appearance themes remain optional or deferred. Do not allow a future feature to block independent safe work unless it is a direct dependency.

**Decision request handling:** use [CODEX_DECISION_REQUESTS.md](../CODEX_DECISION_REQUESTS.md) for cross-workstream intake. Link existing D/SO IDs rather than duplicating them. No new CDR was raised by this consolidation because existing D/SO records already cover evidenced open questions and the missing-source items lack exact decision scope.
