#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";
import {
  createDockerLifecycleJob,
  dockerLifecycleLabelArgs,
  finalizeDockerLifecycleJob,
  invokeDockerLifecycleCleanup,
  registerDockerLifecycleContainer,
  stopDockerLifecycleContainers,
} from "./lib/dockerLifecycleContract.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const backendRoot = path.join(repoRoot, "backend");
const prismaCli = path.join(backendRoot, "node_modules", "prisma", "build", "index.js");
const schemaFile = path.join(backendRoot, "prisma", "schema.prisma");
const checks = [];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || repoRoot,
    env: options.env || process.env,
    encoding: "utf8",
    windowsHide: true,
    shell: process.platform === "win32" && /\.cmd$/iu.test(command),
    timeout: options.timeout || 300_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) {
    const output = `${result.stderr || ""}${result.stdout || ""}`
      .replace(/postgres(?:ql)?:\/\/[^\s)]+/giu, "postgresql://[redacted]")
      .slice(-3000);
    throw new Error(`${command} failed: ${output}`);
  }
  return String(result.stdout || "").trim();
}

function docker(args, options = {}) {
  return run("docker", args, { ...options, timeout: options.timeout || 300_000 });
}

function safeToken(prefix) {
  return `${prefix}-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
}

function record(name, pass, details = {}) {
  checks.push({ name, pass, ...details });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}`);
}

function startPostgres(container, job) {
  const password = `p${crypto.randomBytes(18).toString("hex")}`;
  const database = "cont65_recovery";
  docker([
    "run", "--detach", "--publish", "127.0.0.1::5432", "--name", container,
    ...dockerLifecycleLabelArgs(job),
    "--tmpfs", "/var/lib/postgresql/data",
    "--env", "POSTGRES_USER=cont65_app",
    "--env", `POSTGRES_PASSWORD=${password}`,
    "--env", `POSTGRES_DB=${database}`,
    "postgres:16",
  ]);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "cont65_app", "-d", database], { timeout: 20_000 });
      const published = docker(["port", container, "5432/tcp"]);
      const match = published.match(/:(\d+)\s*$/mu);
      if (!match) throw new Error("isolated PostgreSQL port was not published");
      return {
        url: `postgresql://cont65_app:${password}@127.0.0.1:${match[1]}/${database}?schema=public`,
        database,
      };
    } catch {
      const until = Date.now() + 1_000;
      while (Date.now() < until) {}
    }
  }
  throw new Error("isolated PostgreSQL did not become ready");
}

