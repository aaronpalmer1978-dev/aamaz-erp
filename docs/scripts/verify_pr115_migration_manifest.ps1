[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$RepositoryRoot
)

$ErrorActionPreference = 'Stop'
$PinnedApplicationCommit = '3e4f1332d8aa0435efedc1f802ce968c7eb80341'
$PinnedManifestAggregate = '0588ae55a505583fcec8fb7ae64b9e5ca0d410b4f5d07e629d6c34e6737ae944'
$ExpectedSequences = @((1..5) + (10..48) + 50 + 56 + 57)
$ManifestPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'pr115-migration-manifest.tsv'

function Get-Sha256Hex([byte[]]$Bytes) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $digest = $sha.ComputeHash($Bytes)
        return (($digest | ForEach-Object { $_.ToString('x2') }) -join '')
    }
    finally {
        $sha.Dispose()
    }
}

function Get-GitBlobSha256([string]$Root, [string]$Commit, [string]$RelativePath) {
    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = 'git'
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    foreach ($argument in @('-C', $Root, 'cat-file', 'blob', "${Commit}:$RelativePath")) {
        $null = $startInfo.ArgumentList.Add($argument)
    }

    $process = [System.Diagnostics.Process]::Start($startInfo)
    $stream = [System.IO.MemoryStream]::new()
    try {
        $process.StandardOutput.BaseStream.CopyTo($stream)
        $errorText = $process.StandardError.ReadToEnd()
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) {
            throw "git cat-file failed for $RelativePath`: $errorText"
        }
        return Get-Sha256Hex $stream.ToArray()
    }
    finally {
        $stream.Dispose()
        $process.Dispose()
    }
}

function Get-CanonicalWorktreeSha256([string]$Path) {
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    $utf8 = [System.Text.UTF8Encoding]::new($false, $true)
    $text = $utf8.GetString($bytes)
    if ($text.Contains("`r")) {
        $text = $text.Replace("`r`n", "`n")
        if ($text.Contains("`r")) {
            throw "Bare carriage-return line ending found in $Path."
        }
    }
    return Get-Sha256Hex ($utf8.GetBytes($text))
}

function Invoke-GitLines([string]$Root, [string[]]$GitArguments) {
    $lines = @(& git -C $Root @GitArguments)
    if ($LASTEXITCODE -ne 0) {
        throw "git $($GitArguments -join ' ') failed."
    }
    return ,$lines
}

