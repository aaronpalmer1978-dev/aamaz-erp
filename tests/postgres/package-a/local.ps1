param(
    [ValidateSet('Create', 'Replay', 'Test', 'Concurrency', 'Status', 'Stop')]
    [string] $Action = 'Status'
)

$ErrorActionPreference = 'Stop'
$ExpectedHost = '127.0.0.1'
$ExpectedPort = 55437
$ExpectedUser = 'postgres'
$CleanDatabase = 'marketnexa_package_a_test'
$UpgradeDatabase = 'marketnexa_package_a_upgrade'
$ContainerName = 'marketnexa-package-a-pg17-20261126'
$VolumeName = 'marketnexa-package-a-pg17-20261126'
$ImageName = 'public.ecr.aws/supabase/postgres:17.11.0.018'
$ProjectLabel = 'marketnexa.package-a=synthetic-20261126'
$CredentialRoot = Join-Path $env:LOCALAPPDATA 'MarketNexa\package-a-pg17-20261126'
$PasswordFile = Join-Path $CredentialRoot 'postgres.env'
$Passfile = Join-Path $CredentialRoot 'pgpass.conf'
$Psql = 'C:\Program Files\PostgreSQL\17\bin\psql.exe'
$MigrationDirectory = Join-Path $PSScriptRoot '..\..\..\supabase\migrations'
$BootstrapFile = Join-Path $PSScriptRoot 'bootstrap.sql'
$LegacyFixtureFile = Join-Path $PSScriptRoot 'legacy-036.sql'

function Stop-Safely([string] $Message) {
    throw "Safety guard stopped the operation: $Message"
}

function Assert-NoConnectionOverrides {
    foreach ($name in @('DATABASE_URL', 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSERVICE', 'PGSERVICEFILE', 'PGOPTIONS', 'PGSSLMODE', 'PGPASSFILE')) {
        if (Test-Path "Env:$name") { Stop-Safely "Remove the inherited $name override before running this harness." }
    }
}

function Protect-LocalFile([string] $Path) {
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    & icacls.exe $Path /inheritance:r /grant:r "${user}:(F)" | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not restrict local credential-file permissions.' }
}

function Get-Container {
    $matches = @(& podman ps --all --filter "name=^$ContainerName$" --format '{{.Names}}')
    if ($LASTEXITCODE -ne 0) { Stop-Safely 'Podman is unavailable.' }
    if ($matches.Count -ne 1 -or $matches[0] -ne $ContainerName) { Stop-Safely 'The dedicated test container was not found.' }
    $label = (& podman inspect --format '{{index .Config.Labels "marketnexa.package-a"}}' $ContainerName).Trim()
    if ($label -ne 'synthetic-20261126') { Stop-Safely 'Container identity label does not match this harness.' }
    $portBindingsJson = (& podman inspect --format '{{json .HostConfig.PortBindings}}' $ContainerName).Trim()
    if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not verify the container port binding.' }
    try { $portBindings = $portBindingsJson | ConvertFrom-Json -AsHashtable }
    catch { Stop-Safely 'Container port binding metadata was not valid JSON.' }
    $publishedPorts = @($portBindings['5432/tcp'])
    if (($publishedPorts.Count -ne 1) -or ($publishedPorts[0].HostIp -ne $ExpectedHost) -or ($publishedPorts[0].HostPort -ne [string]$ExpectedPort)) {
        Stop-Safely 'Container port binding is not restricted to the expected loopback address and port.'
    }
}

function Set-LocalPgEnvironment([string] $Database) {
    $env:PGHOST = $ExpectedHost
    $env:PGPORT = [string]$ExpectedPort
    $env:PGUSER = $ExpectedUser
    $env:PGDATABASE = $Database
    $env:PGPASSFILE = $Passfile
    $env:PGSSLMODE = 'prefer'
}

function Invoke-Psql([string] $Database, [string[]] $Arguments) {
    Set-LocalPgEnvironment $Database
    & $Psql --no-psqlrc -X -w -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $Database @Arguments
    if ($LASTEXITCODE -ne 0) { Stop-Safely "psql failed against the guarded local database $Database." }
}

function Assert-DatabaseIdentity([string] $Database) {
    Set-LocalPgEnvironment $Database
    Get-Container
    $identity = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $Database -c "SELECT current_database() || '|' || current_user || '|' || coalesce(inet_server_addr()::text,'local-socket') || '|' || current_setting('server_version');").Trim()
    if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not verify the guarded PostgreSQL identity.' }
    $parts = $identity -split '\|'
    $serverAddress = $null
    $validServerAddress = $parts.Count -eq 4 -and [System.Net.IPAddress]::TryParse($parts[2], [ref]$serverAddress)
    if ($parts.Count -ne 4 -or $parts[0] -ne $Database -or $parts[1] -ne 'postgres' -or -not $validServerAddress -or $parts[3] -notmatch '^17\.') {
        Stop-Safely "Unexpected PostgreSQL identity: $identity"
    }
    Write-Output ($parts[0..1] -join '|')
    Write-Output "PostgreSQL container address $($parts[2]); client target is $ExpectedHost`:$ExpectedPort"
    Write-Output "PostgreSQL $($parts[3])"
}

