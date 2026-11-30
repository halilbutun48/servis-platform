[CmdletBinding()]
param(
  [string]$ApiImage,
  [string]$FrontendImage,
  [string]$EnvFile,
  [string]$ProjectName = "seferpakt",
  [string]$ApiContainerName = "seferpakt-api",
  [string]$FrontendContainerName = "seferpakt-frontend",
  [string]$DatabaseContainerName = "seferpakt-db-1",
  [string]$ApiBaseUrl = "http://localhost:3300",
  [string]$FrontendBaseUrl = "http://localhost:5273",
  [string]$PublicBaseUrl = "",
  [string]$ProductSourceHead = "",
  [int]$HealthTimeoutSec = 120,
  [switch]$DryRun,
  [switch]$FinalizePreviousContainers,
  [switch]$RoleAccessVerified
)

$ErrorActionPreference = "Stop"
$projectName = $ProjectName
$composeRelativePath = "infra/docker-compose.clean-demo.yml"
$lifecycleLabel = "canonical-compose-v1"
$stableApiName = $ApiContainerName
$stableFrontendName = $FrontendContainerName
$databaseName = $DatabaseContainerName
$legacyApiPrefix = "seferpakt-clean-demo-api-"
$legacyFrontendPrefix = "seferpakt-frontend-"
$repoRoot = Split-Path -Parent $PSScriptRoot
$composePath = Join-Path $repoRoot $composeRelativePath

function Invoke-DockerCommand {
  param([Parameter(Mandatory)][string[]]$Arguments)
  if ($DryRun) {
    Write-Host ("DRY-RUN docker " + ($Arguments -join " "))
    return ""
  }
  # Compose writes normal lifecycle progress to stderr. Do not let the
  # repository-wide Stop preference treat a successful "Running/Started"
  # status line as a deployment exception; the native exit code is the
  # authoritative result.
  $previousErrorActionPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = "Continue"
    $result = & docker @Arguments 2>&1
    $exitCode = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previousErrorActionPreference
  }
  if ($exitCode -ne 0) {
    throw "docker $($Arguments -join ' ') failed: $($result -join [Environment]::NewLine)"
  }
  return ($result -join [Environment]::NewLine)
}

function Invoke-ComposeCommand {
  param([Parameter(Mandatory)][string[]]$Arguments)
  # Canonical command form: docker compose -p seferpakt --profile routing -f infra/docker-compose.clean-demo.yml
  $base = @("compose", "-p", $projectName, "--profile", "routing", "-f", $composePath)
  if (-not [string]::IsNullOrWhiteSpace($resolvedEnvFile)) {
    $base += @("--env-file", $resolvedEnvFile)
  }
  return Invoke-DockerCommand -Arguments ($base + $Arguments)
}

function Get-ContainerNames {
  if ($DryRun) { return @() }
  $names = & docker ps -a --format "{{.Names}}"
  if ($LASTEXITCODE -ne 0) { throw "docker container listing failed" }
  return @($names | Where-Object { $_ })
}

function Get-DockerResourceInventory {
  if ($DryRun) {
    return [ordered]@{
      containers = $null
      images = $null
      volumes = $null
      networks = $null
      buildCache = $null
      mode = "dry-run"
    }
  }

  function Get-Count {
    param([Parameter(Mandatory)][string[]]$Arguments)
    $items = @(& docker @Arguments 2>$null)
    if ($LASTEXITCODE -ne 0) { return $null }
    return @($items | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) }).Count
  }

  $buildCache = $null
  try {
    $rows = @(& docker system df --format "{{json .}}" 2>$null)
    if ($LASTEXITCODE -eq 0) {
      $cache = @($rows | ForEach-Object {
        try { $_ | ConvertFrom-Json } catch { $null }
      } | Where-Object { $_ -and [string]$_.Type -match "Build Cache" })
      if ($cache.Count -eq 1) { $buildCache = [int]$cache[0].TotalCount }
    }
  } catch {
    $buildCache = $null
  }

  return [ordered]@{
    containers = Get-Count @("ps", "-aq")
    images = Get-Count @("images", "-q")
    volumes = Get-Count @("volume", "ls", "-q")
    networks = Get-Count @("network", "ls", "-q")
    buildCache = $buildCache
    mode = "read-only"
  }
}

function Get-DockerInventoryDelta {
  param(
    [Parameter(Mandatory)]$Before,
    [Parameter(Mandatory)]$After
  )
  $delta = [ordered]@{}
  foreach ($key in @("containers", "images", "volumes", "networks", "buildCache")) {
    if ($null -ne $Before[$key] -and $null -ne $After[$key]) {
      $delta[$key] = [int]$After[$key] - [int]$Before[$key]
    }
  }
  return $delta
}

function Get-PositiveDockerInventoryGrowth {
  param([Parameter(Mandatory)]$Delta)
  $growth = [ordered]@{}
  foreach ($entry in $Delta.GetEnumerator()) {
    if ([int]$entry.Value -gt 0) { $growth[$entry.Key] = [int]$entry.Value }
  }
  return $growth
}

function Get-ContainerInspection {
  param([Parameter(Mandatory)][string]$Name)
  if ($DryRun) { return $null }
  $raw = & docker inspect $Name 2>&1
  if ($LASTEXITCODE -ne 0) { return $null }
  return ($raw -join "") | ConvertFrom-Json | Select-Object -First 1
}