async function main() {
  const recordDir = fs.mkdtempSync(path.join(os.tmpdir(), "seferpakt-cont65-recovery-"));
  const token = crypto.randomBytes(4).toString("hex");
  const container = `seferpakt_cont65_recovery_${process.pid}_${token}`;
  const lifecycle = createDockerLifecycleJob({
    recordDir,
    owner: "m18-cont65-passkey-recovery",
    jobId: `cont65-recovery-${process.pid}-${token}`,
    composeProject: `seferpakt-cont65-recovery-${process.pid}-${token}`,
    evidenceId: "M18_CONT65_PASSKEY_RECOVERY_POSTGRES_ACCEPTANCE",
    mountPolicy: "ephemeral-tmpfs",
    retentionUntil: new Date(Date.now() - 1_000),
    rollbackUntil: new Date(Date.now() - 1_000),
  });
  registerDockerLifecycleContainer(lifecycle, container);
  let client = null;
  let result = "FAILED";
  try {
    const target = startPostgres(container, lifecycle);
    run(process.execPath, [prismaCli, "migrate", "deploy", "--schema", schemaFile], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: target.url, PRISMA_GENERATE_SKIP_AUTOINSTALL: "1" },
      timeout: 300_000,
    });
    record("isolated PostgreSQL migration deploy", true, { database: target.database });

    client = new PrismaClient({ datasources: { db: { url: target.url } } });
    const tables = await client.$queryRaw`SELECT table_schema, table_name FROM information_schema.tables WHERE lower(table_name) LIKE '%recovery%' ORDER BY table_name`;
    const table = await client.$queryRaw`SELECT to_regclass('public."PasskeyRecoveryRequest"')::text AS name`;
    if (!tables.some((item) => item.table_schema === "public" && item.table_name === "PasskeyRecoveryRequest")) throw new Error(`recovery table is absent after migration: ${JSON.stringify({ tables, regclass: table[0]?.name || null })}`);
    record("durable recovery table exists", true);

    const user = await client.user.create({
      data: {
        email: `cont65-${process.pid}-${token}@invalid.test`,
        passwordHash: "test-only-disposable-password-hash",
        role: "COMPANY",
        fullName: "CONT65 disposable recovery user",
      },
      select: { id: true },
    });
    const rawToken = `recovery-${crypto.randomBytes(24).toString("hex")}`;
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const request = await client.passkeyRecoveryRequest.create({
      data: {
        targetUserId: user.id,
        tokenHash,
        idempotencyKey: `cont65-${process.pid}-${token}`,
        expiresAt: new Date(Date.now() + 60 * 60 * 1_000),
      },
      select: { id: true, status: true, tokenHash: true },
    });
    if (request.status !== "PENDING" || request.tokenHash === rawToken) throw new Error("recovery token/state persistence contract failed");
    record("recovery request persists without raw token", true);

    let duplicateRejected = false;
    try {
      await client.passkeyRecoveryRequest.create({
        data: {
          targetUserId: user.id,
          tokenHash: crypto.createHash("sha256").update(`${rawToken}-duplicate`).digest("hex"),
          idempotencyKey: `cont65-${process.pid}-${token}`,
          expiresAt: new Date(Date.now() + 60 * 60 * 1_000),
        },
      });
    } catch (error) {
      duplicateRejected = error?.code === "P2002";
    }
    if (!duplicateRejected) throw new Error("duplicate idempotency key was accepted");
    record("duplicate recovery request is rejected", true);

    const approved = await client.passkeyRecoveryRequest.updateMany({
      where: { id: request.id, status: "PENDING", expiresAt: { gt: new Date() } },
      data: { status: "APPROVED", approvedAt: new Date() },
    });
    const consumed = await client.passkeyRecoveryRequest.updateMany({
      where: { id: request.id, status: "APPROVED", expiresAt: { gt: new Date() } },
      data: { status: "CONSUMED", consumedAt: new Date() },
    });
    const replay = await client.passkeyRecoveryRequest.updateMany({
      where: { id: request.id, status: "APPROVED", expiresAt: { gt: new Date() } },
      data: { status: "CONSUMED", consumedAt: new Date() },
    });
    if (approved.count !== 1 || consumed.count !== 1 || replay.count !== 0) throw new Error("recovery state transition is not single-use");
    record("approval, consumption and replay rejection are durable", true, { approved: approved.count, consumed: consumed.count, replay: replay.count });
    await client.passkeyRecoveryRequest.delete({ where: { id: request.id } });
    await client.user.delete({ where: { id: user.id } });
    record("disposable recovery rows removed", true);
    result = "PASS";
  } finally {
    if (client) await client.$disconnect();
    const stop = stopDockerLifecycleContainers(lifecycle);
    finalizeDockerLifecycleJob(lifecycle, {
      state: result === "PASS" ? "completed" : "failed",
      cleanupApproved: stop.status === "PASS",
      reason: result === "PASS" ? "recovery evidence durable" : "recovery acceptance failed",
    });
    const cleanup = invokeDockerLifecycleCleanup(lifecycle, { repoRoot, minimumAgeHours: 0 });
    if (stop.status !== "PASS" || cleanup.status !== "PASS") {
      throw new Error(`disposable lifecycle cleanup did not pass: ${stop.status}/${cleanup.status}`);
    }
    fs.rmSync(recordDir, { recursive: true, force: true });
  }
  console.log(JSON.stringify({
    evidence: "M18_CONT65_PASSKEY_RECOVERY_POSTGRES_ACCEPTANCE",
    result,
    checks: checks.length,
    failed: checks.filter((item) => !item.pass).length,
    databaseWrites: "isolated-only",
    canonicalRuntimeChanged: false,
    cleanup: "PASS",
  }));
}

main().catch((error) => {
  console.error(`FAIL recovery acceptance: ${String(error?.message || error).replace(/postgres(?:ql)?:\/\/[^\s)]+/giu, "postgresql://[redacted]")}`);
  process.exitCode = 1;
});
