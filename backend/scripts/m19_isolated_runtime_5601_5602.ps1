$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$sourceHead = if ($env:M19_SOURCE_HEAD) { $env:M19_SOURCE_HEAD } else { "" }
$apiPort = 5601
$webPort = 5602
$databasePort = 55463
$databaseName = "m19_copilot"
$databaseSchema = "public"
$backupId = if ($env:MIGRATION_BACKUP_ID) { $env:MIGRATION_BACKUP_ID } else { "" }
$backupManifest = if ($env:MIGRATION_BACKUP_MANIFEST) { $env:MIGRATION_BACKUP_MANIFEST } else { "" }
$backupArchive = if ($env:MIGRATION_BACKUP_ARCHIVE) { $env:MIGRATION_BACKUP_ARCHIVE } else { "" }
$expectedApiRole = if ($env:M19_EXPECTED_API_ROLE) { $env:M19_EXPECTED_API_ROLE } else { "m19_app" }
$expectedWorkerRole = if ($env:M19_EXPECTED_WORKER_ROLE) { $env:M19_EXPECTED_WORKER_ROLE } else { "m19_worker" }
$expectedSnapshotRole = if ($env:M19_EXPECTED_SNAPSHOT_ROLE) { $env:M19_EXPECTED_SNAPSHOT_ROLE } else { "m19_ro" }
$expectedMigrationRole = if ($env:M19_EXPECTED_MIGRATION_ROLE) { $env:M19_EXPECTED_MIGRATION_ROLE } else { "m19_migrator" }
$evidenceRoot = Join-Path $repoRoot "output\m19-isolated-runtime-5601-5602"
$apiStdout = Join-Path $evidenceRoot "api.stdout.log"
$apiStderr = Join-Path $evidenceRoot "api.stderr.log"
$webStdout = Join-Path $evidenceRoot "web.stdout.log"
$webStderr = Join-Path $evidenceRoot "web.stderr.log"
$runtimeEvidence = Join-Path $evidenceRoot "runtime-launch.json"
$apiProcess = $null
$webProcess = $null
$keepRuntime = [string]$env:M19_KEEP_RUNTIME -eq "1"
$provenanceEquivalence = [ordered]@{
  status = "NOT_RUN"
  backupSourceHead = $null
  currentSourceHead = $null
  changedPaths = @()
  runtimeDirtyPaths = @()
}

function Stop-StartedProcess([object]$process) {
  if ($null -ne $process -and -not $process.HasExited) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  }
}

function Wait-PortReleased([int]$port, [int]$timeoutSeconds = 20) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  do {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if (-not $listener) { return }
    Start-Sleep -Milliseconds 250
  } while ((Get-Date) -lt $deadline)
  throw "M19 geçici runtime portu serbest kalmadı: $port"
}

function Update-RuntimeEvidence([string]$phase, [hashtable]$details) {
  if (-not (Test-Path -LiteralPath $runtimeEvidence)) { return }
  $current = Get-Content -Raw -LiteralPath $runtimeEvidence | ConvertFrom-Json
  $current | Add-Member -NotePropertyName lifecycle -NotePropertyValue ([pscustomobject]@{
    phase = $phase
    keepRuntime = $keepRuntime
    ports = @($apiPort, $webPort)
    details = [pscustomobject]$details
  }) -Force
  $current | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 -LiteralPath $runtimeEvidence
}

function Invoke-Checked([string]$label, [string]$file, [string[]]$arguments) {
  & $file @arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$label başarısız oldu; exit=$LASTEXITCODE. Dizi durduruldu."
  }
}

function Invoke-MigrationStatus {
  $statusOutput = @(& npm.cmd --prefix backend run prisma:migrate:status 2>&1)
  $statusExit = $LASTEXITCODE
  $statusText = ($statusOutput | Out-String)
  $statusOutput | Write-Output
  if ($statusExit -eq 0) { return }
  if ($statusText -match "Following migrations have not yet been applied:") { return }
  throw "migration status başarısız oldu; exit=$statusExit. Dizi durduruldu."
}

