import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { classifyDemoTestResource, DEMO_TEST_RETENTION_POLICY } from "./lib/dockerLifecycleContract.mjs";

const root = process.cwd();
const composePath = path.join(root, "infra/docker-compose.clean-demo.yml");
const backendDockerfilePath = path.join(root, "backend/Dockerfile");
const deployPath = path.join(root, "tools/deploy_clean_demo.ps1");
const cleanupPath = path.join(root, "tools/cleanup_clean_demo_temp.ps1");
const lifecycleRegistryPath = path.join(os.tmpdir(), "seferpakt-docker-lifecycle-v1");

function registeredContainerNames() {
  if (!fs.existsSync(lifecycleRegistryPath)) return new Set();
  const names = new Set();
  for (const entry of fs.readdirSync(lifecycleRegistryPath, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const record = JSON.parse(fs.readFileSync(path.join(lifecycleRegistryPath, entry.name), "utf8"));
      if (record?.schemaVersion === 1 && record?.lifecycle === "codex-disposable-v1") {
        for (const name of Array.isArray(record.containerNames) ? record.containerNames : []) names.add(String(name));
      }
    } catch {
      // An unreadable record cannot authorize cleanup; live inventory remains fail-closed.
    }
  }
  return names;
}

function serviceBlock(compose, service) {
  const match = compose.match(new RegExp(`\\n  ${service}:\\n([\\s\\S]*?)(?=\\n  [A-Za-z0-9_-]+:\\n|\\nvolumes:\\n|\\nnetworks:\\n|$)`));
  assert.ok(match, `${service} service must exist in canonical Compose`);
  return match[1];
}

test("clean-demo API ve frontend kararlı Compose sahipliğine sahip", () => {
  const compose = fs.readFileSync(composePath, "utf8");
  assert.match(compose, /api:\s*[\s\S]*container_name:\s*(?:seferpakt-api|\$\{CLEAN_DEMO_API_CONTAINER_NAME:-seferpakt-api\})/);
  assert.match(compose, /frontend:\s*[\s\S]*container_name:\s*(?:seferpakt-frontend|\$\{CLEAN_DEMO_FRONTEND_CONTAINER_NAME:-seferpakt-frontend\})/);
  assert.match(compose, /api:\s*[\s\S]*restart:\s*unless-stopped/);
  assert.match(compose, /frontend:\s*[\s\S]*restart:\s*unless-stopped/);
  assert.match(compose, /com\.seferpakt\.lifecycle:\s*canonical-compose-v1/);
  assert.match(compose, /com\.seferpakt\.source-head:\s*\$\{CLEAN_DEMO_SOURCE_HEAD:-unrecorded\}/);
});

test("canonical deployment reports bounded before/after resource inventory", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(deploy, /resourceInventoryBefore/u);
  assert.match(deploy, /resourceInventoryAfter/u);
  assert.match(deploy, /unexplainedResourceGrowth/u);
  assert.doesNotMatch(deploy, /docker\s+system\s+prune|volume\s+prune|compose\s+down|--remove-orphans/i);
});

