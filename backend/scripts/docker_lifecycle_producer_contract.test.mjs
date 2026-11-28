import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import {
  DOCKER_LIFECYCLE,
  createDockerLifecycleJob,
  dockerLifecycleLabelArgs,
  finalizeDockerLifecycleJob,
  installDockerLifecycleSignalHandlers,
  invokeDockerLifecycleCleanup,
  recoverDockerLifecycleOrphans,
  registerDockerLifecycleContainer,
  runDockerLifecyclePeriodicSweep,
  stopDockerLifecycleContainers,
} from "./lib/dockerLifecycleContract.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "seferpakt-lifecycle-contract-"));
}

function docker(args) {
  return execFileSync("docker", args, { encoding: "utf8", windowsHide: true }).trim();
}

function dockerAvailable() {
  return spawnSync("docker", ["info"], { stdio: "ignore", windowsHide: true }).status === 0;
}

function count(kind) {
  return docker([kind, "ls", "-q"]).split(/\r?\n/u).filter(Boolean).length;
}

async function waitForFile(filePath, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timed out waiting for ${filePath}`);
}

test("producer contract records final state separately from immutable container labels", () => {
  const dir = tempDir();
  try {
    const job = createDockerLifecycleJob({
      recordDir: dir,
      owner: "cont62-unit",
      jobId: "cont62-unit-job",
      composeProject: "seferpakt-cont62-unit",
      evidenceId: "CONT62_UNIT_EVIDENCE",
      registryDir: dir,
      retentionUntil: new Date(Date.now() - 1000),
      rollbackUntil: new Date(Date.now() - 1000),
    });
    registerDockerLifecycleContainer(job, "seferpakt-cont62-unit-container");
    const labels = dockerLifecycleLabelArgs(job).join(" ");
    assert.match(labels, /com\.seferpakt\.scope=disposable/u);
    assert.match(labels, /com\.seferpakt\.lifecycle=codex-disposable-v1/u);
    assert.match(labels, /com\.seferpakt\.job-state=running/u);
    assert.match(labels, /com\.seferpakt\.cleanup-approved=false/u);
    finalizeDockerLifecycleJob(job, { state: "completed", cleanupApproved: true, reason: "evidence durable" });
    const record = JSON.parse(fs.readFileSync(job.recordPath, "utf8"));
    assert.equal(record.state, "completed");
    assert.equal(record.cleanupApproved, true);
    assert.equal(labels.includes("com.seferpakt.job-state=completed"), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("producer contract rejects unsafe identity values before Docker is called", () => {
  assert.throws(() => createDockerLifecycleJob({
    recordDir: tempDir(),
    owner: "codex/unsafe",
    jobId: "cont62-invalid",
    composeProject: "seferpakt-cont62-invalid",
    evidenceId: "CONT62_INVALID",
  }), /safe lifecycle token/u);
});

test("cleanup contract source requires lifecycle record and final state", () => {
  const cleanup = fs.readFileSync(path.join(repoRoot, "tools", "cleanup_clean_demo_temp.ps1"), "utf8");
  assert.match(cleanup, /LifecycleRecordPath/u);
  assert.match(cleanup, /recordState -in @\("completed", "failed"\)/u);
  assert.match(cleanup, /recordCleanupApproved/u);
  assert.match(cleanup, /recordContainerKnown/u);
  assert.match(cleanup, /mount-policy/u);
});

test("repo-owned temporary Docker producers are bound to the shared contract", () => {
  const producerPaths = [
    "database_backup_retention_and_integrity_01_acceptance.mjs",
    "database_migration_baseline_and_live_adoption_01.mjs",
    "prisma_cross_platform_client_hardening_01_acceptance.mjs",
    "global_write_freeze_fixture_01.mjs",
    "worker_database_role_separation_fixture_01.mjs",
  ];
  for (const producerPath of producerPaths) {
    const source = fs.readFileSync(path.join(repoRoot, "backend", "scripts", producerPath), "utf8");
    assert.match(source, /createDockerLifecycleJob/u, `${producerPath} creates lifecycle records`);
    assert.match(source, /dockerLifecycleLabelArgs/u, `${producerPath} applies creation labels`);
    assert.match(source, /finalizeDockerLifecycleJob/u, `${producerPath} finalizes lifecycle records`);
    assert.match(source, /invokeDockerLifecycleCleanup/u, `${producerPath} invokes exact cleanup`);
    assert.match(source, /installDockerLifecycleSignalHandlers/u, `${producerPath} installs signal handling`);
  }
});

test("fake Docker cleanup matrix is fail-closed and idempotent", () => {
  const root = tempDir();
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin, { recursive: true });
  const fakeDocker = path.join(bin, "fake-docker.js");
  const fakeDockerCmd = path.join(bin, "docker.cmd");
  fs.writeFileSync(fakeDocker, [
    'import fs from "node:fs";',
    'const statePath = process.env.FAKE_DOCKER_STATE;',
    'const args = process.argv.slice(2);',
    'const state = JSON.parse(fs.readFileSync(statePath, "utf8"));',
    'if (args[0] === "ps") { if (state.exists) process.stdout.write(`${state.id}\\n`); process.exit(0); }',
    'if (args[0] === "inspect") { process.stdout.write(JSON.stringify([state.inspect])); process.exit(0); }',
    'if (args[0] === "rm") { state.exists = false; fs.writeFileSync(statePath, JSON.stringify(state)); process.stdout.write(`${state.id}\\n`); process.exit(0); }',
    'process.exit(0);',
  ].join("\n"));
  fs.writeFileSync(fakeDockerCmd, '@echo off\r\nnode "%~dp0fake-docker.js" %*\r\n');

  function labelsFor(job, overrides = {}) {
    const args = dockerLifecycleLabelArgs(job);
    const labels = {};
    for (let index = 0; index < args.length; index += 2) labels[args[index + 1].split("=", 1)[0]] = args[index + 1].slice(args[index + 1].indexOf("=") + 1);
    return { ...labels, ...overrides };
  }

  function runScenario(name, options = {}) {
    const scenarioRoot = path.join(root, name);
    fs.mkdirSync(scenarioRoot, { recursive: true });
    const job = createDockerLifecycleJob({
      recordDir: scenarioRoot,
      owner: `cont62-${name}`,
      jobId: `cont62-${name}-job`,
      composeProject: options.composeProject || `seferpakt-cont62-${name}`,
      evidenceId: `CONT62_${name.toUpperCase()}_EVIDENCE`,
      registryDir: scenarioRoot,
      mountPolicy: options.mountPolicy || "none",
      retentionUntil: options.retentionUntil || new Date(Date.now() - 1000),
      rollbackUntil: options.rollbackUntil || new Date(Date.now() - 1000),
    });
    const containerName = `seferpakt-cont62-${name}`;
    registerDockerLifecycleContainer(job, containerName);
    finalizeDockerLifecycleJob(job, { state: options.state || "completed", cleanupApproved: options.cleanupApproved !== false, reason: "fake evidence durable" });
    const labels = labelsFor(job, options.labelOverrides);
    if (options.legacy) {
      delete labels["com.seferpakt.job-id"];
      delete labels["com.seferpakt.evidence-id"];
    }
    const statePath = path.join(scenarioRoot, "docker-state.json");
    fs.writeFileSync(statePath, JSON.stringify({
      id: `${name}-id-000000000000000000000000000000000000000000000000`,
      exists: true,
      inspect: {
        Name: `/${containerName}`,
        Created: new Date().toISOString(),
        Config: { Labels: labels },
        State: { Status: options.status || "exited" },
        Mounts: options.mounts ? [options.tmpfs ? { Type: "tmpfs", Source: "", Name: "" } : { Type: "volume", Name: `${name}-volume` }] : [],
        NetworkSettings: { Networks: {} },
      },
    }));
    const result = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repoRoot, "tools", "cleanup_clean_demo_temp.ps1"), "-JobId", job.jobId, "-Owner", job.owner, "-ComposeProject", job.composeProject, "-MinimumAgeHours", "0", "-LifecycleRecordPath", job.recordPath], {
      cwd: repoRoot,
      encoding: "utf8",
      windowsHide: true,
      env: { ...process.env, PATH: `${bin};${process.env.PATH}`, FAKE_DOCKER_STATE: statePath },
    });
    assert.equal(result.status, 0, `${name}: ${result.stderr || result.stdout}`);
    return { job, state: JSON.parse(fs.readFileSync(statePath, "utf8")), result: JSON.parse(result.stdout.trim()) };
  }

  try {
    const success = runScenario("success");
    assert.equal(success.state.exists, false);
    assert.equal(success.result.removedIds.length, 1);
    const idempotent = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repoRoot, "tools", "cleanup_clean_demo_temp.ps1"), "-JobId", success.job.jobId, "-Owner", success.job.owner, "-ComposeProject", success.job.composeProject, "-MinimumAgeHours", "0", "-LifecycleRecordPath", success.job.recordPath], { cwd: repoRoot, encoding: "utf8", windowsHide: true, env: { ...process.env, PATH: `${bin};${process.env.PATH}`, FAKE_DOCKER_STATE: path.join(root, "success", "docker-state.json") } });
    assert.equal(idempotent.status, 0, idempotent.stderr || idempotent.stdout);
    assert.equal(JSON.parse(idempotent.stdout.trim()).removedIds.length, 0);

    for (const [name, options] of [
      ["retention", { retentionUntil: new Date(Date.now() + 60_000) }],
      ["rollback", { rollbackUntil: new Date(Date.now() + 60_000) }],
      ["mounted", { mounts: true }],
      ["tmpfs", { mounts: true, mountPolicy: "ephemeral-tmpfs", tmpfs: true }],
      ["wrong-owner", { labelOverrides: { "com.seferpakt.owner": "other-owner" } }],
      ["canonical", { composeProject: "seferpakt" }],
      ["legacy", { legacy: true }],
      ["running", { status: "running" }],
      ["failed-job", { state: "failed" }],
      ["cancelled-job", { state: "failed", cleanupApproved: true }],
    ]) {
      const outcome = runScenario(name, options);
      const protectedScenario = ["retention", "rollback", "mounted", "wrong-owner", "canonical", "legacy", "running"].includes(name);
      assert.equal(outcome.state.exists, protectedScenario, `${name} cleanup state mismatch`);
      if (name === "tmpfs") {
        assert.equal(outcome.state.exists, false, "ephemeral tmpfs is removable only under explicit policy");
        assert.equal(outcome.result.removedIds.length, 1);
      } else if (protectedScenario) {
        assert.equal(outcome.result.removedIds.length, 0, `${name} must remain protected`);
        assert.equal(outcome.result.protected.length, 1, `${name} must be visible as protected`);
      } else {
        assert.equal(outcome.result.removedIds.length, 1, `${name} terminal failure path must be cleanable`);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

});

test("signal cancellation is single-shot and durable", () => {
  const dir = tempDir();
  try {
    const job = createDockerLifecycleJob({
      recordDir: dir,
      registryDir: dir,
      owner: "cont63-signal",
      jobId: "cont63-signal-job",
      composeProject: "seferpakt-cont63-signal",
      evidenceId: "CONT63_SIGNAL_EVIDENCE",
      retentionUntil: new Date(Date.now() - 1000),
      rollbackUntil: new Date(Date.now() - 1000),
    });
    const controller = installDockerLifecycleSignalHandlers(job, { repoRoot, exitAfterCleanup: false });
    assert.equal(controller.handle("SIGTERM"), true);
    assert.equal(controller.handle("SIGTERM"), false);
    controller.dispose();
    const record = JSON.parse(fs.readFileSync(job.recordPath, "utf8"));
    assert.equal(record.state, "failed");
    assert.equal(record.interruptionSignal, "SIGTERM");
    assert.equal(record.recovery.status, "PASS");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("producer subprocess signal path persists terminal cancellation", async () => {
  const dir = tempDir();
  const recordPath = path.join(dir, "cont63-signal-child-job.json");
  const helperUrl = pathToFileURL(path.join(repoRoot, "backend", "scripts", "lib", "dockerLifecycleContract.mjs")).href;
  const script = `import { createDockerLifecycleJob, installDockerLifecycleSignalHandlers } from ${JSON.stringify(helperUrl)};
const job = createDockerLifecycleJob({ recordDir: process.env.RECORD_DIR, registryDir: process.env.RECORD_DIR, owner: "cont63-signal-child", jobId: "cont63-signal-child-job", composeProject: "seferpakt-cont63-signal-child", evidenceId: "CONT63_SIGNAL_CHILD_EVIDENCE", retentionUntil: new Date(Date.now() - 1000), rollbackUntil: new Date(Date.now() - 1000) });
installDockerLifecycleSignalHandlers(job, { repoRoot: ${JSON.stringify(repoRoot)} });
setTimeout(() => process.emit("SIGTERM"), 150);
setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
    cwd: repoRoot,
    env: { ...process.env, RECORD_DIR: dir },
    windowsHide: true,
    stdio: "ignore",
  });
  try {
    await waitForFile(recordPath);
    await new Promise((resolve) => child.once("exit", resolve));
    const record = JSON.parse(fs.readFileSync(recordPath, "utf8"));
    assert.equal(record.state, "failed");
    assert.equal(record.interruptionSignal, "SIGTERM");
    assert.notEqual(child.exitCode, 0);
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("dead producer records reconcile only exact disposable orphans", async () => {
  const root = tempDir();
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin, { recursive: true });
  const fakeDocker = path.join(bin, "fake-docker.js");
  const fakeDockerCmd = path.join(bin, "docker.cmd");
  fs.writeFileSync(fakeDocker, [
    'import fs from "node:fs";',
    'const statePath = process.env.FAKE_DOCKER_STATE;',
    'const args = process.argv.slice(2);',
    'const state = JSON.parse(fs.readFileSync(statePath, "utf8"));',
    'if (args[0] === "inspect") { process.stdout.write(JSON.stringify([state.inspect])); process.exit(0); }',
    'if (args[0] === "ps") { if (state.exists) process.stdout.write(`${state.id}\\n`); process.exit(0); }',
    'if (args[0] === "rm") { state.exists = false; fs.writeFileSync(statePath, JSON.stringify(state)); process.stdout.write(`${state.id}\\n`); process.exit(0); }',
    'process.exit(0);',
  ].join("\n"));
  fs.writeFileSync(fakeDockerCmd, "@echo off\r\nnode \"%~dp0fake-docker.js\" %*\r\n");
  const previousPath = process.env.PATH;
  const previousState = process.env.FAKE_DOCKER_STATE;
  const previousDockerBin = process.env.SEFERPAKT_DOCKER_BIN;
  let child = null;
  try {
    const helperUrl = pathToFileURL(path.join(repoRoot, "backend", "scripts", "lib", "dockerLifecycleContract.mjs")).href;
    const childScript = `import { createDockerLifecycleJob, registerDockerLifecycleContainer } from ${JSON.stringify(helperUrl)};
const job = createDockerLifecycleJob({ recordDir: process.env.RECORD_DIR, registryDir: process.env.RECORD_DIR, owner: "cont63-orphan", jobId: "cont63-orphan-job", composeProject: "seferpakt-cont63-orphan", evidenceId: "CONT63_ORPHAN_EVIDENCE", retentionUntil: new Date(Date.now() - 1000), rollbackUntil: new Date(Date.now() - 1000) });
registerDockerLifecycleContainer(job, "seferpakt-cont63-orphan-container");
setInterval(() => {}, 1000);`;
    child = spawn(process.execPath, ["--input-type=module", "-e", childScript], { cwd: repoRoot, env: { ...process.env, RECORD_DIR: root }, windowsHide: true, stdio: "ignore" });
    await waitForFile(path.join(root, "cont63-orphan-job.json"));
    child.kill("SIGKILL");
    await new Promise((resolve) => child.once("exit", resolve));
    const job = JSON.parse(fs.readFileSync(path.join(root, "cont63-orphan-job.json"), "utf8"));
    job.recordPath = path.join(root, "cont63-orphan-job.json");
    job.registryPath = job.recordPath;
    const containerName = "seferpakt-cont63-orphan-container";
    registerDockerLifecycleContainer(job, containerName);
    job.producerPid = 2147483647;
    finalizeDockerLifecycleJob(job, { state: "failed", cleanupApproved: false, reason: "simulated SIGKILL before finalization" });
    const labels = {};
    const labelArgs = dockerLifecycleLabelArgs(job);
    for (let index = 0; index < labelArgs.length; index += 2) labels[labelArgs[index + 1].split("=", 1)[0]] = labelArgs[index + 1].slice(labelArgs[index + 1].indexOf("=") + 1);
    const statePath = path.join(root, "orphan-state.json");
    fs.writeFileSync(statePath, JSON.stringify({
      id: "orphan-id-000000000000000000000000000000000000000000000000",
      exists: true,
      inspect: { Name: `/${containerName}`, Created: new Date().toISOString(), Config: { Labels: labels }, State: { Status: "exited" }, Mounts: [], NetworkSettings: { Networks: {} } },
    }));
    process.env.PATH = `${bin};${previousPath}`;
    process.env.FAKE_DOCKER_STATE = statePath;
    process.env.SEFERPAKT_DOCKER_BIN = fakeDocker;
    const [result] = recoverDockerLifecycleOrphans({ registryDir: root, repoRoot });
    assert.equal(result.status, "PASS", JSON.stringify(result));
    assert.equal(JSON.parse(fs.readFileSync(statePath, "utf8")).exists, false);
    const record = JSON.parse(fs.readFileSync(job.recordPath, "utf8"));
    assert.equal(record.recovery.status, "PASS");
  } finally {
    if (child && child.exitCode === null) child.kill();
    process.env.PATH = previousPath;
    if (previousState === undefined) delete process.env.FAKE_DOCKER_STATE;
    else process.env.FAKE_DOCKER_STATE = previousState;
    if (previousDockerBin === undefined) delete process.env.SEFERPAKT_DOCKER_BIN;
    else process.env.SEFERPAKT_DOCKER_BIN = previousDockerBin;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("periodic lifecycle sweep is read-only by default and preserves inventory counts", () => {
  const dir = tempDir();
  try {
    const job = createDockerLifecycleJob({
      recordDir: dir,
      registryDir: dir,
      owner: "cont63-periodic",
      jobId: "cont63-periodic-job",
      composeProject: "seferpakt-cont63-periodic",
      evidenceId: "CONT63_PERIODIC_EVIDENCE",
      retentionUntil: new Date(Date.now() - 1000),
      rollbackUntil: new Date(Date.now() - 1000),
    });
    job.producerPid = 2147483647;
    fs.writeFileSync(job.recordPath, `${JSON.stringify({ ...job, producerPid: job.producerPid }, null, 2)}\n`);
    const result = runDockerLifecyclePeriodicSweep({ registryDir: dir, repoRoot, apply: false });
    assert.equal(result.status, "PASS");
    assert.equal(result.mode, "dry-run");
    assert.equal(result.eligibleCount, 0);
    assert.equal(result.results[0]?.status, "RETAIN_RECONCILED");
    assert.deepEqual(result.inventoryBefore, result.inventoryAfter);
    assert.deepEqual(result.unexplainedGrowth, {});
    assert.deepEqual(result.observedResourceFamilies, ["containers", "images", "volumes", "networks", "buildCache"]);
    assert.equal(result.volumesTouched, false);
    assert.equal(result.imagesTouched, false);
    assert.equal(result.databasesTouched, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("real isolated producer cleanup returns resources to baseline", { skip: !process.env.SEFERPAKT_DOCKER_LIFECYCLE_E2E || !dockerAvailable() }, () => {
  const dir = tempDir();
  const token = `${process.pid}-${Date.now()}`;
  const image = process.env.SEFERPAKT_DOCKER_LIFECYCLE_E2E_IMAGE || "seferpakt-cont45-api:53a20aeb09af";
  const job = createDockerLifecycleJob({
    recordDir: dir,
    owner: "cont62-e2e",
    jobId: `cont62-e2e-${token}`,
    composeProject: `seferpakt-cont62-e2e-${token}`,
    evidenceId: "CONT62_DOCKER_LIFECYCLE_E2E",
    registryDir: dir,
    retentionUntil: new Date(Date.now() - 1000),
    rollbackUntil: new Date(Date.now() - 1000),
  });
  const name = `seferpakt-cont62-e2e-${token}`;
  registerDockerLifecycleContainer(job, name);
  const before = { containers: count("container"), volumes: count("volume"), networks: count("network") };
  let created = false;
  try {
    const imageConfig = JSON.parse(docker(["image", "inspect", image]))[0]?.Config || {};
    assert.equal(imageConfig.Volumes || null, null, `E2E image must not declare volumes: ${image}`);
    docker(["run", "--detach", "--name", name, "--network", "none", ...dockerLifecycleLabelArgs(job), image, "sh", "-c", "sleep 30"]);
    created = true;
    const inspection = JSON.parse(docker(["inspect", name]))[0];
    assert.equal(inspection.HostConfig.NetworkMode, "none");
    assert.equal(inspection.Mounts.length, 0);
    const attachedNetworks = Object.keys(inspection.NetworkSettings.Networks || {});
    assert.ok(attachedNetworks.every((network) => network === "none"), `E2E container may use only Docker's built-in none network: ${attachedNetworks.join(",")}`);
    const stopped = stopDockerLifecycleContainers(job);
    assert.equal(stopped.status, "PASS", JSON.stringify(stopped));
    finalizeDockerLifecycleJob(job, { state: "completed", cleanupApproved: true, reason: "e2e evidence durable" });
    const result = invokeDockerLifecycleCleanup(job, { repoRoot, minimumAgeHours: 0 });
    assert.equal(result.status, "PASS", result.reason);
    assert.equal(docker(["ps", "-aq", "--filter", `name=^/${name}$`]), "", JSON.stringify(result));
    assert.deepEqual({ containers: count("container"), volumes: count("volume"), networks: count("network") }, before);
  } finally {
    if (created && docker(["ps", "-aq", "--filter", `name=^/${name}$`])) {
      docker(["rm", "-f", name]);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
