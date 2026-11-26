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

`Replay` applies the checked-in SQL migration files in filename order through `202611260050`, explicitly excluding the absent/unproven `049`. It maintains per-database SHA-256 migration records and refuses to skip a changed migration file. It first replays the clean chain on `marketnexa_package_a_test`, then replays `001–036`, loads a synthetic historical stock movement, exercises the migration-037 fail-closed rollback, repairs only that synthetic fixture and applies `037–048,050` on `marketnexa_package_a_upgrade`. It does not drop or reset either database.

`Test` verifies synthetic Owner/Admin/Staff RPC permission parity, tenant and location isolation, count retries/conflicts, stale review rejection, recount and Owner review. It leaves the stocktake approved. `Concurrency` starts two independent authenticated PostgreSQL sessions racing to post the same approved stocktake, verifies exactly one movement and one idempotent replay, then creates and replays a linked correction draft without posting it.

`Status` reports service/database identity and resource information. `Stop` gracefully stops this named container and retains its database volume and credential files. No action removes containers, databases, volumes or migrations.

### Current local runtime blocker — 26 November 2026

The current `marketnexa-local` Podman machine reports cgroup v2 but no delegated memory controller (`podman info --format '{{.Host.CgroupsVersion}}|{{json .Host.CgroupControllers}}'` returned `v2|[]`). Starting the bounded container failed because crun could not write `memory.max`. The named container is preserved in `Created` state with its separate volume; PostgreSQL never started, neither database was created, and no migration or synthetic SQL was executed. Host available RAM subsequently fell below the harness's 1.5 GiB SQL-test threshold. Do not remove/recreate this container or volume, omit the container memory cap, or modify the Podman machine to bypass the guard. Resume only after an approved runtime configuration exposes the memory controller and the host-memory preflight passes.

The bootstrap `auth` schema and `auth.uid()` function are test stubs used by the migration chain. They do **not** provide real Supabase Auth/PostgREST integration or signed-token validation. This is PostgreSQL role/RLS/RPC validation, not connected browser acceptance.
