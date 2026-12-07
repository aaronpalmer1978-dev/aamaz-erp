# Local Synthetic Auth/PostgREST Bootstrap

**Scope:** PR #115 synthetic local acceptance preparation only
**Pinned application source:** `3e4f1332d8aa0435efedc1f802ce968c7eb80341`
**Status:** Operator checks prepared; runtime not provisioned or started
**Data policy:** Synthetic tenants and identities only

## 1. Current readiness (read-only check, 2026-12-06; operator procedure updated 2026-12-07)

- The `codex/c1-first-run-gross-price-integrated` worktree is clean at the pinned SHA above.
- Podman CLI 6.1.4 is installed. The existing `marketnexa-local` WSL machine reports running with 8 CPUs, 2 GiB RAM and 100 GiB disk. `podman ps` returned no running containers.
- The Supabase CLI is not available on PATH, and this checkout has no `supabase/config.toml`; it contains migration and seed directories only.
- No listener was found on API/database ports 54321–54323, FastAPI port 8000, or Vite ports 5173/5174 at the time checked.
- The native Windows PostgreSQL 17 service is running on 5432. It is outside this procedure and must not be stopped, reconfigured, connected to, migrated, or used as a substitute for the isolated stack.
- C8's feasibility report #7448245362 separately reports no delegated Podman cgroup controllers and a 2 GiB/no-swap machine. No container launch was attempted for this procedure. Resolve runtime feasibility before attempting service startup; do not raise resource limits or change WSL/Podman settings without the applicable approval.
- No local `.env` files were read. `backend/.env` and `frontend/.env.local` were absent. No service credentials or test identities are currently verified.

**Result:** A connected local Auth/PostgREST/PostgreSQL environment is not currently available or verified. Do not run migrations or claim browser acceptance until the prerequisites below pass.

## 2. Required local service topology

Use an isolated Supabase-compatible local project with these runtime capabilities:

1. PostgreSQL for the application database.
2. Supabase Auth (GoTrue) for local synthetic user authentication and JWTs.
3. PostgREST for the application's authenticated/RLS-backed database requests.
4. The local API gateway/routing layer required to expose Auth and PostgREST through the project URL expected by the Supabase client and FastAPI.

Storage, Realtime, Edge Functions, mail delivery, analytics and production integrations are not dependencies of the PR #115 first-business workflow. Do not add them unless the pinned CLI/runtime requires them and C8 documents the reason. Prefer a version-pinned, supported local Supabase CLI stack over an ad hoc custom Compose file; do not invent or hand-maintain service images, keys, JWT configuration or database bootstrap SQL for this task.

Bind every published endpoint to Windows loopback only. The project must use a separate Podman project/network and named volume. Choose and record unused local ports after a fresh check; do not use native PostgreSQL port 5432. The prior read-only check found 54321–54323 unused, but recheck at startup time. The application URL should be the same local gateway URL for Auth and PostgREST. No public tunnel, LAN bind, hosted URL, shared key or production endpoint is permitted.

## 3. Source and migration boundary

For this PR #115 source only, the intended synthetic database migration set is the repository's ordered files numbered 001–005 and 010–048, followed by 050, 056 and 057. There are no migration files numbered 006–009 in this checkout; do not imply those files exist. In particular:

- Apply the ordered repository files numbered 001–005 and 010–048.
- Exclude migration 049 entirely.
- Apply migration 050 after 048.
- Apply migration 056 after 050.
- Apply migration 057 after 056.
- Do not claim or apply migrations 051–055 from this source baseline; they are not part of the PR #115 checkout's migration set.

The directory names encode the order. Before replay, print and review the exact selected filenames and SHA-256 values in the test log. Use a fresh, named disposable local database/volume. Never reset, reuse, or connect to `marketnexa_stage2_test`, the preserved original `marketnexa-local` data volume, any shared Supabase project, or a production database. Do not use `supabase db reset` as a convenient setup step. If the available CLI cannot apply this selective chain from this checkout without introducing/changing project config or migration history, stop and request the required bounded setup approval rather than editing historical migrations or applying other migrations.