function Assert-DbUrl([string]$label, [string]$rawUrl, [string]$expectedRole) {
  if ([string]::IsNullOrWhiteSpace($rawUrl)) {
    throw "$label bağlantısı eksik. Parolayı rapora yazmadan ortam değişkeni olarak sağla."
  }
  $uri = [Uri]$rawUrl
  $database = $uri.AbsolutePath.TrimStart('/')
  $username = $uri.UserInfo.Split(':')[0]
  if ($uri.Host -ne "127.0.0.1" -or $uri.Port -ne $databasePort -or $database -ne $databaseName) {
    throw "$label 127.0.0.1:$databasePort/$databaseName hedefinde değil."
  }
  if ($expectedRole -and $username -ne $expectedRole) {
    throw "$label rolü $expectedRole olmalı; bağlantı kullanıcı adı eşleşmiyor."
  }
  if (-not $rawUrl.Contains("schema=$databaseSchema")) {
    throw "$label bağlantısında schema=$databaseSchema açıkça belirtilmeli."
  }
}

function Wait-Http([string]$label, [string]$uri, [scriptblock]$validator, [int]$timeoutSeconds = 30, [switch]$rawResponse) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  $lastError = "erişilemedi"
  do {
    try {
      $response = if ($rawResponse) {
        Invoke-WebRequest -UseBasicParsing -Uri $uri -TimeoutSec 3
      } else {
        Invoke-RestMethod -Uri $uri -TimeoutSec 3
      }
      if (& $validator $response) { return $response }
      $lastError = "yanıt sözleşmesi başarısız"
    } catch {
      $lastError = $_.Exception.Message
    }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $deadline)
  throw "$label $timeoutSeconds saniye içinde hazır olmadı: $lastError"
}

function Write-ProvenanceEvidence {
  New-Item -ItemType Directory -Force -Path $evidenceRoot | Out-Null
  $provenancePath = Join-Path $evidenceRoot "provenance-preflight.json"
  $provenanceEquivalence | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 -LiteralPath $provenancePath
}

