# MarketNexa Test and Acceptance Register

Updated 17 Nov 2026

## Latest execution record
Coordination refresh on 17 Nov: live GitHub and local documentation review only. No application, database, frontend or browser test ran in this update. Test evidence below is attributed to its cited developer or independent QA record; it is not new execution evidence.

| Date | Scope | Result |
|---|---|---|
| 10 Nov 2026 | Stage 1 location/transfer implementation and D-30 permission clarification | **Python:** 336 passed, including 7 location API tests. **Database:** full `npm test` passed; Stage 1 suite reports 43 PGlite assertions. **Frontend:** TypeScript/Vite build passed; lint exited 0 with warnings; barcode suite 7 passed. Demo suite: 6 passed, 2 failed on missing synthetic PLA rates dated 2026-11-09 (outside location scope). No shared/production database was used. |

## Current verified and incomplete boundaries

| Area | Current evidence | Status / limit |
|---|---|---|
| Shared physical inventory identity | Migration 037 and prior local synthetic database/API coverage are recorded in the Milestone 1 handover and previous test history. | **Locally implemented for current single-location paths.** This review did not rerun tests. Hosted Supabase/PostgREST and independent real PostgreSQL concurrency remain unverified. |
| Stocktake | Selected-item stocktake foundation and historical synthetic coverage are documented. | **Partial.** Reusable templates, location-aware balances, Owner/Admin approval workflow and variance classification are not verified as complete. |
| Services/consumables | Requirements and proposed entities documented. | **Not implemented.** No universal service catalog, mixed-timing usage ledger or approved reconciliation/post flow verified. |
| Locations/transfers | Migration 038, FastAPI, Stock Control UI, PGlite synthetic test and Python API permission tests. | **Partially implemented; local synthetic acceptance.** Strict Owner/Admin-only create/rename/deactivate and review/post; authorized staff may view and request/submit. PGlite does not prove independent PostgreSQL concurrency; hosted Supabase remains unverified. |
| POS Products/Services/Bundles | Existing market sales/closeout foundations are partial. | **Not complete.** Bundles, universal Services Engine, gift-card/voucher lifecycles and end-to-end checkout remain unverified. |
| Integrated accounting | Account catalog and balanced journal drafts are present. | **Partial.** No verified posted ledger, operational event bridge, AR/AP, bank reconciliation or statements. D-05/D-06B/D-07 remain policy gates. |
| Tax | Australian registration monitor foundation exists. | **Partial.** Does not constitute a complete transaction tax engine or BAS workflow. AAMAZ remains not registered; no tax collection absent verified effective registration. |

## Milestone 2 acceptance matrix

| Feature | Required acceptance evidence | Current status |
|---|---|---|
| Tenant-aware stock locations | Each tenant gets one default location; extra locations are isolated; location balances reconcile to movement legs; tenant total is derived and unchanged by transfers. Location creation/rename/deactivation restricted to Owner/Admin at API and DB. | **Partially implemented and locally tested:** database test covers Staff and Manager denial and Owner/Admin success; Python API test covers Staff create/rename/deactivate denial. |
| Location transfers | Authorized staff can draft/submit without stock change; Owner/Admin can reject/return/approve; approved source debit/destination credit is atomic, idempotent and audited; retries do not duplicate. | **Partially implemented and synthetic-tested:** API + PGlite tests cover tenant isolation, permissions, no-post submission, paired effects, idempotency, no-negative rollback, correction and audit atomicity. Concurrent independent-session PostgreSQL/hosted tests remain. |
| Stocktake templates | Full/Partial/Custom; item/category/group/service-consumable lists; saved revisions; duplicate/archive/reuse; units/snapshots; blank distinct from zero; draft edit/reopen. | **Planned; selected-item session foundation only.** |
| Variance approval | Count/pre-post is non-posting. Owner/Admin approval requires a comment; variance is adjustment unless explicitly approved as service use; one classification and one movement; correction links to source. | **Policy approved under D-08/D-18; workflow not implemented/tested.** |
| Services Engine | Tenant services support no/multiple consumables and per-item timing including mixed timing; service sale/tender once; usage separate. | **Planned; no verified new-app service workflow.** |
| Count-based consumable reconciliation | Include receipts, POS sales, bundle issue, transfers, returns, prior usage and closing count. A residual is only a candidate; a sale-count match is not proof. Unattributed use remains flagged. | **Planned; no verified reconciliation/post workflow.** |
| Shared inventory references | Retail, bundle and service usage use one canonical item UUID/balance. Deduct once across source-event retries; no negative stock. | **M1 identity exists locally; generalized service/bundle paths not implemented.** |
| Product/service/bundle tender and revenue | One sale revenue event; discounts create no stock movement; component fulfillment follows typed rules; service usage does not create revenue; gift-card/voucher issue and redemption do not duplicate revenue. | **Planned/partial.** Ordinary offers can proceed independently; stored-value workflow is disabled pending D-33 liability, revenue/tax, expiry/refund and approval policy. |
| GBM AAMAZ scenario | 70 × $3 service sales = $210; zero POS prize movement; later stocktake candidate (150 opening − 20 sales − 52 closing = 78) is reviewed; one approved classification and no duplicate revenue/movement. | **Synthetic acceptance required; not an implemented workflow.** |
| Multiple vendor examples | Jewellery cleaning deferred count, dog-trainer immediate harness issue plus later treats, repair parts on completion; same item may be sold retail and consumed. | **Planned; scenarios must remain data-configured, not vendor-specific code.** |
| Accounting integration | Source event maps once; journals balance; separate service cost, stock variance, adjustment, transfer and product sale classifications; linked reversal. | **Architecture approved under D-11; policy and implementation gates remain.** |

## Required regression groups before enabling affected workflows

1. Backend unit/API: tenant isolation, role denial, state transitions, decimal values, sale versus usage separation, idempotency and content-mismatch behavior.
2. Disposable PostgreSQL/PGlite migration tests: forward-only migration, default location backfill preserving tenant totals, tenant-scoped foreign keys, RLS/grants, atomic transfer and rollback. Hosted Supabase evidence must be recorded separately.
3. Concurrency tests: two simultaneous transfers/usage postings cannot overspend available stock, duplicate movement, or lose audit; test with real PostgreSQL before production claims.
4. Reconciliation fixtures: expected formula with all movement classes, missing evidence, shared consumables across services, retail sale overlaps, count mismatch, surplus, returns and prior usage.
5. Frontend: draft save/reopen, pre-post preview, approval/rejection, mandatory variance comments, stale version handling, failure recovery and no misleading posted status.
6. Financial/tax: only after D-05/D-06B/D-07 approval; balanced journals, tax snapshots, periods, refunds, inventory valuation and event replay.

## Approved policy and sign-off gates

- D-08: no unexplained variance is auto-accepted; Owner/Admin approves with mandatory comment and chooses one classification.
- D-18: staff entry/submission is separate from Owner/Admin final approval/posting.
- D-30: one default tenant location, optional locations, staff submit and Owner/Admin approve/post atomic transfers.
- D-11: integrated accounting system architecture is required. Detailed valuation, tax/BAS and payment/refund policies remain under D-05/D-06B/D-07.
- Before live stock effects: API/database authorization, location-safe balances, idempotency, concurrency, audit, reconciliation, correction and no-negative-stock evidence.
- Before live financial/tax effects: approved accountant policies, balanced ledger, source-to-journal mapping, tax snapshots, period controls and reversal tests.

## Test execution commands (when authorized)

- Backend: `py -3.14 -m pytest -q`.
- Database: from `tests/database`, `npm test` against disposable PGlite only, followed by separately authorized real PostgreSQL concurrency validation.
- Frontend: from `frontend`, `npm run lint`, `npm run build`, `npm run test:demo`, `npm run test:barcode`.

Record date, exact command, environment, pass/fail count, warnings, skipped tests and coverage limits for every run. No test result in this document authorizes a live posting or deployment.

## Owner-approved universal product/manufacturing architecture acceptance addendum — 10 Nov 2026

These are future acceptance criteria derived from the MarketNexa Consolidated Architecture & Requirements Review. They are **not executed by this documentation task** and do not authorize implementation. Any existing results above are historical and are not rerun here.

| Feature | Required acceptance evidence | Current status |
|---|---|---|
| Two-tenant identity isolation | Synthetic AAMAZ Creations and Smiddy's 3d Prints tenants can use overlapping visible SKU/VAR labels while every product, VAR, physical item, recipe, equipment, job, stocktake and event UUID remains isolated. Cross-tenant read/write/RPC and ID substitution fail at API and DB/RLS boundaries. | **Required; no variant stock workflow exists.** Do not access/import real Smiddy's data. |
| Variant inventory identity | Parent catalog has explicit tracked-variant or aggregate mode. A separately tracked physical VAR links to one same-tenant canonical inventory UUID; movements, reservations, POS, bundles, services and production reference it by UUID. Parent commercial grouping does not create a second balance. Shared commercial references to one physical item create one balance and one movement. | **Planned.** Migration 035 has no inventory link; migration 037 maps products only. |
| Variant stock mode conversion | Conversion from aggregate parent quantity to child VAR quantities is preview-only until counted amounts reconcile exactly. Duplicate/missing quantities, concurrent edits, archived variant, or mixed parent/child balances block conversion. Any accepted conversion is atomic, idempotent, audited and reversible through linked correction; total physical units do not change. | **Required before accepting opening stock or variant posting.** No mapping/backfill is authorized. |
| VAR sales and transaction history | Sale selects child VAR while showing parent commercial identity; effective price and selected options are snapshotted. One variant movement occurs on the approved source event; parent and child are not both decremented. Archive/edit does not rewrite historic receipts, invoices or reports. | **Planned; POS variant path unverified.** |
| Full, Quick and Custom stocktakes | Full/Custom respects configured granularity and counts every tracked physical identity. Quick records aggregate parent count; any difference against multiple child balances is an unresolved non-posting case, never apportioned or posted to guessed variants. Blank remains distinct from zero. Owner/Admin approval, comment, exactly one movement and linked correction are verified. | **Policy approved; reusable template and variant reconciliation not implemented.** |
| Recipe and VAR override resolution | Base recipe revision is immutable. Explicit VAR ingredient/component/quantity overrides resolve deterministically to an immutable job snapshot; edits affect future jobs only. Same recipe does not duplicate its whole BOM per variant. Materially different process uses a separate manufacturing configuration. Exact unit conversion and no circular component graph are checked. | **Partially designed; job snapshot/VAR link not implemented. D-35/D-36 open.** |
| Product code and recipe version | Recipe revision change alone does not create a new commercial SKU. System may suggest a new code for a material commercial/functional identity change; Owner/Admin makes the final decision. Tenant-specific aliases are never foreign keys. | **Requirement approved; criteria and workflow not implemented.** |
| Production stage actuals and recovery | For multi-stage work, planned/actual input and output, good, pending inspection, reworkable, scrap and failure reason quantities reconcile without double counting. Failure in one stage proposes recovery only for affected feasible work; Owner/Admin approval precedes rework release. Retries are linked and idempotent; usable subassemblies are not remade unnecessarily. | **Not implemented; must pass before production stock effects.** |
| Equipment and safety scheduler | Equipment template, tenant asset, operating setup and operation are separate. Eligibility checks capabilities, material/process, setup, staff/supervision, maintenance/lockout and commitments. Missing/unknown required safety facts fail closed. Suggestions never start equipment; approved jobs schedule only to eligible slots. | **Documented only; no generalized equipment/scheduler.** |
| Shared batch and cost snapshots | Synthetic mixed-product batch reconciles actual material, time, energy, good yield, scrap/rework and overhead without duplicate allocations. Tested rounding/units/pack conversions preserve exact internal quantities. Estimates disclose basis and do not post inventory value/COGS absent D-05 approval. | **Valuation/allocation unresolved; no production costing ledger.** |
| Trial/limited availability and replenishment | New→Learning→Established lifecycle is separate from confidence; approved trial maximum units and cost are both enforced. Made-to-order may hold sellable finished stock but does not replenish automatically unless configured. Temporary max override stores reason/scope/expiry and cannot bypass trial caps. Recommendations remain non-posting. | **Requirements approved; formulas and replenishment execution not implemented.** |
| Demand and social inputs | Report retail sales, service quantities/revenue, consumables by service, GBM prize usage, actual costs, channel and total demand distinctly. Missing, zero, no-trading, stockout and not-imported values differ. Social metrics keep source/import provenance and are never sales without confirmed transactions. | **Read models/forecast engine not implemented.** D-10/D-31 calibration remains open. |
| Units and substitution | Dimensionally incompatible units are rejected; receipt/recipe conversions are snapshotted. No material/component substitution silently changes a recipe or job. Approved substitution records actual item, quantity, reason and authorization. | **Partial conversion foundation only; D-40/D-41 open.** |

