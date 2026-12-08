# MarketNexa Owner Review Pack

**Status:** Preliminary draft for Owner review | **Evidence cut:** 9 December 2026, Australia/Perth
**Purpose:** Summarize current delivery evidence, blockers, and the Owner choices still needing an answer. This pack does not approve product release, commercial commitments, runtime startup, or live-data use.

## Evidence basis and limits

This snapshot uses Task Board PR [#107](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107) at exact head `5c18ed286269667a0ed320ecef6d18b5909e0566` (base `7361a6efae989f20588fb52f2e448e9b4f9d92ed`). C7's final Owner-queue correction is [Issue #34 #7499223509](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499223509); it records the conditional Option A approval, preserves the post-upgrade RAM/allocation/enforcement gates, and reconciles the Board's D-07 queue to the four recorded Owner operating-control decisions. C6 independently PASSed that D-07 correction at this exact Board head, scoped to status reconciliation [review #6231323142](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107#pullrequestreview-6231323142), [Issue #34 #7499241435](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499241435). The pack keeps only the unsupplied numeric limits and professional accounting treatment open, and remains preliminary pending C6 review of its refreshed exact head.

The published Task Board, requirements and module PR heads listed below were refreshed on 9 December. The linked Issue #34 records include the C8 runtime plan and C10 internal-review handoff recorded on 9 December. The Board records AAMAZ setup/pricing at 1/1 local synthetic and 0/1 connected, first-market trading at 0/3, and reconciliation/close at 0/4. For other modules, no shared acceptance denominator is established; this pack marks those as **Not yet measurable** rather than infer a count. Evidence below separates local synthetic, connected acceptance, professional review, and release evidence. A passing local suite does not imply connected or production acceptance. Decision references are the [Decision Required register at source commit `7361a6ef`](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/7361a6efae989f20588fb52f2e448e9b4f9d92ed/docs/requirements/DECISIONS_REQUIRED.md), current requirements PR [#117](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/117) at `108db8cbe20ed0678bdb7d86eab1b69cf8da9b3c`, the [calendar contract at PR #118 head `f65e959`](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/f65e9599a90aa83484544aa89addd30dcb50615f/docs/contracts/MARKETNEXA_CALENDAR_EVENT_CONTRACT_V1.md), and the linked Issue #34 records.

## Needs you now

> **Owner decisions and action**
>
> 1. **D-07 numerical limits:** supply an AUD cap per staff-prepared refund, a cumulative AUD cap per market event, and an AUD payout-fee variance limit—or keep them unset. The four D-07 operating controls are already recorded; only these amounts remain open.
> 2. **Calendar holiday scope:** choose the initial geography/source and required coverage, refresh cadence, omission/conflict handling, location override behavior and date-display rules. Provider integration remains off pending review.
> 3. **Proposed Service Data scope:** decide whether §9.2 restrictions should extend to customer-linked/derived Service Data or use a separately reviewed scope. This is an undecided policy extension; approved §9.2 wording is not reopened.
> 4. **Owner action — qualified accounting reviewer:** name a qualified accountant and a contact channel. C9 will route the review once the Owner supplies the name/channel.

## First-run dependency — conditional runtime Option A

Owner conditionally approved the bounded, non-paid Option A attempt at [Issue #34 #7498961177](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7498961177). This is separate from the decisions above. Startup remains NO-GO: wait for the Owner's explicit RAM-upgrade-installed confirmation, then C8 must verify at least 11 GiB host-available RAM, the intended VM allocation and enforceable memory limits with the bounded probe; C6 connected synthetic PASS must precede real AAMAZ entry. The last read-only preflight remains below the RAM threshold. C8's pre-RAM configuration and fallback plan, including the narrow global-WSL-setting approval issue, is [Issue #34 #7534042741](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7534042741); the Option B asset correction is [#7534121157](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7534121157).

## Delivery milestones and targets

Targets are planning signals, not release commitments. Estimates and targets remain contingent on assignment, contracts, exact-head QA and applicable Owner gates. The Task Board PR [#107 at exact head 5c18ed286269667a0ed320ecef6d18b5909e0566](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/107) requests implementation estimates and a C6 QA-window estimate by 14 December 2026.

| Milestone | Accepted / required | Target | Driving work and Owner inputs |
|---|---:|---|---|
| AAMAZ setup and pricing | **1/1 local synthetic; 0/1 connected** | Up to five business days after the runtime gates clear (provisional duration, not a calendar commitment); connected QA-window estimate: estimates due 14 December 2026. | C8 post-upgrade resource/enforcement checks, then C6 connected synthetic QA. Owner must confirm the RAM upgrade before checks; provide actual setup/product/price values only after C6 connected PASS. Google Sheets remains the official record. |
| First-market trading | **0/3 accepted** | estimates due 14 December 2026. | C9 assigns TRD-01..03; C1/C4 pin source and permission contracts and provide effort/dependency estimates; C6 provides QA-window estimate. Owner resolves bounded Calendar scope. D-07 numerical limits do not block ordinary trade capture. |
| Reconciliation / close | **0/4 accepted** | estimates due 14 December 2026. | C9 assigns REC-01..04; C1 defines payout permissions/idempotency, C4 defines factual payout source evidence and format, and C6 estimates the QA window. Owner supplies D-07 limits and names the qualified accounting reviewer; REC-03/04 remain review-only until accepted. |

## Reference — detailed module, commercial, and QA evidence

### Current status
C8's 9 December pre-RAM configuration, restore and fallback plan is recorded at [Issue #34 #7534042741](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7534042741); it confirms that no RAM-upgrade-installed Owner notice or specific Option B asset is currently evidenced.

- **AAMAZ first-run setup and pricing:** 1/1 local synthetic PASS; 0/1 connected. The application source is PR [#115](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/115) at `3e4f1332d8aa0435efedc1f802ce968c7eb80341` (C6 scoped synthetic PASS [#6207061669](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/115#issuecomment-6207061669)). Its current PR head `ba0d2ee9c2532e3fa689b8a3ecbc3232f6440bbf` is documentation-only. No connected Auth/PostgREST/browser acceptance is recorded.
- **First-market gates:** trading **0/3 accepted**; reconciliation/close **0/4 accepted**. TRD-01/02 remain blocked; TRD-03 minimum event fields are ready as a source definition, not accepted behavior. REC-01 is started but not accepted; REC-02 is blocked; REC-03/04 are review-only design. See C4's row status [#7484610014](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484610014), the latest payout boundary [#7486674196](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486674196), and C6's current scenario matrix [#7486698646](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/117#issuecomment-7486698646).
- **Local connected-runtime gate:** still NO-GO despite conditional Owner authorization for Option A at [Issue #34 #7498961177](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7498961177). The read-only preflight is recorded at [Issue #34 #7486866557](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486866557). At 23:21:58 on 7 December (Perth), host RAM was 15.81 GiB total and 4.81 GiB available, below the required 11 GiB. Podman 6.1.4's machine record says 2,048 MiB while `.wslconfig` says 6 GB and the running VM reports about 5.79 GiB. The kernel lists the memory controller, but Podman reports zero available cgroup controllers; `memory.max` is not writable at the inspected root and the active user scope has no usable delegated limit. No bounded container probe was run, so enforcement is unverified. No runtime configuration was changed and no container, SQL, migration, or MarketNexa service was started. The Owner authorization does not waive any resource gate.
- **Commercial readiness:** no general-release customer commitment is fully verified; the Agreement and Order Form were not changed. C9's review is [Issue #34 comment #7484124940](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484124940).

### Progress by module and workstream

| Area | Accepted / required or measurability | Local synthetic evidence | Connected status | Release status |
|---|---|---|---|---|
| Core calendar | Full CAL-CORE acceptance **Not yet measurable**; C6 scoped authorization-parity PASS only at PR #118 `f65e9599a90aa83484544aa89addd30dcb50615f` ([#6231113646](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/118#pullrequestreview-6231113646)). | 12 focused pytest and 26 Calendar PGlite assertions; synthetic API/RLS role checks only. | No connected Auth/PostgREST or native PostgreSQL evidence; combined ordered migration replay 058→059→060 remains unverified. | No calendar release/adapter acceptance. |
| Module 1 — Inventory | Package A has scoped PASS; end-to-end module/market acceptance **Not yet measurable**. PR #103 current package source `2c788de2360da4f84dd367faf2fefbcd76929cbf`; C6 result [Issue #34 #7412942320](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7412942320). | Synthetic disposable PostgreSQL package result only; no full first-market workflow acceptance. | No connected acceptance recorded. | No module or release acceptance claimed. |
| Module 2 — Products, Services, and sales | AAMAZ setup/pricing **1/1 local synthetic, 0/1 connected**. PR #109/#110 and integrated PR #120 remain scoped work; no overall Module 2 denominator. | PR #115 app source `3e4f1332d8aa0435efedc1f802ce968c7eb80341` C6 scoped PASS #6207061669; PR #120 has scoped synthetic PASS #6222039250 for its registered lead-time suite. | First-run connected checks blocked by runtime gate. | No priced durable sale/tender or general release acceptance. |
| First-market trading | **0/3 accepted**: TRD-01/02 blocked; TRD-03 source fields ready, not behavior-accepted. | Planning matrices and source inspection are not acceptance passes. | No connected market acceptance. | No live-market/release acceptance. |
| Reconciliation / close | **0/4 accepted**: REC-01 started but not accepted; REC-02 blocked; REC-03/04 design/review only. | C6 scenarios are planning coverage; no end-to-end reconciliation acceptance. | No connected acceptance. | No live close or posting acceptance. |
| Module 3 — Production planning | Contract/implementation **Not yet measurable**; PR #121 `a1832fc42c0d0dba6143025b45f8240bf0791bc4` remains unaccepted/unpinned. C6 metadata-only PASS #6231146511 closed Low #6224106244; C5 PR #123 `6d5c463e5795b77f00d1d16ae98944329721dea4` has scoped documentation PASS #6224041676. C1 reconciled PR #123's source-map facts into PR #121 v0.4 [Issue #34 #7499037336](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499037336), reconfirmed at [#7499360843](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499360843). | Documentation/source-map review only. The reconciliation is complete, but the v0.4 proposal remains unaccepted and unpinned. | No connected acceptance. | M3 readiness NOT CLEAR; remaining projection, permission/freshness, release/active-location, committed-work and equipment-model gaps block acceptance; no implementation/release acceptance. |
| Module 4 — Sales/social insights | **Not yet measurable**; optional later-release scope. | No current accepted implementation evidence. | Not tested/accepted. | No launch or subscription promise. |
| Module 5 — Purchasing | **Not yet measurable**; no independent acceptance denominator. | Recommendations depend on approved Module 2 purchasing sources. | Not tested/accepted. | No procurement commitment. |
| Module 6 — Accounting and Finance | **Not yet measurable**; D-05/D-06B and accounting effects of D-07 require professional review. | Review-only exports and planning matrices do not establish posting. REC-02 payout boundary is design-only [#7486674196](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486674196). | No connected payout or accounting acceptance. | No live settlement, refund, journal, or accounting-release acceptance. |
| Workforce and Payroll | **Not yet measurable**; no current implementation/acceptance denominator. | No current accepted test evidence. | Not tested/accepted. | No payroll-service promise; standard Enabled User classification remains in force. |
| Help & Support / Operations | **Not yet measurable**; PR #122 documentation review PASS does not establish a full support-service denominator. | Local synthetic ticket/help behavior and manual in-app notices only; C3 checklist [#7486586245](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486586245). | No production channel/SLA acceptance. | No SLA, outbound outage notice, status/ETA, recovery, or secure-link promise. |
| Customer-data operations | **Not yet measurable**; §9.2 wording is approved but operational controls are not evidenced. | Static source review found no complete data-flow/sink map or enforced consent/use control [#7484465929](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484465929). | No connected control validation. | No verified backup/retention, legal-hold/release, deletion, restore/hold, or incident-preservation process. |

### Blocker register

| Blocker | Effect | Required evidence or owner action |
|---|---|---|
| Local runtime resources and cgroup delegation | Connected synthetic testing and real AAMAZ entry remain blocked. Host preflight recorded 4.81 GiB available; controller enforcement is unverified. Owner conditionally approved Option A at [#7498961177](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7498961177), but the preconditions fail. | After the RAM upgrade, C8 must verify >=11 GiB host RAM, the approved VM allocation, and kernel-enforced limits with a bounded disposable probe before any stack start. C6 then performs connected synthetic QA before real AAMAZ entry. |
| Calendar source, coverage, refresh and overrides | PR #117 requirements and PR #118 contract call for location-aware public holidays, but no provider/feed or geographic coverage has been selected; override, refresh, omission/conflict, timezone/date-only and outbound reminder rules remain proposed. The contract is not an adapter authorization. | Owner resolves the bounded design question below. C1 validates source coverage/terms and source-owner permissions; no provider contact, import, refresh or adapter is enabled before the required review and exact-head QA. |
| Calendar integration evidence | C6 scoped API/RLS permission-parity PASS is recorded at PR #118 head `f65e9599a90aa83484544aa89addd30dcb50615f`. The integrated migration order with #119 migration 059 has not been replayed in the reviewed #118 checkout. | Verify combined ordered replay 058 → 059 → 060 and keep connected/native acceptance separate. |
| First-market transaction and close | Trading 0/3; close 0/4. Sale/tender and offline/sync paths are blocked. REC-01 is started, REC-02 blocked, and REC-03/04 are review-only. | C4/C1 shared contracts, explicit task assignment, synthetic acceptance, and separate qualified accounting review. Keep all posting and settlement live paths disabled until gates pass. |
| Payout source and ownership | C4 proposes factual payout capture/import and human match suggestions; source owner is not yet assigned by C9. File import also needs provider/source, format, sanitized sample and stable file-row identity. | C9 assignment; C1 permission/audit/idempotency contract; C4 source evidence; C6 independent suites. No payout implementation is implied by the proposal. |
| Module 3 availability | Current v0.4 proposal remains unaccepted/unpinned. C6 closed the Low PR metadata finding at #121 head `a1832fc42c0d0dba6143025b45f8240bf0791bc4` (metadata-only PASS #6231146511). C5's source-map PR #123 is stacked on the earlier v0.3 proposal; C1 reconciled its source-map facts into #121 v0.4 [Issue #34 #7499037336](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499037336), reconfirmed at [#7499360843](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499360843). | Reconciliation is complete. Remaining blockers are Sales/Market projection and permission parity, revision/freshness semantics, Market release/active-location semantics, no authoritative committed-work source or owner, and no equipment capacity/downtime/scheduled-work model or owner. The on-hand source facts are not an integrated availability adapter. M3 readiness is NOT CLEAR; no implementation authority follows. |
| Accounting, tax and numeric exception limits | D-05/D-06B and qualified accounting treatment remain open. All four D-07 operating-control choices are recorded, but per-refund, cumulative market-event and payout-variance AUD limits are unset. | Qualified accountant review for classification, recognition, fees, variance and journals. Owner supplies numeric limits before staff may approve within them; until then, preserve the recorded hold/review and escalation rules. |
| Commercial and support claims | General-release commitments remain unverified; backup/data-use operating evidence is missing. | Complete legal/commercial evidence and operational controls before any customer-facing commitment. Keep the agreement and order form unchanged pending Owner and Australian legal review. |
| Board exact-head review | PR #107 head `5c18ed286269667a0ed320ecef6d18b5909e0566` records the conditional Owner Option A approval and the four D-07 operating controls; C6 scoped PASS #6231323142 closes the prior-head Low finding #6231285851 for this exact Board revision. | C6 independent documentation review of this refreshed pack remains pending. Runtime startup remains blocked until C8's gates pass. |

### Owner decisions and recorded conditions

#### Runtime Option A — conditional approval recorded; execution held

**Owner decision recorded**

The Owner conditionally approved the bounded, non-paid local runtime attempt in [Issue #34 #7498961177](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7498961177), following the earlier proposal [#7448350752](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7448350752). No further answer is requested before the RAM upgrade and post-upgrade preflight.

**Conditions before startup**

- C8 measures at least 11 GiB available host RAM.
- Podman VM reports the intended isolated allocation.
- C8 confirms a usable delegated memory controller and proves the configured cap is enforced with a small disposable container.
- If any gate fails, keep the stack stopped. A separate bounded machine requires separate verification and Owner approval; spending is not authorized.
- After all gates pass, C6 must independently record connected synthetic PASS before any real AAMAZ data entry.

**Current status**

The latest preflight measured 4.81 GiB available; VM allocation and enforceable memory limits remain unverified. No configuration change, container, SQL, migration, or service start has occurred.
The pre-RAM configuration/restore plan is in Issue #34 #7534042741; its narrow approval question concerns the global .wslconfig memory setting. No specific Option B host is identified, as confirmed in #7534121157.

#### D-07 — refunds, disputes and uncleared receipts

**Question**

What AUD limits should apply to (1) each staff-prepared refund, (2) cumulative refunds for one market event, and (3) a payout fee/variance mismatch? The Owner has answered all four D-07 operating-control questions in [#7499008524](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499008524), [#7499016410](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499016410), [#7499041006](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499041006), and [#7499052305](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7499052305); the numeric caps remain unset.

**Recorded operating rules**

- Staff need an explicit tenant grant and both configured refund caps. While either cap is unset, staff may prepare a refund for approval. An Owner or higher-authority manager/Admin may approve an over-cap refund in person for that refund using their own approval code; record initiator, approver and amount without elevating the staff session.
- Disputed, charged-back, unconfirmed or uncleared payments stay held pending human verification. Only the Owner or an authorized manager may clear a hold based on linked provider/bank evidence, with the clearer recorded.
- For a partial-shipment return, cancel unshipped quantities and release reservations; separately review any amount due. Inspect shipped returns before refund approval or restock. Retain links to the order, shipment, return and refund.
- For payout/fee mismatch, keep expected and actual amounts separate. An authorized manager may accept a mismatch within the Owner-set AUD limit after reviewing provider evidence and recording a reason. Above the limit, or while it is unset, keep it open for Owner review.

**Selectable answers**

- **A — Keep all three numeric limits unset for now (recommended):** staff may prepare refunds only; an Owner or authorised higher-authority manager may approve a specific refund using the recorded approval-code procedure. A payout mismatch remains open for Owner review while its limit is unset. The four operating rules already recorded remain in force.
- **B — Set limits now:** provide an AUD per-refund cap, cumulative per-market-event cap, and payout-fee variance limit in the Additional comments. The recorded hold, approval, return-inspection and evidence-link rules remain unchanged.
- **C — Disable affected live exception paths:** keep live staff refunds and payout-mismatch acceptance disabled until the numeric values are supplied; synthetic drafts and review may continue.

**Additional comments**

If selecting B, enter these separately: (1) AUD cap per refund, (2) cumulative AUD cap per market event, and (3) AUD payout-fee variance limit. No numeric amount was supplied. The accounting reviewer and treatment remain outstanding.

**Why it matters**

The recorded controls require configured caps before staff can approve within limits; unset caps route approval to Owner or higher-authority manager. A mismatch above the variance limit, or with the limit unset, remains open for Owner review. Qualified accountant review of recognition, period, fees, variance treatment and journals remains a separate professional gate. D-07 does not block ordinary confirmed sale capture, cash-up, factual payout evidence, or non-posting review exports.

#### Calendar — holiday sources, coverage, refresh, overrides and date display

**Question**

Which bounded calendar source and coverage rules should C1 design for before any holiday feed, import, automatic refresh, location override or external reminder is enabled? The requirements are in [PR #117 at `108db8c`](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/108db8cbe20ed0678bdb7d86eab1b69cf8da9b3c/docs/MARKETNEXA_CALENDAR_AND_SEASONAL_PRODUCTION_REQUIREMENTS.md); open design choices are recorded in the [PR #118 calendar contract at `f65e959`](https://github.com/aaronpalmer1978-dev/aamaz-erp/blob/f65e9599a90aa83484544aa89addd30dcb50615f/docs/contracts/MARKETNEXA_CALENDAR_EVENT_CONTRACT_V1.md#L86-L106) and [Issue #34 #7486931831](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7486931831).

**Selectable answers**

- **A — Keep provider integration and automatic refresh off until scope is approved (recommended):** preserve the current basic event context only. Treat any future manual/iCalendar import as design-only until preview, idempotency and conflict tests pass; label geographic coverage incomplete; do not silently delete omitted source dates or overwrite manual edits. Leave location overrides unconfigured until replace/augment and multi-location behavior are chosen. Confirm C1's proposal to display timed events in the tenant IANA time zone and preserve all-day ISO dates without UTC shift; keep reminders in-app only.
- **B — Approve a bounded source-design task:** name the initial countries, regions/localities and stable identifiers; approve a source per scope after coverage/terms review; specify refresh cadence, attribution, omission/manual-conflict handling, whether location overrides replace or augment the business default, and how multiple locations combine. Confirm or amend the date-only/time-zone display proposal. This authorizes design only, not provider contact, runtime configuration or feed activation.
- **C — Defer holiday sources and imports:** leave provider feeds, import/refresh, location overrides and date-derived reminder behavior out of scope; use only the existing minimal Market Event context.

**Additional comments**

The C1 contract lists candidate source families for Australia, the UK, the US and Italy, but none is selected, contacted or implemented. Add the initial geographic scope and any amendments to option A's fail-closed behavior. Holiday availability classification must remain explicit and tenant-scoped; no scheduler or outbound notice is authorized by this decision.

**Why it matters**

Public-holiday coverage differs by jurisdiction and locality. An unverified source can omit closures or misstate coverage; ambiguous refresh and override behavior can duplicate, remove or replace manual dates; time-zone conversion can shift all-day events. The current C6 PASS covers only API/RLS authorization parity, not holiday or adapter acceptance.

#### Service Data scope — proposed, undecided policy extension

**Question**

Should §9.2's already approved secondary-use restrictions also cover Service Data linked to or derived from Customer Data, or should Service Data have a separately defined scope and safeguards? C10's 8 December agreement review identified this as a genuine proposed clarification; no Owner answer is recorded.

**Selectable answers**

- **A — Apply the same restrictions to customer-linked/derived Service Data (recommended):** no secondary analytics, product improvement or model training unless the Customer separately agrees in writing to specified data, purpose and safeguards, and the use is lawful.
- **B — Define a separate Service Data scope:** specify permitted use, identifiability/linkability, retention, access and safeguards after Australian privacy/legal review, before any external wording is used.
- **C — Defer:** do not use customer-linked Service Data for secondary analytics, product improvement or model training until the scope is reviewed and approved.

**Additional comments**

This is a proposed, undecided policy-scope extension only; it does not ask the Owner to restate or reopen §9.2's approved wording. The reviewed Decision Required register snapshot and Issue #34 contain no Service Data-specific answer. C10's internal evidence-to-commitment review is documented in draft [PR #125](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/125) at exact head [`2464319c7d161733c9eb2aa4772602898cf0e618`](https://github.com/aaronpalmer1978-dev/aamaz-erp/commit/2464319c7d161733c9eb2aa4772602898cf0e618) (base `e3a8d015cd9c4b0772bbb5c3dcdad7d031a76ffb`), with handoff [Issue #34 #7534194125](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7534194125). It is an internal review, not approved wording or a general-release sign-off.

**Why it matters**

Owner approved §9.2 internal wording for Customer Data at [Issue #34 #7484411847](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484411847), but C10 reports Service Data is excluded from the Customer Data definition and customer-linked telemetry treatment is not clear. A reviewed scope prevents inconsistent terms and unintended secondary use. Australian privacy/legal review is required; this pack is not legal advice.

### Resolved direction and review lanes

- **§9.2:** Owner-approved internal policy wording is resolved and must not be reopened. The Owner decision and C9's earlier technical evidence review are preserved at [Issue #34 #7484411847](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484411847); C10's source/control evidence is [#7484465929](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7484465929). The separate Service Data question above is a proposed, undecided scope extension and does not change the approved text. Technical consent gates, data-flow inventory, audit, deletion/export and negative tests are not evidenced; policy approval alone does not prove enforcement.
- **Qualified accounting review:** route D-05/D-06B and accounting effects of D-07 (classification, recognition, fees, variance, periods and journals) to a qualified accountant. This is a professional-review dependency, not an Owner policy substitute.
- **Australian legal/privacy review:** review Service Data scope, provider terms/coverage, backup/deletion, legal-hold/release, notices and privacy wording before external commitments. C10's local operational review found no verified deletion notice/legal-hold workflow.
- **Commercial term dependencies:** C10's 8 December local review found no exact Owner answer for D-13 renewal/price notice lead times, payment provider/method/retry cadence, trial modules if offered, package contents/prices, or deletion notice/legal-hold workflow. Do not invent terms or present them as approved; reconcile with the CDR and legal/commercial review before offers. No general acknowledgement/proof-of-receipt or lifetime-grandfathering promise is recorded or made by this pack. Payroll self-service is not a separate decision; the standard Enabled User rule applies.

- **C10 internal-review evidence:** [draft PR #125](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/125) exact head [`2464319c7d161733c9eb2aa4772602898cf0e618`](https://github.com/aaronpalmer1978-dev/aamaz-erp/commit/2464319c7d161733c9eb2aa4772602898cf0e618) (base `e3a8d015cd9c4b0772bbb5c3dcdad7d031a76ffb`), [Issue #34 handoff #7534194125](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7534194125). It is documentation-only; Agreement, Order Form, Review Register and C9 Sign-off Pack remain unchanged. Counsel brief and quote-request draft are excluded. This evidence crosswalk does not constitute C9 verification, legal/accounting review or Owner approval.

### Next handoffs

1. C8 holds runtime startup until the already-approved Option A's post-RAM gates pass: >=11 GiB free, intended VM allocation, enforceable memory limit and bounded probe. C6 then performs connected synthetic QA before real AAMAZ entry.
2. Remaining Owner inputs are the three numeric D-07 limits, the bounded calendar source/design choices, and Service Data scope; accounting/legal review remains separate.
3. C6 exact-head review is requested for this pack. It is based on Board #107 head `5c18ed286269667a0ed320ecef6d18b5909e0566`, whose D-07 correction has scoped C6 PASS #6231323142. No implementation, runtime, live-data, offer, merge or release authorization follows from this pack.
4. C9 assigns REC-02 ownership and routes qualified accounting/legal review. No branch merge, live-data entry, external offer or release is authorized by this pack.