function Assert-M19RunnerOnlyProvenanceEquivalence([string]$backupSourceHead, [string]$currentSourceHead) {
  $runnerPath = "backend/scripts/m19_form_transfer_acceptance_browser.mjs"
  $changedPaths = @(& git -C $repoRoot diff --name-only "$backupSourceHead..$currentSourceHead" | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  $patchLines = @(& git -C $repoRoot diff --unified=0 "$backupSourceHead..$currentSourceHead" -- $runnerPath)
  $addedLines = @($patchLines | Where-Object { $_ -like "+*" -and $_ -notlike "+++*" } | ForEach-Object { $_.Substring(1) })
  $removedLines = @($patchLines | Where-Object { $_ -like "-*" -and $_ -notlike "---*" } | ForEach-Object { $_.Substring(1) })
  $expectedAddedLines = @(
    'import { existsSync } from "node:fs";',
    'const CHROMIUM_EXECUTABLE = String(process.env.M19_CHROMIUM_EXECUTABLE || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "")).trim();',
    '    const launchOptions = { headless: true };',
    '    if (CHROMIUM_EXECUTABLE && existsSync(CHROMIUM_EXECUTABLE)) launchOptions.executablePath = CHROMIUM_EXECUTABLE;',
    '    browser = await chromium.launch(launchOptions);'
  )
  $expectedRemovedLines = @('    browser = await chromium.launch({ headless: true });')
  $sameAdded = (($addedLines -join "`n") -eq ($expectedAddedLines -join "`n"))
  $sameRemoved = (($removedLines -join "`n") -eq ($expectedRemovedLines -join "`n"))
  $equivalent = $changedPaths.Count -eq 1 -and $changedPaths[0] -eq $runnerPath -and $sameAdded -and $sameRemoved
  $script:provenanceEquivalence = [ordered]@{
    status = if ($equivalent) { "EQUIVALENT_RUNNER_ONLY" } else { "NOT_EQUIVALENT" }
    backupSourceHead = $backupSourceHead
    currentSourceHead = $currentSourceHead
    changedPaths = $changedPaths
    allowedPath = $runnerPath
    addedLinesMatch = $sameAdded
    removedLinesMatch = $sameRemoved
    productSchemaMigrationDbRuntimeChange = -not ($equivalent -and $changedPaths.Count -eq 1 -and $changedPaths[0] -eq $runnerPath)
    runtimeDirtyPaths = @()
  }
  Write-ProvenanceEvidence
  if (-not $equivalent) {
    throw "Backup sourceGitHead ile mevcut HEAD eşdeğer değil; yalnız exact runner executable farkı kabul edilir. changedPaths=$($changedPaths -join ',')"
  }
}

function Get-DirtyRuntimeInputPaths {
  $runtimePrefixes = @(
    "backend/src/",
    "backend/prisma/",
    "backend/scripts/lib/",
    "backend/scripts/m19_form_transfer_acceptance_browser.mjs",
    "backend/scripts/m19_isolated_runtime_5601_5602.ps1",
    "web/src/",
    "mobile/",
    "infra/",
    "backend/package.json",
    "web/package.json",
    "package.json",
    "package-lock.json"
  )
  $statusLines = @(& git -C $repoRoot status --porcelain=v1 --untracked-files=all)
  $paths = foreach ($line in $statusLines) {
    if ([string]::IsNullOrWhiteSpace($line) -or $line.Length -lt 4) { continue }
    $rawPath = $line.Substring(3).Trim()
    if ($rawPath -match " -> ") { $rawPath = $rawPath.Split(" -> ")[-1] }
    $normalized = $rawPath.Replace("\\", "/")
    if ($runtimePrefixes | Where-Object { $normalized.StartsWith($_, [System.StringComparison]::OrdinalIgnoreCase) }) {
      $normalized
    }
  }
  return @($paths | Sort-Object -Unique)
}

function Assert-NoDirtyRuntimeInputs {
  $dirty = @(Get-DirtyRuntimeInputPaths)
  $provenanceEquivalence.runtimeDirtyPaths = $dirty
  Write-ProvenanceEvidence
  if ($dirty.Count -gt 0) {
    throw "Dirty ürün/runtime girdileri aynı-build izole runtime'ı geçersiz kılıyor: $($dirty -join ', ')"
  }
}

function Assert-M19BackupEvidence {
  if ([string]::IsNullOrWhiteSpace($backupId)) { throw "Gerçek MIGRATION_BACKUP_ID eksik." }
  if ([string]::IsNullOrWhiteSpace($backupManifest)) { throw "MIGRATION_BACKUP_MANIFEST eksik." }
  $manifestPath = (Resolve-Path $backupManifest -ErrorAction Stop).Path
  $metadata = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
  if ($metadata.backupId -ne $backupId) { throw "Backup manifest ID'si MIGRATION_BACKUP_ID ile eşleşmiyor." }
  if ($metadata.status -ne "VERIFIED" -or $metadata.restoreState -ne "RESTORE_TESTED") { throw "Backup manifest VERIFIED + RESTORE_TESTED değil." }
  if ($metadata.sourceGitHead -ne $sourceHead) {
    Assert-M19RunnerOnlyProvenanceEquivalence ([string]$metadata.sourceGitHead) $sourceHead
  }
  $source = $metadata.sourceDatabaseIdentity
  if ($source.host -ne "127.0.0.1" -or [string]$source.port -ne "$databasePort" -or $source.database -ne $databaseName -or $source.schema -ne $databaseSchema) {
    throw "Backup kaynak DB kimliği 127.0.0.1:$databasePort/$databaseName/$databaseSchema değil."
  }
  $archivePath = if ([string]::IsNullOrWhiteSpace($backupArchive)) { Join-Path (Split-Path $manifestPath -Parent) $metadata.backupFile } else { (Resolve-Path $backupArchive -ErrorAction Stop).Path }
  $actualChecksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $archivePath).Hash.ToLowerInvariant()
  if ($actualChecksum -ne ([string]$metadata.checksum).ToLowerInvariant()) { throw "Backup arşiv SHA-256 manifest ile eşleşmiyor." }
  $script:backupManifest = $manifestPath
  $script:backupArchive = $archivePath
}