try {
    if (-not (Test-Path -LiteralPath $RepositoryRoot -PathType Container)) {
        throw 'RepositoryRoot is not an existing directory.'
    }
    $root = (Resolve-Path -LiteralPath $RepositoryRoot).Path

    $headLines = Invoke-GitLines $root @('rev-parse', '--verify', 'HEAD')
    $head = ($headLines -join '').Trim()
    if ($head -cne $PinnedApplicationCommit) {
        throw "Wrong application HEAD. Expected $PinnedApplicationCommit; found $head."
    }

    $statusLines = Invoke-GitLines $root @('status', '--porcelain', '--untracked-files=all')
    if ($statusLines.Count -gt 0) {
        throw 'Application checkout is not clean; tracked or untracked changes are present.'
    }

    if (-not (Test-Path -LiteralPath $ManifestPath -PathType Leaf)) {
        throw "Pinned manifest is missing: $ManifestPath"
    }
    $manifestBytes = [System.IO.File]::ReadAllBytes($ManifestPath)
    $manifestUtf8 = [System.Text.UTF8Encoding]::new($false, $true)
    $manifestText = $manifestUtf8.GetString($manifestBytes)
    if ($manifestText.StartsWith([char]0xFEFF)) {
        throw 'Manifest must be UTF-8 without a BOM.'
    }
    $manifestText = $manifestText.Replace("`r`n", "`n")
    if ($manifestText.Contains("`r") -or -not $manifestText.EndsWith("`n")) {
        throw 'Manifest must use canonical LF records and end with one LF.'
    }
    $manifestAggregate = Get-Sha256Hex ($manifestUtf8.GetBytes($manifestText))
    if ($manifestAggregate -cne $PinnedManifestAggregate) {
        throw "Manifest aggregate mismatch. Expected $PinnedManifestAggregate; found $manifestAggregate."
    }

    $rows = @()
    $lines = $manifestText.Split("`n")
    for ($index = 0; $index -lt ($lines.Length - 1); $index++) {
        $fields = $lines[$index].Split("`t")
        if ($fields.Length -ne 2) {
            throw "Malformed manifest row $($index + 1)."
        }
        if ($fields[0] -notmatch '^supabase/migrations/\d{8}(?<sequence>\d{4})_[^/]+\.sql$') {
            throw "Unexpected migration path in manifest row $($index + 1)."
        }
        $sequence = [int]$Matches['sequence']
        if ($fields[1] -cnotmatch '^[0-9a-f]{64}$') {
            throw "Invalid lowercase SHA-256 in manifest row $($index + 1)."
        }
        $rows += [pscustomobject]@{
            Path = $fields[0]
            Sequence = $sequence
            Sha256 = $fields[1]
        }
    }

    if ($rows.Count -ne 47) {
        throw "Expected 47 manifest rows; found $($rows.Count)."
    }
    if (@($rows.Path | Select-Object -Unique).Count -ne 47) {
        throw 'Duplicate migration path in manifest.'
    }
    $rowSequences = @($rows | ForEach-Object { $_.Sequence })
    if (($rowSequences -join ',') -cne ($ExpectedSequences -join ',')) {
        throw 'Manifest sequence differs from the approved source set.'
    }
    if (@($rows | Where-Object { $_.Sequence -eq 49 -or $_.Sequence -in (51..55) }).Count -gt 0) {
        throw 'Excluded migration 049 or 051–055 appears in the manifest.'
    }

    $treeLines = Invoke-GitLines $root @('ls-tree', '-r', '--name-only', $PinnedApplicationCommit, '--', 'supabase/migrations')
    $trackedSqlPaths = @($treeLines | Where-Object { $_.EndsWith('.sql', [System.StringComparison]::Ordinal) })
    $manifestPaths = @($rows | ForEach-Object { $_.Path })
    if (($trackedSqlPaths -join "`n") -cne ($manifestPaths -join "`n")) {
        throw 'Tracked migration SQL path set/order does not match the pinned manifest.'
    }

    $migrationDirectory = Join-Path $root 'supabase/migrations'
    if (-not (Test-Path -LiteralPath $migrationDirectory -PathType Container)) {
        throw 'Migration directory is missing from the application checkout.'
    }
    $worktreeSqlPaths = @(Get-ChildItem -LiteralPath $migrationDirectory -Filter '*.sql' -File -Recurse -Force |
        ForEach-Object {
            $relative = [System.IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/')
            $relative
        } | Sort-Object -CaseSensitive)
    $sortedManifestPaths = @($manifestPaths | Sort-Object -CaseSensitive)
    if (($worktreeSqlPaths -join "`n") -cne ($sortedManifestPaths -join "`n")) {
        throw 'Working-tree migration SQL files contain an extra or missing file.'
    }

    foreach ($row in $rows) {
        $blobHash = Get-GitBlobSha256 $root $PinnedApplicationCommit $row.Path
        if ($blobHash -cne $row.Sha256) {
            throw "Pinned Git-blob hash mismatch: $($row.Path)."
        }
        $worktreePath = Join-Path $root ($row.Path.Replace('/', [System.IO.Path]::DirectorySeparatorChar))
        $worktreeHash = Get-CanonicalWorktreeSha256 $worktreePath
        if ($worktreeHash -cne $row.Sha256) {
            throw "Canonical worktree content mismatch: $($row.Path)."
        }
    }

    Write-Output "PASS exact application HEAD: $PinnedApplicationCommit"
    Write-Output 'PASS clean application checkout.'
    Write-Output 'PASS exact 47-file migration set: 001–005, 010–048, 050, 056, 057.'
    Write-Output 'PASS 006–009 absent; 049 and 051–055 excluded.'
    Write-Output "PASS canonical Git-blob manifest aggregate: $manifestAggregate"
    Write-Output 'PASS every tracked blob and canonical worktree file matches its pinned SHA-256.'
    exit 0
}
catch {
    [Console]::Error.WriteLine("FAIL: $($_.Exception.Message)")
    exit 1
}
