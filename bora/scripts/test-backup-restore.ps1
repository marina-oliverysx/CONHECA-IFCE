param(
  [string]$Container = "conheca-ifce-postgres"
)

$ErrorActionPreference = "Stop"
$testEnvFile = Join-Path (Split-Path $PSScriptRoot -Parent) ".env.test"
if (-not (Test-Path -LiteralPath $testEnvFile)) { throw "Create .env.test and configure DATABASE_URL_TEST first." }

$databaseLine = Get-Content -LiteralPath $testEnvFile | Where-Object { $_ -match '^DATABASE_URL_TEST=' } | Select-Object -First 1
if (-not $databaseLine) { throw "DATABASE_URL_TEST is missing in .env.test." }
$sourceUrl = [Uri]($databaseLine.Substring("DATABASE_URL_TEST=".Length))
$sourceDb = [Uri]::UnescapeDataString($sourceUrl.AbsolutePath.TrimStart('/'))
if ($sourceUrl.Host -notin @("localhost", "127.0.0.1") -or $sourceUrl.Port -ne 5432) {
  throw "This local restore check only supports the PostgreSQL container on localhost:5432. No connection URL is printed."
}
if ($sourceDb -notmatch '(?:^|[-_])test$') { throw "Refusing to back up a database without a -test or _test suffix." }

$restoreDb = "$sourceDb-restore-test"
$backupFile = "/tmp/$sourceDb-sprint13-backup.dump"

function Invoke-ContainerPg([string[]]$Arguments) {
  $result = & docker exec $Container @Arguments
  if ($LASTEXITCODE -ne 0) { throw "A PostgreSQL backup/restore command failed inside the local container." }
  return ($result -join "`n").Trim()
}

$exists = Invoke-ContainerPg @("psql", "-U", "postgres", "-d", "postgres", "-tAc", "SELECT 1 FROM pg_database WHERE datname = '$restoreDb'")
if ($exists -eq "1") { throw "The isolated restore target already exists ($restoreDb); refusing to overwrite it." }

$targetCreated = $false
try {
  Invoke-ContainerPg @("pg_dump", "-U", "postgres", "--format=custom", "--no-owner", "--no-acl", "--file=$backupFile", "--dbname=$sourceDb") | Out-Null
  Invoke-ContainerPg @("createdb", "-U", "postgres", $restoreDb) | Out-Null
  $targetCreated = $true
  Invoke-ContainerPg @("pg_restore", "-U", "postgres", "--exit-on-error", "--no-owner", "--no-privileges", "--dbname=$restoreDb", $backupFile) | Out-Null
  $checkSql = 'SELECT (SELECT count(*) FROM _prisma_migrations)::text || chr(58) || (SELECT count(*) FROM pg_tables WHERE schemaname = current_schema())::text'
  $sourceState = Invoke-ContainerPg @("psql", "-U", "postgres", "-d", $sourceDb, "-tAc", $checkSql)
  $restoredState = Invoke-ContainerPg @("psql", "-U", "postgres", "-d", $restoreDb, "-tAc", $checkSql)
  if ($sourceState -ne $restoredState) { throw "Restored database counts do not match the isolated source test database." }

  Write-Output "Backup restore verified: migration history and public table catalog match."
  Write-Output "Source and restore targets were isolated test databases; the temporary restore target will now be removed."
} finally {
  if ($targetCreated) { Invoke-ContainerPg @("dropdb", "-U", "postgres", $restoreDb) | Out-Null }
  & docker exec $Container rm -f $backupFile | Out-Null
}
