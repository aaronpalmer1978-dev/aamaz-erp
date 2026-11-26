# Phase 1 · AAMAZ Operational ERP

[Master Product and Development Blueprint](./PRODUCT_AND_DEVELOPMENT_BLUEPRINT.md) · [Roadmap and Task Board reconciliation](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107) · [Owner priority direction](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7184895950) · 26 November 2026, Perth

Use Shared Core and Mods 1–3 to complete an integrated AAMAZ operational ERP, then run controlled pilot acceptance. This is the Phase 1 chapter of the existing blueprint. Existing feature, requirements, decision, test and task registers govern policy, claims and evidence. The identifiers below index functions for progress reporting and do not replace requirement or decision IDs. Outside modules remain planned and contribute only gated essential interfaces or pilot safeguards.

## Function-level progress register

**Measurement:** One row per function group. Record exact branch/head, scoped QA disposition, acceptance environment, blockers and evidence next to the row as it advances. Count rows by **Plan → Design → Partial/Mock → Scoped QA → Integrated → Connected accepted → Pilot accepted**. Partial/Mock denotes bounded source evidence, not full coverage. Use the number of Pilot accepted rows divided by the number of required rows only after Development Management marks which rows are needed in the pilot. Deferred rows stay visible. The initial statuses below are evidence ceilings for the complete row; none is claimed pilot accepted here. Mutual dependencies denote design seams to resolve in one package rather than circular delivery gates.

