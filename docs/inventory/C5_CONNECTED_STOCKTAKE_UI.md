# C5 Package A connected Stocktake UI

## Source and ownership

- C1 combined baseline synchronized into this branch: `bae62bd136c44edc50eed0061de8f2054e88df2d` (PR #103).
- C5 reviewed starting head: `2b2580585c2bdb3c7728e2fe661753b098f0ff8d` (PR #106); changes are layered on it without rewriting history.
- Pinned contract: `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`, §4.
- C5 owns the Stocktake UI, HTTP adapter consumption, workflow presentation and frontend tests. C1 owns routes, API, security, migrations and database contracts. C6 owns independent QA.
- Migration 051 is inherited from C1's combined baseline; C5 adds no migrations. Migration 049 remains excluded.

## Integrated C1 read contract

The adapter uses only the tenant-scoped `/api/business/{business_id}/inventory` HTTP root with the user's bearer token. It does not call Supabase tables or database RPCs directly and does not use the legacy V1 request format.

- `/locations` supplies tenant location IDs, names, active/default status; foreign or malformed tenant rows are discarded by the adapter.
- `/stocktake-templates` supplies tenant templates and immutable revisions; foreign revisions and revisions belonging to another template are discarded.
- `/stocktakes` supplies active submitted/reviewable sessions and history, location-scoped physical lines, product/location aggregate observations, current/baseline revision evidence, per-line review classification and comment, reconciliation cases, and source/linked correction history.
- V2 count RPC responses may contain only stocktake/line/observation identifiers and replay state; the adapter does not require a status field for count saves.

The view loads location and template selections through these reads. Targets must have a canonical item/product identity and a location present in the selected tenant's location catalogue before count, submission, review, or post eligibility can pass. Aggregate product observations remain aggregate and are not allocated to variants. Persisted review classifications/comments and correction links are displayed from the canonical read response; no new variance policy is introduced.

## Mutation and data boundary

Owner/Admin session creation and review controls and authorized Staff count/submit presentation follow approved Option A. The production component hard-disables all mutations (`writesEnabled: false`), and the adapter refuses non-GET requests in that mode. The mocked tests verify serialization and response handling; no persistent stock write was sent or tested. No valuation, accounting, stock adjustment, or posting implementation was added. This UI is not connected acceptance evidence.

## Developer verification

Run from `frontend`:

- `npm run test:stocktakes` — adapter, workflow, malformed-data and mocked integration regressions.
- `npm run test:opening-stock` — Opening Stock regression.
- `npm run test:barcode` — barcode regression.
- `npm run build` — TypeScript and Vite build.
- `npm run lint` — frontend lint; existing warnings outside this change are recorded with the result.
- `git diff --check` — whitespace validation.

## Remaining independent gates

C6 must review the exact updated PR #106 head. Connected local Auth/PostgREST, real PostgreSQL persistent-stock effects through migration 051, role parity and any connected authorization acceptance remain gated until C6 confirms the applicable prerequisites. Production mutations, hosted/live access, migration 049, merge and deployment remain outside this work.