### Execution note for this review

No Python, database, frontend, demo, barcode, migration, security or regression tests were run for this requirements review, as explicitly prohibited by the attached instruction. No application workflow or database was executed. The Stage 1 test summary above remains the prior handover's historical result, not new evidence from 10 Nov review.

## Stage 1 validation run — 10 November 2026

This run supersedes the earlier demo-costing failure snapshot. All databases and data used below were local and synthetic.

| Area | Executed evidence | Result and limitation |
| --- | --- | --- |
| Python API/model regression | py -3.14 -m pytest -q | **PASS: 336 passed.** |
| Database migrations and regression | Full npm test from tests/database, disposable PGlite | **PASS: exit 0.** Migration 037 physical-identity suite reported 28 assertions; 038–039 location/transfer suite reported 50 assertions; stock tracking suite passed. PGlite is sequential and not concurrency evidence. |
| Local PostgreSQL migration apply | Fresh PostgreSQL 17.11 cluster with local synthetic auth/user stubs | **PASS:** all repository migrations 001–039 applied. No hosted Supabase or real tenant data. |
| Independent-connection concurrency | Separate psql connections against disposable local PostgreSQL 17.11 | **PASS for tested races:** concurrent same-key adjustment produced one movement and one replay; competing decrements yielded one success and one negative-stock rejection; transfer versus adjustment and order-reservation versus transfer completed without deadlock and preserved nonnegative location totals; competing market reservations yielded one accepted hold and one insufficient-availability rejection; two simultaneous sales-order creations both completed. |
| Concurrent stocktake draft check | Disposable local PostgreSQL, separate connections | **Not accepted as a passing test:** the database unique-open-stocktake index rejected the competing request, but the temporary harness expected both requests to succeed. A repeat attempt reused an existing synthetic product ID before testing. The observed database guard is safe, but the harness needs unique fixture data and an expected one-success/one-conflict assertion. |
| Frontend build | npm run build from frontend | **PASS:** TypeScript and Vite production build completed. |
| Frontend lint | npm run lint from frontend | **PASS with existing warnings:** React setState-in-effect, exhaustive-deps, purity and immutability warnings remain in settings, tax, auth, users, market POS/reconciliation and stock transfer components. No lint error. |
| Demo workflows | npm run test:demo from frontend | **PASS: 8 passed.** Synthetic rates are seeded effective 2026-01-01, enabling the dated 2026-11-09 fixture. Same-day rate entries are treated as new effective-dated versions, not backdated corrections. |
| Barcode/label tests | npm run test:barcode from frontend | **PASS: 7 passed.** |

### Stage 1 acceptance boundary

Migration 039 resolves the reproduced location-blind order/market reservation and stock-writer lock-order defect. The test evidence covers local PostgreSQL and PGlite only. Hosted Supabase RLS, PostgREST RPC grants/transport, production auth configuration and browser session validation remain **blocked on an authorized isolated hosted environment**; do not infer their success from these tests. Keep live posting disabled pending hosted validation and formal local acceptance.

### Stage 2 test plan, not executed as implementation

Before stocktake posting can be accepted, add two-tenant tests for aggregate and separately tracked VAR identities; exact conversion preview and mismatch rejection; Full/Quick/Custom scope/versioning; blank-versus-zero; draft/submit non-posting; immutable submitted evidence; stale movement detection; Owner/Admin review and staff denial; idempotent atomic post; audit rollback; reservation-aware no-negative stock; linked correction; and independent-session races for competing count posts and movements.

## Stage 2 local regression run — 16 November 2026

All data was synthetic and local. PGlite is sequential; it is not independent PostgreSQL concurrency evidence.

| Suite | Command | Result |
| --- | --- | --- |
| Python backend full regression | `py -3.14 -m pytest -q` | **PASS: 340 passed.** |
| Database migrations/regressions | `npm test` from `tests/database` | **PASS: exit 0.** Log emitted 47 migration-apply PASS lines and 599 additional PASS checks; includes 29 stocktake workflow checks, 28 shared physical identity checks and 51 location/transfer checks. Legacy stocktake compatibility paths passed. |
| Frontend production build | `npm run build` from `frontend` | **PASS:** TypeScript and Vite build. |
| Frontend lint | `npm run lint` from `frontend` | **PASS: exit 0**, with existing React lint warnings; no lint errors. |
| Frontend demo workflows | `npm run test:demo` from `frontend` | **PASS: 8/8.** Fixed the test's date calculation to use the same local-date basis as `saveDemoRate`; production costing behavior was not changed. |
| Barcode regression | `npm run test:barcode` from `frontend` | **PASS: 7/7.** |
| Stocktake workflow | Included in database suite; also `node stocktake-workflow.test.mjs` from `tests/database` | **PASS: 29 assertions**, synthetic two tenants. Covers Full/Quick/Custom; revisions; immutable submission; Owner/Admin review/post and staff denial; reject; stale conflict without movement; stale return, recount revision 2, single posting; location/tenant isolation; idempotency. |
| Independent PostgreSQL concurrency | `npm run test:postgres-concurrency` requires explicit loopback disposable database configuration | **NOT RUN:** current environment had no `MARKETNEXA_TEST_DATABASE_URL`, no local listener on port 55439, and no PostgreSQL/Docker executable. Do not substitute PGlite results. |

The initial resumed run found a migration-order defect in legacy test harness filters and the demo test's UTC/local date mismatch; both test harness issues were corrected. No known failing regression remains in the suites listed above. Stage 2 acceptance is still incomplete: safe tracking-mode conversion, linked stocktake correction lifecycle, dedicated browser-level Stocktakes tests, independent PostgreSQL concurrency and hosted validation are outstanding.

## Stage 2 continuation final validation — 16 November 2026

This entry supersedes the prior Stage 2 continuation status above for features and tests listed here. All data was synthetic and local.

| Area | Executed command | Result |
| --- | --- | --- |
| Database migrations/regression | npm test from tests/database | **PASS, exit 0.** 42 migration files through migration 046 applied in disposable PGlite. Suite summaries total 665 assertions. Includes conversion 14, stocktake workflow 29, correction 14, legacy physical identity 28 and location/transfer 51 checks. |
| Python backend | py -3.14 -m pytest -q | **PASS: 346 passed.** |
| Stocktakes browser workflows | npm run test:browser:stocktakes from frontend | **PASS: 7 passed.** Playwright uses synthetic browser Auth/API route mocks; it does not exercise hosted Supabase or real FastAPI authentication transport. |
| Frontend build | npm run build from frontend | **PASS:** TypeScript and Vite production build. |
| Frontend lint | npm run lint from frontend | **PASS, exit 0, with existing React lint warnings; no lint errors.** |
| Demo regression | npm run test:demo from frontend | **PASS: 8/8.** |
| Barcode regression | npm run test:barcode from frontend | **PASS: 7/7.** |
| Independent PostgreSQL concurrency | npm run test:postgres-concurrency from tests/database | **BLOCKED / NOT RUN.** The command failed closed because the explicit disposable-database acknowledgement and connection URL were not configured. docker, podman, psql, postgres, pg_ctl and initdb were unavailable; no listener existed on ports 5432, 55432 or 55439. No database connection was attempted. PGlite is not equivalent evidence. |
| Diff hygiene | git diff --check | Reports trailing blank lines at EOF in the already dirty docs/ERP_VARIANT_DISCOVERY.md and tests/database/temporary-access.test.mjs. These unrelated files were preserved and not edited to silence the warning. |

### Verified Stage 2 behavior and evidence

- Migration 045 safely converts aggregate and variant tracking identities with exact per-location quantities, preserves old movements, and creates no movement or valuation change. Conversion blocks outstanding reservations, pending transfers, active stocktakes, shared canonical identities and quantity mismatches. PGlite assertions exercise Owner/Admin grant, staff/foreign-tenant denial, idempotency, preview, blockers and two synthetic tenants.
- Migration 046 creates an immutable correction recount linked to a closed posted stocktake, original line and original movement. The normal approved posting path writes the compensating movement and before/after evidence atomically. Tests cover role denial, immutable original history, idempotent correction creation/posting, stale conflict without extra movement, recount and correction-of-correction linkage.
- Existing Full, Quick and Custom stocktake paths, template revision snapshots, immutable submissions, Owner/Admin approval/rejection, staff denial, stale conflict/return/recount, single posting, tenant/location isolation and legacy stocktake RPC compatibility remain in the full database suite.
- Aggregate Quick status reports changed variant revisions and reservation quantities through the backend read model; the UI flags stale counts and blocks approval pending return/recount.
- Playwright cases cover Full, Quick, Custom, staff submission, Admin approval/post/close, Owner return/recount/rejection, stale feedback, staff denial and initiating a linked correction from closed history.

### Acceptance boundary

Local synthetic PGlite, backend and mocked-browser checks pass. Stage 2 is **not ready for formal Owner acceptance** because requested independent PostgreSQL concurrency coverage did not run. Hosted Supabase/PostgREST RLS, function grants, authenticated transport and hosted migration behavior are also unverified release gates. No Stage 3 implementation or live posting is authorized.

## PostgreSQL environment recheck — 16 November 2026

This was a read-only environment check. No software was installed, no services or databases were changed, and no migration was applied.

- PostgreSQL tools unavailable on PATH: psql, postgres, pg_ctl, initdb and createdb.
- Docker/Podman tools unavailable: docker, podman and nerdctl. Standard PostgreSQL/Docker install directories and matching Windows services were absent.
- No listener on loopback test ports 5432, 55432 or 55439.
- MARKETNEXA_TEST_DATABASE_URL and MARKETNEXA_ALLOW_DISPOSABLE_POSTGRES_TESTS were absent.
- npm run test:postgres-concurrency exited 1 at its explicit disposable-database acknowledgement guard. It did not attempt a database connection.
- The current tests/database/postgres-concurrency.test.mjs harness covers simultaneous different-key stocktake creation and same-key idempotent stocktake creation only. It does not yet cover the requested posting-vs-adjustment/reservation/transfer races, concurrent tracking conversions, concurrent correction posting, or combined recount/stale/tenant/location race matrix. Do not mark concurrency acceptance complete from the present harness.

Formal Stage 2 acceptance remains blocked until a disposable PostgreSQL runtime is separately made available, the full requested concurrency matrix is implemented in the harness, and migrations 001–046 plus synthetic legacy stocktake compatibility are validated against that database. Do not install or configure a runtime during this unattended run.

## Owner-provided PostgreSQL target recheck — 16 November 2026

This entry supersedes the earlier statement that PostgreSQL was not installed. PostgreSQL 17.12 is now installed and its Windows service is running. The exact user-provided endpoint 127.0.0.1:5432 responds to pg_isready for marketnexa_stage2_test/postgres.

- The PostgreSQL executables are installed under C:\Program Files\PostgreSQL\17\bin but are not on PATH. psql, postgres, pg_ctl and pg_isready report version 17.12 when invoked by full path.
- The service's local TCP authentication rule is SCRAM-SHA-256. PGPASSWORD, PGPASSFILE and the default per-user pgpass.conf were absent. No password was requested, copied, logged or exposed.
- The PostgreSQL process accepts connections, but no authenticated SQL connection was made. Therefore the target database's existence, schemas and row contents are not independently verified. The Owner's statement that it is intended to be disposable is recorded, but does not replace the required read-only empty-database check.
- The current concurrency harness does not enforce this exact target. It accepts localhost/127.0.0.1/::1 and any port and any database name containing synthetic/test/local. The harness must be narrowed to host 127.0.0.1, port 5432, database marketnexa_stage2_test before use.
- No migrations or concurrency cases were run; no database objects were created or changed. Stage 2 remains blocked for formal acceptance until credentials permit a read-only database-content verification, the harness target guard is exact, the complete concurrency matrix exists and passes, and migrations/legacy compatibility are validated on this target.

