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
| D-13 — commercial/licensing details | Trial module set, final packages/prices/discounts, notice timings, payment provider/retries, legal holds/deletion and Founding Partner non-participation remedy. | Before billing, offers, external commitments or production deletion. | **Genuine Owner decision required**. Core lifecycle is approved and is not reopened. |
| D-12 — hosting/recovery | Provider/region/cost, key custody, customer file-storage scope, retention/holds, self-hosting and measured recovery capability. | Before production cutover or external recovery commitments; synthetic portability design may continue. | **Genuine Owner decision required** plus **Technical specification outstanding**. |
| D-14 — appearance | Per-user versus business-wide theme if colors are later added. | No initial-release blocker; default theme must remain usable. | **Genuine Owner decision required**; **Future enhancement**. |
| SO-01–SO-10 — Support & Operations | Coverage, visibility/consent, diagnostic/file limits, retention, tooling, pilot terms, incident/recovery authority, notifications, SLAs, account/Owner recovery. | See [Support & Operations](../module-requirements/SUPPORT_AND_OPERATIONS.md) for each gate and safe synthetic work. | **Genuine Owner decision required**; recommendations are not approvals. |
| Emergency offline-extension caps | Exact maximum duration, frequency and cumulative allowance. The flow itself (Support verification, bounded device/tenant response, server-held signing key, public-key validation and reconciliation) is stated as approved direction in the PR #39 recap, pending Owner acceptance. | Only emergency-extension issuance and client acceptance wait for the Owner's limits; hosted online operation continues. | **Genuine Owner decision required**; tracked once in [CDR-20261117-001](../CODEX_DECISION_REQUESTS.md). |

## Professional approvals

| ID/topic | Required review | Safe continuation |
|---|---|---|
| D-05/D-38 — accounting and valuation | Accountant approval of basis, inventory method, COGS/revenue, WIP, scrap, batch cost allocation, close and account mapping. | Non-posting journals, estimates and synthetic reconciliation. |
| D-06B — registered tax/BAS | Accountant approval of attribution, rounding, BAS basis/period, approvals and corrections; verify registration/effective date. | Monitor, synthetic tax calculations and draft workpapers only. |
| D-07 — payment/refund settlement | Accountant review of refund, fee, dispute and journal treatment before live posting. | Draft/manual reconciliation. |
| D-33 — gift cards/vouchers | Accountant and appropriate legal/tax review of liability, timing, expiry, breakage, refunds and terms. | Keep stored value disabled; ordinary bundles continue. |
| International tax/FX | Qualified local tax/legal/accounting review of each jurisdiction's rules and registration facts; qualified accounting review of FX conversion, settlement and journal treatment. | Architecture direction is known; do not enable an unreviewed tax pack, rate or FX journal. |
| Founding Partner agreement | Appropriate review of the individual written terms before grant, data-processing commitment or public promise. | Synthetic second-tenant scenarios only. |

These are professional approval gates, not invitations for Codex to choose a substitute policy.

## Technical specifications outstanding

- Issue #34: inventory API/RPC and location-aware posting; universal UOM; service consumables; POS sale/tender/payment; operational-to-accounting event.
- D-24/D-26/D-34/D-35: variant physical mapping, inheritance, conversion, immutable snapshots and job pinning.
- D-36/D-37/D-40: stage graph, safety registry, lockout/return-to-service and substitution contract.
- D-41: universal unit and conversion matrix, numerical precision, rounding, rejection behavior and validation criteria. The overall universal-unit direction is recorded as approved in the PR #39 recap; these remaining details are classified as technical specification/acceptance, not a new Owner policy decision. The canonical D-41 history remains unchanged pending Owner acceptance of this reconciliation.
- Support: production Core integration, exact identity/consent/diagnostic/file/audit contracts.
- International tax/FX rule-pack and rate/accounting contracts; offline device entitlement, transaction replay/conflict, freshness and emergency clock/anti-tamper behavior; all have stated direction but incomplete technical specifications. Tax/FX require professional approval where applicable. Incomplete implementation is a blocker, not an Owner policy question.

## Implementation or QA blockers (not new business questions)

| Current evidence | Status |
|---|---|
| PR #32 at `d63fff0` | QA-03 scoped pass for the migration 037 populated-history correction only. Full migration package, hosted behavior and PostgreSQL concurrency are not accepted. |
| PR #33 at `fee5811` | QA-01/02 scoped passes; combined integration/hosted acceptance remains pending. |
| PR #35 at `7a502c8` | QA-07 remains Corrections Required — Medium pending Codex 6 retest of the exact published head. Coordination records were refreshed through the current baseline; this remains an independent QA status, not an Owner policy decision. |
| PR #40 at `ba978b8` | Draft path-limited migration package with 706 synthetic PGlite assertions across 21 scripts through migration 048; independent package review and real-PostgreSQL concurrency remain pending. |
| PR #37 at `59a279c` | Six CI checks pass after Support dependency fix; QA-05 still awaits independent Codex 6 retest. Support remains synthetic/local. |
| PR #38 at `9af4424` | Stacked draft review; QA-06 blocked pending complete source/contracts and independent review. |
| Accounting/tax/refunds, variant/stocktake, production, UOM, support | Incomplete implementation or test coverage is an implementation/QA gate; it does not reopen the approved architectural or safety policy. |

## Future enhancements

Full offline ERP/self-hosting, automated subscription/billing, connector automation, provider-based tax filing, telemetry/auto-start and appearance themes remain optional or deferred. The recapped limited hosted PWA direction is separately classified above, pending Owner acceptance and technical/QA evidence. Do not allow a future feature to block independent safe work unless it is a direct dependency.

**Decision request handling:** use [CODEX_DECISION_REQUESTS.md](../CODEX_DECISION_REQUESTS.md) for cross-workstream intake. Link existing D/SO IDs rather than duplicating them. CDR-20261117-001 is the single Awaiting Owner request for the now-explicit emergency-extension caps; no additional CDR is created for approved directions, existing D/SO decisions or technical/professional/implementation gates.