test("API healthcheck HTTPS guard ile proxy başlık sözleşmesini korur", () => {
  const compose = fs.readFileSync(composePath, "utf8");
  const dockerfile = fs.readFileSync(backendDockerfilePath, "utf8");
  assert.match(
    compose,
    /fetch\('http:\/\/127\.0\.0\.1:3000\/health',\{headers:\{'x-forwarded-proto':'https'\}\}\)/
  );
  assert.match(
    dockerfile,
    /fetch\('http:\/\/127\.0\.0\.1:3000\/health',\{headers:\{'x-forwarded-proto':'https'\}\}\)/
  );
  assert.doesNotMatch(compose, /REQUIRE_HTTPS\s*:\s*["']?0/);
  assert.doesNotMatch(dockerfile, /REQUIRE_HTTPS\s*:\s*["']?0/);
});

test("canonical six services and data resources are protected by explicit lifecycle labels", () => {
  const compose = fs.readFileSync(composePath, "utf8");
  for (const service of ["db", "redis", "api", "frontend", "osrm", "solver"]) {
    const block = serviceBlock(compose, service);
    assert.match(block, /com\.seferpakt\.lifecycle:\s*canonical-compose-v1/);
    assert.match(block, /com\.seferpakt\.scope:\s*(?:canonical|\$\{CLEAN_DEMO_SCOPE:-canonical\})/);
    assert.match(block, /com\.seferpakt\.owner:\s*(?:canonical-seferpakt|\$\{CLEAN_DEMO_OWNER:-canonical-seferpakt\})/);
    assert.match(block, /com\.seferpakt\.retention:\s*(?:protected|\$\{CLEAN_DEMO_RETENTION:-protected\})/);
    assert.match(block, new RegExp(`com\\.seferpakt\\.role:\\s*${service}`));
  }
  assert.match(compose, /clean_demo_pgdata:\s*[\s\S]*?com\.seferpakt\.scope:\s*(?:canonical|\$\{CLEAN_DEMO_SCOPE:-canonical\})/);
  assert.match(compose, /clean_demo_net:\s*[\s\S]*?com\.seferpakt\.scope:\s*(?:canonical|\$\{CLEAN_DEMO_SCOPE:-canonical\})/);
});

test("limited DEMO/TEST retention protects data and retires only exact expired disposable containers", () => {
  assert.equal(DEMO_TEST_RETENTION_POLICY.id, "demo-test-limited-v1");
  assert.equal(classifyDemoTestResource({ kind: "container", name: "seferpakt-db-1", state: "running" }).status, "PROTECTED");
  assert.equal(classifyDemoTestResource({ kind: "volume", name: "anonymous-volume" }).status, "UNKNOWN");
  assert.equal(classifyDemoTestResource({ kind: "image", name: "old-demo-image" }).status, "UNKNOWN");
  const expired = {
    retentionUntil: new Date(Date.now() - 2_000).toISOString(),
    rollbackUntil: new Date(Date.now() - 1_000).toISOString(),
    state: "completed",
    cleanupApproved: true,
  };
  assert.equal(classifyDemoTestResource({
    kind: "container",
    name: "old-demo-api",
    labels: { "com.seferpakt.lifecycle": "codex-disposable-v1", "com.seferpakt.scope": "disposable" },
    state: "exited",
    lifecycleRecord: expired,
  }).status, "ELIGIBLE_FOR_RETIREMENT");
  assert.equal(classifyDemoTestResource({
    kind: "container",
    name: "old-demo-api",
    labels: { "com.seferpakt.lifecycle": "codex-disposable-v1", "com.seferpakt.scope": "disposable" },
    state: "exited",
    mounted: true,
    lifecycleRecord: expired,
  }).status, "UNKNOWN");
});

test("temporary cleanup is exact-owner, exact-job and fail-closed", () => {
  const cleanup = fs.readFileSync(cleanupPath, "utf8");
  assert.match(cleanup, /\[Parameter\(Mandatory\)\][\s\S]*?\[string\]\$JobId/);
  assert.match(cleanup, /\[Parameter\(Mandatory\)\][\s\S]*?\[string\]\$Owner/);
  assert.match(cleanup, /\[Parameter\(Mandatory\)\][\s\S]*?\[string\]\$ComposeProject/);
  for (const label of [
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
  ]) assert.match(cleanup, new RegExp(label.replaceAll(".", "\\.")));
  assert.match(cleanup, /State\.Status\s+-eq\s+"exited"/);
  assert.match(cleanup, /-not \$hasMounts/);
  assert.match(cleanup, /ComposeProject\s+-ne\s+"seferpakt"/);
  assert.doesNotMatch(cleanup, /docker\s+system\s+prune|volume\s+prune|compose\s+down|--remove-orphans|docker\s+rm\s+-f|docker\s+stop|docker\s+volume\s+rm|docker\s+network\s+rm/i);
});

test("owner bootstrap counts only running containers as active port owners", (t) => {
  const operatorPath = process.env.M18_OPERATOR_SCRIPT_PATH || "C:\\Users\\halil\\SeferPaktOwnerPublic\\Deploy-SeferPaktM18OwnerBootstrap.ps1";
  if (!fs.existsSync(operatorPath)) {
    console.log("OWNER_BOOTSTRAP_PORT_OWNER_REGRESSION=NOT_PROVEN");
    t.skip("owner bootstrap script is not present on this host");
    return;
  }
  const operatorSource = fs.readFileSync(operatorPath, "utf8");
  const portOwnerBlock = operatorSource.match(/function Get-HostPortOwners[\s\S]*?\r?\n\}\r?\n/iu)?.[0];
  assert.ok(portOwnerBlock, "owner bootstrap port-owner function must be present");
  assert.match(portOwnerBlock, /docker\s+ps\s+-q(?![a-z])/iu);
  assert.doesNotMatch(portOwnerBlock, /docker\s+ps\s+-aq/iu);
  assert.match(portOwnerBlock, /stopped rollback containers remain|Only running containers own host ports/iu);
});

test("live disposable inventory keeps unregistered legacy resources fail-closed and rejects incomplete registered contract labels", (t) => {
  let raw;
  try {
    raw = execFileSync("docker", ["ps", "-aq"], { encoding: "utf8" });
  } catch (error) {
    console.log("DOCKER_LIFECYCLE_RUNTIME=NOT_PROVEN");
    console.log(`DOCKER_LIFECYCLE_RUNTIME_REASON=${error.message}`);
    t.skip("Docker runtime inventory unavailable");
    return;
  }
  const ids = raw.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  if (!ids.length) {
    console.log("DOCKER_DISPOSABLE_CONTAINERS=0");
    return;
  }
  const allContainers = JSON.parse(execFileSync("docker", ["inspect", ...ids], { encoding: "utf8" }));
  const inspected = allContainers.filter((item) => {
    const labels = item.Config?.Labels || {};
    const scope = String(labels["com.seferpakt.scope"] || "");
    const lifecycle = String(labels["com.seferpakt.lifecycle"] || "");
    return /disposable$/i.test(scope) || lifecycle === "codex-disposable-v1";
  });
  if (!inspected.length) {
    console.log("DOCKER_DISPOSABLE_CONTAINERS=0");
    return;
  }
  const required = [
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
  ];
  const registered = registeredContainerNames();
  const currentContract = inspected.filter((item) => {
    const labels = item.Config?.Labels || {};
    const name = String(item.Name || "").replace(/^\//u, "");
    const hasAllLabels = required.every((label) => String(labels[label] || "").trim());
    return labels["com.seferpakt.lifecycle"] === "codex-disposable-v1"
      && (registered.has(name) || hasAllLabels);
  });
  const incomplete = currentContract.filter((item) => required.some((label) => !String(item.Config?.Labels?.[label] || "").trim()));
  assert.equal(incomplete.length, 0, `new disposable containers missing lifecycle labels: ${incomplete.map((item) => item.Name).join(", ")}`);
  const legacy = inspected.filter((item) => item.Config?.Labels?.["com.seferpakt.lifecycle"] !== "codex-disposable-v1");
  const unregistered = inspected.filter((item) => !currentContract.includes(item));
  console.log(`DOCKER_DISPOSABLE_CONTAINERS=${inspected.length}`);
  console.log(`DOCKER_DISPOSABLE_CURRENT_CONTRACT=${currentContract.length}`);
  console.log(`DOCKER_DISPOSABLE_LEGACY_REQUIRES_REVIEW=${legacy.length + unregistered.length}`);
});

test("canonical deployment yalnız API/frontend'i no-deps ile günceller ve yıkıcı komut içermez", () => {
  assert.ok(fs.existsSync(deployPath), "canonical deployment script must exist");
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(deploy, /-p\s+seferpakt/);
  assert.match(deploy, /docker-compose\.clean-demo\.yml/);
  assert.match(deploy, /--no-deps/);
  assert.match(deploy, /\bapi\b/);
  assert.match(deploy, /\bfrontend\b/);
  assert.match(deploy, /dbOk/);
  assert.match(deploy, /localPublicAssetParity|public.*asset|asset.*public/i);
  assert.match(deploy, /\$ProjectName/);
  assert.match(deploy, /\$ApiBaseUrl/);
  assert.match(deploy, /Get-HostPort/);
  assert.match(deploy, /Remove-StableContainerForReplacement/);
  assert.match(deploy, /has mounts; refusing replacement/);
  assert.match(deploy, /com\.docker\.compose\.replace/);
  assert.doesNotMatch(deploy, /docker\s+system\s+prune|volume\s+prune|compose\s+down|--remove-orphans/i);
});

test("canonical deployment eski DB veya geçici public adresine fail-closed kalır", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.doesNotMatch(deploy, /plenty-rss-scenario-connected\.trycloudflare\.com/u);
  assert.match(deploy, /SEFERPAKT_DATABASE_MODE/u);
  assert.match(deploy, /canonical_demo/u);
  assert.match(deploy, /seferpakt_clean_demo/u);
  assert.match(deploy, /AbsolutePath\.Trim\("\/"\)/u);
});

test("canonical public probe requires an authenticated JSON path and rejects Access HTML", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(deploy, /SEFERPAKT_PUBLIC_ACCESS_CLIENT_ID/u);
  assert.match(deploy, /SEFERPAKT_PUBLIC_ACCESS_CLIENT_SECRET/u);
  assert.match(deploy, /SEFERPAKT_PUBLIC_ACCESS_COOKIE/u);
  assert.match(deploy, /Assert-PublicAccessProbe/u);
  assert.match(deploy, /PUBLIC_ACCESS_AUTH_REQUIRED/u);
  assert.match(deploy, /ConvertFrom-Json/u);
  assert.match(deploy, /public endpoint returned Access HTML/u);
  assert.doesNotMatch(deploy, /Write-(?:Host|Output)[^\r\n]*SEFERPAKT_PUBLIC_ACCESS_(?:CLIENT_SECRET|COOKIE)/u);
});

test("rollback restores the source identity derived from the actual previous image", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(deploy, /Get-ImageSourceHead/u);
  assert.match(deploy, /previousApiSourceHead/u);
  assert.match(deploy, /previousFrontendSourceHead/u);
  assert.match(deploy, /CLEAN_DEMO_SOURCE_HEAD\s*=\s*\$previousApiSourceHead/u);
  assert.match(deploy, /oldSourceHeadEnv/u);
  assert.match(deploy, /Assert-RunningContainerImageIdentity/u);
});

test("legacy fallback rollback captures and revalidates the actual image identity", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(
    deploy,
    /if \(-not \$stableApi -and \$oldApiContainers\.Count -eq 1\) \{[\s\S]*?\$previousApiImage\s*=\s*Get-ImageReference[\s\S]*?\$previousApiSourceHead\s*=\s*Get-ImageSourceHead/u,
  );
  assert.match(
    deploy,
    /if \(-not \$stableFrontend -and \$oldFrontendContainers\.Count -eq 1\) \{[\s\S]*?\$previousFrontendImage\s*=\s*Get-ImageReference[\s\S]*?\$previousFrontendSourceHead\s*=\s*Get-ImageSourceHead/u,
  );
  assert.match(deploy, /Assert-LegacyFallbackContainerIdentity/u);
  assert.match(
    deploy,
    /if \(-not \$stableApi -and \$oldApiContainers\.Count -eq 1\) \{[\s\S]*?Assert-LegacyFallbackContainerIdentity/u,
  );
  assert.match(
    deploy,
    /if \(-not \$stableFrontend -and \$oldFrontendContainers\.Count -eq 1\) \{[\s\S]*?Assert-LegacyFallbackContainerIdentity/u,
  );
});

test("deployment provenance separates the deployment owner HEAD from product image HEAD", () => {
  const deploy = fs.readFileSync(deployPath, "utf8");
  assert.match(deploy, /\[string\]\$ProductSourceHead/u);
  assert.match(deploy, /deploymentSourceHead/u);
  assert.match(deploy, /productSourceHead/u);
  assert.match(deploy, /Assert-ImageSourceMatchesHead\s+-Image\s+\$ApiImage\s+-ExpectedHead\s+\$productSourceHead/u);
  assert.match(deploy, /Assert-ImageSourceMatchesHead\s+-Image\s+\$FrontendImage\s+-ExpectedHead\s+\$productSourceHead/u);
});