function Invoke-M19WorkerFinancialRevoke {
  & node.exe "backend/scripts/m19_revoke_worker_financial_writes.mjs"
  if ($LASTEXITCODE -ne 0) {
    throw "M19 worker finansal rol hardening başarısız oldu; dizi durduruldu."
  }
}

try {
  New-Item -ItemType Directory -Force -Path $evidenceRoot | Out-Null

  Set-Location $repoRoot
  if ([string]::IsNullOrWhiteSpace($sourceHead)) { $sourceHead = (git rev-parse HEAD).Trim() }
  if ((git rev-parse HEAD).Trim() -ne $sourceHead) {
    throw "Kaynak HEAD $sourceHead değil."
  }
  git diff --check
  if ($LASTEXITCODE -ne 0) { throw "Mevcut diff whitespace kontrolünden geçmedi." }

  foreach ($port in @($apiPort, $webPort)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
      throw "Port dolu: $port"
    }
  }

  if ($env:MIGRATION_APPROVAL -ne "APPROVED") {
    throw "Halil onayı yok: MIGRATION_APPROVAL=APPROVED gerekli."
  }
  if ([string]::IsNullOrWhiteSpace($env:MIGRATION_CHANGE_CONTROL_ID)) {
    throw "Gerçek M19 MIGRATION_CHANGE_CONTROL_ID eksik."
  }
  Assert-M19BackupEvidence
  Assert-NoDirtyRuntimeInputs

  Assert-DbUrl "API" $env:M19_DB_URL $expectedApiRole
  Assert-DbUrl "WORKER" $env:M19_WORKER_DB_URL $expectedWorkerRole
  Assert-DbUrl "SNAPSHOT" $env:M19_READONLY_DB_URL $expectedSnapshotRole
  Assert-DbUrl "MIGRATION" $env:M19_MIGRATION_DB_URL $expectedMigrationRole
  if ($env:M19_DB_URL -eq $env:M19_WORKER_DB_URL -or $env:M19_DB_URL -eq $env:M19_READONLY_DB_URL -or $env:M19_WORKER_DB_URL -eq $env:M19_READONLY_DB_URL) {
    throw "API, WORKER ve SNAPSHOT bağlantıları ayrı rol bağlantıları olmalı."
  }

  $trackedDiff = (git diff --binary HEAD | Out-String)
  $runnerSource = Get-Content -Raw (Join-Path $repoRoot "backend\scripts\m19_form_transfer_acceptance_browser.mjs")
  $launcherSource = Get-Content -Raw $PSCommandPath
  $identityBytes = [Text.Encoding]::UTF8.GetBytes($trackedDiff + "`n--M19_RUNNER--`n" + $runnerSource + "`n--M19_LAUNCHER--`n" + $launcherSource)
  $identityHash = [Security.Cryptography.SHA256]::Create().ComputeHash($identityBytes)
  $localDiffIdentity = ([BitConverter]::ToString($identityHash)).Replace("-", "").ToLowerInvariant()

  $env:DATABASE_URL = $env:M19_MIGRATION_DB_URL
  $env:WORKER_DATABASE_URL = $env:M19_WORKER_DB_URL
  $env:SEFERPAKT_DATABASE_MODE = "isolated"
  $env:MIGRATION_BACKUP_ID = $backupId

  Invoke-MigrationStatus
  Invoke-Checked "canonical isolated migration" "npm.cmd" @("--prefix", "backend", "run", "prisma:migrate:deploy")

  Invoke-M19WorkerFinancialRevoke
  $env:DATABASE_URL = $env:M19_DB_URL
  $env:SEFERPAKT_ALLOW_ISOLATED_SEED = "1"
  $env:LOCAL_MAINTENANCE_MODE = "1"
  $env:LOCAL_M18_FINANCE_FIXTURE = "1"
  $env:LOCAL_MAINTENANCE_SCOPE = "DEMO_FIXTURE_ONLY"
  Invoke-Checked "isolated canonical demo seed" "npm.cmd" @("--prefix", "backend", "run", "seed")

  $env:PORT = "$apiPort"
  $env:APP_VERSION = $sourceHead
  $env:CORS_ORIGIN = "http://127.0.0.1:$webPort"
  $env:LOCAL_MAINTENANCE_MODE = "0"
  $apiProcess = Start-Process npm.cmd -WorkingDirectory (Join-Path $repoRoot "backend") -ArgumentList @("start") -RedirectStandardOutput $apiStdout -RedirectStandardError $apiStderr -PassThru -WindowStyle Hidden

  $env:SEFERPAKT_DEV_API_PROXY_TARGET = "http://127.0.0.1:$apiPort"
  $webProcess = Start-Process npm.cmd -WorkingDirectory (Join-Path $repoRoot "web") -ArgumentList @("run", "dev", "--", "--host", "127.0.0.1", "--port", "$webPort") -RedirectStandardOutput $webStdout -RedirectStandardError $webStderr -PassThru -WindowStyle Hidden

  $health = Wait-Http "M19 API health" "http://127.0.0.1:$apiPort/health" { param($value) $value.ok -eq $true -and $value.dbOk -eq $true -and $value.version -eq $sourceHead }
  $web = Wait-Http "M19 web" "http://127.0.0.1:$webPort/" { param($value) $value.StatusCode -eq 200 } 30 -rawResponse

  $env:M19_ACCEPTANCE_TARGET = "127.0.0.1:55463/m19_copilot"
  $env:M19_API_DATABASE_URL = $env:M19_DB_URL
  $env:M19_WORKER_DATABASE_URL = $env:M19_WORKER_DB_URL
  $env:M19_SNAPSHOT_DATABASE_URL = $env:M19_READONLY_DB_URL
  $env:DATABASE_URL = $env:M19_READONLY_DB_URL
  $env:M19_SOURCE_HEAD = $sourceHead
  $env:M19_LOCAL_DIFF_IDENTITY = $localDiffIdentity
  $env:M19_ACCEPTANCE_RUNTIME_ID = "m19-isolated-api-$apiPort-web-$webPort"
  $env:WEB_BASE_URL = "http://127.0.0.1:$webPort"
  $env:M19_PLAYWRIGHT_MODULE = "D:\\servis-platform\\node_modules\\@playwright\\test\\index.js"
  $env:M19_FORM_TRANSFER_OUTPUT = $evidenceRoot

  $evidence = [ordered]@{
    status = "RUNTIME_READY"
    sourceHead = $sourceHead
    localDiffIdentity = $localDiffIdentity
    api = [ordered]@{ url = "http://127.0.0.1:$apiPort"; pid = $apiProcess.Id; health = $health }
    web = [ordered]@{ url = "http://127.0.0.1:$webPort"; pid = $webProcess.Id; status = "HTTP_READY" }
    database = [ordered]@{ host = "127.0.0.1"; port = $databasePort; name = $databaseName; schema = $databaseSchema; apiRole = $expectedApiRole; workerRole = $expectedWorkerRole; snapshotRole = $expectedSnapshotRole }
  }
  $evidence | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 $runtimeEvidence

  Invoke-Checked "M19 Playwright form-transfer acceptance" "node.exe" @("backend\scripts\m19_form_transfer_acceptance_browser.mjs")
  Write-Output ($evidence | ConvertTo-Json -Depth 8)
} catch {
  if ($apiProcess) { Stop-StartedProcess $apiProcess }
  if ($webProcess) { Stop-StartedProcess $webProcess }
  throw
} finally {
  if (-not $keepRuntime) {
    if ($apiProcess) { Stop-StartedProcess $apiProcess }
    if ($webProcess) { Stop-StartedProcess $webProcess }
    Wait-PortReleased $apiPort
    Wait-PortReleased $webPort
    Update-RuntimeEvidence "CLEANED" @{ absenceReadback = $true }
  } else {
    Update-RuntimeEvidence "RETAINED_FOR_EXPLICIT_OPERATOR_REVIEW" @{ absenceReadback = $false }
  }
}