Do not execute `supabase/seeds/001_aamaz_dev_owner.sql` for this acceptance unless its contents and provenance have separately been verified as entirely synthetic and explicitly selected. Prefer creating a fresh synthetic Auth identity and the first business through the application's approved flow.

## 4. Synthetic identity and first-business setup

Create a new local Auth user in the isolated project only. Use a fictional name and an email ending in `.invalid`; generate a unique credential and store it in protected local credential storage outside Git. Confirm the email/user locally using the supported local Auth admin/UI path. Do not create a user in hosted Auth and do not insert directly into `auth.users`.

Before business creation, verify the synthetic identity has a valid local authenticated JWT and no business membership. Sign in through the MarketNexa UI. The first-business route requires a confirmed Auth identity, `BUSINESS_CREATION_ENABLED=true`, and the backend-only Supabase secret key to call the guarded provisioning RPC. It creates the Owner membership through the approved flow; it does not authorize bypassing RLS or calling the RPC with a client secret.

Use synthetic legal/trading names, checksum-valid synthetic AU ABN fixtures from tests, and fictional contact details. Do not enter or record real AAMAZ or Smiddy's values. Keep GST registration unchanged unless the acceptance case explicitly tests the guarded settings path with a synthetic tenant; first-business provisioning is not permission to activate tax collection or calculate tax.

## 5. Local environment configuration (names only)

Keep backend-only values in the ignored backend environment file or process environment. Never publish its contents. The source expects:

- Backend: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (server-only; required for first-business provisioning), and `BUSINESS_CREATION_ENABLED`.
- Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_API_BASE_URL`.

Set `BUSINESS_CREATION_ENABLED=true` only for the isolated loopback test process. It defaults to false. Never put `SUPABASE_SECRET_KEY` or any server credential in a `VITE_` variable, browser storage, logs, Git, screenshots or the handover. Do not use a hosted/shared key to make local startup work.

Current backend CORS is restricted to `http://localhost:5173`. Start Vite bound to `127.0.0.1` and open it as `http://localhost:5173` so its browser origin matches the allowlist. FastAPI must bind to `127.0.0.1:8000`, not `0.0.0.0`. Do not broaden CORS in this setup task.

Once the local Supabase project is provisioned, configuration can be entered locally (the angle-bracket values below are placeholders; never paste real secrets into this document):

```powershell
# From the repository root, in the backend process window.
$env:SUPABASE_URL = '<verified loopback project URL>'
$env:SUPABASE_PUBLISHABLE_KEY = '<local publishable key>'
$env:SUPABASE_SECRET_KEY = '<local server-only secret key>'
$env:BUSINESS_CREATION_ENABLED = 'true'
py -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```

In a separate PowerShell window, create `frontend/.env.local` with only the local URL, local publishable key and `VITE_API_BASE_URL=http://127.0.0.1:8000`, then:

```powershell
Set-Location '<repository>\frontend'
npm run dev -- --host 127.0.0.1
```

Open `http://localhost:5173`. `npm run dev:demo` is not an acceptance substitute: it is an unauthenticated synthetic preview with browser-local state and does not exercise FastAPI, Auth, PostgREST or PostgreSQL.

## 6. Readiness and acceptance checks

Before entering any data, record the runtime/CLI versions and confirm all of the following:

1. The chosen database is fresh and the exact connection resolves only to the named disposable local database on loopback. Confirm database name, server address and port using read-only SQL; abort on any mismatch or unexpected objects/data.
2. Container inspection shows only the named project containers and volumes. Verify published port bindings are `127.0.0.1`, not `0.0.0.0`, `::`, or a LAN address.
3. Auth health and PostgREST health respond through the local project gateway. Confirm PostgREST is using the intended database and schema.
4. Migration ledger and SQL checksums match the selected 001–048, 050, 056, 057 files. 049 and 051–055 are absent from the applied ledger.
5. Fresh synthetic Owner sign-in succeeds; unauthenticated requests fail; business creation is disabled outside the local backend process; the local Owner can create one synthetic business and receives Owner role only within that tenant.
6. Verify cross-tenant denial and backend/database permission parity with two synthetic tenants before acceptance. Do not treat UI hiding as enforcement evidence.
7. Inspect process listeners again and confirm frontend/API/database/gateway bind only to localhost.

Record raw pass/fail output, selected source SHA, applied migration list and synthetic test identifiers. Redact tokens, keys, passwords, email credentials and personal data. Do not claim connected browser acceptance from PGlite/unit tests or the demo preview.

### 6.1 Sanitized URL and listener preflight

Run only after C8 supplies the approved gateway and database ports. Do not source or print `.env` contents for this check. Enter only the URL values into local process variables; never include publishable keys, JWTs or server secrets in output. The expected local gateway and database ports must be recorded from C8's verified configuration; reject port 5432.

```powershell
# Populate these from the approved local runtime configuration. Do not echo them.
$SupabaseGatewayPort = <C8-approved-gateway-port>
$SupabaseDatabasePort = <C8-approved-database-port>
$BackendApiPort = 8000

if ($SupabaseDatabasePort -eq 5432) { throw 'Refusing native PostgreSQL port 5432.' }
$ports = @($SupabaseGatewayPort, $SupabaseDatabasePort, $BackendApiPort, 5173)
$uniquePorts = @($ports | Select-Object -Unique)
if ($uniquePorts.Count -ne $ports.Count) {
  throw 'Local application ports must be distinct.'
}

# Set these from the local process configuration only; never print the values.
$BackendSupabaseUrl = $env:SUPABASE_URL
$FrontendSupabaseUrl = $env:VITE_SUPABASE_URL
$FrontendApiUrl = $env:VITE_API_BASE_URL

function Assert-LoopbackHttpOrigin([string]$Name, [string]$Value, [int]$ExpectedPort) {
  $uri = $null
  if (-not [uri]::TryCreate($Value, [UriKind]::Absolute, [ref]$uri)) { throw "$Name is not an absolute URL." }
  if ($uri.Scheme -ne 'http' -or $uri.Host -ne '127.0.0.1' -or
      $uri.Port -ne $ExpectedPort -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/') {
    throw "$Name must be the approved plain-HTTP 127.0.0.1 origin and port, with no credentials or path."
  }
  return "$($uri.Scheme)://$($uri.Host):$($uri.Port)" # Sanitized origin only.
}

$backendOrigin = Assert-LoopbackHttpOrigin 'SUPABASE_URL' $BackendSupabaseUrl $SupabaseGatewayPort
$frontendOrigin = Assert-LoopbackHttpOrigin 'VITE_SUPABASE_URL' $FrontendSupabaseUrl $SupabaseGatewayPort
if ($backendOrigin -cne $frontendOrigin) { throw 'Frontend and backend Supabase origins do not match.' }
$frontendApiOrigin = Assert-LoopbackHttpOrigin 'VITE_API_BASE_URL' $FrontendApiUrl $BackendApiPort
Write-Output 'PASS frontend and backend Supabase URL origins match the approved loopback gateway.'
Write-Output 'PASS frontend API URL is the loopback FastAPI endpoint.'

# C8-approved service ports plus Vite and FastAPI. A missing listener or any
# non-loopback address is a stop condition. Never accept 0.0.0.0 or ::.
$ports = @($SupabaseGatewayPort, $SupabaseDatabasePort, $BackendApiPort, 5173)
foreach ($port in $ports) {
  $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
  if ($listeners.Count -eq 0) { throw "Expected local listener is absent on port $port." }
  if (@($listeners | Where-Object { $_.LocalAddress -ne '127.0.0.1' }).Count -gt 0) {
    throw "Port $port has a listener outside 127.0.0.1."
  }
}
Write-Output 'PASS each expected application/service port listens only on 127.0.0.1.'
```

