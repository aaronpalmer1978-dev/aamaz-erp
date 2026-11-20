# Decisions and release gates

This register summarizes historical evidence and **does not approve new policy or functionality**. Verify exact decision wording in PR #39 requirements library, Issue #34 Owner comments and current registers.

## Approved boundaries
- D-34: local Stage 2 Stocktake development/testing; no hosted, production, live data, Stage 3, merge or deployment authorization.
- D-08/D-18/D-30: prior stocktake, staff submission and location/transfer policies; use source library for exact text.
- Physical variant-stock identities may differ from parent commercial SKU. Never silently allocate a parent aggregate count across children.
- OA-06, Issue #34 comment #6995125666: five limited test/documentation packages (C2-PIPE-04/05, C4-PIPE-04/05, C5-PIPE-04), not new runtime behavior.
- Security assurance gate, Issue #34 comment #6995314903: Critical/High findings must be resolved, Medium findings reviewed/disposed with evidence; no claim of zero vulnerabilities.
- .MNEX design-only approval does not authorize runtime cryptography, keys, billing, licence issuance, activation or partner onboarding. No tenant self-award.
- Workforce Management and Payroll remain separately purchasable modules; commercial bundles/pricing/marketing deferred.
- Task Board is an execution coordination surface, not authority for new scope.

## Pending / deferred
- `CDR-20261117-001`: emergency .MNEX extension duration, frequency and cumulative caps — Awaiting Owner in reviewed history; verify current live status.
- D-05/D-38 valuation/accounting; D-06A/B tax; D-07/D-33 refunds/stored-value; D-12/D-13 licensing/hosting; D-14 branding; D-23 variant-option model; D-24/D-26/D-35 variant inheritance/conversion; D-36/D-37/D-40 manufacturing/equipment; D-41 UOM precision; SO-01–SO-10 support policy — historical extraction identifies open or partly resolved questions, **not proof each ID is still pending today**.
- Commercial subscription pricing, discounts/upsell, full support commitments and provider selection deferred/unresolved as appropriate.
- 10 Nov 646-row module scope proposal, advanced inventory tracking, barcode-assisted counts, services/portal/CRM/loyalty and import wizard versions are not blanket-approved.

## Release and acceptance gates
- Resolve Medium PR #83/#67 documentation synchronization and independent exact-head QA; preserve OA-06 packet, source-pinned historical security report, original QA records.
- Establish migration 049 provenance and a reproducible ordered chain. Migration 044 was historically reserved for Stocktake stale-review return; Support migration remained unallocated. Do not invent a missing migration.
- Compatible combined integration source, real multi-session PostgreSQL concurrency, connected Auth/PostgREST/RLS and tenant isolation, full workflow tests, recovery/restore and data migration/cutover readiness.
- Resolve shared high-severity frontend dependency audit and substantiate security assurance before external pilot.
- Explicit Owner approval for merges/deployments, hosted/live access, external onboarding and commercial activation.

Historical environmental evidence must remain labelled: mocked browser tests, PGlite sequential assertions, developer-reported local PostgreSQL and independent exact-head C6 passes are different from hosted acceptance.