function Get-ContainerByExactName {
  param([Parameter(Mandatory)][string]$Name)
  if ($DryRun) { return $null }
  if ((Get-ContainerNames) -notcontains $Name) { return $null }
  return Get-ContainerInspection -Name $Name
}

function Get-ActiveNamesByPrefix {
  param([Parameter(Mandatory)][string]$Prefix)
  if ($DryRun) { return @() }
  return @((Get-ContainerNames | Where-Object { $_.StartsWith($Prefix) -and $_ -ne $stableFrontendName }) | Where-Object {
    $inspection = Get-ContainerInspection -Name $_
    $inspection -and $inspection.State.Running -eq $true
  })
}

function Get-ImageReference {
  param([Parameter(Mandatory)]$Inspection)
  if ($null -eq $Inspection) { return $null }
  return [string]$Inspection.Config.Image
}

function Get-ImageSourceHead {
  param([Parameter(Mandatory)][string]$Image)
  if ($DryRun) { return $null }
  $raw = & docker image inspect $Image --format '{{json .Config.Labels}}' 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Unable to inspect image provenance: $Image" }
  try { $labels = ($raw -join "") | ConvertFrom-Json } catch { throw "Image provenance is not valid JSON: $Image" }
  $revision = [string]$labels.'org.opencontainers.image.revision'
  if ([string]::IsNullOrWhiteSpace($revision)) {
    throw "Image $Image has no org.opencontainers.image.revision; refusing identity-less deployment/rollback."
  }
  return $revision.Trim()
}

function Assert-ImageSourceMatchesHead {
  param(
    [Parameter(Mandatory)][string]$Image,
    [Parameter(Mandatory)][string]$ExpectedHead
  )
  $imageHead = Get-ImageSourceHead -Image $Image
  $expected = $ExpectedHead.Trim().ToLowerInvariant()
  $actual = $imageHead.Trim().ToLowerInvariant()
  if (-not $actual.StartsWith($expected) -and -not $expected.StartsWith($actual)) {
    throw "Image/source identity mismatch for ${Image}: image=$imageHead, source=$ExpectedHead."
  }
  return $imageHead
}

function Assert-RunningContainerImageIdentity {
  param([Parameter(Mandatory)]$Inspection)
  if ($DryRun -or $null -eq $Inspection) { return }
  $image = Get-ImageReference -Inspection $Inspection
  $imageHead = Get-ImageSourceHead -Image $image
  $containerHead = [string]$Inspection.Config.Labels.'com.seferpakt.source-head'
  if ([string]::IsNullOrWhiteSpace($containerHead)) {
    throw "Running container $($Inspection.Name) has no source-head label."
  }
  $actual = $imageHead.Trim().ToLowerInvariant()
  $label = $containerHead.Trim().ToLowerInvariant()
  if (-not $label.StartsWith($actual) -and -not $actual.StartsWith($label)) {
    throw "Running container $($Inspection.Name) source-head does not match its image: label=$containerHead, image=$imageHead."
  }
}

function Assert-LegacyFallbackContainerIdentity {
  param(
    [Parameter(Mandatory)]$Inspection,
    [Parameter(Mandatory)][string]$ExpectedSourceHead
  )
  if ($DryRun -or $null -eq $Inspection) { return }
  if (-not $Inspection.State.Running) {
    throw "Legacy rollback container $($Inspection.Name) is not running."
  }
  Assert-RunningContainerImageIdentity -Inspection $Inspection
  $imageHead = Get-ImageSourceHead -Image (Get-ImageReference -Inspection $Inspection)
  $expected = $ExpectedSourceHead.Trim().ToLowerInvariant()
  $actual = $imageHead.Trim().ToLowerInvariant()
  if ([string]::IsNullOrWhiteSpace($expected) -or
      (-not $actual.StartsWith($expected) -and -not $expected.StartsWith($actual))) {
    throw "Legacy rollback source identity mismatch for $($Inspection.Name): expected=$ExpectedSourceHead, image=$imageHead."
  }
}

function Assert-ImageExists {
  param([Parameter(Mandatory)][string]$Image)
  if ($DryRun) { return }
  & docker image inspect $Image *> $null
  if ($LASTEXITCODE -ne 0) { throw "Rollback/deployment image is not available locally: $Image" }
}

function Get-PublicAccessHeaders {
  # Operator contract: provide either the short-lived Cloudflare Access service
  # token pair or an authenticated browser Cookie through process environment.
  # Values are consumed in memory only, never echoed, serialized or included in
  # the deployment summary. The caller owns creation, expiry and removal.
  $clientId = [string]$env:SEFERPAKT_PUBLIC_ACCESS_CLIENT_ID
  $clientSecret = [string]$env:SEFERPAKT_PUBLIC_ACCESS_CLIENT_SECRET
  $cookie = [string]$env:SEFERPAKT_PUBLIC_ACCESS_COOKIE
  if ((-not [string]::IsNullOrWhiteSpace($clientId)) -xor (-not [string]::IsNullOrWhiteSpace($clientSecret))) {
    throw "PUBLIC_ACCESS_AUTH_INCOMPLETE: set both secure Cloudflare Access service-token variables or neither."
  }
  if (-not [string]::IsNullOrWhiteSpace($clientId)) {
    return [pscustomobject]@{
      headers = @{
        "CF-Access-Client-Id" = $clientId
        "CF-Access-Client-Secret" = $clientSecret
      }
      mode = "cloudflare-access-service-token"
    }
  }
  if (-not [string]::IsNullOrWhiteSpace($cookie)) {
    return [pscustomobject]@{
      headers = @{ Cookie = $cookie }
      mode = "authenticated-browser-cookie"
    }
  }
  return [pscustomobject]@{ headers = @{}; mode = "unauthenticated" }
}