This URL check is a configuration preflight; the listener check proves the actual socket bind. Record only the sanitized scheme/host/port and PASS/FAIL output. Vite must be opened at `http://localhost:5173` to match the current CORS allowlist; the listener must still be bound to `127.0.0.1`.

### 6.2 Explicit migration filename/hash manifest

Verify the application checkout offline before any database operation. This check pins PR #115 application source `3e4f1332d8aa0435efedc1f802ce968c7eb80341` and the exact 47 migration files: 001–005, 010–048, 050, 056 and 057. It also requires 006–009 to be absent and 049/051–055 to remain excluded. It fails closed for a different HEAD, dirty checkout, missing/extra migration SQL file, altered Git blob or altered working-tree content.

```powershell
$DocsCheckout = '<clean checkout of the current PR #115 documentation branch>'
$ApplicationCheckout = '<clean checkout at application SHA 3e4f1332d8aa0435efedc1f802ce968c7eb80341>'
pwsh -NoProfile -File "$DocsCheckout\docs\scripts\verify_pr115_migration_manifest.ps1" -RepositoryRoot $ApplicationCheckout
if ($LASTEXITCODE -ne 0) { throw 'PR #115 source verification failed; do not proceed.' }
```

Requirements: Git and PowerShell 7 (`pwsh`) are required; network access, Supabase CLI, PostgreSQL, containers, credentials and services are not used. Expected success output includes the exact application HEAD, a clean-checkout confirmation, the 47-file boundary, the exclusions, canonical aggregate `0588ae55a505583fcec8fb7ae64b9e5ca0d410b4f5d07e629d6c34e6737ae944`, and confirmation that every Git blob and canonical worktree file matches. Any failed assertion exits nonzero and prints `FAIL` with the reason; do not proceed.

The aggregate is SHA-256 over sorted UTF-8, no-BOM records `supabase/migrations/<basename><TAB><lowercase SHA-256 of raw Git blob bytes>`, with LF separators and one final LF. This Git-blob basis is independent of Windows checkout line-ending conversion. C6's earlier `f22df79c…` value was based on checkout bytes and is not the canonical pin. The tracked manifest is [`pr115-migration-manifest.tsv`](pr115-migration-manifest.tsv); its canonical aggregate is `0588ae55a505583fcec8fb7ae64b9e5ca0d410b4f5d07e629d6c34e6737ae944`.

This check proves source identity only; it does not prove migrations were applied. The PR #115 application checkout has no `supabase/config.toml` and no verified Supabase CLI; therefore this document intentionally gives **no migration apply command**. C8 must provide a version-pinned, tested selective replay method that leaves historical migrations unchanged. Stop if the available tool would apply a different set or require unapproved configuration changes.

### 6.3 Database identity and Auth/PostgREST linkage

After C8 has supplied a protected, project-specific `PGPASSFILE`, expected disposable database name, role and non-5432 host port, run the read-only identity query below. `psql` explicitly connects to `127.0.0.1` at that host port; do not put a password in the command line or print the credential file. The database's internal `inet_server_addr()`/`inet_server_port()` may describe a container address and internal port under port forwarding. They are diagnostic fields, not expected to equal the Windows-published endpoint. Validate the client target using the explicit `psql` host/port, published-port listener check, returned database name and role.

