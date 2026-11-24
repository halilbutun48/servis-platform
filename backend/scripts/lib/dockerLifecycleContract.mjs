import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const DOCKER_LIFECYCLE = "codex-disposable-v1";
const TOKEN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/u;
const DEFAULT_REGISTRY_DIR = path.join(os.tmpdir(), "seferpakt-docker-lifecycle-v1");
const PROTECTED_CONTAINER_NAMES = new Set([
  "seferpakt-db-1",
  "seferpakt-redis-1",
  "seferpakt-api",
  "seferpakt-frontend",
  "seferpakt-osrm-1",
  "seferpakt-solver-1",
]);

function token(name, value) {
  const text = String(value ?? "");
  if (!TOKEN_PATTERN.test(text)) throw new Error(`${name} must be a safe lifecycle token`);
  return text;
}

function iso(name, value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`${name} must be a valid UTC timestamp`);
  return date.toISOString();
}

function atomicWrite(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tempPath, filePath);
}

function persist(job) {
  const { recordPath, registryPath, ...record } = job;
  atomicWrite(recordPath, record);
  if (registryPath && registryPath !== recordPath) atomicWrite(registryPath, record);
}

function safeMessage(error) {
  return String(error?.stderr || error?.stdout || error?.message || error).replace(/\s+/gu, " ").slice(-500);
}

function dockerExecutable() {
  const override = process.env.SEFERPAKT_DOCKER_BIN;
  return override && /\.(?:c?m)?js$/iu.test(override) ? process.execPath : (override || "docker");
}

function dockerExecutableArgs(args) {
  const override = process.env.SEFERPAKT_DOCKER_BIN;
  return override && /\.(?:c?m)?js$/iu.test(override) ? [override, ...args] : args;
}

function registryDir() {
  return process.env.SEFERPAKT_DOCKER_LIFECYCLE_REGISTRY || DEFAULT_REGISTRY_DIR;
}

function repoRootFromThisModule() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
}

function lifecyclePolicyExpired(job, now = new Date()) {
  const current = now.getTime();
  return new Date(job.retentionUntil).getTime() < current
    && new Date(job.rollbackUntil).getTime() < current;
}

function processState(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return "UNKNOWN";
  try {
    process.kill(pid, 0);
    return "ALIVE";
  } catch (error) {
    if (error?.code === "ESRCH") return "DEAD";
    if (error?.code === "EPERM") return "ALIVE";
    return "UNKNOWN";
  }
}

function isSafeTmpfsMount(mount) {
  return mount?.Type === "tmpfs" && !mount?.Source && !mount?.Name;
}

function safeMounts(item) {
  return Array.isArray(item?.Mounts) ? item.Mounts.filter(Boolean) : [];
}

function readLifecycleRecord(recordPath) {
  const value = JSON.parse(fs.readFileSync(recordPath, "utf8"));
  if (value?.schemaVersion !== 1 || value.lifecycle !== DOCKER_LIFECYCLE) throw new Error("invalid lifecycle record schema");
  for (const key of ["owner", "jobId", "composeProject", "evidenceId"]) token(key, value[key]);
  if (!Array.isArray(value.containerNames)) throw new Error("lifecycle record containerNames must be an array");
  const job = {
    ...value,
    recordPath,
    registryPath: recordPath,
    mountPolicy: value.mountPolicy || "none",
  };
  token("mountPolicy", job.mountPolicy);
  if (!["none", "ephemeral-tmpfs", "specialized"].includes(job.mountPolicy)) throw new Error("unsupported lifecycle mount policy");
  return job;
}

