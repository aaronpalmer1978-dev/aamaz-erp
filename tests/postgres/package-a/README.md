# Package A PostgreSQL 17 local replay

This harness uses a dedicated Podman container and volume, loopback-only host port `55437`, and the locally cached Supabase PostgreSQL 17.11 image. It never targets the native PostgreSQL service, `marketnexa_stage2_test`, hosted Supabase, or the previous A1/local Supabase volumes.

Run from the repository root in PowerShell:

```powershell
./tests/postgres/package-a/local.ps1 -Action Create
./tests/postgres/package-a/local.ps1 -Action Replay
./tests/postgres/package-a/local.ps1 -Action Test
./tests/postgres/package-a/local.ps1 -Action Concurrency
./tests/postgres/package-a/local.ps1 -Action Status
```

`Create` refuses to reuse an existing container or volume, checks the host port and memory, generates local-only credentials under `%LOCALAPPDATA%\MarketNexa\package-a-pg17-20261126`, and starts one database container with resource limits. Credential files are ACL-restricted to the current Windows user and are not stored in Git. The script rejects inherited connection overrides and verifies the container label, loopback bind address, database name and PostgreSQL major version.

`Replay` applies the checked-in SQL migration files in filename order through `202611260051`, explicitly excluding the absent/unproven `049`. It maintains per-database SHA-256 migration records and refuses to skip a changed migration file. It first replays the clean chain on `marketnexa_package_a_test`, then replays `001–036`, loads a synthetic historical stock movement, exercises the migration-037 fail-closed rollback, repairs only that synthetic fixture and applies `037–048,050–051` on `marketnexa_package_a_upgrade`. It does not drop or reset either database.

`Test` verifies synthetic Owner/Admin/Staff RPC permission parity, tenant and location isolation, count retries/conflicts, stale revision rejection before review and posting, recount and Owner review. It leaves the stocktake approved. Run `Test` before `Concurrency`; `Concurrency` requires the approved synthetic stocktake fixture created by `Test`. It starts two independent authenticated PostgreSQL sessions racing to post the same approved stocktake, verifies exactly one movement and one idempotent replay, then creates and replays a linked correction draft without posting it.

`Status` reports service/database identity and resource information. `Stop` gracefully stops this named container and retains its database volume and credential files. No action removes containers, databases, volumes or migrations.

### Historical initial runtime blocker — 26 November 2026 (superseded)

The initial `marketnexa-local` Podman attempt reported cgroup v2 without a delegated memory controller and failed to start the bounded container. C8 later established its separate local PostgreSQL 17.12 test service; this initial blocker no longer describes the latest runtime. Preserve all prior container/volume/database sets and do not alter the Podman machine or memory guard to bypass resource controls.

### Current validation status — migration 051 pending exact-head replay

C8 reports clean and populated PostgreSQL migration replay through 050 passed, including legacy movement/audit preservation. The following acceptance run exposed that V2 stale-snapshot enforcement did not match the contract; C1 has proposed forward migration 051 and regression tests. C8 has not applied 051 and retains its existing sets. Wait for the exact published head and QA/manifest update before replaying migration 051. The migration-050 acceptance failure and PGlite evidence do not substitute for that PostgreSQL replay.

The bootstrap `auth` schema and `auth.uid()` function are test stubs used by the migration chain. They do **not** provide real Supabase Auth/PostgREST integration or signed-token validation. This is PostgreSQL role/RLS/RPC validation, not connected browser acceptance.
