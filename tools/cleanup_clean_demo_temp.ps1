[CmdletBinding(SupportsShouldProcess)]
param(
  [Parameter(Mandatory)]
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$')]
  [string]$JobId,
  [Parameter(Mandatory)]
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$')]
  [string]$Owner,
  [Parameter(Mandatory)]
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$')]
  [string]$ComposeProject,
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$')]
  [string]$Lifecycle = "codex-disposable-v1",
  [ValidateRange(0, 8760)]
  [int]$MinimumAgeHours = 24,
  [string]$LifecycleRecordPath
)

$ErrorActionPreference = "Stop"
$cutoff = (Get-Date).ToUniversalTime().AddHours(-$MinimumAgeHours)

function ConvertTo-UtcDateTime {
  param([Parameter(Mandatory = $true)][string]$Value)

  if ($Value -match '^/Date\((?<milliseconds>\d+)\)/$') {
    return ([DateTimeOffset]::FromUnixTimeMilliseconds([Int64]$Matches.milliseconds)).UtcDateTime
  }

  try {
    return ([DateTimeOffset]::Parse(
      $Value,
      [Globalization.CultureInfo]::InvariantCulture,
      [Globalization.DateTimeStyles]::AllowWhiteSpaces
    )).UtcDateTime
  } catch {
    try {
      return ([DateTimeOffset]::Parse(
        $Value,
        [Globalization.CultureInfo]::CurrentCulture,
        [Globalization.DateTimeStyles]::AllowWhiteSpaces
      )).UtcDateTime
    } catch {
      throw "Unable to parse lifecycle timestamp '$Value' using invariant or current culture."
    }
  }
}

$requiredLabels = @(
  "com.seferpakt.scope",
  "com.seferpakt.owner",
  "com.seferpakt.job-id",
  "com.seferpakt.lifecycle",
  "com.seferpakt.compose-project",
  "com.seferpakt.evidence-id",
  "com.seferpakt.retention-until",
  "com.seferpakt.rollback-until",
  "com.seferpakt.job-state",
  "com.seferpakt.cleanup-approved",
  "com.seferpakt.mount-policy"
)