export function createDockerLifecycleJob({
  recordDir,
  owner,
  jobId,
  composeProject,
  evidenceId,
  retentionUntil = new Date(),
  rollbackUntil = new Date(),
  now = new Date(),
  mountPolicy = "none",
  registryDir: requestedRegistryDir = registryDir(),
  recoverBeforeCreate = true,
}) {
  if (!recordDir) throw new Error("recordDir is required for orphan recovery");
  token("mountPolicy", mountPolicy);
  if (!["none", "ephemeral-tmpfs", "specialized"].includes(mountPolicy)) throw new Error("unsupported lifecycle mount policy");
  if (recoverBeforeCreate) recoverDockerLifecycleOrphans({ registryDir: requestedRegistryDir });
  const normalized = {
    schemaVersion: 1,
    lifecycle: DOCKER_LIFECYCLE,
    owner: token("owner", owner),
    jobId: token("jobId", jobId),
    composeProject: token("composeProject", composeProject),
    evidenceId: token("evidenceId", evidenceId),
    retentionUntil: iso("retentionUntil", retentionUntil),
    rollbackUntil: iso("rollbackUntil", rollbackUntil),
    mountPolicy,
    producerPid: process.pid,
    state: "running",
    cleanupApproved: false,
    containerNames: [],
    createdAt: iso("now", now),
    finalizedAt: null,
    interruptionSignal: null,
    recovery: null,
    cleanupAttempts: [],
  };
  const job = {
    ...normalized,
    recordPath: path.join(recordDir, `${normalized.jobId}.json`),
    registryPath: path.join(requestedRegistryDir, `${normalized.jobId}.json`),
  };
  persist(job);
  return job;
}

export function registerDockerLifecycleContainer(job, containerName) {
  const name = token("containerName", containerName);
  if (!job.containerNames.includes(name)) job.containerNames.push(name);
  persist(job);
  return job;
}

export function dockerLifecycleLabelArgs(job) {
  const labels = {
    "com.seferpakt.scope": "disposable",
    "com.seferpakt.owner": job.owner,
    "com.seferpakt.job-id": job.jobId,
    "com.seferpakt.lifecycle": DOCKER_LIFECYCLE,
    "com.seferpakt.compose-project": job.composeProject,
    "com.seferpakt.evidence-id": job.evidenceId,
    "com.seferpakt.retention-until": job.retentionUntil,
    "com.seferpakt.rollback-until": job.rollbackUntil,
    "com.seferpakt.job-state": "running",
    "com.seferpakt.cleanup-approved": "false",
    "com.seferpakt.mount-policy": job.mountPolicy || "none",
    "com.docker.compose.project": job.composeProject,
  };
  return Object.entries(labels).flatMap(([key, value]) => ["--label", `${key}=${value}`]);
}

export function finalizeDockerLifecycleJob(job, { state, cleanupApproved = false, reason = "" } = {}) {
  if (!["completed", "failed"].includes(state)) throw new Error("final lifecycle state must be completed or failed");
  job.state = state;
  job.cleanupApproved = cleanupApproved === true;
  job.finalizedAt = new Date().toISOString();
  job.finalizationReason = String(reason || "").slice(0, 240);
  persist(job);
  return job;
}