function Invoke-CanonicalWebRequest {
  param(
    [Parameter(Mandatory)][string]$Url,
    [Parameter(Mandatory)][hashtable]$Headers,
    [int]$TimeoutSec = 20
  )
  $request = @{
    Uri = $Url
    UseBasicParsing = $true
    TimeoutSec = $TimeoutSec
  }
  if ($Headers.Count -gt 0) { $request.Headers = $Headers }
  return Invoke-WebRequest @request
}

function Assert-PublicAccessProbe {
  param(
    [Parameter(Mandatory)][string]$BaseUrl,
    [Parameter(Mandatory)][hashtable]$Headers
  )
  $url = $BaseUrl.TrimEnd("/") + "/health"
  try {
    $response = Invoke-CanonicalWebRequest -Url $url -Headers $Headers -TimeoutSec 20
    $content = [string]$response.Content
    try { $json = $content | ConvertFrom-Json } catch {
      if ($content -match "(?is)<html|cloudflare\s+access|access\s+login|one-time\s+pin") {
        throw "PUBLIC_ACCESS_AUTH_REQUIRED: public endpoint returned Access HTML; provide an authenticated browser session or approved Access service identity."
      }
      throw "PUBLIC_HEALTH_NOT_JSON: public endpoint did not return JSON."
    }
    if ([int]$response.StatusCode -ne 200 -or $json.ok -ne $true -or $json.dbOk -ne $true) {
      throw "PUBLIC_HEALTH_NOT_HEALTHY: authenticated public /health did not return ok=true and dbOk=true."
    }
    return [pscustomobject]@{ status = [int]$response.StatusCode; body = $json }
  } catch {
    if ($_.Exception.Message -match "PUBLIC_ACCESS_AUTH_REQUIRED|PUBLIC_HEALTH_NOT_JSON|PUBLIC_HEALTH_NOT_HEALTHY") { throw }
    throw "PUBLIC_ACCESS_PROBE_FAILED: $($_.Exception.Message)"
  }
}

function Assert-StableContainerOwnership {
  param(
    [AllowNull()]$Inspection,
    [Parameter(Mandatory)][string]$Service,
    [Parameter(Mandatory)][string]$Name
  )
  if ($null -eq $Inspection) { return }
  $labels = $Inspection.Config.Labels
  if ($labels.'com.docker.compose.project' -ne $projectName -or
      $labels.'com.docker.compose.service' -ne $Service -or
      $labels.'com.seferpakt.lifecycle' -ne $lifecycleLabel) {
    throw "Stable container $Name exists but is not owned by canonical Compose lifecycle; refusing takeover."
  }
}

function Remove-StableContainerForReplacement {
  param(
    [Parameter(Mandatory)][string]$Name,
    [Parameter(Mandatory)][string]$Service
  )
  $inspection = Get-ContainerByExactName -Name $Name
  if ($null -eq $inspection) { return }
  Assert-StableContainerOwnership -Inspection $inspection -Service $Service -Name $Name
  if ($inspection.State.Running) {
    Invoke-DockerCommand -Arguments @("stop", $Name) | Out-Null
    $inspection = Get-ContainerInspection -Name $Name
  }
  if ($null -ne $inspection -and @($inspection.Mounts | Where-Object { $_ }).Count -gt 0) {
    throw "Stable $Service container $Name has mounts; refusing replacement."
  }
  if ((Get-ContainerNames) -contains $Name) {
    Invoke-DockerCommand -Arguments @("rm", $Name) | Out-Null
  }
}

function Remove-FailedReplacementContainers {
  if ($DryRun) { return }
  foreach ($name in Get-ContainerNames) {
    $inspection = Get-ContainerInspection -Name $name
    if ($null -eq $inspection) { continue }
    $labels = $inspection.Config.Labels
    $replacedName = [string]$labels.'com.docker.compose.replace'
    $isCurrentAttempt = ($labels.'com.docker.compose.project' -eq $projectName) -and ($labels.'com.seferpakt.source-head' -eq $sourceHead) -and ($replacedName -in @($stableApiName, $stableFrontendName))
    if ($isCurrentAttempt -and -not $inspection.State.Running -and @($inspection.Mounts | Where-Object { $_ }).Count -eq 0) {
      Invoke-DockerCommand -Arguments @("rm", $name) | Out-Null
    }
  }
}

function Wait-HttpJson {
  param(
    [Parameter(Mandatory)][string]$Url,
    [Parameter(Mandatory)][scriptblock]$Accept,
    [Parameter(Mandatory)][string]$Description,
    [hashtable]$Headers = @{}
  )
  $deadline = (Get-Date).AddSeconds($HealthTimeoutSec)
  $lastError = "not attempted"
  do {
    try {
      $response = Invoke-CanonicalWebRequest -Url $Url -Headers $Headers -TimeoutSec 10
      $json = $response.Content | ConvertFrom-Json
      if (& $Accept $response $json) {
        return [pscustomobject]@{ status = [int]$response.StatusCode; body = $json }
      }
      $lastError = "HTTP $($response.StatusCode) returned an unexpected body"
    } catch {
      $lastError = $_.Exception.Message
    }
    if (-not $DryRun) { Start-Sleep -Seconds 2 }
  } while ((Get-Date) -lt $deadline)
  throw "$Description did not become healthy: $lastError"
}