## PostgreSQL Stage 2 validation — final local continuation — 16 November 2026

This entry supersedes earlier PostgreSQL-unavailable and harness-incomplete notes above. The target was read-only checked before mutation and again after testing. It was **not empty**: it matched the previously authorized synthetic migration-046 test state. The harness refused routing overrides and fixed its psql -w invocation to 127.0.0.1:5432/marketnexa_stage2_test. No other database, hosted Supabase or production endpoint was used.

### Target and data safety

- PostgreSQL 17.12, server address 127.0.0.1, port 5432, database marketnexa_stage2_test, session user/owner postgres; zero other sessions at preflight.
- Initial read-only inspection found 10 synthetic businesses, 30 .invalid test users, 9 stocktakes and 24 movements, the expected local auth scaffold, no unexpected application schema and no custom extension. This was a known populated test target, not an empty database; no truncation, drop or reset was performed.
- Before this task's tests, migrations through 046 and the representative synthetic legacy history were already present from the preceding authorized run. This continuation applied only forward migrations 047 and 048. Final read-only inspection found 56 synthetic businesses, 168 .invalid users, 63 stocktakes and 140 movements; all tenant names remained Synthetic ..., all user emails ended in .invalid, and there were zero other sessions. The increased counts are race fixtures created during the test runs.
- marketnexa_stage2_runner is NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, has no direct stock table access, and receives only explicit RPC execution. Posting and correction internal helpers are not executable by anon, authenticated or the test-runner role. The local auth scaffold is a test stub, not hosted Supabase authentication.

### Migration and concurrency results

| Area | Executed command | Result |
| --- | --- | --- |
| Migration upgrade | npm run test:postgres-stage2 from tests/database | **PASS through 048.** Verified legacy migration-036 stocktake ID/status/count, original movement IDs, canonical inventory UUID, default location and quantity 8 remained consistent. Migrations 047 and 048 were applied forward-only to the already verified 046 target. |
| Independent PostgreSQL race suite | Included in npm run test:postgres-stage2 | **PASS: 43 passed, 0 failed** after migration 048. Uses distinct backend PIDs and separate psql sessions. |
| Correction-create repeat | node postgres-concurrency.test.mjs --corrections from tests/database, run 5 times | **PASS: 8 passed, 0 failed per run (40 total).** No deadlocks. |
| Full PGlite regression | npm test from tests/database | **PASS: exit 0; 678 PASS output lines**, including migration application and synthetic authorization/transaction assertions. This remains sequential evidence, not concurrency evidence. |

The PostgreSQL suite covers v2 and legacy same-key posting (one commit plus one replay and one movement), post-versus-adjustment, post-versus-reservation, post-versus-transfer, concurrent aggregate-to-variant conversion, concurrent correction creation/posting, duplicate correction denial, stale review/recount, same visible SKU and idempotency key across two tenants, cross-tenant denial, and location balance conservation. No tested case produced duplicate movements, negative/on-hand reservation violations or deadlocks after the final fixes.

### Defects found and fixes

- Migration 047 adds tenant-scoped advisory transaction locks around legacy and v2 stocktake post RPCs. Earlier PostgreSQL attempts reproduced a race where the losing same-key call saw 55000 instead of the committed idempotent replay. After 047, both callers receive success and one reports replayed=true; movement count remains one.
- An intermittent correction-creation race then reproduced SQLSTATE 40P01: the authorization helper held FOR SHARE on the business row before the correction function attempted FOR UPDATE on that row. Migration 048 adds a nonlocking authorization precheck followed by the business-row lock and delegates to the unchanged authoritative helper, which repeats authorization. A losing concurrent create now returns the expected controlled 55000 active-stocktake conflict; five repetitions passed without deadlock.
- The full PGlite suite initially exposed three isolated migration subsets inadvertently including 047/048 while excluding dependencies 043/046. Test-only filters now omit those dependent migrations; the complete database suite then passed. No security check or assertion was weakened.

### Other regressions and limits

| Suite | Command | Result |
| --- | --- | --- |
| Python backend | py -3.14 -m pytest -q | **PASS: 346 passed.** |
| Frontend lint | npm run lint | **PASS: exit 0**, with 13 React lint warnings (no lint errors). |
| Frontend build | npm run build | **PASS:** TypeScript and Vite; 2,204 modules transformed. |
| Demo workflows | npm run test:demo | **PASS: 8/8.** |
| Barcode/label tests | npm run test:barcode | **PASS: 7/7.** |
| Stocktakes browser tests | npm run test:browser:stocktakes | **PASS: 7/7**, using synthetic Auth/API route mocks; this does not exercise real FastAPI/PostgREST authentication or a hosted database. |
| Diff hygiene | git diff --check | Existing warnings remain at docs/ERP_VARIANT_DISCOVERY.md:113 and tests/database/temporary-access.test.mjs:1292 (extra blank line at EOF); these pre-existing files were preserved. Git also printed Windows LF-to-CRLF informational warnings. |

### Acceptance status

Stage 2 is **ready for formal local Owner acceptance testing**, not production deployment. The real local PostgreSQL concurrency requirement and synthetic legacy upgrade check have passed. Hosted Supabase migration/RLS/PostgREST grants and authenticated transport remain unverified and block production readiness. Live Sheets and real business data were not accessed; posting was exercised only in the disposable synthetic database. No Stage 3 work, commit, push, merge, rebase, reset, clean or deployment occurred.

## Stage 2 Owner acceptance walkthrough preparation — 16 November 2026

The PostgreSQL continuation above remains the database validation result. This entry records a separate UI preparation task; it does **not** connect to or modify `marketnexa_stage2_test`, and it does not make Stage 2 formally accepted.

- **Status:** A local Stocktakes walkthrough is available at `http://127.0.0.1:5173/?acceptance=stocktakes`; the loopback Vite server was started and the URL returned HTTP 200. It seeds synthetic AAMAZ-style finished products, two separately tracked Spider variants, a zero-stock product, a printable component, filament material and Workshop/Market display locations. Owner, Admin and Staff role choices are provided for navigation through the workflow.
- **Data/API boundary:** The walkthrough stores only synthetic state in this browser's local storage. It does not call FastAPI, PostgreSQL or Supabase; its role selector is not authentication and its posting is simulated. No separate demonstration database was created because Docker, Supabase CLI and PostgREST are unavailable, and the existing FastAPI stocktake APIs require Supabase Auth and PostgREST. The independent PostgreSQL migration/concurrency validation remains separate evidence.
- **Automated evidence:** `npm run test:demo` — **16 passed, 0 failed** (product demo and stocktake simulator); `npm run test:browser:stocktakes-demo` — **2 passed, 0 failed** (actual local demo UI, role switch, Full count, Admin posting, linked correction, Quick variant mismatch and verified reconciliation); `npm run test:browser:stocktakes` — **7 passed, 0 failed** (synthetic Auth/API route mocks); `npm run build` — **passed, 2,205 modules transformed**; `npm run lint` — **exit 0, 13 React warnings**; `npm run test:barcode` — **7 passed, 0 failed**.
- Simulator unit tests additionally cover Full, Quick, Custom, template revision selection, multiple locations, variant identity, zero/nonzero balances, Staff denial, submission/approval/post/close, stale movement/recount, exact aggregate-to-variant reconciliation, idempotent posting and linked correction. These are explicitly simulator tests, not database integration tests.
- **Owner review status:** Ready for a visual/interaction review of the simulated workflows. Real API/database Owner acceptance remains blocked on a separately isolated local Supabase-compatible Auth/PostgREST stack or an explicitly designed local API adapter. Hosted Supabase and production validation remain outside scope. Do not infer production readiness from this walkthrough.
- **Safety:** No schema or migration changed in this UI-preparation task. The PostgreSQL concurrency database was not connected to, reset, copied or modified. No live business data, Sheets, credentials or external services were used.

## Owner UI feedback refinements — 16 November 2026

The Owner approved the Stocktakes visual direction and requested less crowding, clearer Full/Quick/Custom navigation, more obvious next steps, distinct approval/post controls, and transparent demo labeling. This refinement changes presentation and browser locators only; it does not change stocktake policy, schemas, APIs, authorization, or posting behavior.

| Acceptance item | Evidence / status |
| --- | --- |
| Separate Full, Quick and Custom start paths | **Verified in browser tests.** Three selectable workflow cards expose their selected state; active sessions show the workflow and step guidance, and unrelated workflow controls disappear once a session starts. |
| Reduce visual crowding | **Implemented and visually inspected.** Optional Full product scope, locations, session details, demo scenario controls, inventory balances and movement audit are expandable panels. Responsive styling stacks workflow cards on narrow screens. |
| Clarify workflow actions and status | **Verified in browser tests.** Draft count, submit for approval, approve, reject, request recount, post stock adjustment and close labels are explicit. The current status is prominent, posting still requires browser confirmation, and Owner/Admin-only actions remain hidden from Staff. |
| Preserve demo transparency | **Verified in browser tests and screenshot.** The banner states that browser-local sample data is not connected to FastAPI, PostgreSQL or Supabase and the role selector is explicitly a test role. The demo walkthrough does not imply authenticated or database transactions. |
| Preserve Stage 2 boundary | **Verified by scope.** No schema, migration, backend, business rule, hosted service or posting gate changed. Stage 2 remains unaccepted pending Owner walkthrough and any connected-environment gates. |

### Validation executed for UI feedback refinement

| Suite / check | Command or method | Result |
| --- | --- | --- |
| API-mocked stocktake UI workflows | `npm run test:browser:stocktakes` from `frontend` | **PASS: 7/7.** Full/Quick/Custom, status/step guidance, Staff denial, Owner/Admin review/post/close, recount/rejection, stale feedback and linked correction. Synthetic Auth/API route mocks only. |
| Browser-local acceptance demo | `npm run test:browser:stocktakes-demo` from `frontend` | **PASS: 2/2.** Staff/Admin/Owner flow, simulated posting/correction, Quick variant reconciliation, and explicit local-simulation disclosure. |
| Demo regression | `npm run test:demo` from `frontend` | **PASS: 16/16.** |
| Barcode regression | `npm run test:barcode` from `frontend` | **PASS: 7/7.** |
| Frontend build | `npm run build` from `frontend` | **PASS.** TypeScript and Vite; 2,205 modules transformed. |
| Frontend lint | `npm run lint` from `frontend` | **PASS, exit 0.** 13 React warnings remain; no lint errors. |
| Local UI availability/visual check | HTTP GET and Playwright screenshot at `http://127.0.0.1:5173/?acceptance=stocktakes` | **PASS:** HTTP 200; screenshot visually inspected. Browser-local synthetic simulator only. |

No Python or database tests were rerun because this refinement changed only the frontend presentation/browser tests and documentation. Formal Stage 2 acceptance remains pending Owner review; production readiness is still blocked by hosted Supabase/PostgREST authentication and RLS validation.

## Environment-based API and CORS configuration — 16 November 2026

This authorized configuration task removes application-code dependence on a fixed localhost API address and adds a strict FastAPI CORS allowlist. It does not change database migrations, authentication flow, tenant authorization, RLS, permissions or Stocktakes behavior.

| Check | Command | Result |
| --- | --- | --- |
| FastAPI backend regression, including CORS origin validation and middleware policy | `py -3.14 -m pytest -q` from repository root | **PASS: 355 passed, 0 failed.** |
| Frontend build | `npm run build` from `frontend` | **PASS:** TypeScript/Vite build; 2,206 modules transformed. |
| Frontend lint | `npm run lint` from `frontend` | **PASS:** exit 0; 13 existing React warnings, no errors. |
| API-mocked Stocktakes browser checks | `npm run test:browser:stocktakes` from `frontend` | **PASS: 7/7.** These use synthetic route/Auth mocks and are not connected integration proof. |
| Browser-local Stocktakes demo | `npm run test:browser:stocktakes-demo` from `frontend` | **PASS: 2/2.** Browser-local simulation only. |
| Demo regressions | `npm run test:demo` from `frontend` | **PASS: 16/16.** |
| Barcode regressions | `npm run test:barcode` from `frontend` | **PASS: 7/7.** |