function inspectDockerLifecycleContainer(job, containerName) {
  try {
    const raw = execFileSync(dockerExecutable(), dockerExecutableArgs(["inspect", containerName]), { encoding: "utf8", windowsHide: true, maxBuffer: 1024 * 1024 });
    const item = JSON.parse(raw)[0];
    const labels = item?.Config?.Labels || {};
    const owned = labels["com.seferpakt.scope"] === "disposable"
      && labels["com.seferpakt.owner"] === job.owner
      && labels["com.seferpakt.job-id"] === job.jobId
      && labels["com.seferpakt.lifecycle"] === DOCKER_LIFECYCLE
      && labels["com.seferpakt.compose-project"] === job.composeProject
      && labels["com.docker.compose.project"] === job.composeProject;
    if (!owned) return { status: "BLOCKED", reason: "container ownership labels do not match lifecycle job" };
    const normalizedName = String(item?.Name || "").replace(/^\//u, "");
    if (job.composeProject === "seferpakt" || PROTECTED_CONTAINER_NAMES.has(normalizedName)) {
      return { status: "BLOCKED", reason: "canonical container is protected" };
    }
    const mounts = safeMounts(item);
    const safeTmpfs = (job.mountPolicy || "none") === "ephemeral-tmpfs"
      && mounts.length > 0
      && mounts.every(isSafeTmpfsMount);
    if (mounts.length > 0 && !safeTmpfs) return { status: "BLOCKED", reason: "mounted resource is protected", mounts };
    return { status: "PASS", item, labels, mounts };
  } catch (error) {
    const message = safeMessage(error);
    if (/No such container|404 Not Found|no such object/iu.test(message)) return { status: "ABSENT" };
    return { status: "BLOCKED", reason: message };
  }
}

export function stopDockerLifecycleContainers(job) {
  const results = [];
  for (const containerName of job.containerNames) {
    const inspection = inspectDockerLifecycleContainer(job, containerName);
    if (inspection.status === "PASS") {
      try {
        if (inspection.item.State?.Running) execFileSync(dockerExecutable(), dockerExecutableArgs(["stop", containerName]), { encoding: "utf8", windowsHide: true, maxBuffer: 1024 * 1024 });
        results.push({ name: containerName, status: "PASS", wasRunning: Boolean(inspection.item.State?.Running) });
      } catch (error) {
        results.push({ name: containerName, status: "BLOCKED", reason: safeMessage(error) });
      }
    } else {
      results.push({ name: containerName, status: inspection.status, reason: inspection.reason, mounts: inspection.mounts });
    }
  }
  return {
    status: results.every((item) => item.status === "PASS" || item.status === "ABSENT") ? "PASS" : "BLOCKED",
    results,
  };
}

export function finalizeDockerLifecycleOnSignal(job, { repoRoot, signal } = {}) {
  if (!job) return { status: "BLOCKED", reason: "lifecycle job is unavailable" };
  job.interruptionSignal = signal || "UNKNOWN";
  persist(job);
  if (!lifecyclePolicyExpired(job)) {
    finalizeDockerLifecycleJob(job, { state: "failed", cleanupApproved: false, reason: `interrupted by ${job.interruptionSignal}; retention or rollback window is active` });
    const result = { status: "RETAIN", reason: "retention or rollback window is active" };
    job.recovery = result;
    persist(job);
    return result;
  }
  const stop = stopDockerLifecycleContainers(job);
  finalizeDockerLifecycleJob(job, {
    state: "failed",
    cleanupApproved: stop.status === "PASS",
    reason: `interrupted by ${job.interruptionSignal}; evidence requires recovery review`,
  });
  const cleanup = invokeDockerLifecycleCleanup(job, { repoRoot });
  const result = {
    status: stop.status === "PASS" && cleanup.status === "PASS" ? "PASS" : "BLOCKED",
    signal: job.interruptionSignal,
    stop,
    cleanup,
  };
  recordDockerLifecycleCleanup(job, { ...cleanup, status: result.status, reason: result.status === "PASS" ? cleanup.reason : JSON.stringify(result) });
  job.recovery = result;
  persist(job);
  return result;
}

export function installDockerLifecycleSignalHandlers(job, { repoRoot, exitAfterCleanup = true } = {}) {
  let handled = false;
  const handle = (signal) => {
    if (handled) return false;
    handled = true;
    let status = "BLOCKED";
    try {
      status = finalizeDockerLifecycleOnSignal(job, { repoRoot, signal }).status;
    } catch (error) {
      job.interruptionSignal = signal;
      job.recovery = { status: "BLOCKED", reason: safeMessage(error) };
      persist(job);
    }
    const exitCode = signal === "SIGINT" ? 130 : 143;
    if (exitAfterCleanup) {
      process.exitCode = status === "PASS" || status === "RETAIN" ? exitCode : 1;
      process.exit(process.exitCode);
    }
    return true;
  };
  const sigint = () => handle("SIGINT");
  const sigterm = () => handle("SIGTERM");
  process.once("SIGINT", sigint);
  process.once("SIGTERM", sigterm);
  return {
    handle,
    dispose() {
      process.off("SIGINT", sigint);
      process.off("SIGTERM", sigterm);
    },
    get handled() { return handled; },
  };
}

export function recoverDockerLifecycleOrphans({ registryDir: requestedRegistryDir = registryDir(), repoRoot = repoRootFromThisModule(), now = new Date() } = {}) {
  const results = [];
  if (!fs.existsSync(requestedRegistryDir)) return results;
  for (const filename of fs.readdirSync(requestedRegistryDir).filter((entry) => entry.endsWith(".json"))) {
    const recordPath = path.join(requestedRegistryDir, filename);
    let job;
    try {
      job = readLifecycleRecord(recordPath);
    } catch (error) {
      results.push({ recordPath, status: "BLOCKED", reason: safeMessage(error) });
      continue;
    }
    const state = processState(job.producerPid);
    if (state === "ALIVE") {
      results.push({ jobId: job.jobId, status: "RETAIN_ACTIVE" });
      continue;
    }
    if (state === "UNKNOWN") {
      results.push({ jobId: job.jobId, status: "BLOCKED", reason: "producer process state is unknown" });
      continue;
    }
    if (job.state === "completed" && job.cleanupApproved) {
      results.push({ jobId: job.jobId, status: "RETAIN_TERMINAL" });
      continue;
    }
    const inspections = job.containerNames.map((name) => ({ name, inspection: inspectDockerLifecycleContainer(job, name) }));
    const blocked = inspections.find(({ inspection }) => inspection.status === "BLOCKED");
    if (blocked) {
      finalizeDockerLifecycleJob(job, { state: "failed", cleanupApproved: false, reason: `orphan retained: ${blocked.inspection.reason}` });
      job.recovery = { status: "RETAIN", reason: blocked.inspection.reason, container: blocked.name };
      persist(job);
      results.push({ jobId: job.jobId, status: "RETAIN", reason: blocked.inspection.reason });
      continue;
    }
    if (!lifecyclePolicyExpired(job, now)) {
      finalizeDockerLifecycleJob(job, { state: "failed", cleanupApproved: false, reason: "orphan retained during retention or rollback window" });
      job.recovery = { status: "RETAIN", reason: "retention or rollback window is active" };
      persist(job);
      results.push({ jobId: job.jobId, status: "RETAIN", reason: "retention or rollback window is active" });
      continue;
    }
    finalizeDockerLifecycleJob(job, { state: "failed", cleanupApproved: true, reason: "producer process missing; orphan recovery" });
    const stop = stopDockerLifecycleContainers(job);
    const cleanup = stop.status === "PASS"
      ? invokeDockerLifecycleCleanup(job, { repoRoot, minimumAgeHours: 0 })
      : { status: "BLOCKED", reason: "owned container could not be safely stopped" };
    const status = stop.status === "PASS" && cleanup.status === "PASS" ? "PASS" : "BLOCKED";
    recordDockerLifecycleCleanup(job, { ...cleanup, status, reason: status === "PASS" ? "orphan recovered" : JSON.stringify({ stop, cleanup }) });
    job.recovery = { status, stop, cleanup };
    persist(job);
    results.push({ jobId: job.jobId, status, stop, cleanup });
  }
  return results;
}

export function recordDockerLifecycleCleanup(job, result) {
  job.cleanupAttempts.push({
    at: new Date().toISOString(),
    status: result?.status || "NOT_PROVEN",
    removedIds: Array.isArray(result?.removedIds) ? result.removedIds : [],
    reason: String(result?.reason || "").slice(0, 240),
  });
  persist(job);
  return job;
}

export function invokeDockerLifecycleCleanup(job, { repoRoot, minimumAgeHours = 0, whatIf = false } = {}) {
  const root = repoRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const scriptPath = path.join(root, "tools", "cleanup_clean_demo_temp.ps1");
  const powershell = process.platform === "win32" ? "powershell.exe" : "pwsh";
  if (!fs.existsSync(scriptPath)) return { status: "NOT_PROVEN", reason: `cleanup tool missing: ${scriptPath}` };
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath,
    "-JobId", job.jobId, "-Owner", job.owner, "-ComposeProject", job.composeProject,
    "-Lifecycle", DOCKER_LIFECYCLE, "-MinimumAgeHours", String(minimumAgeHours),
    "-LifecycleRecordPath", job.recordPath];
  if (whatIf) args.push("-WhatIf");
  const result = spawnSync(powershell, args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
  if (result.error) return { status: "NOT_PROVEN", reason: result.error.message };
  let parsed = null;
  try { parsed = JSON.parse(String(result.stdout || "").trim()); } catch {}
  return {
    status: result.status === 0 ? "PASS" : "BLOCKED",
    removedIds: Array.isArray(parsed?.removedIds) ? parsed.removedIds : [],
    protectedCount: Array.isArray(parsed?.protected) ? parsed.protected.length : null,
    reason: result.status === 0 ? "cleanup tool completed" : String(result.stderr || result.stdout || "cleanup tool failed").slice(-500),
    output: String(result.stdout || "").slice(-2000),
  };
}

export function createDefaultLifecycleRecordDir(prefix = "seferpakt-docker-lifecycle-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}