$ids = @(& docker ps -aq `
  --filter "label=com.seferpakt.scope=disposable" `
  --filter "label=com.seferpakt.owner=$Owner" `
  --filter "label=com.seferpakt.job-id=$JobId" `
  --filter "label=com.seferpakt.lifecycle=$Lifecycle" `
  --filter "label=com.seferpakt.compose-project=$ComposeProject")
if ($LASTEXITCODE -ne 0) { throw "Unable to list owned temporary test containers" }

$removed = @()
$protected = @()
$record = $null
$recordError = $null
if ($LifecycleRecordPath) {
  try {
    if (-not (Test-Path -LiteralPath $LifecycleRecordPath -PathType Leaf)) { throw "lifecycle record not found" }
    $record = Get-Content -LiteralPath $LifecycleRecordPath -Raw | ConvertFrom-Json
    if ($record.schemaVersion -ne 1 -or
        $record.lifecycle -ne $Lifecycle -or
        $record.owner -ne $Owner -or
        $record.jobId -ne $JobId -or
        $record.composeProject -ne $ComposeProject) { throw "lifecycle record identity mismatch" }
  } catch {
    $recordError = $_.Exception.Message
  }
}
foreach ($id in $ids | Where-Object { $_ }) {
  $raw = & docker inspect $id 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Unable to inspect temporary container $id" }
  $item = ($raw -join "") | ConvertFrom-Json | Select-Object -First 1
  $labels = $item.Config.Labels
  $created = ConvertTo-UtcDateTime ([string]$item.Created)
  $mounts = @($item.Mounts | Where-Object { $null -ne $_ })
  $hasMounts = $mounts.Count -gt 0
  $mountPolicy = if ($record -and $record.mountPolicy) { [string]$record.mountPolicy } else { [string]$labels.'com.seferpakt.mount-policy' }
  $safeEphemeralMounts = $mountPolicy -eq "ephemeral-tmpfs" -and $hasMounts -and @($mounts | Where-Object { $_.Type -ne "tmpfs" -or $_.Source -or $_.Name }).Count -eq 0
  $missingLabels = @($requiredLabels | Where-Object { [string]::IsNullOrWhiteSpace([string]$labels.$_) })
  $composeLabel = [string]$labels.'com.docker.compose.project'
  $retentionUntil = $null
  $rollbackUntil = $null
  $dateError = $null
  try {
    $retentionUntil = ConvertTo-UtcDateTime ([string]$labels.'com.seferpakt.retention-until')
    $rollbackUntil = ConvertTo-UtcDateTime ([string]$labels.'com.seferpakt.rollback-until')
  } catch {
    $dateError = $_.Exception.Message
  }
  $now = (Get-Date).ToUniversalTime()
  $jobState = [string]$labels.'com.seferpakt.job-state'
  $cleanupApproved = [string]$labels.'com.seferpakt.cleanup-approved' -eq "true"
  $rollback = [string]$labels.'com.seferpakt.rollback' -eq "true"
  $recordContainerKnown = $false
  $recordState = $null
  $recordCleanupApproved = $false
  if ($record) {
    $recordState = [string]$record.state
    $recordCleanupApproved = [bool]$record.cleanupApproved
    $recordContainerKnown = @($record.containerNames) -contains $item.Name.TrimStart("/")
  }
  $eligible = $missingLabels.Count -eq 0 -and
    $labels.'com.seferpakt.scope' -eq "disposable" -and
    $labels.'com.seferpakt.owner' -eq $Owner -and
    $labels.'com.seferpakt.job-id' -eq $JobId -and
    $labels.'com.seferpakt.lifecycle' -eq $Lifecycle -and
    $labels.'com.seferpakt.compose-project' -eq $ComposeProject -and
    $composeLabel -eq $ComposeProject -and
    $item.State.Status -eq "exited" -and
    $jobState -eq "running" -and
    $record -and
    $recordError -eq $null -and
    $recordContainerKnown -and
    $recordState -in @("completed", "failed") -and
    $recordCleanupApproved -and
    (($created -lt $cutoff) -or ($LifecycleRecordPath -and $record)) -and
    $retentionUntil -and $rollbackUntil -and
    $retentionUntil -lt $now -and
    $rollbackUntil -lt $now -and
    (-not $hasMounts -or $safeEphemeralMounts) -and
    -not $rollback -and
    $ComposeProject -ne "seferpakt"
  if (-not $eligible) {
    $protected += [pscustomobject]@{
      id = $id.Substring(0, 12)
      name = $item.Name.TrimStart("/")
      status = $item.State.Status
      created = $created
      mounted = $hasMounts
      mountPolicy = $mountPolicy
      safeEphemeralMounts = $safeEphemeralMounts
      rollback = $rollback
      missingLabels = $missingLabels
      jobState = $jobState
      cleanupApproved = $cleanupApproved
      recordState = $recordState
      recordCleanupApproved = $recordCleanupApproved
      recordContainerKnown = $recordContainerKnown
      recordError = $recordError
      retentionUntil = $retentionUntil
      rollbackUntil = $rollbackUntil
      dateError = $dateError
      composeProject = $composeLabel
    }
    continue
  }
  if ($PSCmdlet.ShouldProcess($id, "remove exact owned stopped SeferPakt temporary test container")) {
    & docker rm $id *> $null
    if ($LASTEXITCODE -ne 0) { throw "Unable to remove exact temporary container $id" }
    $removed += $id
  }
}

[ordered]@{
  owner = $Owner
  jobId = $JobId
  composeProject = $ComposeProject
  lifecycle = $Lifecycle
  cutoffUtc = $cutoff.ToString("o")
  removedIds = $removed
  protected = $protected
  lifecycleRecordPath = if ($LifecycleRecordPath) { $LifecycleRecordPath } else { $null }
  volumesTouched = $false
  networksTouched = $false
} | ConvertTo-Json -Depth 8
