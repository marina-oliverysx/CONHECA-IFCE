$ErrorActionPreference = "Stop"
$projectRoot = Split-Path $PSScriptRoot -Parent
$npmCommand = (Get-Command npm.cmd -ErrorAction Stop).Source
$taskName = "BoraQueBora-Daily-Database-Maintenance"
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name

$taskAction = New-ScheduledTaskAction `
  -Execute $env:ComSpec `
  -Argument "/d /s /c `"`"$npmCommand`" run db:maintenance`"" `
  -WorkingDirectory $projectRoot
$taskTrigger = New-ScheduledTaskTrigger -Daily -At "3:00AM"
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
$taskSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)

Register-ScheduledTask `
  -TaskName $taskName `
  -Action $taskAction `
  -Trigger $taskTrigger `
  -Principal $taskPrincipal `
  -Settings $taskSettings `
  -Description "Creates an encrypted PostgreSQL backup and applies the documented data-retention cleanup." `
  -Force | Out-Null

Write-Output "Daily maintenance task registered for 3:00 AM; it runs when this Windows user is signed in."
Write-Output "Confirm BACKUP_DATABASE_URL and BACKUP_ENCRYPTION_KEY are configured in the ignored .env file first."