```powershell
$ExpectedDatabase = '<C8-assigned synthetic database name>'
$ExpectedDatabasePort = <C8-approved non-5432 database port>
$ExpectedDatabaseRole = '<C8-assigned test role>'
if ($ExpectedDatabasePort -eq 5432) { throw 'Refusing native PostgreSQL port 5432.' }
if ([string]::IsNullOrWhiteSpace($env:PGPASSFILE) -or
    -not (Test-Path -LiteralPath $env:PGPASSFILE)) {
  throw 'Protected project-specific PGPASSFILE is not configured.'
}

$identity = (& psql -X -w -A -t -F '|' -v ON_ERROR_STOP=1 `
  -h 127.0.0.1 -p $ExpectedDatabasePort -U $ExpectedDatabaseRole -d $ExpectedDatabase `
  -c "SELECT current_database(),session_user,host(inet_server_addr()),inet_server_port()") -join ''
if ($LASTEXITCODE -ne 0) { throw 'Read-only database identity query failed.' }
$parts = $identity.Trim() -split '\|'
if ($parts.Count -ne 4 -or $parts[0] -cne $ExpectedDatabase -or
    $parts[1] -cne $ExpectedDatabaseRole -or [int]$parts[3] -le 0) {
  throw 'Connected database identity does not match the approved disposable target.'
}
Write-Output 'PASS psql connected using explicit 127.0.0.1 and approved non-5432 host port; database and role match.'
Write-Output 'NOTE server-side address/port may describe the database container endpoint and are diagnostic only.'
```

For a positive cross-service match, C6 should use the synthetic user signed in through the local frontend and the first-business response ID returned by the app. Verify that exact synthetic business UUID is readable through authenticated PostgREST under the Owner's session and exists in the read-only `psql` result from the identity-checked target. Also verify the synthetic Auth subject UUID is present in that same target's `auth.users` (or verify the owner membership's Auth-user foreign key through both PostgREST and SQL if the read-only DB verifier role cannot read `auth.users`). Compare IDs in memory and report only PASS/FAIL and synthetic IDs. Never log or copy the access token, publishable key, password, email credentials or any real business information. A PostgREST health response alone does not prove it is connected to the intended database. C8 must provide a local read-only verifier role scoped to the synthetic test database, or document the limited alternative for checking Auth linkage; do not use a hosted or shared privileged role.

### 6.4 Auth provisioning and teardown prerequisites

No exact version-pinned Auth-admin user-creation or Supabase shutdown command is documented here because the Supabase CLI, project configuration and supported local admin path are not yet verified. Do not invent commands, install/configure services, or insert directly into `auth.users`. C8 must supply the supported local Auth user provisioning path (for a `.invalid` synthetic account with confirmed email), exact CLI/runtime versions, project identity, read-only database verifier role/privileges, and non-destructive stop command with volume-preservation evidence. Until then, Owner sign-in, first-business provisioning and connected browser acceptance remain blocked. Startup and any data deletion remain subject to their existing Owner approval boundaries.

## 7. Non-destructive shutdown and data-retention boundary

For a future authorized test session:

1. Stop Vite and FastAPI with `Ctrl+C` in their own terminals.
2. Stop only the named disposable local Supabase project using the stop command documented by the exact installed CLI version. Confirm the project containers are stopped and named database volume remains present. Do not issue a volume-delete/down-with-volumes command during routine shutdown.
3. Stop the Podman machine only if it is confirmed no other local development project depends on it. Preserve all project volumes.
4. Verify the app ports are no longer listening and the named volume is still present.

Deleting a synthetic test database/volume is a separate destructive action. Before deletion, require the Owner's approval, verify exact project/database/volume identifiers, confirm they are disposable synthetic data, and use only a project-scoped deletion command after a backup/retention decision. Never use `supabase db reset`, `podman system prune`, `podman volume prune`, broad container deletion, `podman machine rm`, or a command targeting the native PostgreSQL service as part of this procedure.

## 8. Go/no-go gate

The procedure is ready for review, but runtime execution remains on hold. A safe start requires a verified supported local runtime/CLI, a repository-compatible project configuration or documented no-history-change selective migration method, resource feasibility confirmed by C8, and an explicit Owner-approved bounded environment if setup requires infrastructure/configuration changes. Once those are available, run the readiness checks above and hand the exact source/runtime evidence to C6 for connected local browser acceptance. No hosted validation, deployment, merge, real-business data or production posting is included.
