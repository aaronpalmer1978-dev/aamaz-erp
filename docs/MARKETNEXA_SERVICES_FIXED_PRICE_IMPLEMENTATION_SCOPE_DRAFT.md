# MarketNexa Services Fixed-Price Implementation Scope — Planning Draft

**Status:** Internal planning draft only. **Not authorized for implementation and not submitted for Owner approval.** C1 pinned the bounded technical contract at PR #49 head `c5d1f6491a811ee2b25a2007dabf75a5d145df4f`; C4 passed the scoped POS/inactive-service boundary at that head. C6's scoped exact-head proposal/fixture QA passed at PR #49 head `dca39f517ff3522e9a5ef08e9648e725ea498da2` (comment #7409900787): 82/82 offline synthetic checks passed, with no runtime acceptance. C6 also passed the separate Core artifact checksum retest at PR #108 head `f94919205b97918bdea79b844ed1fe67a137f464` (#7409603974; Issue #34 #7409604769). These scoped reviews do not authorize runtime work or replace the remaining Owner approvals for the shared contract and a separate bounded implementation package.

**Basis:** PR #49 Services proposal v1.0; C1 Core Currency Manifest v1.0.0 at PR #108 exact head `f94919205b97918bdea79b844ed1fe67a137f464` (artifact SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`; source snapshot SHA-256 `33139b438657d1cee116ba737807ea71d19d6de4b90f799a09c56f0cc6a1b0ff`); Owner currency-list approval #7409156030; explicit-free/quote-required rules #7183391707; currency-change rule #7408446880; C4 v0.9 corrective finding #7409388050.

## Current status and remaining gates

The approved initial scope is pinned to Core manifest v1.0.0: AUD → scale 2 only; general scale validation remains integer 0–6 inclusive. Unsupported codes fail closed and an unsupported tenant currency/change produces a POS quote-required/no-price projection. The artifact is not runtime-enabled. C6 finding #7409425609 identified Windows checkout EOL conversion; C1 published the checksum contract at PR #108 head `f94919205b97918bdea79b844ed1fe67a137f464`: strict UTF-8 without BOM, normalize CRLF pairs to LF only, reject bare CR/invalid UTF-8/missing or multiple final LF, and do not parse/reserialize JSON. C6 passed the exact-head Core artifact retest (#7409603974; Issue #34 #7409604769).

