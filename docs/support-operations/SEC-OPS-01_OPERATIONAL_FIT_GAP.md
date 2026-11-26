# SEC-OPS-01 — Support Operations Fit/Gap Assessment

**Status:** Read-only design assessment; no operational control is certified or activated.
**Task owner:** Codex 3 — Help & Support / Operations.
**Assessment basis:** repository Support & Operations design documents; Owner-approved Development Knowledge and current Task Board published at PR #67 head `bfaadc15c83c5099bac8ca63736457b45d157b5f`; Issue #34 activity through C6 queue update comment [#7177892803](https://github.com/aaronpalmer1978-dev/aamaz-erp/issues/34#issuecomment-7177892803), subsequently checked for newer claims and outcomes on 26 November 2026 (Australia/Perth).

This assessment is a design/readiness artifact. It does not authorize live support operations, legal conclusions, collection of real support data, provider selection, purchase, production recovery, external communications, Core integration, or expansion of tenant/operator permissions.

## Executive assessment

MarketNexa has a detailed proposed support operating model and a local synthetic ticket/operator prototype. That is useful design and workflow evidence. It is not an operational service: no production support identity, staffing rota, provider, monitored production signal, approved ticket-retention schedule, backup execution, restore drill, cross-border data map, or externally approved incident communications path is evidenced by this assessment.

The safest next step for the AAMAZ local pilot is to complete policy and control ownership decisions, validate the applicable Core identity/audit and tenant-isolation contracts, and rehearse support and recovery procedures with synthetic tenants. Do not describe the AAMAZ 24-hour recovery targets as demonstrated capability. Smiddy's 3D Prints remains a proposed external pilot; this assessment neither creates an account nor authorizes onboarding or access to its data.

## Evidence reviewed and limits

| Evidence | What it supports | What it does not establish |
|---|---|---|
| `TECHNICAL_OPERATIONS.md` | Proposed monitoring signals, provider-selection questions, recovery inventory and rehearsal procedure. | Configured monitoring, paid service, a chosen region/provider, alert delivery, backup artifacts or measured recovery. |
| `INCIDENT_RESPONSE.md` | Proposed incident classification, responsibilities, response sequence and scenario runbooks. | Named responders, coverage, legal notification deadlines, approved public status channel or rehearsed authority. |
| `ROLES_AND_SECURITY.md` and `OPERATOR_DIAGNOSTIC_SPECIFICATION.md` | Separate platform-operator capability model and default-deny, consent-limited diagnostic design. | Core-authenticated operator identity, MFA enforcement, production authorization or enabled diagnostic adapters. |
| `DECISIONS_REQUIRED.md` | SO-01–SO-10 recommendations and unresolved decision areas. | Owner approval of the recommendations. They remain proposals unless an explicit decision record says otherwise. |
| Local synthetic Support source at `6b7789c846b1c07192d0c7972ec64dd37173397f` | A separate local FastAPI/PGlite browser prototype with tenant/operator audience separation and local workflow tests. | Core integration, production-ready authentication/RLS, live operational logging, real PostgreSQL concurrency, or independent QA of that unpublished P3 source. |
| PR #67 current Task Board snapshot | Current cross-workstream blockers and ready/blocked task distinctions. | A security sign-off or authorization beyond the exact bounded task described there. |

### Current Support source and QA dependencies

- PR #37 remains the published synthetic Support source baseline at `59a279c9dd78df5648d1caec2ff98132e83621c0`.
- PR #44's current head is `a17cb4cbbc7602b25d000befe0fa5e1d43440956`. C6 recorded scoped PASS for the seeded-content readiness correction after independently rerunning its local browser slice. This is synthetic browser evidence, not connected integration acceptance.
- PR #46's current head is `6e95a287904293af0e029699b5042a4ba90b9639`. Its corrected browser-test count and local 4/4 test evidence have a scoped PASS. Its branch still has the earlier #44 head `0c2974867b63f3a25cbf520744e4632213e94d87` as a parent, while #44 now points to `a17cb4c`; therefore #46's stack is not synchronized or integration-ready. C3 owns the source synchronization and any exact-head retest if its source changes.
- The local P3 source at `6b7789c846b1c07192d0c7972ec64dd37173397f` is pushed on `codex/support-operations`, but has no associated draft PR or independent QA result. It is based separately from #37 and its source package must not be treated as a published integration baseline. The present SEC-OPS-01 document is deliberately based on the published #37 branch and does not alter either source line.