function New-MigrationLedger([string] $Database) {
    Invoke-Psql $Database @('-c', @'
CREATE TABLE IF NOT EXISTS public.marketnexa_local_migration_log (
  filename text PRIMARY KEY,
  sha256 text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
'@)
}

function Get-ApprovedMigrations {
    $resolved = (Resolve-Path $MigrationDirectory).Path
    $files = @(Get-ChildItem -LiteralPath $resolved -File -Filter '*.sql' | Sort-Object Name)
    if (-not $files -or $files[-1].Name -ne '202612040052_stocktake_post_race_replay.sql') {
        Stop-Safely 'Migration 052 is not the final migration in this checkout.'
    }
    if (@($files | Where-Object Name -Match '0049_').Count -ne 0) {
        Stop-Safely 'Migration 049 is present; the approved replay must exclude it.'
    }
    return $files
}

function Apply-Migrations([string] $Database, [System.IO.FileInfo[]] $Files) {
    Assert-DatabaseIdentity $Database | Out-Null
    New-MigrationLedger $Database
    foreach ($file in $Files) {
        $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        $safeName = $file.Name
        if ($safeName -notmatch '^20\d{10}_[a-z0-9_]+\.sql$') { Stop-Safely "Unexpected migration filename: $safeName" }
        $existing = ([string]::Join('', @(& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $Database -c "SELECT sha256 FROM public.marketnexa_local_migration_log WHERE filename='$safeName';"))).Trim()
        if ($LASTEXITCODE -ne 0) { Stop-Safely "Could not read migration ledger for $Database." }
        if ($existing) {
            if ($existing -ne $hash) { Stop-Safely "Previously applied migration content changed: $safeName" }
            continue
        }
        Write-Output "Applying $safeName to $Database (SHA256 $hash)"
        Invoke-Psql $Database @('-f', $file.FullName)
        Invoke-Psql $Database @('-c', "INSERT INTO public.marketnexa_local_migration_log(filename,sha256) VALUES ('$safeName','$hash');")
    }
    $applied = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $Database -c 'SELECT count(*) FROM public.marketnexa_local_migration_log;').Trim()
    if ($LASTEXITCODE -ne 0) { Stop-Safely "Could not verify applied migration count for $Database." }
    Write-Output "Applied migrations recorded: $applied"
}

Assert-NoConnectionOverrides

try {
switch ($Action) {
    'Create' {
        if (-not (Get-Command podman -ErrorAction SilentlyContinue)) { Stop-Safely 'Podman CLI is unavailable.' }
        if (-not (Test-Path $Psql)) { Stop-Safely 'PostgreSQL 17 psql client was not found at the verified local path.' }
        $machine = @(& podman machine list --format '{{.Name}}|{{.LastUp}}' | Where-Object { $_ -match '^marketnexa-local\*?\|' })
        if ($LASTEXITCODE -ne 0 -or $machine.Count -ne 1 -or $machine[0] -notmatch 'Currently running') { Stop-Safely 'The existing marketnexa-local Podman machine must already be running.' }
        $runtimeHost = (& podman info --format '{{.Host.CgroupsVersion}}|{{json .Host.CgroupControllers}}').Trim()
        if ($LASTEXITCODE -ne 0 -or $runtimeHost -notmatch '^v2\|') { Stop-Safely 'Could not verify a cgroup v2 runtime for the bounded PostgreSQL container.' }
        $runtimeControllers = ($runtimeHost -split '\|', 2)[1] | ConvertFrom-Json
        if ('memory' -notin @($runtimeControllers)) { Stop-Safely 'Podman does not expose the cgroup memory controller; refusing an unbounded database container.' }
        $ram = Get-CimInstance Win32_OperatingSystem
        if ($ram.FreePhysicalMemory -lt 2GB / 1KB) { Stop-Safely 'Less than 2 GiB host RAM is available; free memory before starting PostgreSQL.' }
        if (Get-NetTCPConnection -State Listen -LocalPort $ExpectedPort -ErrorAction SilentlyContinue) { Stop-Safely "Port $ExpectedPort is already listening." }
        if (@(& podman ps --all --filter "name=^$ContainerName$" --format '{{.Names}}').Count -gt 0) { Stop-Safely 'Dedicated container name already exists; no reuse/reset is allowed.' }
        if (@(& podman volume ls --filter "name=^$VolumeName$" --format '{{.Name}}').Count -gt 0) { Stop-Safely 'Dedicated volume name already exists; no reuse/reset is allowed.' }
        & podman image exists $ImageName
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'The approved PostgreSQL 17 image is not cached; this script will not pull software automatically.' }

        New-Item -ItemType Directory -Path $CredentialRoot -Force | Out-Null
        $password = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
        [System.IO.File]::WriteAllText($PasswordFile, "POSTGRES_DB=$CleanDatabase`nPOSTGRES_USER=$ExpectedUser`nPOSTGRES_PASSWORD=$password`n", [System.Text.UTF8Encoding]::new($false))
        [System.IO.File]::WriteAllText($Passfile, "$ExpectedHost`:$ExpectedPort`:$CleanDatabase`:$ExpectedUser`:$password`n$ExpectedHost`:$ExpectedPort`:$UpgradeDatabase`:$ExpectedUser`:$password`n", [System.Text.UTF8Encoding]::new($false))
        Protect-LocalFile $PasswordFile
        Protect-LocalFile $Passfile
        & podman volume create $VolumeName | Out-Null
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not create the dedicated test volume.' }
        & podman run --detach --name $ContainerName --label $ProjectLabel --publish "${ExpectedHost}:${ExpectedPort}:5432" --volume "${VolumeName}:/var/lib/postgresql/data" --memory 1280m --cpus 1.5 --shm-size 128m --env-file $PasswordFile $ImageName
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not start the dedicated PostgreSQL container; preserve the created volume and inspect status manually.' }
        $deadline = (Get-Date).AddMinutes(2)
        do {
            Start-Sleep -Seconds 2
            & podman exec $ContainerName pg_isready -U $ExpectedUser -d $CleanDatabase *> $null
            if ($LASTEXITCODE -eq 0) { break }
        } while ((Get-Date) -lt $deadline)
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'PostgreSQL did not become ready; container and volume are preserved for diagnosis.' }
        Assert-DatabaseIdentity $CleanDatabase | Write-Output
        Write-Output 'Dedicated local synthetic PostgreSQL 17 container is ready; no migrations applied yet.'
    }
    'Replay' {
        $ram = Get-CimInstance Win32_OperatingSystem
        if ($ram.FreePhysicalMemory -lt 2GB / 1KB) { Stop-Safely 'Less than 2 GiB host RAM is available; wait before running the migration replay.' }
        if (-not (Test-Path $Passfile) -or -not (Test-Path $PasswordFile)) { Stop-Safely 'Run Create first to provision this dedicated environment.' }
        $files = Get-ApprovedMigrations
        if (-not (Test-Path $Psql)) { Stop-Safely 'PostgreSQL 17 psql client is unavailable.' }
        $expectedCount = $files.Count
        if ($expectedCount -lt 45) { Stop-Safely 'The migration source set is unexpectedly incomplete.' }
        Get-Container
        Assert-DatabaseIdentity $CleanDatabase | Write-Output
        $publicObjects = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $CleanDatabase -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND c.relkind IN ('r','p','v','m','S');").Trim()
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not verify the clean database state.' }
        if ([int]$publicObjects -ne 0) { Stop-Safely 'The clean test database is not empty; no migrations were applied.' }
        Invoke-Psql $CleanDatabase @('-f', $BootstrapFile)
        New-MigrationLedger $CleanDatabase
        Apply-Migrations $CleanDatabase $files
        $through036 = @($files | Where-Object { $_.Name -match '^202611090036_' -or $_.Name -lt '202611090037_' })
        if (@($through036 | Where-Object Name -Match '0036_').Count -ne 1) { Stop-Safely 'Migration 036 boundary is not present exactly once.' }
        Invoke-Psql $CleanDatabase @('-c', "CREATE DATABASE $UpgradeDatabase;")
        Invoke-Psql $UpgradeDatabase @('-f', $BootstrapFile)
        New-MigrationLedger $UpgradeDatabase
        Apply-Migrations $UpgradeDatabase $through036
        Invoke-Psql $UpgradeDatabase @('-f', $LegacyFixtureFile)

        $migration037 = $files | Where-Object Name -Match '0037_' | Select-Object -First 1
        if (-not $migration037) { Stop-Safely 'Migration 037 is missing from the ordered source set.' }
        & $Psql --no-psqlrc -X -w -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "BEGIN; ALTER TABLE public.business_stock_control DISABLE TRIGGER USER; UPDATE public.business_stock_control SET stock_unit=NULL WHERE business_id='90000000-0000-4000-8000-000000000001' AND product_id='93000000-0000-4000-8000-000000000001'; ALTER TABLE public.business_stock_control ENABLE TRIGGER USER; COMMIT;" | Out-Null
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not construct the synthetic migration-037 preflight failure fixture.' }
        $failureOutput = & $Psql --no-psqlrc -X -w -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -f $migration037.FullName 2>&1
        $failureMessage = $failureOutput -join "`n"
        if ($LASTEXITCODE -eq 0 -or $failureMessage -notmatch 'unknown or inconsistent stock unit') { Stop-Safely 'Migration 037 did not produce the expected fail-closed unit preflight.' }
        $rolledBack = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "SELECT CASE WHEN to_regclass('public.business_inventory_items') IS NULL THEN 1 ELSE 0 END || '|' || (SELECT count(*) FROM public.marketnexa_local_migration_log WHERE filename='$($migration037.Name)') || '|' || (SELECT count(*) FROM pg_trigger WHERE tgrelid='public.business_stock_movements'::regclass AND tgname='trg_business_stock_movements_immutable' AND NOT tgisinternal);").Trim()
        if ($LASTEXITCODE -ne 0 -or $rolledBack -ne '1|0|1') { Stop-Safely 'Migration 037 failure did not roll back cleanly or preserve the immutable movement trigger.' }
        Write-Output 'PASS synthetic migration-037 fail-closed preflight, rollback, and trigger preservation.'
        & $Psql --no-psqlrc -X -w -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "BEGIN; ALTER TABLE public.business_stock_control DISABLE TRIGGER USER; UPDATE public.business_stock_control SET stock_unit='each' WHERE business_id='90000000-0000-4000-8000-000000000001' AND product_id='93000000-0000-4000-8000-000000000001'; ALTER TABLE public.business_stock_control ENABLE TRIGGER USER; COMMIT;" | Out-Null
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Could not repair only the synthetic fixture and restore its trigger.' }
        Apply-Migrations $UpgradeDatabase @($files | Where-Object Name -Match '0037_|0038_|0039_|004[0-8]_|005[0-2]_')
        $preserved = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "SELECT (s.movement->>'id' = m.id::text)::int || '|' || ((s.movement->>'quantity_delta')::numeric = m.quantity_delta)::int || '|' || ((s.movement->>'quantity_before')::numeric = m.quantity_before)::int || '|' || ((s.movement->>'quantity_after')::numeric = m.quantity_after)::int || '|' || (s.movement->>'idempotency_key' = m.idempotency_key)::int || '|' || (s.audit_record=(SELECT to_jsonb(a) FROM public.business_audit_events a WHERE a.business_id=m.business_id AND a.entity_type='stock_movement' AND a.entity_id=m.id AND a.action='synthetic_legacy_opening'))::int FROM public.marketnexa_synthetic_legacy_snapshot s JOIN public.business_stock_movements m ON m.id='94000000-0000-4000-8000-000000000001';").Trim()
        if ($LASTEXITCODE -ne 0 -or $preserved -ne '1|1|1|1|1|1') { Stop-Safely 'Legacy movement quantities, identity, idempotency or original audit row changed during upgrade.' }
        $trigger = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "SELECT count(*) FROM pg_trigger WHERE tgrelid='public.business_stock_movements'::regclass AND tgname IN ('trg_business_stock_movements_immutable','business_stock_movements_immutable') AND NOT tgisinternal;").Trim()
        if ($LASTEXITCODE -ne 0 -or [int]$trigger -lt 1) { Stop-Safely 'Immutable movement trigger was not restored by the migration chain.' }
        Write-Output 'PASS synthetic populated upgrade through migration 052; migration 049 excluded.'
        Write-Output 'PASS legacy movement snapshot and audit history preserved; immutable trigger present.'
    }
    'Test' {
        $ram = Get-CimInstance Win32_OperatingSystem
        if ($ram.FreePhysicalMemory -lt 1536MB / 1KB) { Stop-Safely 'Less than 1.5 GiB host RAM is available; wait before running acceptance tests.' }
        Assert-DatabaseIdentity $UpgradeDatabase | Write-Output
        $applied051 = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "SELECT count(*) FROM public.marketnexa_local_migration_log WHERE filename='202611260051_stocktake_v2_stale_snapshot_guard.sql';").Trim()
        if ($LASTEXITCODE -ne 0 -or $applied051 -ne '1') { Stop-Safely 'Migration 051 is not recorded on the populated upgrade database.' }
        $applied052 = (& $Psql --no-psqlrc -X -w -A -t -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -c "SELECT count(*) FROM public.marketnexa_local_migration_log WHERE filename='202612040052_stocktake_post_race_replay.sql';").Trim()
        if ($LASTEXITCODE -ne 0 -or $applied052 -ne '1') { Stop-Safely 'Migration 052 is not recorded on the populated upgrade database.' }
        Set-LocalPgEnvironment $UpgradeDatabase
        & $Psql --no-psqlrc -X -w -v ON_ERROR_STOP=1 -h $ExpectedHost -p $ExpectedPort -U $ExpectedUser -d $UpgradeDatabase -f (Join-Path $PSScriptRoot 'acceptance.sql')
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Synthetic PostgreSQL role/tenant/stale-count acceptance failed.' }
    }
    'Concurrency' {
        $ram = Get-CimInstance Win32_OperatingSystem
        if ($ram.FreePhysicalMemory -lt 1536MB / 1KB) { Stop-Safely 'Less than 1.5 GiB host RAM is available; wait before running concurrency acceptance.' }
        Assert-DatabaseIdentity $UpgradeDatabase | Write-Output
        Set-LocalPgEnvironment $UpgradeDatabase
        & py -3 (Join-Path $PSScriptRoot 'concurrency.py')
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Independent PostgreSQL concurrency acceptance failed.' }
    }
    'Status' {
        $container = @(& podman ps --all --filter "name=^$ContainerName$" --format '{{.Names}}|{{.Status}}')
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Podman is unavailable.' }
        if ($container.Count -eq 0) { Write-Output 'Dedicated Package A PostgreSQL container is not created.'; break }
        Get-Container
        Write-Output ($container -join "`n")
        if ((& podman inspect --format '{{.State.Running}}' $ContainerName).Trim() -eq 'true' -and (Test-Path $Passfile)) { Assert-DatabaseIdentity $CleanDatabase | Write-Output }
        $ram = Get-CimInstance Win32_OperatingSystem
        Write-Output ('Host available RAM: {0:N2} GiB' -f ($ram.FreePhysicalMemory / 1MB))
    }
    'Stop' {
        $container = @(& podman ps --all --filter "name=^$ContainerName$" --format '{{.Names}}|{{.Status}}')
        if ($LASTEXITCODE -ne 0) { Stop-Safely 'Podman is unavailable.' }
        if ($container.Count -eq 0) { Write-Output 'Dedicated Package A PostgreSQL container is absent; no action taken.'; break }
        Get-Container
        $running = (& podman inspect --format '{{.State.Running}}' $ContainerName).Trim()
        if ($running -eq 'true') { & podman stop --time 30 $ContainerName; if ($LASTEXITCODE -ne 0) { Stop-Safely 'Graceful stop failed.' } }
        Write-Output 'Container stopped. Database volume and credentials retained.'
    }
}
} finally {
    foreach ($name in @('PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSERVICE', 'PGSERVICEFILE', 'PGOPTIONS', 'PGSSLMODE', 'PGPASSFILE')) {
        Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
}
