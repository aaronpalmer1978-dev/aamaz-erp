# C5 Package A connected Stocktake UI

## Source and contract pin

- C1 combined source and Stocktake contract baseline: `0ef0d888dfe0ce96a13c9db15685ae717f08c8e8` (PR #103).
- Contract file: `docs/contracts/MARKETNEXA_SHARED_CONTRACTS_P1.md`, §4.
- C5 owns this frontend adapter, workflow presentation and associated tests. C1 owns shared API, security and database contracts. C6 owns independent QA.
- Migration 049 remains excluded.

## Implemented frontend boundary

`frontend/src/lib/stocktakeApi.ts` is the sole connected Stocktake HTTP adapter. It uses the contract's tenant-scoped `/api/business/{business_id}/inventory` root, existing bearer token, the documented V2 request bodies and idempotency keys. It does not call Supabase tables or database RPCs directly and does not use the legacy V1 Stocktake request shape.

`frontend/src/components/Stocktakes.tsx` presents Full, Quick and Custom session preparation, location-scoped target counts, Staff submission, Owner/Admin review/return/reject/approval, separately gated posting, and linked correction/history surfaces. It keeps blank counts distinct from zero, blocks submission of unsaved counts, fails closed when item/location identities are incomplete, requires refresh after a 409 stale conflict, and uses stable idempotency keys across retries. Location and template options are accepted only as explicitly tenant-owned catalogue inputs; the current parent does not supply them.

Connected mutations are hard-disabled by the production component's adapter (`writesEnabled: false`). The adapter's test configuration uses only mocked fetch responses. No persistent stock write was sent or tested. Role presentation follows approved Option A, with backend/API/RPC permission checks still authoritative.

## Verified contract/source mismatches for C1

The pinned §4 contract promises a location-scoped stocktake read with lines and aggregate observations, current/baseline quantities and revision data. The exact combined source at the baseline currently:

1. Selects active records only when status is `draft`, `reviewed` or `posted`; `submitted` sessions are omitted, so Owner/Admin review cannot be reached through this read.
2. Reads only `business_stocktake_lines`; it does not return aggregate `observations`.
3. Does not select or return `location_id` on stocktake lines, so the UI cannot establish location membership or safely enable count/review/post controls.
4. Has no documented location catalogue route. `StockControl` does not inject a location catalogue into `Stocktakes`.
5. Has no documented template revision catalogue route. Custom preparation therefore cannot choose an approved template in the current parent.
6. Omits correction linkage columns from stocktake history headers, preventing durable linked-correction history presentation.
7. Does not return the contract-described classification/variance explanation details needed for complete discrepancy review; the review contract lists classifications but does not define their payload shape.

These are recorded for C1 on Issue #34. C5 has not inferred route names, payload fields, classification policy or database schema. Until C1 reconciles the implementation with §4, session creation and all actions requiring missing identity/state remain unavailable in the connected screen. A mocked adapter can exercise request serialization and workflow rules only; it is not connected acceptance evidence.

## Acceptance gates not claimed

The UI implementation does not establish real PostgreSQL migration replay/concurrency, API versus authenticated RPC/RLS role parity, connected local Auth/PostgREST, persistent stock-effect atomicity, hosted acceptance, merge or release readiness. C6's connected and persistent-stock gates remain prerequisites before connected mutations are enabled. Corrections remain draft-only at the contract boundary; posting remains disabled in this frontend build.

## Developer verification

Run from `frontend`:

- `npm run test:stocktakes` — contract adapter, workflow and synthetic draft/preview tests.
- `npm run test:opening-stock` — Opening Stock regression.
- `npm run test:barcode` — barcode regression.
- `npm run build` — TypeScript and Vite build.
- `npm run lint` — frontend lint; existing warnings in other components are recorded separately.
