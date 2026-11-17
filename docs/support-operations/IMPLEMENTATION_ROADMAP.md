# Implementation roadmap

**Status updated 17 November 2026 (Australia/Perth).** Assignment 3 implemented a synthetic local Support MVP under bounded Owner authorization. The Task Board now identifies `19c8c3f` as the reviewed shared base; draft PR #32 remains blocked on the migration-037 legacy-history upgrade, and Codex 1 migrations 038–048 remain unpublished. The design below remains a roadmap for later Core integration; local completion is not production acceptance. No estimates or target dates are commercial commitments.

## Product sequence alignment

Follow the Owner's current product priorities: **1) Administration & Business Setup, 2) Products, Services & Customer Accounts, 3) Opening Inventory & Stocktakes, 4) Market POS.** Support's immediate design focus is Administration onboarding guidance, ticket categorization, safe setup diagnostics and recovery/incident readiness as detailed in [ADMINISTRATION_SUPPORT_READINESS.md](ADMINISTRATION_SUPPORT_READINESS.md). This changes prioritization only; the approved hybrid support architecture and security safeguards stay in force. No new Support implementation is authorized.

| Phase / priority | Independent implementation task | Dependencies and acceptance |
|---|---|---|
| A / P0 | Ratify support roles, consent scope, retention, coverage and provider decision records | Owner decisions SO-01–07; current D-12/D-13/D-20 remain canonical dependencies |
| A / P0 | Reconcile support API/data/audit contracts against a safe committed Core baseline | Read-only comparison recorded in CORE_INTEGRATION_REVIEW.md against `codex/development-accelerator` at `6f1b7fe`; implementation owner must still name the accepted integration SHA, confirm final Stage 2 contracts and migration ledger, and authorize changes |
| A / P0 | Threat model tenant tickets, operator API, notes, storage, outbox and diagnostics | Produce deny/positive-control matrix and explicit audit/failure contracts from ROLES_AND_SECURITY |
| A / P1 | Select tool shortlist and draft operating responsibility/coverage | Official capability/region/terms/cost review; no account/purchase until separately authorized |
| B / P0 | Implement tenant ticket/message/history API and RLS, then Help UI | Approved membership visibility; atomic audit/outbox; foreign-reference, concurrency/retry and direct REST/RPC tests |
| B / P0 | Implement separate operator identity, queue/assignment/notes and audit views | No ERP-data privilege; MFA, disable/session invalidation and private-note leakage tests |
| B / P0 | Implement private attachment quarantine/scanner and safe download | Approved limits/retention; byte validation, same-tenant references, scan failure and revocation tests |
| B / P0 | Implement scoped diagnostic-consent broker, or keep diagnostic access entirely disabled | Owner consent/revoke/exact expiry, no impersonation and fail-closed audit; external pilot must demonstrate whichever supported path is selected |
| B / P1 | Add notification retry/dead-letter handling, FAQs and reviewed notices | Recipient reauthorization, no private content in email, publish/review and recovery-channel rehearsal |
| B / P1 | Add sanitized bug/feature links and onboarding checklist | No automatic external sends or tenant provisioning; ten support workflows pass |
| C / P0 | Configure authorized redacted errors, external probes, alerts and independent status route | Provider approval, redaction tests, named primary/fallback, page/ack tabletop |
| C / P0 | Implement complete backup verification and quarterly/annual drill schedule | Approved storage/region; DB+objects+Auth/config recovery; measured AAMAZ 24-hour targets and retained generation policy |
| C / P0 | Rehearse release/rollback and security/outage incidents | Correct artifact/schema baseline, compatible rollback, no duplicate effects; restricted and public evidence separated |
| C / P0 | Perform full external pilot readiness review | All Phase B minimum controls + Phase C P0 + final product/hosted isolation evidence + agreement; Owner go/no-go |
| D / P1 | Add routing automation, richer knowledge base and reporting | Measured pilot workload, reliable permissions, approved analytics retention; human overrides and audit |
| D / P1 | Add service-level management and commercial support tiers | Approved staffing, calendar/timezone, pause/reopen rules, measurement and agreed commitments; never infer SLA from licence |
| D / P2 | Evaluate managed helpdesk migration, integrations and broader automation | Export/exit plan, tenant-safe adapter contracts, provider scope/terms; no automatic sensitive external actions |