function Get-AssetFingerprint {
  param(
    [Parameter(Mandatory)][string]$BaseUrl,
    [hashtable]$Headers = @{}
  )
  $page = Invoke-CanonicalWebRequest -Url ($BaseUrl.TrimEnd("/") + "/") -Headers $Headers -TimeoutSec 20
  $matches = [regex]::Matches($page.Content, '(?:src|href)=["'']([^"'']+\.js)["'']')
  $asset = $matches |
    ForEach-Object { $_.Groups[1].Value } |
    Where-Object { $_ -match '^/?assets/index-[^/]+\.js$' } |
    Select-Object -First 1
  if (-not $asset) { throw "No frontend JavaScript asset fingerprint found at $BaseUrl" }
  return [pscustomobject]@{ url = $BaseUrl; asset = $asset; status = [int]$page.StatusCode }
}

function Assert-FrontendAssetGraph {
  param(
    [Parameter(Mandatory)][string]$BaseUrl,
    [hashtable]$Headers = @{}
  )
  $fingerprint = Get-AssetFingerprint -BaseUrl $BaseUrl -Headers $Headers
  $entryUrl = $BaseUrl.TrimEnd("/") + "/" + $fingerprint.asset.TrimStart("/")
  $entry = Invoke-CanonicalWebRequest -Url $entryUrl -Headers $Headers -TimeoutSec 20
  if ([int]$entry.StatusCode -ne 200 -or $entry.Content -match "(?is)^\s*<!doctype\s+html") {
    throw "Frontend entry asset is not JavaScript at $entryUrl"
  }

  $entryUri = [Uri]$entryUrl
  $references = [regex]::Matches($entry.Content, 'import\(["'']([^"'']+\.js)["'']\)') |
    ForEach-Object { $_.Groups[1].Value } |
    Sort-Object -Unique
  $checked = @()
  foreach ($reference in $references) {
    $assetUri = ([Uri]::new($entryUri, $reference)).AbsoluteUri
    $assetResponse = Invoke-CanonicalWebRequest -Url $assetUri -Headers $Headers -TimeoutSec 20
    if ([int]$assetResponse.StatusCode -ne 200 -or $assetResponse.Content -match "(?is)^\s*<!doctype\s+html") {
      throw "Frontend dynamic asset is missing or served as HTML: $assetUri"
    }
    $checked += $assetUri
  }
  return [pscustomobject]@{
    entry = $fingerprint.asset
    dynamicAssetCount = $checked.Count
    pass = $true
  }
}

function Get-CanonicalContainerSummary {
  $names = @($stableApiName, $stableFrontendName, $databaseName, "${projectName}-redis-1", "${projectName}-osrm-1", "${projectName}-solver-1")
  if ($DryRun) { return @($names | ForEach-Object { [pscustomobject]@{ name = $_; present = "DRY_RUN" } }) }
  return @($names | ForEach-Object {
    $inspection = Get-ContainerInspection -Name $_
    [pscustomobject]@{
      name = $_
      present = $null -ne $inspection
      running = $null -ne $inspection -and $inspection.State.Running -eq $true
      image = if ($inspection) { Get-ImageReference -Inspection $inspection } else { $null }
      id = if ($inspection) { $inspection.Id.Substring(0, 12) } else { $null }
    }
  })
}

function Assert-CanonicalDatabaseConfig {
  param([Parameter(Mandatory)][hashtable]$RuntimeEnv)
  if ([string]$RuntimeEnv["SEFERPAKT_DATABASE_MODE"] -ne "canonical_demo") {
    throw "Canonical runtime database mode is not canonical_demo; refusing deployment."
  }
  foreach ($key in @("DATABASE_URL", "WORKER_DATABASE_URL")) {
    $value = [string]$RuntimeEnv[$key]
    if ([string]::IsNullOrWhiteSpace($value)) { throw "Canonical runtime is missing $key; refusing deployment." }
    try { $uri = [Uri]$value } catch { throw "Canonical runtime $key is not a valid database URL; refusing deployment." }
    if ($uri.AbsolutePath.Trim("/") -ne "seferpakt_clean_demo") {
      throw "Canonical runtime $key does not target seferpakt_clean_demo; refusing deployment."
    }
  }
}