Tests cited by the P3 source handoff use synthetic identities/data and a disposable local fixture. They are not evidence of hosted Supabase Auth/PostgREST/RLS behavior, operational service coverage or recovery.

## Fit and gaps by operational area

### 1. Support and operator access

**Designed:** Tenant roles and platform-operator roles are separate. Proposed operator capabilities distinguish queue, assignment, tenant-visible reply, private note, content management, security review and diagnostic access. Diagnostic access is opt-in, narrowly scoped, time-bound, auditable and revocable. Ordinary tenant permissions do not confer platform access, and operator status does not confer tenant membership.

**Local evidence:** The synthetic app issues distinct tenant and operator audiences/keys, limits access to the Support fixture, and does not contain an ERP-record client. Its test evidence is local only.

**Gap / risk:** There is no verified Core operator issuer/provisioning contract, MFA and session-revocation contract, or production server/database authorization. PR #67 records C1-owned security and integration issues, including a Medium audit-bypass finding on PR #91 and a blocked combined source/integration path. These conditions prevent treating local role checks or PGlite policies as the platform authorization boundary.

**Readiness action:** Before connected support, pin the C1-approved identity, membership, permission, database RLS/grant and audit contracts; define independent operator provisioning and revocation; then test both API and database denial paths. Keep diagnostic access off until a separately approved consent policy and audited broker pass independent QA.

### 2. Incidents and breach reporting

**Designed:** `INCIDENT_RESPONSE.md` separates ticket priority from incident severity; proposes SEV1–SEV3 classifications, roles, a UTC event timeline, containment, communications, recovery and post-incident review. Cross-tenant disclosure is treated as a critical security event, and sensitive evidence is restricted.

**Gap / risk:** Staffing, on-call availability, fallback contacts, acknowledgment/update intervals, incident commander authority, status publication reviewer, external customer communications and any legal/regulatory reporting duties are not operationally confirmed. Proposed 30-minute/hourly update intervals and five-working-day review are rehearsal suggestions, not service commitments or legal deadlines.

**Readiness action:** Conduct a synthetic tabletop for tenant-isolation failure, identity outage and backup failure. Record roles, escalation, safe containment authority, evidence handling and decision timestamps. Obtain jurisdiction-specific professional advice before representing any breach-notification procedure as legally complete.

### 3. Privacy and retention requests

**Designed:** The architecture calls for data minimization, restricted audit, scoped access and explicit retention decisions by data class. Diagnostic consent and use evidence should not include business-record values, tokens, raw queries or signed URLs.

**Gap / risk:** SO-04 remains unresolved. No approved schedule or production mechanism is evidenced for ticket subjects/bodies, messages, private operator notes, audit events, identity references, logs/telemetry, backups, provider copies, legal holds, deletion requests or restored copies. Attachments are deferred and disabled in the local Support MVP. There is no verified end-to-end retention/deletion or legal-hold workflow.

**Readiness action:** Inventory each data class, purpose, access path, processor, region, retention trigger, hold exception, deletion evidence and backup-expiry behavior. Ask the Owner to decide policy and obtain professional privacy/legal review where required. Do not introduce a default duration or purge job by inference.

### 4. Backup and recovery

**Designed direction:** Existing Support documentation records the approved AAMAZ target of 24-hour RPO and 24-hour RTO, quarterly restore drills, an annual comprehensive exercise, and 12 weekly / 12 monthly / 7 annual backup generations. It correctly distinguishes database backup from object-storage bytes and requires isolated restore validation, checksums/manifests, auth/RLS checks, disabled notification replay and invalidation of restored operator sessions/grants.