| Function | Remaining deliverable | Dependencies | Initial stage | Acceptance criteria | Owner and scope gates |
|---|---|---|---|---|---|
| C01 | Business onboarding, tenant profile, setup resume | Core | Partial | Verify settings, drafts, resume, isolation and audit | — |
| C02 | Sign-in, verification, session and MFA | C01 | Partial | Verify session expiry, tenant switches and denied access | — |
| C03 | Invites, member lifecycle and profiles | C01 C02 | Partial | Verify Owner-only approval, revoke and no cross-tenant access | D-18 settled where applicable |
| C04 | Role and module/action defaults | C02 C03 | Design | Reconcile action matrix, effective access and permission parity | PERM-01–05 settled; eligible granular defaults outstanding |
| C05 | Individual and temporary permission grants | C03 C04 | Design | Verify deny precedence, impact, expiry, revoke and audited restore | PERM-01–05 settled; sensitive confirmation/second approval |
| C06 | Entitlement and offline availability | C02 C04 | Design | Verify paid/module and employee permissions independently, export and expiry | D-13; emergency caps approved |
| C07 | Rates, numbering, aliases and business configuration | C01 C04 | Partial | Verify effective dates, histories, tenant settings and concurrent unique allocation | — |
| C08 | Document templates and render snapshots | C07 S13 | Plan | Verify tenant branding, immutable facts and reviewed sends | Document review/send authority where unset |
| C09 | Import validation, trial and mapping | C04 I02 I10 S01 | Design | Verify dry-run, replay, row reports, totals and mapping exception review | D-32 |
| C10 | Export, portability, restore and rollback | C04 C09 | Plan | Verify tenant export permissions, rollback evidence, restore and recovery objectives | D-12 SO-04/05 |
| C11 | Tenant audit, privileged changes and operator visibility | C02 C04 | Partial | Verify sensitive reads, atomic audit, tenant scope and denied bypass | Retention and sensitive confirmations |
| C12 | Shared jobs, in-app notifications and delivery retry | C02 C11 | Plan | Verify restricted recipients, deduplication and privacy-safe retry | SO-08 settled for routine Support alerts |
| C13 | Workspace, navigation and operational dashboards | C02 C04 C06 | Plan | Verify entitlement-aware navigation and agreed dashboard indicators | D-14 deferred appearance options |
| C14 | Pilot Support, diagnostics and account recovery | C02 C04 C11 C12 | Partial | Verify own-ticket/explicit Admin scope, Owner consent, grant expiry, MFA and dual approvals | SO-01/02/03/06/07/08/09/10 approved within recorded scope; operational details and SO-04/05 open |
| C15 | Security assurance, recovery and pilot provisioning | C01 C02 C10 C11 C14 | Partial | Verify two independent synthetic tenants, independent security evidence and measured restore rehearsal | D-12, pilot approvals and legal reviews |
| C16 | External connector boundary and customer files | C04 C10 C12 | Deferred | Verify tenant credential separation and side-effect authority for any essential connector | D-20 SO-05; separate provider scope |
| I01 | TPL viability, costing and product promotion | C07 I05 I06 | Partial | Reconcile PR #101 and promotion HTTP contract; verify retry, snapshot and no stock effect | — |
| I02 | Products, components, materials and archive | C04 C07 | Partial | Verify stable identifiers, pagination, archive/history and tenant scope | — |
| I03 | Variant options and valid combinations | I02 I04 | Partial | Verify explicit usable combinations, ordering, uniqueness and no Cartesian generation | D-23 base settled; optional dictionaries |
| I04 | Variant physical stock and tracking-mode changes | I02 I08 I09 | Design | Verify no duplicate stock, correct availability, controlled conversion and aggregate discrepancy hold | [D-34 AAMAZ new-item tracking and existing-stock conversion approved](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7185038203); technical contract and authorization pending |
| I05 | Units, supplier packs and conversion | I02 C07 | Partial | Verify valid dimensions, exact quantities and immutable mappings | D-41 |
| I06 | Costing, pricing and VAR inheritance | C07 I02 I05 | Partial | Verify dates, true yield, base/override, history and estimated costs separate from valuation | D-24/35/38 |
| I07 | Recipe/BOM versions, process configurations | I02 I03 I05 | Partial | Verify inherited recipe, overrides, version pinning and configuration split | D-26/35/36/40 · [D-26/D-35 parent-change re-review approved](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7187496571) |
| I08 | Canonical stock identity, balances and ledger | I02 I05 C11 | Partial | Verify one physical balance, quantity/event linkage, concurrency, rollback and no negative stock | — |
| I09 | Locations, requests, transfers and approvals | I08 C04 | Partial | Verify Owner/Admin authority, authorized Staff requests, atomic transfer and no revenue | D-30 settled |
| I10 | Opening stock draft, import, review and activation | C09 I08 I09 | Mock | Verify opening reconciliation, no duplicate posting, role checks and rollback before activation | Separate posting scope; D-05 for valuation |
| I11 | Reservations, backorders and fulfilment effects | I08 I09 S02 | Partial | Verify reserve versus on-hand, backorder demand, cancellation and single deduction | D-15 settled |
| I12 | Stocktake scope, templates, create/count/submit | I08 I09 C04 | Mock | Correct #106 response handling; verify API/RPC parity, location/aggregate scope and blank vs zero | Option A settled, CDR-20261126-001 |
| I13 | Stocktake review, recount, posting and corrections | I12 C11 | Mock | Verify stale/recount, approval, correction links, rollback, concurrency and no repeated effects | D-08/D-18 and Option A settled |
| I14 | Barcodes and item/variant identification | I02 I03 | Partial | Verify scan/print identity, archived data and scoped lookup | D-29 if operator payload choice is material |
| I15 | Production input/output actuals and waste | I07 I08 P06 | Plan | Verify authorized material usage, physical output and correction; no duplicate stock | D-36/38/40; valuation separately gated |
| S01 | Customer and supplier directories | C04 C07 | Partial | Verify validation, pagination, retry, history and tenant denial; independently review combined source | — |
| S02 | Online/manual orders, order state and history | S01 I02 C04 | Partial | Verify capture, line snapshots, backorder/cancel and event references | Invoice/payment review and trusted customer policy where unapproved |
| S03 | Market opportunities, applications and bookings | C04 S01 | Plan | Verify application-to-booking-to-event and no phantom sale | —  |
| S04 | Market event, location and stock allocation | S03 I09 I11 | Partial | Verify event authority, date, reservations and safe release/cancellation | Approved market role boundaries |
| S05 | POS product selection, basket and checkout preview | I02 I06 S04 | Mock | Verify decimal price, stale retry, tenant switch and no write in preview | — |
| S06 | Service catalogue, free/quoted price and fulfilment | C04 C07 I08 | Design | Separate explicit zero and quote required; preserve typed fulfilment and approved usage policy | PR #49 price states approved; remaining contract/scope |
| S07 | Bundles, promotions, discounts and stored value | S05 S06 I11 | Plan | Verify eligibility, typed lines, historical discounts and one stock effect; keep stored value gated | D-33 |
| S08 | Durable sales, tenders and receipts | S05 S06 I11 | Plan | Verify idempotent sale/tender, split tenders and stock/financial boundaries | D-07, OA-02 and reviewed contracts |
| S09 | Returns, voids, refunds and chargebacks | S08 I08 | Plan | Verify linked returns/refunds, authority, inspection, correction and no duplicate stock | D-07 and professional settlement review |
| S10 | Event close, fees, variance and settlement | S04 S08 S09 | Mock | Verify manager review, cash/EFTPOS/fee reconciliation and reversal | D-07; posting scope |
| S11 | Supplier products, pack mapping and procurement drafts | S01 I02 I05 | Partial | Verify #101 combined catalog and draft-only effects, quantity and save/refresh retry | — |
| S12 | POs, partial receipts and exception handling | S11 I08 I09 | Partial | Verify exact role/grants, quarantine, replays, linked receipts and reversals | D-04 settled; connected scope |
| S13 | Invoices, review, issue and customer payment | S02 S08 C08 | Plan | Verify one invoice per order where required, approved issue/send, payment application and corrections | D-07, tax/financial rules and review authority |
| S14 | Supplier bill match and payable handoff | S12 | Plan | Verify PO/receipt/bill match and Owner exception approval | D-17 settled; D-05/06/07 effects gated |
| S15 | Approved source events and tax/ledger interface | S08 S10 S13 S14 C11 | Design | Verify one balanced linked accounting effect where authorized and no effects from drafts or transfers | D-05/06/07/38; professional and integration gates |
| S16 | Actual service consumables and GBM reconciliation | S06 I08 I13 | Design | Verify actual usage separate from revenue, exact prize or tier-only reconciliation, no invented stock effects | D-08/D-18 approved; shared contract and scope |
| P01 | Equipment/vendor registry, materials and operating profiles | C04 I07 | Plan | Verify equipment/material compatibility, scoped settings and eligibility | D-37/40 |
| P02 | Maintenance, printer capacity and roster windows | P01 | Plan | Verify downtime, valid starts, overnight policy by tenant and allowed overrides | D-37 return-to-service authority |
| P03 | Recipe-backed plan drafts and demand inputs | I07 I11 S02 | Partial | Verify immutable recipe/configuration snapshot and non-posting plans | D-35/36 |
| P04 | Queue review, release and dispatch | P01 P02 P03 | Plan | Verify approved jobs only, role and schedule limits; no automatic physical start | D-16 approved; [D-36 pre-start replacement approved](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7189052678) — linked newly approved job; original remains in history |
| P05 | Smart scheduling and weekly board | P02 P04 | Plan | Verify eligible equipment/time, conflict handling, roster, maintenance and no override of confirmed work | D-37 |
| P06 | Start, pause, complete and actual yield | P04 I15 | Plan | Verify authorized transitions, partial output/material and exact-once linkage | D-36/37; contract with I15 |
| P07 | Failure, retry, rework and substitution | P06 I07 I15 | Plan | Verify linked retries, no auto-release, safe substitutions and corrections | D-16 approved; D-36/40 open |
| P08 | Quality samples, alerts and shared-batch costing | P06 I06 | Plan | Verify denominators, review thresholds and transparent allocation | D-38/39; D-42 where replenishment is affected |