if (-not (Test-Path -LiteralPath $composePath)) { throw "Canonical Compose file not found: $composePath" }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "docker is required" }
if ([string]::IsNullOrWhiteSpace($PublicBaseUrl)) {
  throw "PublicBaseUrl is required for canonical replacement; no historical public tunnel default is permitted."
}

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
  $dbInspection = Get-ContainerByExactName -Name $databaseName
  if ($dbInspection) {
    $EnvFile = $dbInspection.Config.Labels.'com.docker.compose.project.environment_file'
  }
}
$resolvedEnvFile = $null
if (-not [string]::IsNullOrWhiteSpace($EnvFile)) {
  $resolvedEnvFile = if ([IO.Path]::IsPathRooted($EnvFile)) { $EnvFile } else { Join-Path $repoRoot $EnvFile }
  if (-not (Test-Path -LiteralPath $resolvedEnvFile)) { throw "Canonical Compose environment file not found: $resolvedEnvFile" }
  $runtimeEnv = @{}
  foreach ($line in Get-Content -LiteralPath $resolvedEnvFile) {
    if ($line -match '^\s*(DATABASE_URL|WORKER_DATABASE_URL|SEFERPAKT_DATABASE_MODE)\s*=\s*(.*?)\s*$') {
      $runtimeEnv[$Matches[1]] = $Matches[2].Trim().Trim('"')
    }
  }
  Assert-CanonicalDatabaseConfig -RuntimeEnv $runtimeEnv
} else {
  # Existing canonical containers may have been created from process-injected secrets
  # rather than a persisted env file. Reuse only those exact runtime values in memory.
  # Prefer the stable canonical API container. Older deployments used a
  # versioned name, but the fixed Compose project must be able to redeploy
  # without requiring a persisted env file or a legacy container.
  $runtimeApi = Get-ContainerByExactName -Name $stableApiName
  if (-not $runtimeApi) {
    $runtimeApi = Get-ContainerByExactName -Name "seferpakt-clean-demo-api-cont233-finance-semantic-v4"
  }
  if (-not $runtimeApi) {
    $runtimeApi = Get-ActiveNamesByPrefix -Prefix $legacyApiPrefix | Select-Object -First 1 | ForEach-Object { Get-ContainerInspection -Name $_ }
  }
  if (-not $runtimeApi) { throw "No canonical runtime env file or active API container was available to recover required Compose secrets." }
  $runtimeEnv = @{}
  foreach ($entry in @($runtimeApi.Config.Env)) {
    $parts = $entry -split "=", 2
    if ($parts.Count -eq 2) { $runtimeEnv[$parts[0]] = $parts[1] }
  }
  if (-not $runtimeEnv.DATABASE_URL -or -not $runtimeEnv.WORKER_DATABASE_URL) {
    throw "Canonical API container did not expose both required database runtime values; refusing deployment."
  }
  Assert-CanonicalDatabaseConfig -RuntimeEnv $runtimeEnv
  $env:CLEAN_DEMO_APP_DATABASE_URL = $runtimeEnv.DATABASE_URL
  $env:CLEAN_DEMO_WORKER_DATABASE_URL = $runtimeEnv.WORKER_DATABASE_URL
}

function Get-HostPort {
  param(
    [Parameter(Mandatory)]$Inspection,
    [Parameter(Mandatory)][string]$ContainerPort
  )
  $portsProperty = $Inspection.NetworkSettings.Ports.PSObject.Properties[$ContainerPort]
  $bindings = if ($portsProperty) { $portsProperty.Value } else { $null }
  $hostPorts = @($bindings | ForEach-Object { [string]$_.HostPort } | Where-Object { $_ } | Sort-Object -Unique)
  if ($null -eq $bindings -or $hostPorts.Count -ne 1) {
    throw "Canonical container $($Inspection.Name) does not have exactly one host binding for $ContainerPort."
  }
  return $hostPorts[0]
}

if (-not $DryRun -and [string]::IsNullOrWhiteSpace($resolvedEnvFile)) {
  $stableApiForRuntime = Get-ContainerByExactName -Name $stableApiName
  $stableFrontendForRuntime = Get-ContainerByExactName -Name $stableFrontendName
  $databaseForRuntime = Get-ContainerByExactName -Name $databaseName
  if (-not $stableApiForRuntime -or -not $stableFrontendForRuntime -or -not $databaseForRuntime) {
    throw "Canonical runtime containers are incomplete; refusing an implicit Compose identity/port reconstruction."
  }
  $apiNetworkNames = @($stableApiForRuntime.NetworkSettings.Networks.PSObject.Properties.Name)
  if ($apiNetworkNames.Count -ne 1) { throw "Canonical API must have exactly one Compose network." }
  $env:CLEAN_DEMO_API_CONTAINER_NAME = $stableApiName
  $env:CLEAN_DEMO_FRONTEND_CONTAINER_NAME = $stableFrontendName
  $env:CLEAN_DEMO_DB_CONTAINER_NAME = $databaseName
  $env:CLEAN_DEMO_API_PORT = Get-HostPort -Inspection $stableApiForRuntime -ContainerPort "3000/tcp"
  $env:CLEAN_DEMO_FRONTEND_PORT = Get-HostPort -Inspection $stableFrontendForRuntime -ContainerPort "80/tcp"
  $env:CLEAN_DEMO_DB_PORT = Get-HostPort -Inspection $databaseForRuntime -ContainerPort "5432/tcp"
  $env:CLEAN_DEMO_NETWORK_NAME = $apiNetworkNames[0]
  $dbMount = @($databaseForRuntime.Mounts | Where-Object { $_.Destination -eq "/var/lib/postgresql/data" })
  if ($dbMount.Count -ne 1 -or [string]::IsNullOrWhiteSpace([string]$dbMount[0].Name)) {
    throw "Canonical DB does not expose exactly one named data volume; refusing deployment."
  }
  $env:CLEAN_DEMO_DB_VOLUME_NAME = [string]$dbMount[0].Name
  $env:CLEAN_DEMO_SCOPE = [string]$stableApiForRuntime.Config.Labels.'com.seferpakt.scope'
  $env:CLEAN_DEMO_OWNER = [string]$stableApiForRuntime.Config.Labels.'com.seferpakt.owner'
  $env:CLEAN_DEMO_RETENTION = [string]$stableApiForRuntime.Config.Labels.'com.seferpakt.retention'
  if ([string]::IsNullOrWhiteSpace($env:CLEAN_DEMO_SCOPE) -or [string]::IsNullOrWhiteSpace($env:CLEAN_DEMO_OWNER) -or [string]::IsNullOrWhiteSpace($env:CLEAN_DEMO_RETENTION)) {
    throw "Canonical API lifecycle labels are incomplete; refusing deployment."
  }
}