The proposal/fixture QA at `dca39f517ff3522e9a5ef08e9648e725ea498da2` was offline synthetic review only: C6 ran 82 checks, all passed, and `git diff --check` passed (#7409900787). This does not establish runtime, database, connected, hosted, production, merge, or release acceptance. C1's bounded technical pin and C4's scoped PASS at `c5d1f6491a811ee2b25a2007dabf75a5d145df4f` are complete but do not constitute Owner approval. The remaining Owner gates are approval of the shared contract and separate approval of a bounded implementation package. Keep per-unit/per-time UOM and Mod 7 tax/reference/display deferred. This document requests no runtime/schema/migration authorization and is not an implementation plan to execute.

## Candidate files and layers (subject to later Owner approval and repository ownership review)

| Layer | Candidate scope | Ownership/dependency |
|---|---|---|
| Database | New forward-only migration for tenant service definitions and immutable fixed-price versions; composite tenant keys/FKs, scale check 0–6, version-chain uniqueness, idempotency constraints, audit integration, RLS and narrow POS projection. Never edit historical migrations. | C2 could own Services-specific objects only after C1 approves the versioned contract, reserves the migration sequence, and confirms shared audit/RLS/RPC primitives and migration ownership. |
| Backend | New Services router/module, request/response schemas, tenant membership and existing permission checks, currency resolution from C1's pinned registry, exact decimal validation, list/detail/archive and price-history operations, guarded price-version write RPC adapter. | C2; registration in shared app/router files requires coordination with C1. FastAPI must forward caller JWT to PostgREST; no service-role bypass. |
| Frontend | Services catalog list/detail/create/edit/archive, fixed-price history/revision form, fixed-price-only POS read adapter. | C2 for module-owned files; shared navigation, package scripts, API clients and POS integration require owner coordination with C1/C4. |
| Tests and fixtures | Synthetic two-tenant API/database/RLS tests, price precision and currency-change cases, permission denials, audit/idempotency/revision races, frontend contract tests and POS projection fixtures. | C2 owns module tests; C1 supplies shared auth/RLS/PostgreSQL harness contract; C4 reviews POS assertions; C6 independently reviews exact source. |

Candidate paths are planning placeholders, not claims that these files or APIs currently exist. Final paths and migration sequence require a clean ownership check at approval time.

## Candidate contract shape

- **Definition and price records:** tenant-owned service definition; separate immutable fixed-price versions. Currency code and integer scale are server-derived and snapshotted from the pinned Core contract. Candidate amount storage remains `numeric(18,6)` with exact decimal-string API values and a scale bound of 0–6.
- **API:** tenant-scoped management list/detail/create/edit/archive; current/history reads; fixed-price create/revise with idempotency key. Request bodies cannot set tenant, currency, scale, audit identity or version IDs. Exact endpoint names remain subject to the final C1 contract.
- **Permissions:** reuse only the confirmed existing grants: management/history `inventory_products:view`, create `inventory_products:create`, edit/archive `inventory_products:edit`, price writes view + edit, and narrow active POS discovery `sales_markets:view`. Add no permission key or role default.
- **Audit/idempotency:** definition writes use authenticated tenant-scoped DML with atomic audit integration; price revisions use the reviewed guarded RPC pattern with actor from `auth.uid()`, serialized revision checks, immutable history, identical-request replay and generic conflict responses. Final use of shared functions is subject to C1 review.
- **RLS:** active membership, tenant match and mapped action enforced in the database as well as the API. POS read uses a narrow projection under `sales_markets:view`; that grant cannot expose the management table. Foreign tenant IDs fail indistinguishably from unknown IDs.
- **POS projection:** active and `point_of_sale` visible services only; returns exact catalog amount, tenant currency, snapped scale and `fixed` basis. A version is eligible only when its currency matches the current tenant configuration and effective-date/revision rules are met. No eligible version, including an old-currency-only revision after a tenant currency change, returns quote-required with `price: null`. An explicit zero is serialized at the snapped scale. No tax field or display assertion is defined.

## Regression and acceptance checks to propose

1. Two synthetic tenants: tenant-scoped service IDs, price history, foreign-reference denial and no cross-tenant listing or mutation.
2. JWT, active membership, Owner/Admin/Staff grants and direct PostgREST/RLS tests for each mapped operation, including denial without the mapped grant.
3. Currency contract tests bind to the exact pinned manifest v1.0.0 and checksum above: AUD → 2 only; general integer scale validation 0–6; unsupported code, missing/malformed artifact or checksum mismatch fail closed; explicit check that v1.0.0 is data-only and not runtime-enabled.
4. Scale-aware explicit-free cases (`"0"` through `"0.000000"`) distinct from quote-required/null; negative, excess precision, exponent and binary-float rejection.
5. Immutable currency/scale snapshot and tenant currency change: preserve old revision, suppress it from current POS, return quote-required until explicit new-currency pricing; prove no FX or historical relabeling.
6. Effective-date selection, immutable revision chain, duplicate/concurrent revision conflict, same-key replay, changed-payload conflict and atomic audit behavior.
7. POS narrow projection tests for visibility/status/permission boundary and absence of tax, line arithmetic, checkout writes, inventory, consumption or accounting effects.
8. Run module tests and repository build/lint; then exact-head independent C6 review. Connected local Supabase/PostgREST validation is separate and requires its own approved test handoff; hosted/production acceptance is out of scope here.

## Explicit exclusions

No Services runtime, table/migration, API, RLS policy, permission registry change, checkout or transaction write is authorized by this draft. Exclude `per_unit`/`per_time`, UOM/conversion, Mod 7 tax reference/display/calculation, orders/payments, service revenue/accounting, inventory consumables or movements, stock posting, service costing, hosted acceptance and production data.

Preserve the already approved policies: explicit free fixed prices are allowed; no eligible fixed price is quote-required; currency changes preserve old immutable revisions, suppress old-currency prices until explicitly repriced in the new currency, and never invoke automatic FX.