## Consolidated packages and next launch

These are proposed launch instructions for Development Management to distribute. The existing Task Board remains the sole claim surface. Check live head, claim and exact file ownership before work. Isolate worktrees. Scope expansions and runtime changes need existing or separate authorization.

| Session | Next eligible assignment or stop condition |
|---|---|
| C1 · Core and integration | Continue existing Package A shared-contract work. Pin compatibility for submitted reads, location identities, aggregate observations, correction links and location/template discovery in #103/#106. Confirm a single route writer and publish source evidence within authorized scope. Keep migration 049 excluded. Continue Permissions Enhancement contract input design-only; no runtime work inferred. Preserve Package B integration and own the combined shared source. |
| C2 · Master data | Resume only existing Package B scope. Recheck #101, C6 findings and shared path clearance, then complete the existing allowed catalog/TPL-to-procurement draft slice or address assigned findings. TPL promotion adapter waits on C1 versioned contract; pause if no distinct Ready slice. |
| C3 · Support and Operations | Continue only authorized Support correction or pilot-safety work. Recheck exact #100 evidence and any outstanding assigned retest prerequisite. Prepare a read-only pilot runbook dependency map under existing operating assessment scope; defer unrelated expansion and remain idle if no eligible claim. |
| C4 · POS | Preserve bounded #93 evidence. Prepare workflow acceptance fixtures/contract review only if covered by existing claim; otherwise remain idle until a bounded package is approved. Durable sale, tender, refund, stock posting and accounting require reviewed contracts and scope. |
| C5 · Inventory | Preserve the #106 corrected head and C6 scoped mocked retest evidence. Keep writes disabled while C1 reconciles the connected contract. Coordinate read-contract gaps with C1 without duplicating route work. |
| C6 · Independent QA | Preserve #106 scoped mocked UI retest PASS at 2b258058. Preserve #103 source/security scoped PASS and #104 documentation scoped PASS. Then review the applicable exact combined head and authorized disposable PostgreSQL and connected local evidence. Report blocked prerequisites separately. Keep independent Permissions security design review in the existing queue. |
| C7 · Planning | Reconcile existing #67/#107 Task Board and roadmap with this chapter, latest PR evidence and decisions, plus the existing Permissions design. Maintain the same claim and decision registers. Prepare the bounded future Mod 3 package for Development Management review; no runtime assignment from this plan. |

