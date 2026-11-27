$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$sourceHead = "b4043a22ff7bbdbe173035d475ef1ea7da9f53ca"
$apiPort = 5601
$webPort = 5602
$databasePort = 55463
$databaseName = "m19_copilot"
$databaseSchema = "public"
$backupId = "bkp_1f9d07d2-a9b0-4a1e-905d-51c6b11aa266"
$expectedApiRole = if ($env:M19_EXPECTED_API_ROLE) { $env:M19_EXPECTED_API_ROLE } else { "m19_app" }
$expectedWorkerRole = if ($env:M19_EXPECTED_WORKER_ROLE) { $env:M19_EXPECTED_WORKER_ROLE } else { "m19_worker" }
$expectedSnapshotRole = if ($env:M19_EXPECTED_SNAPSHOT_ROLE) { $env:M19_EXPECTED_SNAPSHOT_ROLE } else { "m19_ro" }
$evidenceRoot = Join-Path $repoRoot "output\m19-isolated-runtime-5601-5602"
$apiStdout = Join-Path $evidenceRoot "api.stdout.log"
$apiStderr = Join-Path $evidenceRoot "api.stderr.log"
$webStdout = Join-Path $evidenceRoot "web.stdout.log"
$webStderr = Join-Path $evidenceRoot "web.stderr.log"
$runtimeEvidence = Join-Path $evidenceRoot "runtime-launch.json"
$apiProcess = $null
$webProcess = $null
$keepRuntime = $false

function Stop-StartedProcess([object]$process) {
  if ($null -ne $process -and -not $process.HasExited) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  }
}

function Invoke-Checked([string]$label, [string]$file, [string[]]$arguments) {
  & $file @arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$label başarısız oldu; exit=$LASTEXITCODE. Dizi durduruldu."
  }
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

try {
  New-Item -ItemType Directory -Force -Path $evidenceRoot | Out-Null

  Set-Location $repoRoot
  if ((git rev-parse HEAD).Trim() -ne $sourceHead) {
    throw "Kaynak HEAD $sourceHead değil."
  }
  git diff --check
  if ($LASTEXITCODE -ne 0) { throw "Mevcut diff whitespace kontrolünden geçmedi." }

  foreach ($port in @($apiPort, $webPort)) {
    if (Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue) {
      throw "Port dolu: $port"
    }
  }

  if ($env:MIGRATION_APPROVAL -ne "APPROVED") {
    throw "Halil onayı yok: MIGRATION_APPROVAL=APPROVED gerekli."
  }
  if ([string]::IsNullOrWhiteSpace($env:MIGRATION_CHANGE_CONTROL_ID)) {
    throw "Gerçek M19 MIGRATION_CHANGE_CONTROL_ID eksik."
  }
  if ($env:MIGRATION_BACKUP_ID -and $env:MIGRATION_BACKUP_ID -ne $backupId) {
    throw "MIGRATION_BACKUP_ID M19 kanonik yedeğiyle eşleşmiyor."
  }

  Assert-DbUrl "API" $env:M19_DB_URL $expectedApiRole
  Assert-DbUrl "WORKER" $env:M19_WORKER_DB_URL $expectedWorkerRole
  Assert-DbUrl "SNAPSHOT" $env:M19_READONLY_DB_URL $expectedSnapshotRole
  if ($env:M19_DB_URL -eq $env:M19_WORKER_DB_URL -or $env:M19_DB_URL -eq $env:M19_READONLY_DB_URL -or $env:M19_WORKER_DB_URL -eq $env:M19_READONLY_DB_URL) {
    throw "API, WORKER ve SNAPSHOT bağlantıları ayrı rol bağlantıları olmalı."
  }

  $trackedDiff = (git diff --binary HEAD | Out-String)
  $runnerSource = Get-Content -Raw (Join-Path $repoRoot "backend\scripts\m19_form_transfer_acceptance_browser.mjs")
  $launcherSource = Get-Content -Raw $PSCommandPath
  $identityBytes = [Text.Encoding]::UTF8.GetBytes($trackedDiff + "`n--M19_RUNNER--`n" + $runnerSource + "`n--M19_LAUNCHER--`n" + $launcherSource)
  $identityHash = [Security.Cryptography.SHA256]::Create().ComputeHash($identityBytes)
  $localDiffIdentity = ([BitConverter]::ToString($identityHash)).Replace("-", "").ToLowerInvariant()

  $env:DATABASE_URL = $env:M19_DB_URL
  $env:WORKER_DATABASE_URL = $env:M19_WORKER_DB_URL
  $env:SEFERPAKT_DATABASE_MODE = "isolated"
  $env:MIGRATION_BACKUP_ID = $backupId

  Invoke-Checked "migration status" "npm.cmd" @("--prefix", "backend", "run", "prisma:migrate:status")
  Invoke-Checked "canonical isolated migration" "npm.cmd" @("--prefix", "backend", "run", "prisma:migrate:deploy")

  $env:SEFERPAKT_ALLOW_ISOLATED_SEED = "1"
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
  $keepRuntime = $true
  Write-Output ($evidence | ConvertTo-Json -Depth 8)
} catch {
  if ($apiProcess) { Stop-StartedProcess $apiProcess }
  if ($webProcess) { Stop-StartedProcess $webProcess }
  throw
} finally {
  if (-not $keepRuntime) {
    if ($apiProcess) { Stop-StartedProcess $apiProcess }
    if ($webProcess) { Stop-StartedProcess $webProcess }
  }
}
