# Decisions and release gates

## Approved boundaries
- Owner-approved correction-only work on existing PR findings, without new functionality; isolated worktrees, draft heads and exact-head independent QA.
- Stage 2 stocktake local development authorization (D-34) does not grant hosted, production, live-data or Stage 3 permission.
- .MNEX licence design/documentation does not authorize runtime cryptography, keys, billing, activation or partner onboarding.

## Awaiting Owner
- CDR-20261117-001: emergency .MNEX extension duration, frequency and cumulative caps. Verify current decision status in live register before raising again.
- Other licensing trial/future-module/approval details remain decisions where source registers say unresolved; do not set defaults.

## Independent release gates
- Resolve any outstanding Medium security/API QA findings and exact-head retests.
- Establish migration 049 provenance and reproducible ordered chain; do not reconstruct missing migrations.
- Demonstrate combined integration, real PostgreSQL concurrency, connected API/RLS and hosted isolation/security.
- Resolve inherited frontend dependency audit gate.
- Explicit Owner approval for merge, deployment, production/live access and pilot activation.

For authoritative current details, read Issue #34, PR #67 board, PR #83 security/source chain, and relevant QA PR conversations.
