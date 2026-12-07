# MarketNexa Owner Review Pack

**Status:** Preliminary draft for Owner review | **Evidence cut:** 7 December 2026, Australia/Perth
**Purpose:** Summarize current delivery evidence, blockers, and the Owner choices still needing an answer. This pack does not approve product release, commercial commitments, runtime startup, or live-data use.

## Evidence basis and limits

This snapshot uses Task Board PR [#107](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107) at exact head `2fc15aa2e8a79fb979460bbd732e818dc9600b9e` (C6 scoped documentation PASS [#6222162149](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107#pullrequestreview-6222162149)). C7's proposed row-change checklist is available at [Issue #34 comment #7486622131](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486622131); C7 has not yet published the refreshed Board. This pack is therefore preliminary, and the live Board remains the governing snapshot until a later reviewed Board head is published.

The current exact PR heads were checked on 7 December. Evidence below distinguishes local synthetic results, connected acceptance, professional review, and release evidence. A passing local suite does not imply connected or production acceptance. The decision references are the [Decision Required register at source commit `7361a6ef`](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/7361a6efae989f20588fb52f2e448e9b4f9d92ed/docs/requirements/DECISIONS_REQUIRED.md) and the linked Issue #34 records.

## Current status

- **AAMAZ first-run setup and pricing:** 1/1 local synthetic PASS; 0/1 connected. The application source is PR [#115](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/115) at `3e4f1332d8aa0435efedc1f802ce968c7eb80341` (C6 scoped synthetic PASS [#6207061669](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/115#issuecomment-6207061669)). Its current PR head `ba0d2ee9c2532e3fa689b8a3ecbc3232f6440bbf` is documentation-only. No connected Auth/PostgREST/browser acceptance is recorded.
- **First-market gates:** trading **0/3 accepted**; reconciliation/close **0/4 accepted**. TRD-01/02 remain blocked; TRD-03 minimum event fields are ready as a source definition, not accepted behavior. REC-01 is started but not accepted; REC-02 is blocked; REC-03/04 are review-only design. See C4's row status [#7484610014](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484610014), the latest payout boundary [#7486674196](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486674196), and C6's current scenario matrix [#7486698646](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/117#issuecomment-7486698646).
- **Local connected-runtime gate:** still NO-GO. The latest read-only preflight is recorded at [Issue #34 comment #7486866557](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486866557). At 23:21:58 Perth, host RAM was 15.81 GiB total and 4.81 GiB available, below the required 11 GiB. Podman 6.1.4's machine record says 2,048 MiB while `.wslconfig` says 6 GB and the running VM reports about 5.79 GiB. The kernel lists the memory controller, but Podman reports zero available cgroup controllers; `memory.max` is not writable at the inspected root and the active user scope has no usable delegated limit. No bounded container probe was run, so enforcement is unverified. No runtime configuration was changed and no container, SQL, migration, or MarketNexa service was started.
- **Commercial readiness:** no general-release customer commitment is fully verified; the Agreement and Order Form were not changed. C9's review is [Issue #34 comment #7484124940](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484124940).

## Progress by module and workstream

| Area | Evidence and current progress | Acceptance state and next dependency |
|---|---|---|
| Core calendar | PR [#118](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118) is currently at `f65e9599a90aa83484544aa89addd30dcb50615f`. C6 found a Medium API/RLS edit-only permission mismatch on prior head `0199feb9112c20889ff359c01985793d6fe22475` ([#6223974710](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118#pullrequestreview-6223974710)). C1 published a forward-only migration and regression coverage as a candidate correction; reported local synthetic results are 12 focused pytest, 26 Calendar PGlite assertions, 348 full pytest, and the full configured database suite ([C1 handoff #7486894206](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118#issuecomment-7486894206)). | C6 has started the independent exact-head retest, but no disposition is recorded yet. CAL-CORE-01 is not QA accepted. Connected Auth/PostgREST and native PostgreSQL acceptance are absent. |
| Module 1 — Inventory | PR [#103](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/103) is at `2c788de2360da4f84dd367faf2fefbcd76929cbf`. Package-level synthetic and PostgreSQL evidence is scoped to that package; it does not establish end-to-end first-market inventory acceptance. | No end-to-end inventory acceptance is recorded. First-market TRD gates remain 0/3. |
| Module 2 — Products, Services, and sales | PR [#109](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/109) is at `28a2006ba972ec1b22eac1a8ba300cb6339ebb5a`; integration PR [#110](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/110) is at `df9bc0a9cad61f7a2094b61c280f39bee14f04a9`. PR [#120](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/120) at `632a547b3aed83a09d70e0d57475fcea3001544f` has scoped C6 synthetic PASS [#6222039250](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/120#pullrequestreview-6222039250). AAMAZ source behavior is locally synthetic only (PR #115). | No priced durable sale/tender, connected setup, or release acceptance. TRD-01/02 are blocked; PR #120's quantity-based lead-time integration does not imply priced checkout or settlement. |
| Module 3 — Production planning | PR [#121](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121) is at `a1832fc42c0d0dba6143025b45f8240bf0791bc4` with the v0.4 proposal. C6 found the content aligned with C5's map but requested a Low PR-title/body metadata correction ([#6224106244](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121#pullrequestreview-6224106244)); C1 corrected the metadata and requested retest [#7486910979](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121#issuecomment-7486910979). C5's correction is draft PR [#123](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/123) at `6d5c463e5795b77f00d1d16ae98944329721dea4`, with scoped docs PASS [#6224041676](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/123#pullrequestreview-6224041676), based on earlier PR #121 head `62d7dd7030bb2251287d756936cdd1dfe530806c`. | Proposal only; no accepted availability contract or implementation. C6 metadata retest is pending. Source ownership, API/RLS and projection, revision/freshness, release semantics, committed-work and equipment inputs remain unresolved. C5's source findings are in [#7484631244](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/121#issuecomment-7484631244). |
| Module 4 — Sales/social insights | Optional, later-release scope; no current implementation or acceptance denominator is recorded in the current planning snapshot. | Not yet measurable; no launch or subscription promise is supported. |
| Module 5 — Purchasing | No independent eligible implementation or acceptance denominator is recorded. Recommendations depend on approved Module 2 purchasing sources. | Not yet measurable; do not infer a procurement commitment. |
| Module 6 — Accounting and Finance | The requirements and review-only export direction do not establish posted accounting. D-05 and D-06B remain qualified-accountant gates. C4's payout evidence boundary is planning-only; C4 is a proposed source owner pending C9 assignment, while C1 owns shared tenant/auth/audit/idempotency review ([#7486674196](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486674196)). | No payout-source implementation, live settlement, refund, journal, or accounting acceptance. REC-02 remains blocked; source-owner assignment and qualified accounting review are needed. |
| Workforce and Payroll | No current implementation/acceptance denominator is recorded in this evidence batch. Payroll self-service seat classification is also not evidenced in the commercial records reviewed by C10. | Not yet measurable; no seat or payroll-service promise is supported. |
| Help & Support / Operations | PR [#122](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/122) at `f444b50f8c651c849cd6470f2b7fe3b97f7504d0` has scoped C6 documentation PASS [#6222278096](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/122#pullrequestreview-6222278096). Evidence is limited to local synthetic ticket/help behavior and manual in-app notices; C3's checklist is [#7486586245](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486586245). | No production SLA/response commitment, outbound outage notice, status/ETA, account/data recovery, or secure customer-link promise is evidenced. |
| Customer-data operations | Owner-approved §9.2 wording is recorded at [Issue #34 #7484411847](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484411847). C10/C9 found no evidence of a full data-flow inventory or enforced consent/use controls; the source check is [#7484465929](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484465929). | Policy wording is resolved and is not reopened below. Technical enforcement, provider/subprocessor retention, notices, legal-hold/release, deletion confirmation, restore/hold tests and incident-preservation evidence remain unverified. |

## Blocker register

| Blocker | Effect | Required evidence or owner action |
|---|---|---|
| Local runtime resources and cgroup delegation | Connected synthetic testing and real AAMAZ entry remain blocked. Current host has 4.81 GiB available; controller enforcement is unverified. | Owner answers Runtime Option A below. After RAM upgrade and authorization, C8 must verify >=11 GiB host RAM, the intended VM allocation, and kernel-enforced limits with a bounded disposable probe before starting the stack. C6 then performs connected synthetic QA. |
| Calendar permission parity | PR #118 has a candidate migration/test correction for the prior direct RLS write with edit permission alone while the API requires view and edit. It is not independently accepted yet. | C6 exact-head retest at `f65e9599a90aa83484544aa89addd30dcb50615f`; then connected acceptance remains a separate gate. |
| First-market transaction and close | Trading 0/3; close 0/4. Sale/tender and offline/sync paths are blocked. REC-01 is started, REC-02 blocked, and REC-03/04 are review-only. | C4/C1 shared contracts, explicit task assignment, synthetic acceptance, and separate qualified accounting review. Keep all posting and settlement live paths disabled until gates pass. |
| Payout source and ownership | C4 proposes factual payout capture/import and human match suggestions; source owner is not yet assigned by C9. File import also needs provider/source, format, sanitized sample and stable file-row identity. | C9 assignment; C1 permission/audit/idempotency contract; C4 source evidence; C6 independent suites. No payout implementation is implied by the proposal. |
| Module 3 availability | Current v0.4 proposal remains unaccepted. C6's Low finding concerns PR metadata only; the metadata retest is pending. C5's correction PR #123 is stacked on the earlier v0.3 proposal. | C6 closes the metadata retest; C1/C9 reconcile the source-map correction with current #121 lineage. No implementation authority follows. |
| Accounting, tax and refunds | D-05/D-06B and D-07 remain open before affected live accounting/refund/settlement operations. | Qualified accountant review for classification, recognition, fees, variance and journals; Owner response to D-07; maintain synthetic draft/review-only behavior meanwhile. |
| Commercial and support claims | General-release commitments remain unverified; backup/data-use operating evidence is missing. | Complete legal/commercial evidence and operational controls before any customer-facing commitment. Keep the agreement and order form unchanged pending Owner and Australian legal review. |
| Board freshness | C7's next Task Board row refresh is not yet published. | Treat this pack as preliminary. C7 publishes its proposed changes, then C6 reviews the exact Board head and the pack is reconciled. |

## Owner decisions requested

### 1. Runtime Option A — bounded local connected-test environment

**Question**

May C8 make a bounded, local-only attempt to configure the isolated synthetic Auth/PostgREST/PostgreSQL runtime after the RAM upgrade?

**Selectable answers**

- **A — Authorize the bounded attempt (recommended, gated):** proceed only after host available RAM is at least 11 GiB, the Owner-approved VM allocation is visible, a supported memory-controller delegation path is established, and a small disposable container proves the configured cap is enforced. Stop before stack startup if any gate fails. The earlier candidate envelope was 8 GiB VM / 4 vCPU with container caps totaling at most 7 GiB; it was unvalidated and needs confirmation against the upgraded host ([Issue #34 #7448350752](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7448350752)). This authorization would not permit real data entry; C6 connected synthetic PASS is still required.
- **B — Use a separate bounded machine:** keep this PC's Podman/WSL settings unchanged and use an already available or separately Owner-provisioned machine with at least 16 GiB RAM and enforceable limits. No purchase or spending is authorized by this answer.
- **C — Defer:** make no runtime changes; keep connected QA and real AAMAZ entry blocked.

**Additional comments**

Specify or confirm the intended VM memory/CPU allocation. No answer is recorded yet. The current host reading is 4.81 GiB available; runtime startup remains NO-GO.

**Why it matters**

Connected Auth/PostgREST, database and browser checks cannot be completed safely until memory is both allocated as intended and demonstrably enforced. Local synthetic source passes do not replace these checks.

### 2. D-07 — refunds, disputes and uncleared receipts

**Question**

What numerical limits, if any, apply to Owner/delegated-staff refunds, and how should chargebacks, disputed payments and uncleared receipts be held, reviewed and cleared? This is the open D-07 scope in the [Decision Required register](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/7361a6efae989f20588fb52f2e448e9b4f9d92ed/docs/requirements/DECISIONS_REQUIRED.md).

**Selectable answers**

- **A — Keep the conservative interim hold/review path (recommended):** Owner-only operational handling, no inferred numeric ceiling, and no automatic clear, post or journal. Permit synthetic draft/review cases and manual reconciliation only until limits/dispute states and accounting effects receive the required review.
- **B — Set limits and grants now:** specify fixed or percentage limits, delegated roles/approval route, and explicit disputed/chargeback/uncleared-receipt states. Accounting recognition, fee, variance and journal treatment still require qualified accountant review.
- **C — Defer live exceptions:** keep live refunds, chargebacks and settlement changes disabled; continue synthetic draft/review behavior.

**Additional comments**

Record any limit or exception rules, including whether the conservative interim path remains in force. No D-07 answer is recorded.

**Why it matters**

The application has no complete invoice/payment/refund/bank lifecycle. A disputed or uncleared payment must not be mistaken for cleared funds or cause an unsupported refund, settlement or journal.

### 3. Service Data scope for secondary-use restrictions

**Question**

Should the already approved §9.2 secondary-use restrictions also cover Service Data that is linked to, derived from, or reasonably linkable to Customer Data, or should Service Data have a separate explicitly defined scope and safeguards?

**Selectable answers**

- **A — Extend the same restrictions to linkable/derived Service Data (recommended):** do not use that data for secondary analytics, product improvement or model training unless the Customer separately agrees in writing to specified data, purpose and safeguards, and the use is lawful.
- **B — Define a separate Service Data scope:** specify permitted use, identifiability/linkability tests, retention, access and customer safeguards, subject to Australian privacy/legal review before wording is used externally.
- **C — Defer:** do not use linkable Service Data for secondary analytics, product improvement or model training until a scope is approved.

**Additional comments**

No Service Data-specific Owner answer was found in the reviewed Decision Required register snapshot or Issue #34 records. C10's local agreement check surfaced this as a possible scope gap; that pack remains unpublished. This is separate from the resolved §9.2 wording and does not reopen it.

**Why it matters**

Owner approved §9.2 internal wording for Customer Data at [Issue #34 #7484411847](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484411847), but C10's agreement check notes Service Data is excluded from the Customer Data definition and no specific derived/linkable-data treatment is recorded. The inspected Decision Required register has no Service Data-specific entry. A clear scope prevents inconsistent contract language and unapproved secondary use. Australian privacy/legal review is still needed; this pack is not legal advice.

## Resolved direction and review lanes

- **§9.2:** the Owner-approved internal policy wording is resolved. It must not be reopened as a decision. The separate question above concerns only whether the same restrictions cover linkable or derived Service Data. Technical consent gates, data-flow inventory, audit, deletion/export and negative tests are not evidenced; policy approval alone does not prove enforcement.
- **Qualified accounting review:** route D-05/D-06B and accounting effects of D-07 (classification, recognition, fees, variance, periods and journals) to a qualified accountant. This is a professional-review dependency, not an additional Owner questionnaire item.
- **Australian legal/privacy review:** review the final Customer Data/Service Data wording, privacy handling, backup/deletion and notices before any external commitment.
- **Unrecorded commercial terms:** C10's local review found no recorded acknowledgement/proof-of-receipt rule, annual notice timing/channels, blanket lifetime grandfathering beyond paid-term protections, direct-debit/provider/retry terms, customer-agreed future start-date precedence, or Payroll self-service seat classification. These are evidence/contract-completion dependencies, not automatic new Owner decisions in this pack. Reconcile them against the CDR and legal review before publishing customer terms.

## Next handoffs

1. Owner records answers to the three questions above, or selects defer where appropriate.
2. C7 publishes the refreshed Task Board; C6 checks the exact new Board head. Reconcile this preliminary pack against that reviewed source.
3. Runtime stays held until the approved post-RAM checks pass. Then C8 records the enforced-limit probe and starts only the disposable local synthetic stack; C6 owns connected independent QA.
4. C9 assigns REC-02 ownership and routes the qualified accounting/legal reviews. No branch merge, live-data entry, external offer or release is authorized by this pack.