### Status of this phase plan

- **Phase 1 local synthetic prototype:** implemented and locally tested in Codex 3's branch. Ticket text, requester/Owner reads, assigned operator queue, lead assignment, private notes, customer replies, transitions, retries and support audit are present. The prototype is an isolated FastAPI app and PGlite fixture, not mounted into the ERP API or Supabase.
- **Local help content:** published synthetic help articles and tenant-visible notices are present; operators can draft/publish/retract notices with lead-only control and transactional fixture audit. No real customer notification is sent.
- **Core contract review:** the committed reference ends at migration 037. A subsequent read-only inspection of Codex 1 `codex/market-event-pos` confirms migrations through 048, with 038–048 uncommitted and 044–048 untracked. The latest changes are stocktake/inventory-specific and do not directly collide with proposed `support_*` names. Treat 040–048 as occupied and Support version unallocated. Revalidate at a reviewed committed Codex 1 checkpoint and against the deployment ledger before integration.
- **Phase 2:** not implemented. No monitoring, provider account, real notification, status-page integration, backup job or restore exercise was performed.
- **Phase 3:** attachments and ERP diagnostic access remain absent/disabled.
- **Phase 4 external pilot:** blocked on Core integration, production identity/RLS review, policy/terms and measured recovery/incident evidence.
- **Phase 5 commercial support:** not implemented and still requires Owner decisions.

### Current migration inventory correction

The status bullets above preserve the earlier checkpoint view. Subsequent read-only inspection of Codex 1's actual `codex/market-event-pos` worktree confirms migrations through 048, with 038–048 uncommitted and 044–048 untracked. Those latest migrations are stocktake/inventory-specific and have no direct proposed `support_*` object-name collision. They remain unapproved dependencies. Treat 040–048 as unavailable and Support migration version as unallocated; see [LOCAL_INTEGRATION_READINESS.md](LOCAL_INTEGRATION_READINESS.md).

## External pilot minimum versus later expansion

Required before external onboarding: a supported ticket path and outage fallback, assigned accountable operators, verified isolation across API/database/storage/browser, safe attachments or disabled uploads, no silent ERP-data access, consent/revocation if enabled, reliable private/public messages, approved privacy/retention/support terms, operational alerting, tested incident escalation, complete backup/restore and compatible release recovery, accepted current product scope and Owner sign-off. Bulk automation, dashboards, contractual SLAs, sophisticated routing and commercial billing can wait.

Capabilities intentionally omitted from MVP must be visibly unavailable and documented in the accepted pilot scope; they cannot be claimed as passing. A minimal text-only ticket launch can precede safe uploads, but cannot accept attachments through an uncontrolled email workaround.

## Ownership and conflict map

Codex 1 owns ERP application/UI/schema/Stage 2 and canonical registers/handovers. Codex 2 owns accelerator/readiness tooling and its documentation. This branch owns the Support MVP prototype and `docs/support-operations/`; its Core contract review only records read-only observations. Avoid changes to their files, existing migrations, CI/manifests or live systems. Do not copy this checkout over either newer tree.

Future integration requires a separately authorized task: have the Core owner name a committed baseline, reconcile current Owner decisions, confirm final Stage 2 contracts and migration identifiers, adapt auth/audit/tenant interfaces, then review and accept the file-level integration proposal. Do not perform push, merge, rebase, cherry-pick or deployment under the current authorization.

Potential conflicts: Stage 2 migrations and table contracts; changing effective-permission and business-selection behavior; temporary-role implementation being confused with operator grants; duplicate notification/audit infrastructure; divergent onboarding registers; historical handover status versus current authorization; stale accelerator transfer coverage; partner-plan wording versus newer approved licence direction. Resolve at contract review, not by editing another workstream or reopening already approved business rules.

## Evidence and completion rule

Future tasks record baseline/head, changed paths, synthetic environment/config versions, commands/results, permission/denial evidence and unresolved hosted coverage. Only mark behavior verified when its real enforcement boundary is exercised. This package's verification is documentation scope, local links, whitespace and consistency only; application/database tests are not run because no implementation is changed.
