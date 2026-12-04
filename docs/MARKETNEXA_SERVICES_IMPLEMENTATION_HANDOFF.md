# Services Catalog implementation handoff

**Status:** C2 implementation candidate; local synthetic checks only. Not integrated or accepted for runtime use.

## Source and ownership

- Implementation branch: `codex/services-fixed-price-implementation`
- Base commit: `2c788de2360da4f84dd367faf2fefbcd76929cbf` (PR #103 source)
- Worktree: `C:\Users\aaron\.codex\worktrees\c2-services-implementation\marketnexa-c2-services-contract-pr49`
- Approved contract: Services v1.0, PR #49; shared-contract approval `dca39f517ff3522e9a5ef08e9648e725ea498da2`
- Bounded implementation approval: `8fe81016fc89492d21369de5eba919530c9ee6bc`
- Reserved forward-only migration: `supabase/migrations/202612040053_services_catalog_fixed_prices.sql`
- Baseline has migrations 001–048 and 050–052; migration 049 remains excluded and unchanged.

### C2-owned paths in this candidate

- `backend/services.py`
- `supabase/migrations/202612040053_services_catalog_fixed_prices.sql`
- `frontend/src/lib/servicesCatalog.ts`
- `frontend/src/components/ServicesCatalog.tsx`
- `frontend/src/components/ServicesCatalog.css`
- `tests/test_services.py`
- `tests/database/services-catalog.test.mjs`
- `frontend/tests/servicesCatalog.test.mjs`
- `docs/MARKETNEXA_SERVICES_IMPLEMENTATION_HANDOFF.md`

C1 retains shared router registration (`backend/main.py`), shared App/navigation/API plumbing, permission/authentication/audit primitives, shared currency metadata integration, package/test-runner registration, and shared Core contracts. This branch does not modify those paths.

## Implemented candidate behavior

- Tenant-scoped service identity, management CRUD, soft archive, stable listing, history retrieval, current-price lookup, fixed-price revision creation, and narrow POS read projection.
- Existing permission keys only: `inventory_products:view/create/edit` for catalog management and `sales_markets:view` for the POS projection. No new keys or defaults are introduced.
- Caller JWT is forwarded to PostgREST. The migration uses tenant RLS and guarded security-definer RPCs for immutable price writes, with caller membership/permission checks, audit, idempotency, and effective-date conflict handling.
- Price input is a decimal string. Currency is server-derived and snapshotted with scale. The candidate binds eligibility to manifest v1.0.0 (AUD/2 only; SHA-256 `ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf`); unsupported/missing metadata fails closed. Old currency revisions remain immutable and are suppressed after a tenant currency change until an explicit supported-currency reprice; no FX is performed.
- Service definitions/history remain available to authorized management reads when inactive; inactive services are excluded from new POS selection.
- Fixed-price only and tax-neutral. Per-unit/per-time UOM, Mod 7 tax/reference/display, inventory/consumables, checkout/payment, accounting/revenue posting, and service consumption remain excluded.

## Known integration gates and limitations

1. The exact baseline does not contain `docs/reference/currencies/marketnexa-currency-manifest-v1.0.0.json`. The API therefore fails closed for price writes/current-price/POS requests until C1 integrates the approved artifact or provides the approved shared runtime source. The migration's AUD/2 check is pinned to the approved manifest and must receive C1 review.
2. The API router is not registered in `backend/main.py`, and the UI is not registered in the shared App/navigation. These are intentional C1-owned integration steps.
3. The implementation tests use dependency overrides and synthetic PGlite; they do not prove real JWT/Auth/PostgREST integration, production PostgreSQL concurrency, or hosted RLS behavior.
4. Do not infer runtime acceptance from these local tests. C1 integration/baseline review, C4 POS boundary review, and C6 independent exact-head QA remain required.

## Local synthetic evidence

Run from the repository root unless noted:

```powershell
py -m pytest tests/test_services.py -q
node --test tests/database/services-catalog.test.mjs
node --experimental-strip-types --test frontend/tests/servicesCatalog.test.mjs
```

The API tests exercise tenant scoping, permission gates, request validation, caller-JWT forwarding, stable paging, archive/history and fail-closed currency behavior. The PGlite suite applies the available migration chain through 053, including legacy migrations 001–048 and 050–052, and exercises tenant/RLS boundaries, existing roles, immutable snapshots, exact precision, idempotency/replay, conflict handling, audit, currency suppression, and POS projection. Frontend unit tests cover paging, quote-required versus fixed zero, scale formatting, and invalid amount input.

Latest local run on the implementation worktree:

- `py -m pytest tests/test_services.py -q` — **15 passed**.
- `node --test tests/database/services-catalog.test.mjs` — **33 assertions passed**.
- `node --experimental-strip-types --test frontend/tests/servicesCatalog.test.mjs` — **4 passed**.
- `npm run lint` (from `frontend`) — exit 0; 9 warnings remain in pre-existing shared files (`AuthGate`, `BusinessSettings`, `UsersPermissions`, `MarketPOS`, and `MarketReconciliation`); no warning points to the new Services component/helper.
- `npm run build` (from `frontend`) — exit 0; TypeScript and Vite production build completed.

These checks are offline, synthetic, and module-local. They do not execute the full application router or connected frontend. PGlite is sequential WASM testing, not independent PostgreSQL concurrency validation. No hosted or shared Supabase checks were run.

## Review and integration checklist

- [ ] C1 confirms migration baseline/sequence, shared permission/RLS/audit integration, manifest runtime source, and router registration approach.
- [ ] C4 confirms the POS projection boundary and fixed-zero / quote-required behavior.
- [ ] C6 performs independent exact-head QA; C2 does not self-claim QA.
- [ ] Register the router/UI and test commands only through C1-owned shared files after coordination.
- [ ] Run connected local Auth/PostgREST/RLS tests and PostgreSQL concurrency checks after approved integration.
- [ ] Keep hosted/production access, real tenant data, merge, and deployment outside this candidate.