**Gap / risk:** The target is not proof of provider capability. No provider, region, retention implementation, independent backup copy, alerting, credentials custody, support-data backup scope, drill result, measured RPO/RTO, or restore owner is verified here. Current MVP attachments are off, but a future attachment service would require separate object backup, inventory and restore evidence. Support audit/outbox/identity configuration and provider settings must be included in an approved recovery inventory without copying secrets into the repository.

**Readiness action:** First rehearse a synthetic restore in an isolated local/disposable target. Before any production claim, select/approve the provider and region, demonstrate complete database plus object/config recovery, verify cross-tenant isolation and invalidated operator sessions/grants, and record actual RPO/RTO. No shared/live restore is authorized by this assessment.

### 5. Cross-border access and data movement

**Designed:** Technical operations guidance calls for reviewing region/residency, subprocessors, access controls, encryption, retention/deletion, egress and exit procedures before provider selection. The global security baseline must apply to every tenant; a business's country may inform versioned configuration but cannot silently weaken controls.

**Gap / risk:** No support provider/region or subprocessor is selected, and no verified data-flow map identifies where tickets, operator access, logs, backups, telemetry, support vendor copies or recovery artifacts may be stored or accessed. Cross-border staff/operator access and transfer rules have not been approved. No jurisdiction-specific legal conclusion is made here.

**Readiness action:** Map data origin, storage, replication, backup, telemetry, support access and deletion for every proposed service and operator location. Obtain Owner approval for provider/region/data-flow scope and professional privacy/legal review before processing real tenant support data.

## Readiness gates

| Gate | Minimum evidence before real tenant support operations | Current status |
|---|---|---|
| Identity and tenant isolation | C1-pinned tenant/operator identity and audit contracts; API and database denial tests on reviewed Core baseline; independent exact-head review. | **Blocked** — do not connect the local prototype. Board records C1 security/integration work and C6 verification outstanding. |
| Operator authority | Approved operator issuer, provisioning, MFA, revocation, least-privilege capability map and audited operator action path. | **Open** — architecture proposed; connected authority not established. |
| Diagnostic consent | Owner-authorized consent and revocation policy, fixed-scope broker, durable audit and concurrency/expiry tests. | **Disabled / gated** — no ERP diagnostic capability in the local MVP. |
| Ticket and audit lifecycle | Owner decisions for visibility, retention, closure/reopen and recovery; tenant-visible/private-note projections verified against connected contracts. | **Open** — local synthetic workflow is not integration evidence. |
| Incident operations | Named primary/fallback, approved escalation and communications authority, rehearsed restricted evidence handling. | **Open** — runbook is proposed. |
| Backup/restore | Approved provider/region and cost; measured isolated database/object/config restore; tested auth/session/grant invalidation and actual RPO/RTO. | **Open** — approved AAMAZ targets exist; capability is unverified. |
| Privacy and cross-border | Data-flow/subprocessor/region inventory, retention/deletion/hold policy and professional review where required. | **Open** — SO-04/SO-05 and jurisdictional assessment remain unresolved. |
| External pilot | Written pilot scope/terms and explicit activation; no assumption that Smiddy's is onboarded. | **Not authorized by this assessment.** |

For AAMAZ, the next safe readiness activity is a synthetic tabletop and isolated restore rehearsal, not a real-data support trial. Before Smiddy's 3D Prints is considered, all applicable identity, tenant-isolation, support policy, recovery, privacy, provider and written pilot-term gates must be independently reviewed and explicitly approved. No Smiddy's account, invitation or data was created/accessed.

## Owner decisions and recommendations

These are recommendations only; do not mark any SO decision approved from this assessment.