$deploymentSourceHead = (& git -C $repoRoot rev-parse HEAD 2>$null).Trim()
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($deploymentSourceHead)) {
  throw "Current source HEAD could not be resolved; refusing deployment."
}
$productSourceHead = $ProductSourceHead.Trim()
if ([string]::IsNullOrWhiteSpace($productSourceHead)) {
  $productSourceHead = ([string]$env:CLEAN_DEMO_PRODUCT_SOURCE_HEAD).Trim()
}
if ([string]::IsNullOrWhiteSpace($productSourceHead)) {
  $productSourceHead = $deploymentSourceHead
}
$sourceHead = $productSourceHead
$oldSourceHeadEnv = $env:CLEAN_DEMO_SOURCE_HEAD
$publicAccess = Get-PublicAccessHeaders
Assert-PublicAccessProbe -BaseUrl $PublicBaseUrl -Headers $publicAccess.headers | Out-Null
$env:CLEAN_DEMO_SOURCE_HEAD = $sourceHead
$resourceInventoryBefore = Get-DockerResourceInventory
$resourceInventoryAfter = $null
$resourceInventoryDelta = [ordered]@{}
$unexplainedResourceGrowth = [ordered]@{}

$mutex = [Threading.Mutex]::new($false, "Global\SeferPaktCanonicalComposeDeploy")
if (-not $mutex.WaitOne(0)) { throw "Another canonical API/frontend deployment is already running." }

$oldApiEnv = $env:CLEAN_DEMO_API_IMAGE
$oldFrontendEnv = $env:CLEAN_DEMO_FRONTEND_IMAGE
$oldAppDatabaseEnv = $env:CLEAN_DEMO_APP_DATABASE_URL
$oldWorkerDatabaseEnv = $env:CLEAN_DEMO_WORKER_DATABASE_URL
$oldApiContainers = @()
$oldFrontendContainers = @()
$previousApiImage = $null
$previousFrontendImage = $null
$previousApiSourceHead = $null
$previousFrontendSourceHead = $null
$deploymentSucceeded = $false