**Future Mod 3 implementation workstream:** use a dedicated branch/worktree and named implementer selected by Development Management after scope approval. Start with equipment and eligibility plus versioned non-posting plans; then release/scheduling; then execution and real-time state transitions with Mod 1's material/output contract. C1 owns shared contracts, C5 owns inventory effects, C6 independently accepts. The future delivery lead may be a released implementer with confirmed capacity; there is no new or duplicate claim now.

## Current integration evidence

- [PR #103 source/security PASS](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/103#issuecomment-7183496351) at `0ef0d888`: scoped source and synthetic evidence; real PostgreSQL replay/concurrency and connected auth/RLS and effects remain open. Its two inherited synthetic costing fixture failures are recorded in the PR.
- [PR #104 documentation PASS](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/104#issuecomment-7183496742) at `8824f159`: Stocktake Option A recorded as CDR-20261126-001. Preserve separately approved offline caps; the #104 scope did not update that record.
- Historical finding: [PR #106 CORRECTIONS REQUIRED](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/106#issuecomment-7184924799) at `3451c93e`: mocked checks passed but malformed item identity can crash rendering. Connected reads lack required session, location, aggregate and correction data; no production-adapter write enablement.
- [PR #101 Package B](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/101) remains a draft combined source. Scoped constituent passes do not transfer into full section acceptance.
- [Core Permissions design](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/67) retains PERM-01–05. Complete action/default and protected-boundary review, C1 technical contract and C6 independent design review before any separately authorized implementation.

- [PR #106 independent retest PASS (scoped mocked UI)](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/106#issuecomment-7185031685) at `2b258058`: invalid identities fail closed; Stocktake 47/47, Opening Stock 16/16 and barcode 7/7. Connected contract and acceptance remain open.

## Decisions Review handover

[C9 transition](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7187496571): C9 coordinates technical packages, claims and dependencies. Owner Decisions Review maintains the Blueprint and records business requirements and explicit approvals in the existing GitHub records.

Prioritize **D-24/26/35** inheritance and approval, **Core action-level defaults** once the review matrix is ready, **D-07** transaction exceptions after professional inputs are identified, and **D-36/37/40** process and equipment authority before Mod 3 execution. Collect D-32 import facts before rehearsal. Do not reopen Option A, PERM-01–05, Services price states or other settled rules. Both [D-34 AAMAZ policy choices](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7185038203) are recorded. Existing-stock conversion requires physical recount, resolution of affected reservations and discrepancies, and Owner/Admin approval. Keep formal accounting, taxation and legal decisions with the qualified reviewer and existing Owner gate. This is the copyable handover for the Decisions Review chat.

## Cross-module acceptance suites

Use a synthetic AAMAZ-style tenant and an independent synthetic comparison tenant. For each scenario run eligible roles and denied roles, tenant substitution, retries, failed mid-transaction rollback and recovery. Record initial/final stock, financial event totals and custody of test data. Use disposable real PostgreSQL for ordered replay and concurrency and connected Auth/PostgREST/RLS where authorized. Preserve sample identifiers and precise evidence.

| Workflow | Golden path | Negative and reconciliation evidence |
|---|---|---|
| Tenant setup and access | Create profile, verify login, configure entitlements/permissions and open the relevant workspace | Two-tenant access denied, explicit denial wins, stale/revoked access fails, audit complete |
| Product-to-stock | Cost TPL, promote product with valid variant and recipe, load approved opening quantity and transfer between locations | Duplicate retry produces no effects, conversion rejected if incompatible, totals match both location ledgers |
| Order-to-cash | Enter online/manual order, reserve/backorder, fulfil, verify invoice review and record permitted payments | Stock deducted once, cancel releases outstanding reservation, returns/credits linked, GL/tax only at approved scope |
| Market sale and close | Create event from eligible booking, allocate stock, run product/service/bundle scenarios, record authorized close | Quote required cannot progress as priced; fees reconcile separately; GBM revenue once and actual prize consumption once |
| Procure-to-receive | Supplier mapping, procurement draft, PO, partial receipt, bill match and approved exception handling | Duplicate receipt rejected/replayed, quarantine excludes rejected quantity, no unauthorized AP or valuation effect |
| Count-to-correction | Owner/Admin creation, authorized Staff count and submit, approve or stale recount, approved effect and linked correction | Blank differs from zero; missing data disables actions; unauthorized direct RPC denied; retries and concurrency preserve one effect |
| Manufacture-to-fulfil | Eligible equipment, pinned recipe, authorized queue, roster-aware schedule, completed output and fulfilment | Block unsafe slots and failed eligibility; partial failure creates linked retry draft, no physical auto-start and no duplicate output |
| Recovery and pilot operations | Rehearse Support, export, restore and rollback from synthetic failure and verify reconciliation | Owner-only criteria for diagnostic consent, expiry/off uploads, independent recovery verification, measured recovery and access checks |

## Controlled pilot and migration readiness

1. **Freeze scope and evidence:** identify accepted AAMAZ workflows, immutable exact source, open exceptions and funding/operational owners. Owner authorizes each restricted step.
2. **Rehearse migration off live systems:** export legacy sources read-only when authorized, inventory files, map products/variants/locations/UOM/financial references, dry-run, review rejected rows, verify deduplication, compare row counts, quantities and totals and rehearse reversal. Keep Sheets operational through rehearsal.
3. **Prove connected controls:** independent security and exact-head acceptance, ordered migration replay including 050 while 049 is excluded, role parity and isolation, audited effects, rollback/idempotency/concurrency and approved finance/tax treatment. Use approved test environments only.
4. **Prove recovery and support:** restore a disposable copy, measure recovery against agreed targets, verify keys and tenant access, nominate support, incident and migration owners. Agree cutover, fallback and parallel reconciliation thresholds before enabling operations.
5. **Controlled AAMAZ pilot:** separately authorized data/environment, limited users and workflows, stop/rollback on isolation, ledger or reconciliation failures, daily evidence review and explicit Owner go/no-go. External Founding Partner onboarding remains a later, separately authorized gate.