| Existing decision | Safe pilot recommendation | Why it remains a decision |
|---|---|---|
| SO-01 — Coverage/staffing/targets | Publish only explicitly staffed Perth-local pilot hours, name primary and fallback, and provide an honest out-of-hours message; avoid 24/7 or response-time promises. | Coverage and update/paging targets create operational and potentially commercial commitments. |
| SO-02 — Ticket visibility/consent authority | Ordinary members see their own tickets; Owner sees the tenant's tickets; any Admin/delegate access is a separately permissioned choice. Keep diagnostic consent Owner-only at first. | This changes tenant confidentiality and authority. |
| SO-03 — Diagnostic grant and file limits | Diagnostics and uploads remain off; if later approved, begin with exact-scope, read-only, short-lived access and proxied file access. | Enablement needs the Owner's scope/duration/file decision and tested security controls. |
| SO-04 — Retention/deletion/holds | Collect no real support content until the Owner approves purpose-based schedules and request/hold handling for each class. | No duration should be invented; backups and processor copies must be covered. |
| SO-05 — Tools/providers/regions | Use local synthetic tooling only until provider, region, subprocessors, budget, redaction and recovery scope are reviewed. | No provider purchase or connection is approved. |
| SO-06 — Pilot agreement/support entitlement | Require separately approved written scope, data terms, participation, exclusions and exit handling before any external pilot. | Smiddy's remains proposed; no commercial commitment is implied. |
| SO-07 — Incident authority/recovery/communications | Name response roles and safe reversible-action boundaries; keep external status/customer messages behind approved reviewer and channel. | Current runbook timings and roles are proposals; legal reporting requires specialist review. |
| SO-08 — Notifications/closure/reopen | Keep real notifications and automated closure disabled; use reviewed manual customer confirmation in synthetic rehearsals. | Real notices and closure timing affect customer expectations and retention. |
| SO-09 — SLAs/reporting | No contractual SLA, credit or uptime claim; collect capacity evidence only after operational controls are approved. | Commercial terms remain deferred. |
| SO-10 — Account/Owner recovery | Use the identity provider's verified member flow; prohibit support-agent MFA bypass, Owner promotion or ownership transfer. Require independent verification/dual control for privileged Owner lockout recovery. | Production identity provider and privileged recovery mechanism are not established. |

The canonical policy register and explicit Owner comments take precedence over this recommendation table. It does not create a CDR or replace one.

## Dependencies and handoff

1. **C1:** Publish the reviewed combined platform baseline, operator/tenant identity and audit contracts, tenant/RLS/API enforcement and migration/source inventory. The current Task Board records C1's PR #91 Medium audit-bypass correction and PR #83 Low documentation correction as owned blockers; the combined integration/QA-06 path remains blocked. C3 must not bypass these controls.
2. **C6:** Independently verify any corrected C1 security baseline and later connected Support scope. Local PGlite/browser PASS cannot substitute.
3. **C7:** Keep SEC-OPS-01 tracked as a C3 read-only assessment and reconcile its status with the later SEC-DESIGN-02 dependency. This document is input, not that cross-cutting design or approval packet.
4. **Owner / qualified professionals:** Decide applicable SO policies and provider/region/real-data scope; obtain privacy/legal advice for jurisdiction-specific duties and accountant review only where financial records/processes are affected.

The current Support source publication remains separately blocked on review-base reconciliation: PR #37 and the local P3 branch have overlapping files on different bases. That source-publication issue does not prevent this non-overlapping, read-only assessment, but this document does not resolve or alter it.

## Boundaries confirmed

- No hosted Supabase, production system, live tenant data, original AAMAZ data or Smiddy's data was accessed.
- No provider was selected, purchased, configured or connected; no incident was declared or communicated.
- No diagnostic record access, attachment, notification, external messaging, purge/retention job or account-recovery bypass was enabled.
- No legal advice, breach-notification conclusion, SLA, retention period, service promise or risk acceptance is asserted.
- No application code, migration, shared Core contract, Task Board, other Codex worktree or support policy was modified by this assessment.