No migration, PGlite, PostgreSQL concurrency or connected FastAPI/PostgREST test was run for this task. The local PostgreSQL service was checked with `pg_isready` at 127.0.0.1:5432, but a read-only `psql -w` connection to the requested test endpoint failed with `fe_sendauth: no password supplied`; therefore no SQL identity/contents query could be made. The failure happened before query execution. No database was created or changed. The prior browser-only demo remains disconnected from FastAPI/PostgreSQL/Supabase, and the application is **not yet ready for connected Owner acceptance**.

The next environment gate requires a separate loopback-only Supabase-compatible local runtime (PostgreSQL + Auth + PostgREST) or an explicitly approved compatible arrangement. The existing `marketnexa_stage2_test` concurrency database must remain untouched and must not be repurposed as the connected app database. No infrastructure was installed or configured in this task.

## Local infrastructure Checkpoint A preflight — 16 November 2026

| Check | Result |
| --- | --- |
| Worktree preservation | Branch `codex/market-event-pos`, HEAD `03c4fadd27ad686b7fac9c9db3674d4bb8c5d973e`; 65 tracked modifications, 70 untracked paths, 0 staged. No reset, clean, commit, push or merge. |
| Windows / CPU / memory inventory | Windows 10 Home reported, version 2009, build 26200, x64; Intel Core i5-12600KF (Intel lists VT-x/EPT); 15.8 GiB RAM (above Podman's documented 6 GB minimum). `Get-ComputerInfo` reports a hypervisor present, but WMI processor virtualization/SLAT flags are false and effective firmware/hypervisor exposure remains to be verified. |
| Existing PostgreSQL | Windows service `postgresql-x64-17` reports Running. It and `marketnexa_stage2_test` were not used or modified. |
| Runtime inventory | Docker, Podman and WSL distro/runtime absent. Supabase CLI was not installed system-wide; `npm exec --yes --package=supabase -- supabase --version` reported 3.1.0 from the per-user npm cache without package manifest/dependency changes. The CLI created an untracked six-byte `supabase/.temp/cli-latest` update-check file; it was preserved. Node 24.22.0/npm 11.19.1, Python 3.14.10 and winget 1.29.380 are present. |
| Local config and port inventory | No `supabase/config.toml`, frontend `.env.local`, backend `.env` or Supabase `.env`. No listener on the inspected candidate web/API/Supabase ports. No application service currently running. |
| Windows virtualization | `wsl --status` reports WSL is not installed. Optional-feature queries require elevation. CPU specification supports VT-x/EPT and a hypervisor is present, but WMI flags conflict; effective WSL2 availability is pending Owner-run installation and restart. No feature changes or restart occurred. |
| PostgreSQL 17 compatibility | Supabase CLI config documents `db.major_version` (default 15), allowing the local project to select 17. Runtime startup and container image availability were not tested. |
| Checkpoint result | **BLOCKED before runtime installation** by WSL2 optional-feature enablement requiring administrator privileges and restart. The Owner's safeguard requires approval before such system changes. No Checkpoint B, migrations, seeds, authentication/RLS tests or connected UI tests ran. |

The proposed cost-conscious path is a per-user Podman Desktop installation, with a rootless WSL2 Podman machine, after the WSL2 platform is approved and enabled. Podman Desktop/Podman is a Supabase-documented Docker API-compatible runtime. The Windows Podman guide lists WSL2 or Hyper-V and 6 GB RAM; Windows Home makes Hyper-V unavailable. No Docker Desktop licensing assumption is made. Read [Supabase runtime docs](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes), [Podman Windows setup](https://podman-desktop.io/docs/installation/windows-install), and [Microsoft WSL installation requirements](https://learn.microsoft.com/en-us/windows/wsl/install).

The Owner has approved WSL2, with the Owner to run `wsl --install --no-distribution` in Administrator PowerShell and restart Windows manually. After restart, verify `wsl --status`, `wsl --version` and Task Manager CPU virtualization status. If enabling WSL prompts for additional system-wide changes or the checks fail, stop for a fresh review. Then continue the already-authorized local synthetic stack work. `marketnexa_stage2_test` remains protected and excluded.

## Local infrastructure follow-up — WSL verified; Podman installation paused

| Check | Result |
| --- | --- |
| WSL2 readiness | **PASS:** `wsl --status` reports default version 2; `wsl --version` reports WSL 3.0.5.0 and kernel 6.18.58.1-1; Windows build 26200.9974. `wsl --list --verbose` confirms no distributions, as expected. Owner-provided Task Manager screenshot shows hardware virtualization Enabled. |
| Podman Desktop installation | **Installed per user:** Podman Desktop 1.30.5 at `%LOCALAPPDATA%\Programs\Podman Desktop\Podman Desktop.exe`, using the installer’s current-user-only option. No UAC prompt or all-users/system-wide install occurred. The earlier `winget --scope user` attempt reported no applicable installer and made no installation. |
| Windows Firewall prompt | **BLOCKED pending Owner direction:** first launch asked to allow Podman Desktop through the firewall on public and private networks. No approval was given; no firewall rule was accepted. Do not allow public network access. If continuing, use private-only only if the Windows dialog supports that selection; otherwise leave blocked pending explicit direction. |
| Resource headroom | Host has 15.8 GiB total; after installing/launching Desktop, read-only OS inventory showed 4.5 GiB free (71.5% used). Podman CLI/provider is not installed/operational; no machine was created or started. Wait until sufficient free RAM exists before allocating Podman’s documented 6 GiB machine memory. |
| Database and application isolation | No Podman machine, Supabase stack, project configuration, database, migration or seed was created. No database connection was made. Native PostgreSQL and `marketnexa_stage2_test` were not accessed or changed. Hosted Supabase, live Sheets and business data remain untouched. |
| Tests | No application, migration, API, authentication or browser tests were run; this was an environment-only checkpoint with no code changes. |
| Worktree | Branch `codex/market-event-pos`; HEAD `03c4fadd27ad686b7fac9c9db3674d4bb8c5d973e`; 65 tracked changes, 71 untracked paths, 0 staged. No cleanup, reset, commit, push, merge or deployment. |

Connected local Owner acceptance remains blocked until the firewall question is resolved, a Podman machine can start with adequate memory, and the isolated Supabase Auth/PostgREST/PostgreSQL stack plus actual application connection is validated.

## Local Podman/Supabase infrastructure follow-up — 16 November 2026

| Check | Result |
| --- | --- |
| Podman CLI / machine identity | **PASS:** Podman 6.1.4; existing `marketnexa-local` WSL2 machine found and reused, not recreated. Rootless user operation verified. Machine currently stopped. |
| Resource configuration | **PASS with limitation:** per-user `.wslconfig` caps WSL at 6 GiB and 4 processors. Host is 15.8 GiB total with 2.8 GiB free after WSL shutdown. Full service startup is deferred for resource headroom; current footprint cannot safely support the complete stack. Machine's existing metadata still shows 8 CPUs, 2 GiB, 100 GiB virtual disk; no WSL-provider resize was attempted. |
| Container smoke test | **PASS:** `quay.io/podman/hello` completed. Temporary Nginx returned HTTP 200 at `127.0.0.1:18080`; Windows listeners were loopback only. Temporary containers stopped/removed. No firewall rule was added. |
| Supabase CLI/config | **PASS:** Supabase CLI 3.1.0 via per-user `npm exec`; `supabase/config.toml` parses and selects project `marketnexa-local`, PostgreSQL 17, local ports 54321/54322, signup/migrations/seeds disabled. `supabase/.env.local` exists and is Git-ignored; secret was not printed. No system-wide Compose installation was needed or attempted. |
| Disposable DB preflight | **PASS:** started only the Supabase PostgreSQL 17.11 container. Read-only identity and emptiness probes confirmed no application tables or migration ledger. Container and machine now stopped; volume preserved. No migration or seed was applied. Native PostgreSQL and `marketnexa_stage2_test` were not accessed. |
| Auth/PostgREST/API | **NOT RUN:** Auth, PostgREST, Kong and FastAPI were not started. No authentication, RLS, permission, tenant/location or connected application test has passed in this local stack. |
| Regression suites | **NOT RUN:** no Python, database migration, frontend, demo or barcode suite was run for this environment-only task. |
| Current blocker | Full local stack needs more available Windows RAM. Current free memory was ~2.8 GiB; keep Podman/Supabase stopped until Owner frees memory and confirms sufficient headroom. The Foundation Gap Assessment target list was truncated after “for:” and requires the missing scope. |

Commands/checks executed in this task included `podman --version`, `podman machine list --format json`, `podman info`, `podman run --rm quay.io/podman/hello`, temporary localhost Nginx run/HTTP/listener checks, Supabase CLI version/start with Postgres-only exclusions, Python 3.14 TOML parsing, and read-only SQL identity/emptiness checks inside the local Supabase Postgres container. No operation targeted hosted Supabase, the native PostgreSQL service or `marketnexa_stage2_test`.

## Connected local runtime and foundation review — 16 November 2026

| Check | Command / evidence | Result |
| --- | --- | --- |
| Resource preflight | `Get-CimInstance Win32_OperatingSystem`; Podman machine inspection | **PASS with monitored limit:** fresh host read 6.1 GiB free; after machine start 4.8 GiB; after service start/tests 4.2 GiB free of 15.8 GiB. Rootless WSL machine exposed 4 CPUs with 6 GiB WSL cap. |
| Minimum local Supabase services | Supabase CLI `start --exclude realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor` | **PASS:** Postgres 17.11, Auth, Kong and PostgREST running; DB/Auth/Kong healthy; Auth health and REST root both HTTP 200. Optional services not started. |
| Loopback exposure | `Get-NetTCPConnection -State Listen` for ports 54321–54329, 8000, 5173 | **PASS at Windows host:** listeners for Supabase API/DB, FastAPI and Vite only on `127.0.0.1`/`::1`; no other inspected Supabase listener. Podman guest mapping itself reports wildcard, so recheck host bind on any service/port change. |
| Exact database and migrations | Local-only `supabase status -o env`; guarded target `127.0.0.1:54322/postgres`; read-only initial checks; `supabase migration up --include-all` (local default) | **PASS:** 44 migration files applied through 048. Initial empty state confirmed. Migration history count 44; no historical migration was changed. The first two connection attempts failed authentication before applying; process-only local credentials corrected the issue; final migration command applied all. |
| Synthetic Auth/PostgREST/RLS | Two `.invalid` accounts, separate synthetic tenants; password grant and authenticated `GET /rest/v1/businesses` | **PASS:** each identity saw its own tenant only and returned no rows for the other tenant. No real business/partner data used. |
| FastAPI auth/tenant context | `GET /api/health`, unauthenticated/authenticated `/api/auth/me`, `/api/business/current` | **PASS:** health OK, unauthenticated request denied with 401, real local ES256/JWKS tokens validated, each user returned exactly its own business membership. |
| Local business/inventory read paths | Authenticated business settings, inventory locations, product catalog APIs | **PASS:** AAMAZ synthetic GST registration is false; one default location; zero products and zero on-hand items. No stock movement or stocktake was created. |
| Browser-connected login | One-off Playwright smoke using the real frontend, local Auth, PostgREST and FastAPI | **PASS:** frontend HTTP 200, login form visible, synthetic owner sign-in succeeded, `AAMAZ Local Demo` rendered, no page errors. This is not a complete stocktake/product browser acceptance suite. |
| Full regression suites | Python, full PGlite, browser stocktake, demo/barcode, frontend build/lint | **NOT RUN in this environment task:** no application source changed. This task did run the local migration chain and the connected checks above. |

The synthetic local database contains 44 migration records, two synthetic businesses, two owner memberships, two default locations, two business settings rows (`gst_registered=false`), and zero products, stock movements or stocktakes. The AAMAZ seed SQL containing a real email was not executed. Local account credentials are held outside Git at `%LOCALAPPDATA%\MarketNexa\local-acceptance-accounts.txt`; ignored frontend/backend environment files contain only local service configuration and the browser-safe publishable key.

### Foundation gap assessment

| Area | Current verified state | Gaps / acceptance boundary |
| --- | --- | --- |
| Business Setup | **Partially implemented; connected local auth and tenant isolation verified.** Migrations 001–004, 010–011, 034 and 036 provide business/member identity, RLS, permissions/access records, identifiers and the GST monitor; FastAPI Auth/JWKS and local membership reads passed. | Guided tenant onboarding/owner provisioning and complete role/action permission acceptance remain. AAMAZ tax profile is not GST registered; migration 036 defaults false. Tax monitor source completeness remains dependent on future transaction integration. |
| Product Master | **Partially implemented.** Basic tenant catalog, stable IDs/audit, TPL viability estimate and non-posting promotion, configurable identifier infrastructure, VAR catalog and canonical physical identity are present in migrations 012, 029, 032–037; backend/UI and synthetic regression evidence are in existing registers. | Variant-specific price/recipe inheritance and complete equipment/manufacturing profiles remain. The connected browser smoke did not create a product or test full product-price lifecycle. No ERP Sheet import, mapping or duplicate reconciliation was performed. |
| Manufacturing & Costing | **Partially implemented; estimates and drafts only.** Decimal costing supports batch yield, effective-dated rates and optional cost lines; recipes/BOMs and draft production/procurement plans exist (migrations 018, 021–023). | No verified machine eligibility registry, preferred-machine scheduler, smart queue, production execution, actual inputs/output/failure yield, or actual-cost valuation. D-35–D-41 record inheritance, stage/equipment safety, batch allocation, substitutions and unit conversion gates; D-05 accounting valuation remains unresolved. |
| Opening Stock | **Partial stock-control foundation; real opening stock not ready.** Migrations 015, 017, 037–048 provide tenant-owned item IDs, movement/balance controls, location balances, stocktakes, review/post/correction and variant-mode support. The read API returned the synthetic tenant’s default location. | No approved live opening-stock import/mapping, physical count sign-off, historical alias cleanup, value/lot mapping or valuation/GL opening procedure. Stage 2 posting/recount/correction was not exercised in a connected browser in this task. No synthetic stock quantity or stock movement was posted. D-05 and the existing migration plan remain gates for value-bearing opening balances. |

The overall foundation is **not ready for real-business cutover**. Safe next step is Owner testing of business setup and non-posting product/TPL pricing in this local stack, followed by a separately scoped opening-stock rehearsal using synthetic records. Do not infer permission to import the live workbook or post real stock, tax or accounting effects.


## Administration foundation review — acceptance plan (16 November 2026)

No application tests or services were run for this read-only review. The local development environment remains stopped. The following are proposed acceptance gates, not test results:

| Area | Acceptance criteria before Owner review |
| --- | --- |
| Profile fields | Authenticated UI/API reads and updates legal/trading names, country, currency, timezone, ABN/registration and contact/address. Only authorized roles can update. Partial PATCH preserves omitted values; clearing changes only an explicitly selected field. Mutations have actor/time/before-after audit evidence. Cross-tenant access is denied. |
| Jurisdiction selector | Australia offers ACT, NSW, NT, QLD, SA, TAS, VIC and WA. Other countries remain selectable and use appropriate region handling. Country changes never silently change currency, timezone, GST registration or rate. |
| Tax non-activation | Unregistered status remains false after profile edits, country selection and threshold alert. No tax document is issued with GST solely due to defaults/alerts. Historical snapshots remain unchanged. |
| Logo | Allowed file types/sizes and invalid uploads are tested; objects are private, tenant-scoped and persistent; another tenant cannot read/list/replace them; failed replacement preserves current state; metadata and changes are audited. |
| Users & Permissions | Owner/Admin listing succeeds with server-only configuration; Staff cannot enumerate users/change access. Missing configuration is clearly unavailable, not zero members. Secret absent from browser bundle, storage, network response, logs and Git. Two-tenant membership/profile filtering is tested. |
| Document templates | Each of invoice, quote, statement, receipt and credit note has a type-specific source contract and tenant template revision. Rendering pins a snapshot stable after later template/profile edits. Number generation is atomic, idempotent and non-reusing. Tax presentation uses source snapshot and verified effective-dated registration. Generation creates no duplicate revenue, stock, payment, tax registration or journal. |
| Connected-system limits | Browser/API/PostgreSQL checks occur only after explicitly restarting the preserved local stack for testing. Record each layer separately; mocks/PGlite do not prove live local Auth/PostgREST/storage or independent PostgreSQL behavior. |




## A1 Business Profile & Settings — validation record (16 November 2026)

| Command/check | Result | Scope and limit |
| --- | --- | --- |
| node business-profile.test.mjs | **PASS — 17 assertions** | Disposable in-memory PGlite; complete migration chain through 049; Owner/Admin, explicit Admin denial, Staff denial, tenant isolation, AU and international values, ABN checksum, 365-day boundary, GST exclusion, partial-update preservation and audit atomicity. Sequential WASM tests do not prove independent PostgreSQL concurrency. |
| py -3.14 -m pytest -q | **PASS — 365 tests** | Full backend suite, including profile validation/API contract/security tests. Mocked API tests are not connected Auth/PostgREST evidence. |
| tests/database npm test | **PASS — 21 database scripts** | Complete PGlite regression chain, all migrations including 049. No failure reported. |
| frontend npm run build | **PASS** | TypeScript and Vite production build; emitted existing bundle-size warning (main JS chunk over 500 kB). |
| frontend npm run lint | **PASS with warnings** | Oxlint exited 0; existing React hook/state/purity warnings remain across the frontend, including settings effects. No lint errors. |
| frontend npm run test:demo | **PASS — 16 tests** | Synthetic browser-independent workflows; does not exercise A1 React UI or local services. |
| frontend npm run test:barcode | **PASS — 7 tests** | Barcode/label regression. |
| Connected local browser / real Supabase Auth, PostgREST and API | **PARTIAL; acceptance blocked** | Owner API/Auth/PostgREST checks ran against the preserved local stack after approval. Browser walkthrough stopped when preflight discovered a non-synthetic contact value in the local AAMAZ profile; profile restore was rejected with HTTP 422. No Admin/Staff identities exist. Details recorded below. |

### A1 connected local acceptance attempt — 16 November 2026

- **Migration:** applied only `202611160049_audited_business_profile_update.sql` to the local Supabase project `marketnexa-local`, guarded to `127.0.0.1:54322/postgres`. Database history is 45 migrations through 049. The function is `SECURITY DEFINER`, executable by `authenticated`, and not executable by `anon`.
- **Preflight and test boundary:** two synthetic tenant IDs and two `.invalid` Auth identities were present, each with an Owner membership; GST remained false. However, the AAMAZ profile also contained a non-synthetic business contact value. The value is intentionally not copied into this register. Treat the local profile as mixed-content and stop further acceptance writes until the Owner approves a safe remediation.
- **Data-handling incident:** the read-only preflight command inadvertently printed that non-synthetic contact value once in tool output. It is not repeated or stored in repository documentation. No hosted service, production system or live sheet was accessed.
- **Connected API checks:** 18 passed: Owner Auth/JWT and membership; profile read; Owner partial update and preservation of unsubmitted fields; invalid ABN and AU region rejection; valid synthetic ABN/AU region save and persistence after a fresh login; GST unchanged; Tenant B own-profile access; cross-tenant read/write denial both directions; unauthenticated write denial; and value-redacted audit API response.
- **Failed restoration:** the attempt to restore the captured pre-test profile returned HTTP 422. The local AAMAZ profile currently retains the synthetic acceptance trading-name, ABN and state/region values from this test. The database volume is preserved. Do not guess at prior values or run further writes against this profile; use an Owner-approved recovery source/plan.
- **Roles:** no Admin or Staff Auth users/memberships were present, so connected Admin approval and Staff denial could not be tested. Do not create or impersonate identities without authorization. Existing PGlite/Python role tests are not connected evidence.
- **Browser:** Vite served HTTP 200 and FastAPI started on loopback, but a Chromium Business Settings walkthrough was not run after the mixed-content finding. The UI-level save/reload/fresh-login check remains outstanding.
- **Local credential configuration:** the ignored `supabase/.env.local` DB password does not match the preserved database volume. Migration status supplied the local credential in process after the `127.0.0.1:54322/postgres` guard; no value was displayed or written. Repair the local-only credential setup before future migration commands.
- **Shutdown:** Vite, FastAPI, Supabase project containers and `marketnexa-local` Podman machine were stopped. The `supabase_db_marketnexa-local` volume remains present. No relevant host listeners remained; RAM was 5.5 GiB immediately after stop and 6.4 GiB at the final read (15.8 GiB total).
- **Status:** A1 implementation and migration are present, but connected acceptance is **blocked and not signed off** pending safe handling of the mixed-content local profile, the profile restore failure, and synthetic Admin/Staff identities.

### A1 connected acceptance checklist

After the Owner-approved mixed-content profile recovery, local credential reconciliation and authorization for synthetic Admin/Staff identities, use only verified synthetic tenant data. Confirm: Owner reads and edits every profile field; Admin succeeds with default edit access and fails after an explicit edit denial; Staff can read only under existing view rules and cannot update; one tenant cannot read/write the other; AU selector uses the eight state/territory codes; NZ (or another synthetic international country) accepts a region and no ABN; valid/invalid ABN behavior; due-days 365 succeeds and 366 fails; country change does not change currency/timezone/GST unless each field is explicitly changed; the audit log shows only field names and actor/time; GST remains disabled; omitted fields survive a partial patch. The existing AAMAZ local row is not currently safe for further acceptance writes.

### Recovery investigation findings — read-only — 16 November 2026

- The restore payload used only supported A1 fields: trading name, country code, state/region and ABN. Country code was already AU; GST and financial fields were not in the payload.
- The exact 422 validation field is unknown because the response body was suppressed and only the HTTP status remains. Candidate checks in the current API/database contract are ABN format/checksum, AU region allowlist, or profile text length. The original values are not present in durable logs or audit; audit stores field names only. The Owner must confirm original trading name, ABN and region from an authoritative source.
- No pre-test snapshot/dump was found in repository artifacts or local metadata. The preserved volume and stop-time backup are post-test and cannot establish the prior values.
- Recommended recovery is a separately authorized Owner-only atomic update of exactly the three changed values, after an in-memory target/current-value guard and offline validation; omit country code because its value did not change. If prior values fail current validation, do not weaken the API or edit data manually; approve a narrow reasoned, compare-and-set recovery mechanism first. Preserve GST and all unrelated settings, audit the correction and verify/rollback transactionally.
- A future role test should use a separate local Supabase project/volume, one synthetic tenant and `.invalid` Owner/Admin/Staff identities with random credentials stored outside Git. No account provisioning is authorized yet.
- Credential metadata indicates the ignored DB-password file and persistent volume credential differ. No secret was read or changed in this investigation. Reconcile only after Owner approval. Services remain stopped.



---

## A1 — synthetic connected acceptance (16 November 2026)

**Status:** Local synthetic acceptance passed; formal Owner sign-off pending. Original AAMAZ profile recovery remains blocked on authoritative trading-name, ABN and state/region values. No A2 work authorized.

- Separate project marketnexa-a1-synthetic-20261116 with a separate retained volume. 45 migrations through 202611160049; local container PostgreSQL 17.11. Two synthetic tenants and six .invalid Owner/Admin/Staff users.
- Connected Auth/FastAPI profile tests: 51 passed, 0 failed. Direct business RLS: 6/6 identities saw only their own business. Direct settings RLS: 6/6 identities saw only their own settings row. Direct RPC role/cross-tenant denials: 2/2.
- Synthetic legacy restoration behavior: 5/5. Invalid legacy fields survived an unrelated partial update; resubmitting invalid legacy values returned 422 without a write or audit event; valid authorized correction succeeded.
- Users & Permissions API: 6/6 expected role results. Browser Users screen showed three memberships and no backend configuration warning.
- Browser Business Settings: 11/11, real local Auth, FastAPI and PostgREST; Owner save/reload, Staff read-only, Admin tenant B and Australian/international state handling.
- Automated regressions: Python 8 passed / 44 deselected; PGlite business-profile test 1 passed with 17 assertions. Frontend TypeScript/Vite build succeeded; advisory warning for a JavaScript bundle over 500 kB.
- The earlier RLS filtered-query false negatives and browser selector timeouts were test-harness issues; corrected direct visibility and final browser runs passed. No application security control was weakened.
- No source code or migrations changed. Old AAMAZ project, native PostgreSQL and marketnexa_stage2_test were untouched. Services stopped; old and new volumes remained present after Supabase stop. See root MARKETNEXA_CODEX_HANDOVER.md for the full report and shutdown evidence.

---

## Owner acceptance status correction — 17 November 2026

The Owner formally accepted A1 for local development. Current status: **LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING**. This supersedes earlier entries saying formal A1 sign-off was pending. The original AAMAZ profile recovery and ignored local database-credential mismatch remain open; neither was modified during A2 testing.

## A2 Users & Permissions — connected local synthetic acceptance — 17 November 2026

**Result:** All recorded A2 local acceptance checks passed. Ready for Owner review; not formally accepted and not hosted/production validated.

### Test commands and results

| Layer | Command | Result |
|---|---|---|
| Browser, real local services | `npm run test:browser:users-local` from `frontend` | **PASS: 1/1 Playwright test.** Real Vite browser, Supabase Auth, FastAPI, PostgREST and RLS; two synthetic tenants. |
| Python API/security regression | `py -3.14 -m pytest -q tests/test_user_management.py tests/test_access_management.py tests/test_security.py` | **PASS: 105 tests.** |
| Database contract | `node --test user-management.test.mjs` from `tests/database` | **PASS: 1 Node test; 22 database assertions.** PostgreSQL WASM/PGlite only; not real PostgreSQL concurrency evidence. |
| Frontend lint | `npm run lint` from `frontend` | **PASS: exit 0; 13 non-fatal React/plugin warnings.** |
| Frontend build | `npm run build` from `frontend` | **PASS: TypeScript and Vite build; 2,207 modules.** Vite reports a non-fatal 822.52 kB minified JS chunk advisory. |

### Verified workflow coverage

- Owner creates and revokes pending tenant-scoped invitations; creating an invitation does not send email or create an Auth identity.
- A confirmed account with a different email is denied (HTTP 403); the invited account with the matching confirmed email accepts exactly once and receives the proposed role.
- Admin can view the business user list but cannot create invitations or change a member's role. Staff cannot enumerate users. These denials were verified through both the browser behavior and FastAPI routes.
- An Owner changes an invited member's role, suspends access and reactivates it. Cross-tenant user-list API access is denied, and direct authenticated PostgREST/RLS query returns no rows for the other tenant.
- Invitation creation, acceptance, revocation, role and active-state changes retain the existing tenant-scoped audit behavior. The PGlite contract suite checks idempotence, duplicate acceptance, tenant scoping and unauthenticated-client denial.

### Test-harness repairs and limitations

The final passing browser run follows repairs for asynchronous login initialization, role-specific Users screen requests, invitation-history rows sharing the same email as membership rows, and explicit assertion of the acceptance API response. Earlier attempts stopped at those harness issues; no security checks were bypassed. Fresh synthetic `.invalid` invitees were used after earlier attempts had already accepted test invitations. Their DPAPI-protected credentials remain outside Git.

The local browser test does not validate hosted Supabase parity, email delivery, production invite links, or migrations on a hosted project. Invitation email delivery remains unimplemented. The local synthetic services remain separate from the original AAMAZ database, native PostgreSQL and `marketnexa_stage2_test`. No hosted/production/Sheets access or migration was performed for A2.

## A2 formal local acceptance update — 17 November 2026

The Owner approved A2 local acceptance. Current result: **LOCAL ACCEPTANCE PASSED — HOSTED VALIDATION OUTSTANDING**. The 17 Nov test commands/results and workflow evidence above remain the evidence basis; this approval does not represent rerun testing, hosted validation or production readiness. The original AAMAZ database/profile and the ignored credential mismatch remain untouched and open separately.

## Business data portability / independent local pilots — planned acceptance

No implementation or test has been performed. Before release, acceptance must prove: an export includes exactly one tenant's approved business records and associated files; package encryption, manifest/version, checksums and compatibility checks reject tampering/unsupported versions; restore preserves relationships, historical snapshots and financial integrity without importing application/auth secrets or another tenant; destination tenant mapping is explicit; staged restore and rollback leave the active tenant unchanged on failure; authorization and audit cover export, download, restore and cutover; and two isolated synthetic tenant installations can be distinguished. Hosted migration and recovery drills remain untested. Offline operation must not be claimed until all required services/dependencies have been enumerated and exercised.

## A3 persistent tenant logo — readiness only

**Status: Planned; not authorized or implemented.** Acceptance criteria for a later stage: private tenant-scoped object storage; Owner/Admin permission check at API and storage policy; upload type/size validation and safe replacement; metadata/checksum and audit event; no public cross-tenant object access; stable display in header/sidebar; removal/archive behavior without breaking historical documents; and local/hosted storage configuration without hard-coded host URLs. Local storage service availability and retention/backup requirements must be decided before connected acceptance.

## Codex 5 Inventory ownership update — 17 November 2026

Codex 5 is designated Inventory & Stock Control owner but is still conducting readiness assessment; implementation has not been authorized. Codex 3 remains responsible for Help & Support, operator console, monitoring and recovery. No Inventory implementation, migration or test run was started from this ownership update. Acceptance evidence for Codex 5 must be added only after its readiness report and an authorized implementation package.

## Controlled Git source-handover validation — 17 November 2026

| Package / exact source | Commands and actual result | Limits |
| --- | --- | --- |
| M1 shared physical inventory, PR #32 head `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e` | `py -3.14 -m pytest -q tests/test_inventory.py` — 16 passed; `npm test` in `tests/database` — 422 PGlite assertions across 10 suites passed; frontend `npm run build` passed; `npm run lint` exited 0 with existing warnings; `npm run test:barcode` — 7 passed. | `npm run test:demo` was 5 passed / 2 failed because unchanged baseline `demoCosting.ts` lacks synthetic `material.pla` cost rate effective 2026-11-09; the same failures reproduce on the PR base and the M1 commit does not edit the affected module or test. PGlite is sequential; this run is not hosted Supabase or PostgreSQL concurrency evidence. |
| C2 independent master-data package, PR #33 head `c4b527814b03fd7333f107df3563ec216a42b470` | `py -3.14 -m pytest -q tests/test_products.py tests/test_customers.py tests/test_suppliers.py` — 38 passed; `npm run test:master-data` — 2 passed; `npm run build` passed; `npm run lint` exited 0 with existing warnings. | Reserved `.invalid` reconciliation fixtures were excluded from the commit; test requests use documentation-only `example.com` because Pydantic EmailStr rejects special-use `.invalid` email domains. No schema or stock/accounting integration was included. |
| C1 current local regression snapshot | `py -3.14 -m pytest -q` — 397 passed; database `npm test` in the current dirty C1 tree — 619 synthetic PGlite assertions across 17 suites passed; frontend build passed; lint exited 0 with existing warnings; demo 16 passed; barcode 7 passed. | These results include local uncommitted migrations/code through 049 and must not be attributed to PR #32 or #33. PGlite is sequential. |
| C3 Support & Operations focused tests | `py -3.14 -m pytest -q tests/test_support.py` — 11 passed; `npm test` in `tools/support` — 9 PGlite tests passed; `npm run test:browser` in `tools/support` — 1 local loopback browser test passed. | C3 worktree is dirty and was not copied, committed or published. Test services used only 127.0.0.1:8013 and 127.0.0.1:5174 and stopped afterward. Issue #36 requests C3 path-level review. |

The exact selected-path lists, branch bases, repository visibility check and source-security scan are in `docs/MARKETNEXA_WORKSTREAM_COORDINATION.md` and the consolidated handover. No merge, hosted access, deployment or live-data operation occurred.

The migration-049 test records above describe prior local execution only. Because replayable migration SQL and an exact source commit are not present in the reviewed snapshot, those results do not establish a reproducible migration chain through 049.

## Six-workstream coordination and independent QA snapshot — superseded 17 November 2026

The private repository Task Board is `docs/MARKETNEXA_CODEX_TASK_BOARD.md` on the existing coordination branch / draft PR #35. The earlier snapshot below is retained as history; current dispositions are in “Coordination QA disposition refresh — 17 November 2026”.

| QA item | Current verified record | Status / limitation |
|---|---|---|
| QA-01 / QA-02 — PR #33 | At that time Codex 6 had findings on `c4b5278`. | Superseded by scoped passes on `fee5811`, recorded below. |
| QA-03 — PR #32 | At that time corrected migration 037 awaited independent QA. | Superseded by scoped pass on `d63fff0`, recorded below; full migration package remains unaccepted. |
| QA-04 — migration 049 provenance | Source search did not locate replayable SQL. | Superseded by a documentation-only scoped pass on PR #35 `7e3920c`; source provenance remains unverified. |
| QA-05 — Support source/CI | Initial C3 source boundary review found a backend CI dependency defect. | Corrections required on `f41ce4a`; C3 published CI correction `59a279c`, now awaiting independent retest. |
| QA-06 — combined integration | No complete compatible integration package was accepted. | **Blocked**; PR #38 remains a draft stacked review only. |
| QA-07 — Task Board process | Initial board review found stale claims/counts at PR #35 `7e3920c`; retest at `cea6b2d` and later applicability review at `830c176` still found corrections needed. | This follow-up corrects the C2-MASTER-02/PR #42/QA-10 status and recorded claim; **exact-head Codex 6 retest pending**. The prior PASS at `b5e864e` remains scoped to that source only. |

GitHub evidence was read from the private repo on 17 November 2026. No issue was duplicated. The separate Live Development Monitor conversation was not invoked; its ability to read/render the new board remains unverified.

## C1 migration source recheck — 17 November 2026

This recheck used the existing dirty source worktree `codex/complete-inventory-source-handover` at HEAD `03c4fadd27ad686b7fac9cdb3674d4bb8c5d973e`. It did not edit or stage files in that worktree. Its current uncommitted migration filenames are ordered 033–036, 038–048 around published migration 037. No migration-049 SQL source was found.

| Layer | Command / result | Scope and limit |
|---|---|---|
| Database regression | `npm test` from `tests/database` — **PASS, exit 0; 701 PASS assertions across 21 scripts.** The suite replays migration files through 048 in disposable PGlite. | Synthetic sequential PostgreSQL WASM; not concurrency evidence. Migration 049 is absent. |
| Backend | `py -3.14 -m pytest -q` — **PASS: 345 tests.** | Current dirty source snapshot. The earlier 397-test register entry refers to a different snapshot and is not represented as this run. |
| Frontend lint | `npm run lint` — **PASS: exit 0; 13 non-fatal React warnings.** | Warnings remain in Tax Compliance, Users & Permissions, Auth, Business Settings, Locations/Transfers, Market Reconciliation, POS and Stocktakes. |
| Frontend demo | `npm run test:demo` — **PASS: 16/16.** | Synthetic demo state; no backend/database connection. |
| Barcode | `npm run test:barcode` — **PASS: 7/7.** | Synthetic SKU/label tests. |
| Frontend build | `npm run build -- --outDir $env:TEMP\marketnexa-frontend-build-c1-20261117` — **PASS; 2,206 modules.** | Used a newly absent temporary output folder to avoid overwriting the existing untracked `frontend/dist`. |
| PostgreSQL target check | Read-only `psql -X -w -h 127.0.0.1 -p 5432 -U postgres -d marketnexa_stage2_test` confirmed PostgreSQL 17.12 and the exact target. | The target already contains application schema objects and was not modified. A read-only connection to the `postgres` maintenance database failed because no password was available, so no fresh disposable PostgreSQL database was created. |

Previous local Stage 2 evidence in this register records migration validation through 048 and 43 independent-connection PostgreSQL concurrency passes. That historical run was not repeated here; the current C1 source snapshot has no checked-in PostgreSQL concurrency harness. PGlite results above do not replace that evidence or an independent Codex 6 review of a published, ordered package. The unpublished C1 worktree and existing `marketnexa_stage2_test` remain preserved.

## Committed migration 037 legacy-history reproduction — 17 November 2026

**Purpose:** compare PR #32's exact committed 037 with the dirty C1 candidate for a legacy database that already has a stock movement.
**Environment:** isolated temporary filesystem copy, synthetic records, PGlite; not a PostgreSQL server. Migrations 001–036 and 038–048 were copied from the C1 checkout; migration 037 was restored from the committed `HEAD` blob. The existing test file `tests/database/physical-inventory-identity.test.mjs` was run against this copy. The original C1 source worktree was read-only.

**Result:** the exact committed migration applies to the empty test DB and the test's first 28 assertions pass, including fail-closed unit preflights. When the fixture inserts an existing movement and replays 037, the migration fails with `Stock movements are immutable; record a linked correction` during the `inventory_item_id` backfill. The process exited 1 at that assertion. The current dirty C1 candidate contains a transactional trigger drop/recreate around that metadata-only backfill; the earlier full local PGlite suite passed 701 assertions across 21 scripts against that candidate.

**Assessment at the time of this reproduction:** migration 037's original PR #32 commit was incompatible with this synthetic populated-history upgrade case. This finding was corrected by a new, Owner-authorized commit and was independently retested as recorded below. No real PostgreSQL migration/concurrency claim is made from this PGlite reproduction.

## Migration 037 populated legacy movement correction — 17 November 2026

**Exact published source:** PR #32, branch `codex/shared-physical-inventory-baseline`, commit `d63fff023518d22fc915bd96974d6c54f7ae76e8` (new commit; no amend/rebase/history rewrite; PR remains draft).

**Changed files:** `supabase/migrations/202611090037_shared_physical_inventory_identity.sql`; `tests/database/physical-inventory-identity.test.mjs`.

**Focused validation:** `node physical-inventory-identity.test.mjs` — **PASS, 34 assertions**. Synthetic cases cover missing-unit fail-closed rollback, forced movement-backfill failure, schema and historical movement/audit preservation, trigger restoration/enforcement after failure, successful metadata-only backfill, and repeatability in a second fresh PGlite database.

**Ordered-chain regression:** an isolated temporary overlay used current regression scripts and 44 ordered migrations through 048; `npm test` — **PASS, 706 assertions across 21 scripts**. A first attempt with the older PR #32-only test suite failed at an outdated assertion after later migrations changed the expected product behavior; rerunning with the matching current 048 suite passed. The PR #32 branch's own `npm test` (001–037) also passed. The overlay was local and synthetic only.

**Limitations / disposition:** PGlite sequential tests do not prove real PostgreSQL concurrent-session behavior, hosted Auth/PostgREST/RLS behavior or production readiness. Codex 6 recorded QA-03 as PASS for this exact migration-037 correction only. PR #32 remains draft; no shared/hosted/production database or live AAMAZ data was accessed. Migration 049 source provenance remains unverified.

## Coordination QA disposition refresh — 17 November 2026

Live GitHub PR refs were fetched and compared with the PR conversations. The following exact published heads supersede stale SHAs and statuses in prior coordination snapshots:

| PR | Current head | Current status |
|---|---|---|
| #32 | `d63fff023518d22fc915bd96974d6c54f7ae76e8` | Draft; QA-03 scoped pass for the 037 correction only; full migration package not accepted. |
| #33 | `fee5811446b4d89b4b1a8b205eb02c10399d0233` | Draft; QA-01/02 scoped passes; combined integration remains pending. |
| #42 | `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d` | Draft; C2-MASTER-02 test-only database regression package; QA-10 scoped PASS. |
| #35 | QA-07 exact reviewed head b5e864e00e5975abcd4e116d06ffed0f6cd522ec; original finding 7e3920c023e4f19923c543237aa4088f7ea0213a and retest finding cea6b2d15f36296daafa5ad38a05b48cb459b60f. | Draft; QA-04/07 are scoped passes for their exact reviewed heads. This coordination publication adds later documentation changes; request Codex 6 applicability review/retest at the new head. |
| #37 | 59a279c9dd78df5648d1caec2ff98132e83621c0 | Draft; QA-05 PASS for the Support CI correction; one Low stale PR-description metadata finding remains with Codex 3. |
| #38 | 9af44240f5363214e6b500c80258bedb58d8b23b | Draft; QA-06 blocked pending compatible combined source, real PostgreSQL concurrency, approved contracts and exact-head Codex 2/Codex 6 review. |
| #39 | f4f9e78337343c4b6839e35a039a34835512cdd9 | Draft; QA-09 scoped PASS, Owner approval at comment #6940803040; two non-blocking Low documentation findings remain with PR owner. CDR-20261117-001 is Awaiting Owner. |
| #40 | ba978b8486d4979a4a5e5c064649b9a7fd150f75 | Draft; QA-08 PASS for exact migration source through 048 and synthetic PGlite replay; real PostgreSQL concurrency/combined integration remain outstanding. |

| QA ID | Disposition and evidence scope | Remaining limitation |
|---|---|---|
| QA-01 | **PASS, scoped** — PR #33 `fee5811`; independent Python 41, database regression including 13 schema assertions, master-data frontend tests 2, build/lint and 6/6 GitHub checks. The product projection is compatible with its declared base through migration 032. | No hosted PostgREST or combined integration acceptance. |
| QA-02 | **PASS, scoped** — PR #33 `fee5811`; independent customer/supplier Python 26, PGlite 13 assertions, frontend 2, duplicate-name boundary/order and synthetic tenant checks; 6/6 GitHub checks. | No browser viewport or hosted PostgREST acceptance. |
| QA-03 | **PASS, scoped** — PR #32 `d63fff0`; independent disposable PGlite migration test 34 assertions and diff check, including successful backfill, failure rollback/trigger restoration and historical movement/audit preservation. | Its scope does not review PR #40 migrations 033–036/038–048, real-PostgreSQL concurrency, hosted services or production readiness. |
| QA-04 | **PASS, scoped** — PR #35 `7e3920c`; documents correctly qualify the recorded local migration-049 application as historical, non-replayable evidence; no SQL was reconstructed. | Migration 049 provenance remains unknown; it is excluded from reproducible-chain claims. |
| QA-05 | **PASS, scoped** — PR #37 exact head 59a279c9dd78df5648d1caec2ff98132e83621c0. Codex 6 verified Node 24 plus locked Support dependencies, 303 Python tests, 9 Support package tests, 1 browser test, diff check and 6/6 GitHub checks. | One separate Low finding remains: the PR description still cites the f41ce4a/40-path snapshot and says migrations 038–048 are unpublished. Codex 3 was asked to update it; independent verification remains with Codex 6. |
| QA-06 | **BLOCKED** — PR #38 9af44240f5363214e6b500c80258bedb58d8b23b; QA-08 passing PR #40 does not establish compatible combined integration. | Requires one combined source through migrations 001–048 with compatible PR #33/#38 application changes, synthetic populated-history PostgreSQL upgrade, real multi-session concurrency for posting/adjustment/reservation/transfer/conversion/correction/recount/retry/tenant-location cases, connected API/database tests, full exact-SHA regression CI, C1/C2/C4/C5 contract-owner review and Codex 6 review. Migration 049 excluded; no hosted acceptance implied. |
| QA-07 | **Earlier PASS, scoped** — PR #35 exact head b5e864e00e5975abcd4e116d06ffed0f6cd522ec; later **Corrections Required — Medium** at `830c176`. | This follow-up corrects the stale C2 task/claim and PR #42 QA status. Codex 6 must retest the new exact PR #35 head. No full integration or hosted acceptance. |
| QA-08 | **PASS, scoped** — PR #40 exact head ba978b8486d4979a4a5e5c064649b9a7fd150f75 over PR #32 d63fff023518d22fc915bd96974d6c54f7ae76e8. | Independent disposable PGlite replay: 706 assertions / 21 scripts through 048 and 34/34 focused populated-history 037 assertions; exact-path/order, tenant/security, audit, idempotency and rollback review. No real PostgreSQL concurrency or hosted validation. |
| QA-09 | **PASS, scoped** — PR #39 exact head f4f9e78337343c4b6839e35a039a34835512cdd9; Owner approval at comment #6940803040. | Two non-blocking Low findings: stale QA snapshot in SOURCE_REGISTER.md and missing stable Support-decision link. Owner correction requested; preserve approval and independent QA evidence. PR remains draft/unmerged; CDR-20261117-001 remains Awaiting Owner. |
| QA-10 | **PASS, scoped** — PR #42 exact head `ee75d3f418e6e0f605cf2ecd96f0d3c6b621e89d`, based on PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`; Codex 6 independent result at [comment #6948396759](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/42#issuecomment-6948396759). Test-only package changes one database test file. | Synthetic sequential PGlite and CI only; no real PostgreSQL concurrency, hosted Auth/PostgREST, combined integration or production acceptance. |

No full integration, hosted acceptance or production readiness is claimed. All PRs remain drafts and unmerged; no hosted services or business data were accessed.

## Owner approval, QA-05/07/08/09 refresh and QA-06 readiness — 17 November 2026

The Owner approved the MarketNexa Requirements & Decisions Library at PR #39 exact head f4f9e78337343c4b6839e35a039a34835512cdd9, recorded in [comment #6940803040](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/39#issuecomment-6940803040). The baseline is authoritative for its approved scope. Two QA-09 Low documentation corrections remain with the PR #39 owner; its PR remains draft/unmerged. CDR-20261117-001 is Awaiting Owner.

Codex 3 was asked to refresh PR #37 metadata from the old f41ce4a/40-path snapshot to exact head 59a279c/41 paths and cross-reference PR #40. PR #39's owner was asked to refresh the stale QA snapshot in SOURCE_REGISTER.md and add a stable link to the canonical Support decisions file in PR #37. Codex 6 owns independent verification of resulting metadata/documentation changes. These findings do not downgrade the scoped QA-05/QA-09 passes.

**QA-06 remains blocked.** Required evidence: one tested combined source of ordered migrations 001–048 plus compatible PR #33/#38 changes; synthetic populated-history upgrade on disposable PostgreSQL; real concurrent PostgreSQL sessions covering posting, adjustment, reservation, transfer, tracking conversion, correction, recount/stale conflicts, retries/idempotency, tenant/location isolation; connected API/database tests against the actual schema; exact-SHA full database/backend/frontend regressions; C1/C2/C4/C5 contract-owner review; and Codex 6 independent review. Migration 049 stays excluded. PGlite and CI do not substitute for concurrency evidence; no hosted acceptance is claimed.

## POS draft handover and Opening Stock contract readiness - 17 November 2026

**Review scope:** Read-only source-contract inspection for the authorized non-posting Codex 4 checkout-draft interface, Codex 5 Opening Stock readiness boundary, and the Codex 2 Services schema/API dependency. This is not feature implementation, integration acceptance, or QA-06 clearance.

**Source evidence:** PR #38 `9af44240f5363214e6b500c80258bedb58d8b23b` is the draft combined application review source (parents PR #32 `d63fff023518d22fc915bd96974d6c54f7ae76e8` and PR #33 `fee5811446b4d89b4b1a8b205eb02c10399d0233`). PR #40 `ba978b8486d4979a4a5e5c064649b9a7fd150f75` is the QA-08-passed migration-source package through 048, not an integrated app baseline.

- **Available read API:** `GET /api/business/{business_id}/products` in `backend/products.py` returns authenticated, tenant-scoped product identity/details; price is absent from its projection.
- **Available price API:** `GET /api/business/{business_id}/products/{product_id}/pricing/current?as_of=YYYY-MM-DD` in `backend/product_costing.py` is read-only and returns an effective price or null. It does not decide tax treatment.
- **Existing write boundary:** `POST /api/business/{business_id}/sales/orders` persists a sales order; `POST /api/business/{business_id}/market/events/{event_id}/sales` persists a pending event sale. They must not be called by an unsaved draft preview.
- **Services:** No canonical services table or service-specific API was located in the reviewed migrations/backend. C2 owns a proposal for C1/C4/C5 review before implementation.
- **Opening Stock:** No dedicated Opening Stock route/RPC was found. Canonical inventory UUID/product mapping/base unit are identity prerequisites only; adjustments and stocktakes are not approved substitutes for an opening-balance lifecycle. C5-INV-01 remains read-only readiness; Owner authorization permits C5-INV-02 only for synthetic local draft/validation/review UI and tests at PR #48 current head `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5`. Codex 6 found a selected-tenant draft-list isolation defect and separate Low findings; posting, valuation, accounting and integration remain unauthorized.

**Allowed C4 acceptance scope:** Authenticated product/price reads; transient in-memory preview; explicit null-price/read-error behavior; tenant/auth boundary behavior; no backend or browser-storage writes. Services, order persistence, market-sale writes, tenders, receipts, tax, stock and accounting effects are excluded.

**Checks performed in this coordination task:** `rg -n` read-only source search and line-level inspection of product, pricing, sales, market-event and inventory APIs plus `MarketPOS.tsx`; searched migrations/backend for service and opening-stock schema/routes. Result: source facts above confirmed. No automated test command was run and no behavior is claimed tested by this documentation update. Codex 6 QA-07 exact-head retest is requested on the resulting PR #35 head; QA-06 remains BLOCKED.

**Related master-data status (superseded by the latest snapshot below):** C2-MASTER-03/#43 and C2-MASTER-04/#47 have scoped Codex 6 QA PASS at Issue #34 comment #6950915850. PR #49 v0.2 is the published Services proposal; its runtime implementation remains gated by shared-contract approval.


## Historical coordination snapshot — superseded by latest QA/task snapshot below

Owner-provided subsequent activity is recorded here as the newest snapshot. Earlier exact-head QA findings and correction history above remain historical evidence and are not overwritten.

| Work item | Exact head / source | Current status | Qualification |
|---|---|---|---|
| PR #43 — C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | Independent QA pending; PR requests Codex 6 review at exact SHA. | 8 focused frontend tests, backend 41, lint/build with 9 pre-existing unrelated warnings, 6/6 checks; not a QA or integration pass. |
| PR #47 — C2-MASTER-04 | `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e`, based on PR #43 `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | Development complete; independent QA pending; PR requests Codex 6 review at exact SHA. | 250 ms trailing-edge debounce, stale request invalidation, page reset and timer cancellation; 10 focused frontend tests, backend 41, lint/build with 9 pre-existing unrelated warnings, 6/6 checks. No API/schema/permission/posting change. |
| PR #44 — C3-SUPPORT-02 | Current correction `0c2974867b63f3a25cbf520744e4632213e94d87`; initial QA pass `026256d56c2853140839eac7cbe5353376b8ec68`, based on PR #37 `59a279c9dd78df5648d1caec2ff98132e83621c0` | Initial head had independent scoped PASS with one Low. Correction gates content empty states on successful empty responses and adds synthetic regression; 53 backend/security, PGlite 9, browser 3 (full rerun passed after a transient timeout), build/lint pass (9 existing warnings outside Support), 6/6 CI. | Codex 6 exact-head retest pending. No integration or hosted acceptance. Preserve initial PASS and finding as historical scope. |
| PR #37 — QA-05 | `59a279c9dd78df5648d1caec2ff98132e83621c0` (latest SHA not supplied in this update) | Scoped CI-correction PASS retained; its separate Low metadata finding is independently closed per Owner update. | Closure does not expand QA-05 scope or prove a new PR #37 source head. |
| PR #35 — QA-07 | `a86542d0adf1cb24d8dc07eff66af7f73c3fc236` | PASS confirmed by Owner at this exact head. | Preserve the earlier Medium finding and subsequent correction/retest lineage. The new documentation commit requires an exact-head review. |

**Next verification:** after this documentation commit is published, request Codex 6 to review the exact resulting PR #35 head. PR #43 and PR #47 already request Codex 6 review at the exact SHAs above; PR #44 correction `0c2974867b63f3a25cbf520744e4632213e94d87` has an exact-head retest request on the PR. QA-06 remains blocked; no scoped pass in this snapshot is integrated or hosted acceptance.


## C1 contract handover and C5-INV-02 coordination — 17 November 2026

**Source reviewed:** PR #38 exact head `9af44240f5363214e6b500c80258bedb58d8b23b`, including `backend/products.py` and `backend/product_costing.py`; PR #40 exact head `ba978b8486d4979a4a5e5c064649b9a7fd150f75` for the separately reviewed migration source baseline. The product-list and effective-price routes are authenticated, tenant-scoped GET surfaces guarded by the existing `inventory_products` view action. Current price may be null and is not a tax determination. Durable order/sale routes are outside the preview contract.

**C4 handover:** C1 issued the exact read contract on Issue #34 for a product-only in-memory unsaved preview, with no browser storage or write request. The preview must handle null price/read errors, remain tenant/auth scoped, and prove no writes. No automated test was run for this documentation/source review.

**C5-INV-02:** Owner-authorised only for synthetic local Opening Stock draft/validation/review UI and automated tests. PR #48 current head is `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5`; Codex 6 reported Corrections Required — Medium for selected-tenant draft-list isolation plus separate Low findings in comment #6951430306. Posting, valuation, accounting and integration remain out of scope.

**QA-07:** The prior scoped PASS is at PR #35 `a86542d0adf1cb24d8dc07eff66af7f73c3fc236` only. The pre-refresh published head was `9e4d674b2a77c3a54f3acd75924b4a3a6cc02e94`; exact-head applicability review is requested for this publication, with its resulting SHA recorded on Issue #34. No full integration, hosted acceptance or production readiness is claimed.

## Latest coordination QA and task snapshot — 17 November 2026

This live snapshot supersedes earlier current-status text in this register. Earlier QA evidence remains historical and exact-head scoped.

| Item | Exact head | Verified disposition | Limit / next action |
|---|---|---|---|
| PR #43 / C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5` | Codex 6 scoped QA PASS, Issue #34 comment #6950915850. | Integration remains pending. |
| PR #47 / C2-MASTER-04 | `8e9e6c17b2eb6487f0d6405c4d61663d4b08b34e` | Codex 6 scoped QA PASS, Issue #34 comment #6950915850. | Integration remains pending. |
| PR #51 / C2-MASTER-05 | `e28dd626aaf4e7581d8242998d68a90f95c48ecf` | Developer reports 14/14 tests, build/lint and 6/6 CI; exact-head independent QA pending. | No data/API/security change claimed. |
| PR #55 / C2-MASTER-06 | `13b3b4a87bbca3a53bebe4bedb0dea01a6143700` | Developer reports frontend 17/17, backend 26/26 and build/lint; exact-head QA pending. | No integration or hosted acceptance. |
| PR #49 / C2-SERVICES-01 | `fc1466ec26fa64c1b1f0e5472d2351780081aa0f` | Codex 6 Corrections Required — Low: amount is described as positive while zero-price eligibility is unresolved, comment #6952337221. C1 directional review posted in #6952564139; C4 review incorporated; C5 review outstanding. | Clarify candidate validation only; do not settle zero-price policy or implement schema/API. Align to generic permission registry; no unregistered permission keys. |
| PR #44 / C3-SUPPORT-02 | Initial scoped PASS `026256d56c2853140839eac7cbe5353376b8ec68`; correction `0c2974867b63f3a25cbf520744e4632213e94d87` | Original empty-state Low closed; separate browser-suite reliability Low remains open, comment #6950040260. | Do not claim full browser-suite pass. |
| PR #46 / C3-SUPPORT-03 | `6e95a287904293af0e029699b5042a4ba90b9639` | Corrections Required — Low metadata: PR text says 3 browser tests vs developer evidence 4, comment #6950892699. | C3 should reconcile description and request exact-head retest. |
| PR #50 / C3-SUPPORT-04 | `8440d072c3486f086e93252ead08384b01d75eec` | Developer reports backend/security 53, PGlite 9, browser 5, build/lint, checks 3/3. | Exact-head Codex 6 QA pending; automated bot review is not independent QA. |
| PR #53 / C3-SUPPORT-05 | `51c4a869c4bc70f20c49d97f159c0c913c755aae` | Developer reports backend/security 53, PGlite 9, browser 6, build/lint and diff check. | Exact-head Codex 6 QA pending. |
| PR #52 / C4-POS-01 | `6c418cfdd0b5b1b5fe751e212090034b3f1e2b12` | Developer reports POS 6/6, barcode 7/7, master-data 2/2, build/lint; demo 5/7 with two synthetic costing failures reproduced on base. | Product-only in-memory preview; exact-head QA pending; no writes/posting. |
| PR #57 / C4-POS-02 | `e7c59711103c6dc5b394e98d31cd216f92b4ff91` | Developer reports POS 9/9, build/lint, CI 6/6; exact-head QA pending. | Non-posting preview hardening only. |
| PR #48 / C5-INV-02 | `0e6ec6f35f13baa6d00c08cc398bb0beb8b7b0a5` | Corrections Required — Medium selected-tenant draft-list isolation plus separate Low findings, comment #6951430306. | Correct/retest; no stock posting/valuation/accounting. |
| PR #59 / C5-INV-03 | `51afacb3e7108064157976c544064235165b33b9` | Corrections Required — Medium nested persisted-line tenant/item/location validation and `lines:null`; separate 923px overflow Low, comment #6952051528. | Correct/retest; C5-INV-04 depends on this fix. |
| PR #35 / QA-07 | Pre-refresh head `9fa23209198da09a9c7304502092001b3c3f025e`; QA claim #6952137913 | Exact-head review claimed/in progress; previous PASS at `a86542d0adf1cb24d8dc07eff66af7f73c3fc236` is exact-head only. | Fresh exact-head disposition required for this documentation publication. |

No test suite ran for this coordination refresh. QA-06 remains blocked on compatible combined source and real PostgreSQL concurrency evidence. No hosted acceptance, merged integration, or production readiness is claimed.

## QA-07 source reconciliation — 5 December 2026

This current verified snapshot addresses Codex 6's [QA-07 finding #6952214189](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/35#issuecomment-6952214189). Earlier snapshots remain historical and are superseded where they conflict with the exact live records below.

| Record | Current exact source and verified status | Next action / limit |
|---|---|---|
| PR #43 / C2-MASTER-03 | `99ad2b22649af4f7fe4dc0c6966572d965cddda5`; C6 scoped PASS #6949924879. | Exact SHA only; integration remains separate. |
| PR #47 / C2-MASTER-04 | `1951ce1351e1158ce31d32f2e1db1e2522cb7ca6`; C6 scoped PASS #6994736393. | Inherited dependency-audit/CI and combined integration gates remain open. |
| PR #44 / C3-SUPPORT-02 | Current head `a17cb4cbbc7602b25d000befe0fa5e1d43440956`; C6 scoped PASS #6995446578 closes browser-readiness Low. | Local synthetic browser suite 3/3 only; no hosted/integration acceptance. |
| PR #46 / C3-SUPPORT-03 | Current head `3d966a3bcdfa3892f25f4b4792ad3c4420c5297e`, based on current PR #44 `a17cb4cbbc7602b25d000befe0fa5e1d43440956`. | C6 PASS and metadata-Low closure #6995453940 apply only to prior head `6e95a287904293af0e029699b5042a4ba90b9639`. Source sync clears stale-base dependency; new head awaits C6 exact-head review. |
| PR #59 / C5-INV-03 | Current head `da10be78f5609ce7a4f4cc5aaf2287fe1c700942`; C6 scoped PASS #6994785218 addresses the prior Medium and Low findings #6952051528 for this correction scope. | Local synthetic only; separate audit/integration gates remain open. |
| PR #35 / QA-07 | Current pre-correction head `22f2350b9904fc10acdc735df67b3f8927f1af6a`; C6 Corrections Required — Medium plus separate PR-description metadata Low #6952214189 was reviewed at `9fa23209198da09a9c7304502092001b3c3f025e`. | The intervening AGENTS.md-only process commit did not clear either finding. This publication corrects the snapshots and PR description; request C6 exact-head retest and keep QA-07 open pending its disposition. |

PR #37's separate Low metadata item is Owner-confirmed closed; no new PR #37 SHA is asserted. No scoped result implies hosted acceptance, integration, merge or deployment. This update is documentation-only; no application tests were run.
