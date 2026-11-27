[CmdletBinding()]
param(
  [string]$RepoRoot,
  [switch]$VerifyOnly
)

$ErrorActionPreference = "Stop"

$taskPath = "\SeferPakt\"
$taskName = "M18-DockerLifecyclePeriodic"
$taskFullName = "$taskPath$taskName"
$RepoRoot = if ([string]::IsNullOrWhiteSpace($RepoRoot)) { Join-Path $PSScriptRoot "..\" } else { $RepoRoot }
$resolvedRepoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
$entrypoint = Join-Path $resolvedRepoRoot "backend\scripts\lib\dockerLifecycleContract.mjs"
if (-not (Test-Path -LiteralPath $entrypoint -PathType Leaf)) {
  throw "canonical lifecycle entrypoint not found: $entrypoint"
}

$nodeCommand = Get-Command node.exe -ErrorAction Stop
$nodePath = $nodeCommand.Source
$arguments = "`"$entrypoint`" --apply"

function Get-ExistingTask {
  try {
    return Get-ScheduledTask -TaskPath $taskPath -TaskName $taskName -ErrorAction Stop
  } catch {
    if ($_.FullyQualifiedErrorId -match "NotFound|ObjectNotFound" -or
        $_.Exception.Message -match "cannot find|not found|does not exist|HRESULT: 0x80070002") {
      return $null
    }
    throw
  }
}

function Assert-CanonicalTask($task) {
  if ($null -eq $task) { return $false }
  $action = @($task.Actions) | Select-Object -First 1
  if ($null -eq $action) { throw "$taskFullName exists without an action; refusing to overwrite" }
  $actualExecute = [string]$action.Execute
  $actualArguments = [string]$action.Arguments
  $actualWorkingDirectory = [string]$action.WorkingDirectory
  if ([IO.Path]::GetFullPath($actualExecute) -ne [IO.Path]::GetFullPath($nodePath) -or
      $actualArguments -ne $arguments -or
      [IO.Path]::GetFullPath($actualWorkingDirectory) -ne [IO.Path]::GetFullPath($resolvedRepoRoot)) {
    throw "$taskFullName exists with a different action; refusing to overwrite"
  }
  if (@($task.Actions).Count -ne 1) { throw "$taskFullName has multiple actions; refusing to overwrite" }
  if ([string]$task.Principal.LogonType -ne "Interactive" -or
      [string]$task.Principal.RunLevel -ne "Limited") {
    throw "$taskFullName has an unexpected principal; refusing to overwrite"
  }
  $trigger = @($task.Triggers) | Select-Object -First 1
  if ($null -eq $trigger -or [string]$trigger.Repetition.Interval -ne "PT6H") {
    throw "$taskFullName has no six-hour repetition trigger; refusing to overwrite"
  }
  if (@($task.Triggers).Count -ne 1) { throw "$taskFullName has multiple triggers; refusing to overwrite" }
  return $true
}

$existing = Get-ExistingTask
if ($existing) {
  [void](Assert-CanonicalTask $existing)
  [pscustomobject]@{
    status = "PASS"
    action = "EXISTING_CANONICAL_TASK_VERIFIED"
    task = $taskFullName
    node = $nodePath
    entrypoint = $entrypoint
    arguments = $arguments
    workingDirectory = $resolvedRepoRoot
    interval = "PT6H"
    verifyOnly = [bool]$VerifyOnly
  } | ConvertTo-Json -Depth 5
  exit 0
}

if ($VerifyOnly) {
  [pscustomobject]@{ status = "NOT_PROVEN"; action = "TASK_NOT_REGISTERED"; task = $taskFullName } | ConvertTo-Json
  exit 2
}

$startAt = (Get-Date).AddMinutes(5)
$action = New-ScheduledTaskAction -Execute $nodePath -Argument $arguments -WorkingDirectory $resolvedRepoRoot
$trigger = New-ScheduledTaskTrigger -Once -At $startAt -RepetitionInterval (New-TimeSpan -Hours 6) -RepetitionDuration (New-TimeSpan -Days 1)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$task = New-ScheduledTask -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "SeferPakt exact-owner Docker lifecycle reconciliation; containers only; no images, volumes, networks or databases."
Register-ScheduledTask -TaskPath $taskPath -TaskName $taskName -InputObject $task -Force:$false | Out-Null

$registered = Get-ExistingTask
[void](Assert-CanonicalTask $registered)
[pscustomobject]@{
  status = "PASS"
  action = "TASK_REGISTERED_AND_VERIFIED"
  task = $taskFullName
  node = $nodePath
  entrypoint = $entrypoint
  arguments = $arguments
  workingDirectory = $resolvedRepoRoot
  interval = "PT6H"
  startsAt = $startAt.ToString("o")
  verifyOnly = $false
} | ConvertTo-Json -Depth 5