try {
  $serviceText = Invoke-ComposeCommand -Arguments @("config", "--services")
  $services = @($serviceText -split "\r?\n" | Where-Object { $_ } | Sort-Object)
  $expectedServices = @("api", "db", "frontend", "osrm", "redis", "solver") | Sort-Object
  if ((Compare-Object -ReferenceObject $expectedServices -DifferenceObject $services).Count -gt 0) {
    throw "Canonical Compose service set changed unexpectedly: $($services -join ', ')"
  }

  $stableApi = Get-ContainerByExactName -Name $stableApiName
  $stableFrontend = Get-ContainerByExactName -Name $stableFrontendName
  Assert-StableContainerOwnership -Inspection $stableApi -Service "api" -Name $stableApiName
  Assert-StableContainerOwnership -Inspection $stableFrontend -Service "frontend" -Name $stableFrontendName

  if ($stableApi) { $previousApiImage = Get-ImageReference -Inspection $stableApi }
  if ($stableFrontend) { $previousFrontendImage = Get-ImageReference -Inspection $stableFrontend }
  if ($previousApiImage) { $previousApiSourceHead = Get-ImageSourceHead -Image $previousApiImage }
  if ($previousFrontendImage) { $previousFrontendSourceHead = Get-ImageSourceHead -Image $previousFrontendImage }
  if ($previousApiSourceHead -and $previousFrontendSourceHead -and
      $previousApiSourceHead.Trim().ToLowerInvariant() -ne $previousFrontendSourceHead.Trim().ToLowerInvariant()) {
    throw "Previous canonical API/frontend images do not share one source identity; refusing replacement."
  }

  $oldApiContainers = @(Get-ActiveNamesByPrefix -Prefix $legacyApiPrefix)
  $oldFrontendContainers = @(Get-ActiveNamesByPrefix -Prefix $legacyFrontendPrefix)
  if (-not $stableApi -and $oldApiContainers.Count -ne 1) {
    throw "Stable API is absent and exactly one active legacy API container is required for safe cutover; found $($oldApiContainers.Count)."
  }
  if (-not $stableFrontend -and $oldFrontendContainers.Count -ne 1) {
    throw "Stable frontend is absent and exactly one active legacy frontend container is required for safe cutover; found $($oldFrontendContainers.Count)."
  }

  if (-not $stableApi -and $oldApiContainers.Count -eq 1) {
    $legacyApiInspection = Get-ContainerInspection -Name $oldApiContainers[0]
    $previousApiImage = Get-ImageReference -Inspection $legacyApiInspection
    $previousApiSourceHead = Get-ImageSourceHead -Image $previousApiImage
  }
  if (-not $stableFrontend -and $oldFrontendContainers.Count -eq 1) {
    $legacyFrontendInspection = Get-ContainerInspection -Name $oldFrontendContainers[0]
    $previousFrontendImage = Get-ImageReference -Inspection $legacyFrontendInspection
    $previousFrontendSourceHead = Get-ImageSourceHead -Image $previousFrontendImage
  }

  if ([string]::IsNullOrWhiteSpace($ApiImage)) {
    $ApiImage = if ($stableApi) { $previousApiImage } else { Get-ImageReference -Inspection (Get-ContainerInspection -Name $oldApiContainers[0]) }
  }
  if ([string]::IsNullOrWhiteSpace($FrontendImage)) {
    $FrontendImage = if ($stableFrontend) { $previousFrontendImage } else { Get-ImageReference -Inspection (Get-ContainerInspection -Name $oldFrontendContainers[0]) }
  }
  Assert-ImageExists -Image $ApiImage
  Assert-ImageExists -Image $FrontendImage
  Assert-ImageSourceMatchesHead -Image $ApiImage -ExpectedHead $productSourceHead | Out-Null
  Assert-ImageSourceMatchesHead -Image $FrontendImage -ExpectedHead $productSourceHead | Out-Null

  $env:CLEAN_DEMO_API_IMAGE = $ApiImage
  $env:CLEAN_DEMO_FRONTEND_IMAGE = $FrontendImage

  if (-not $stableApi -and -not $DryRun) {
    Invoke-DockerCommand -Arguments @("stop", $oldFrontendContainers[0]) | Out-Null
    Invoke-DockerCommand -Arguments @("stop", $oldApiContainers[0]) | Out-Null
  }

  Remove-StableContainerForReplacement -Name $stableApiName -Service "api"
  Invoke-ComposeCommand -Arguments @("up", "-d", "--no-build", "--no-deps", "api") | Out-Null
  $localApiHealth = Wait-HttpJson -Url ($ApiBaseUrl.TrimEnd("/") + "/health") -Description "local API health" -Accept {
    param($response, $json) $response.StatusCode -eq 200 -and $json.ok -eq $true -and $json.dbOk -eq $true
  }

  Remove-StableContainerForReplacement -Name $stableFrontendName -Service "frontend"
  Invoke-ComposeCommand -Arguments @("up", "-d", "--no-build", "--no-deps", "frontend") | Out-Null
  $localFrontendHealth = Wait-HttpJson -Url ($FrontendBaseUrl.TrimEnd("/") + "/health") -Description "local frontend health" -Accept {
    param($response, $json) $response.StatusCode -eq 200 -and $json.ok -eq $true
  }
  Assert-RunningContainerImageIdentity -Inspection (Get-ContainerByExactName -Name $stableApiName)
  Assert-RunningContainerImageIdentity -Inspection (Get-ContainerByExactName -Name $stableFrontendName)

  $publicHealth = Wait-HttpJson -Url ($PublicBaseUrl.TrimEnd("/") + "/health") -Headers $publicAccess.headers -Description "public health" -Accept {
    param($response, $json) $response.StatusCode -eq 200 -and ($json.ok -eq $true -or $json.dbOk -eq $true)
  }
  $localAsset = Get-AssetFingerprint -BaseUrl $FrontendBaseUrl
  $publicAsset = Get-AssetFingerprint -BaseUrl $PublicBaseUrl -Headers $publicAccess.headers
  if ($localAsset.asset -ne $publicAsset.asset) {
    throw "Local/public frontend asset mismatch: local=$($localAsset.asset), public=$($publicAsset.asset)"
  }
  $localAssetGraph = Assert-FrontendAssetGraph -BaseUrl $FrontendBaseUrl
  $publicAssetGraph = Assert-FrontendAssetGraph -BaseUrl $PublicBaseUrl -Headers $publicAccess.headers
  if (-not $localAssetGraph.pass -or -not $publicAssetGraph.pass -or
      $localAssetGraph.dynamicAssetCount -ne $publicAssetGraph.dynamicAssetCount) {
    throw "Frontend asset graph mismatch: local=$($localAssetGraph.entry)/$($localAssetGraph.dynamicAssetCount), public=$($publicAssetGraph.entry)/$($publicAssetGraph.dynamicAssetCount)"
  }

  $resourceInventoryAfter = Get-DockerResourceInventory
  $resourceInventoryDelta = Get-DockerInventoryDelta -Before $resourceInventoryBefore -After $resourceInventoryAfter
  $unexplainedResourceGrowth = Get-PositiveDockerInventoryGrowth -Delta $resourceInventoryDelta
  if ($unexplainedResourceGrowth.Count -gt 0) {
    throw "Unexplained Docker resource growth detected: $($unexplainedResourceGrowth | ConvertTo-Json -Compress)"
  }

  $deploymentSucceeded = $true
  $summary = [ordered]@{
    project = $projectName
    compose = $composeRelativePath
    envFile = $resolvedEnvFile
    apiImage = $ApiImage
    frontendImage = $FrontendImage
     deploymentSourceHead = $deploymentSourceHead
     productSourceHead = $productSourceHead
    previousApiImage = $previousApiImage
    previousFrontendImage = $previousFrontendImage
    localApiHealth = @{ status = $localApiHealth.status; dbOk = [bool]$localApiHealth.body.dbOk }
    localFrontendHealth = @{ status = $localFrontendHealth.status; ok = [bool]$localFrontendHealth.body.ok }
     publicAccess = $publicAccess.mode
     publicHealth = @{ status = $publicHealth.status; dbOk = if ($null -ne $publicHealth.body.dbOk) { [bool]$publicHealth.body.dbOk } else { $null }; ok = if ($null -ne $publicHealth.body.ok) { [bool]$publicHealth.body.ok } else { $null } }
    localPublicAssetParity = @{ local = $localAsset.asset; public = $publicAsset.asset; pass = $true }
    frontendAssetGraph = @{
      local = $localAssetGraph
      public = $publicAssetGraph
      pass = $localAssetGraph.pass -and $publicAssetGraph.pass -and $localAssetGraph.dynamicAssetCount -eq $publicAssetGraph.dynamicAssetCount
    }
    resourceInventoryBefore = $resourceInventoryBefore
    resourceInventoryAfter = $resourceInventoryAfter
    resourceInventoryDelta = $resourceInventoryDelta
    unexplainedResourceGrowth = $unexplainedResourceGrowth
    resourceGrowthStatus = if ($unexplainedResourceGrowth.Count -eq 0) { "PASS" } else { "NOT_PROVEN" }
    roleAccess = if ($RoleAccessVerified) { "VERIFIED_BY_CALLER" } else { "REQUIRES_REAL_CHROMIUM_SMOKE_BEFORE_FINALIZE" }
    previousContainersRetained = @($oldApiContainers + $oldFrontendContainers)
    canonicalContainers = Get-CanonicalContainerSummary
    destructiveCleanup = "NOT_PERFORMED"
  }
  $summary | ConvertTo-Json -Depth 8

  if ($FinalizePreviousContainers) {
    if (-not $RoleAccessVerified) { throw "Refusing to remove previous containers without -RoleAccessVerified." }
    foreach ($name in @($oldApiContainers + $oldFrontendContainers)) {
      if ($name -and (Get-ContainerNames) -contains $name) {
        $inspection = Get-ContainerInspection -Name $name
        if ($inspection.State.Running) { throw "Previous container is still running; refusing cleanup: $name" }
        Invoke-DockerCommand -Arguments @("rm", $name) | Out-Null
      }
    }
  }
} catch {
  $deploymentFailure = $_.Exception.Message
  if (-not $deploymentSucceeded -and -not $DryRun) {
    try {
      Remove-FailedReplacementContainers
      Remove-StableContainerForReplacement -Name $stableApiName -Service "api"
      Remove-StableContainerForReplacement -Name $stableFrontendName -Service "frontend"
      $stableApiNow = Get-ContainerByExactName -Name $stableApiName
      $stableFrontendNow = Get-ContainerByExactName -Name $stableFrontendName
      if ($stableApiNow -and $stableApiNow.State.Running) { Invoke-DockerCommand -Arguments @("stop", $stableApiName) | Out-Null }
      if ($stableFrontendNow -and $stableFrontendNow.State.Running) { Invoke-DockerCommand -Arguments @("stop", $stableFrontendName) | Out-Null }
      if (-not $stableApi -and $oldApiContainers.Count -eq 1) {
        Invoke-DockerCommand -Arguments @("start", $oldApiContainers[0]) | Out-Null
        Assert-LegacyFallbackContainerIdentity -Inspection (Get-ContainerInspection -Name $oldApiContainers[0]) -ExpectedSourceHead $previousApiSourceHead
      }
      if (-not $stableFrontend -and $oldFrontendContainers.Count -eq 1) {
        Invoke-DockerCommand -Arguments @("start", $oldFrontendContainers[0]) | Out-Null
        Assert-LegacyFallbackContainerIdentity -Inspection (Get-ContainerInspection -Name $oldFrontendContainers[0]) -ExpectedSourceHead $previousFrontendSourceHead
      }
      if ($stableApi -and $previousApiImage) {
        $env:CLEAN_DEMO_API_IMAGE = $previousApiImage
        $env:CLEAN_DEMO_SOURCE_HEAD = $previousApiSourceHead
        Invoke-ComposeCommand -Arguments @("up", "-d", "--no-build", "--no-deps", "api") | Out-Null
        Assert-RunningContainerImageIdentity -Inspection (Get-ContainerByExactName -Name $stableApiName)
      }
      if ($stableFrontend -and $previousFrontendImage) {
        $env:CLEAN_DEMO_FRONTEND_IMAGE = $previousFrontendImage
        $env:CLEAN_DEMO_SOURCE_HEAD = $previousFrontendSourceHead
        Invoke-ComposeCommand -Arguments @("up", "-d", "--no-build", "--no-deps", "frontend") | Out-Null
        Assert-RunningContainerImageIdentity -Inspection (Get-ContainerByExactName -Name $stableFrontendName)
      }
    } catch {
      Write-Error "Rollback attempt also failed: $($_.Exception.Message); original deployment failure: $deploymentFailure"
    }
  }
  try {
    $resourceInventoryAfter = Get-DockerResourceInventory
    $resourceInventoryDelta = Get-DockerInventoryDelta -Before $resourceInventoryBefore -After $resourceInventoryAfter
    $unexplainedResourceGrowth = Get-PositiveDockerInventoryGrowth -Delta $resourceInventoryDelta
    [ordered]@{
      deployment = "FAILED"
      failure = $deploymentFailure
      resourceInventoryBefore = $resourceInventoryBefore
      resourceInventoryAfter = $resourceInventoryAfter
      resourceInventoryDelta = $resourceInventoryDelta
      unexplainedResourceGrowth = $unexplainedResourceGrowth
    } | ConvertTo-Json -Depth 8
  } catch {
    Write-Error "Unable to record deployment resource inventory: $($_.Exception.Message)"
  }
  throw
} finally {
  $env:CLEAN_DEMO_API_IMAGE = $oldApiEnv
  $env:CLEAN_DEMO_FRONTEND_IMAGE = $oldFrontendEnv
  $env:CLEAN_DEMO_APP_DATABASE_URL = $oldAppDatabaseEnv
  $env:CLEAN_DEMO_WORKER_DATABASE_URL = $oldWorkerDatabaseEnv
  $env:CLEAN_DEMO_SOURCE_HEAD = $oldSourceHeadEnv
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
