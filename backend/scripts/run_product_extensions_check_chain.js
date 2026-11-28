#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runStructuredScriptChain } from "./lib/guardRunnerContracts.js";
import { productExtensionsChecks } from "./lib/productExtensionsRegistry.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const productFlowChecker = path.join(repoRoot, "backend", "scripts", "product_flow_button_audit_01_check.js");
const productFlowProducer = path.join(repoRoot, "backend", "scripts", "product_flow_button_audit_01.mjs");
const roleBasedChecker = path.join(repoRoot, "backend", "scripts", "role_based_simple_navigation_and_task_home_01_check.js");
const roleBasedProducer = path.join(repoRoot, "backend", "scripts", "role_based_simple_navigation_and_task_home_01_browser.mjs");
const productFlowReport = path.join(repoRoot, "backend", "artifacts", "browser-smoke", "PRODUCT_FLOW_BUTTON_AUDIT_01", "report.json");
const roleBasedReport = path.join(repoRoot, "backend", "artifacts", "browser-smoke", "role-based-simple-navigation-and-task-home-01", "report.json");
const backupEvidence = path.join(repoRoot, "backend", "artifacts", "data-integrity", "DATABASE_BACKUP_RETENTION_AND_INTEGRITY_01", "acceptance.json");
const backupChecker = path.join(repoRoot, "backend", "scripts", "database_backup_retention_and_integrity_01_check.js");

function currentHead() {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function canonicalBackupEvidencePasses() {
  if (!fs.existsSync(backupChecker)) return { ok: false, detail: "canonical backup checker is missing" };
  const result = spawnSync(process.execPath, [backupChecker], {
    cwd: repoRoot,
    env: process.env,
    encoding: "utf8",
    windowsHide: true,
    timeout: 30_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`.trim().split(/\r?\n/u).slice(-1)[0] || "no checker output";
  return { ok: result.status === 0, detail: output.replace(/\s+/gu, " ").slice(0, 260) };
}

function checkRuntimeBoundary() {
  const checks = [];
  if (process.env.CLEAN_CLONE_VERIFICATION === "1") {
    const runtimeDataDir = String(process.env.RUNTIME_DATA_DIR || "").trim();
    const repoRuntimeDir = path.join(repoRoot, "backend", "artifacts", "runtime-data");
    checks.push({
      id: "external-runtime-data",
      ok: Boolean(runtimeDataDir) && !path.resolve(runtimeDataDir).toLowerCase().startsWith(path.resolve(repoRuntimeDir).toLowerCase()),
      detail: runtimeDataDir ? "external runtime-data configured" : "RUNTIME_DATA_DIR is missing",
    });
  }
  return checks;
}

function checkEvidencePresence(head) {
  const checks = [];
  const productFlow = readJson(productFlowReport);
  const roleBased = readJson(roleBasedReport);
  const backup = readJson(backupEvidence);
  const backupCheck = canonicalBackupEvidencePasses();

  checks.push({
    id: "product-flow-report",
    ok: Boolean(productFlow),
    detail: productFlow ? `report present (${productFlowReport})` : "generated Chromium report is missing; run the canonical producer first",
  });
  checks.push({
    id: "role-based-report",
    ok: Boolean(roleBased),
    detail: roleBased ? `report present (${roleBasedReport})` : "current role-based Chromium report is missing; run the authorized role producer first",
  });
  checks.push({
    id: "role-based-head",
    ok: Boolean(roleBased && roleBased.sourceHead === head),
    detail: roleBased ? `reportHead=${roleBased.sourceHead || "missing"} currentHead=${head}` : "role report is unavailable",
  });
  checks.push({
    id: "backup-evidence",
    ok: Boolean(backup && backup.pass === true && backup.sourceHead && backupCheck.ok),
    detail: backup
      ? `evidenceHead=${backup.sourceHead || "missing"} currentHead=${head} canonicalBackupCheck=${backupCheck.detail}`
      : "canonical backup acceptance evidence is missing",
  });
  if ((!roleBased || roleBased.sourceHead !== head) && !String(process.env.DRIVER_DEMO_PIN || "").trim()) {
    checks.push({
      id: "driver-fixture",
      ok: false,
      detail: "AUTH_FIXTURE_BLOCKED: DRIVER_DEMO_PIN is not supplied by an authorized DEMO fixture",
    });
  }
  return checks;
}

function printPreflight(checks, mode) {
  console.log(`=== M18 FINAL ACCEPTANCE PREFLIGHT (${mode}) ===`);
  for (const check of checks) console.log(`${check.ok ? "PASS" : "BLOCKED"} ${check.id}: ${check.detail}`);
  const blocked = checks.filter((check) => !check.ok);
  console.log(`PREFLIGHT ${blocked.length === 0 ? "PASS" : "BLOCKED"} pass=${checks.length - blocked.length}/${checks.length} blocked=${blocked.length}`);
  return blocked.length === 0;
}

function runNodeScript(scriptPath) {
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: repoRoot,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) {
    console.error(`PREFLIGHT producer error: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function runProducerSequence() {
  console.log("=== M18 EVIDENCE PRODUCER SEQUENCE ===");
  console.log("--- 01/02 product-flow Chromium producer ---");
  const productFlowStatus = runNodeScript(productFlowProducer);
  if (productFlowStatus !== 0) {
    console.error(`BLOCKED product-flow producer exit=${productFlowStatus}`);
    return productFlowStatus;
  }
  if (!String(process.env.DRIVER_DEMO_PIN || "").trim()) {
    // Product-flow evidence is independent of the DRIVER credential. Keep the
    // final DRIVER gate blocked, but do not discard safe non-DRIVER evidence.
    console.error("BLOCKED role-based producer: AUTH_FIXTURE_BLOCKED: DRIVER_DEMO_PIN is not supplied by an authorized DEMO fixture; product-flow evidence retained");
    return 0;
  }
  console.log("--- 02/02 role-based Chromium producer ---");
  const roleBasedStatus = runNodeScript(roleBasedProducer);
  if (roleBasedStatus !== 0) {
    console.error(`BLOCKED role-based producer exit=${roleBasedStatus}`);
    return roleBasedStatus;
  }
  return 0;
}

function runEvidenceChecker(scriptPath, label) {
  if (!fs.existsSync(scriptPath)) {
    console.error(`BLOCKED ${label}: canonical checker is missing`);
    return 1;
  }
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: repoRoot,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) {
    console.error(`BLOCKED ${label}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function runFinalAcceptancePreflight({ prepareEvidence = false } = {}) {
  if (prepareEvidence) {
    const producerStatus = runProducerSequence();
    if (producerStatus !== 0) return false;
  }

  let head;
  try {
    head = currentHead();
  } catch (error) {
    console.error(`BLOCKED source-head: ${error?.message || String(error)}`);
    return false;
  }

  const checks = [...checkRuntimeBoundary(), ...checkEvidencePresence(head)];
  const staticPass = printPreflight(checks, prepareEvidence ? "producer+check" : "check-only");
  if (!staticPass) return false;

  console.log("--- canonical evidence checker: product-flow ---");
  if (runEvidenceChecker(productFlowChecker, "product-flow checker") !== 0) return false;
  console.log("--- canonical evidence checker: role-based ---");
  if (runEvidenceChecker(roleBasedChecker, "role-based checker") !== 0) return false;
  return true;
}

async function main() {
  const preflightOnly = process.argv.includes("--preflight-only");
  const prepareEvidence = process.argv.includes("--prepare-evidence");
  if (!runFinalAcceptancePreflight({ prepareEvidence })) {
    process.exitCode = 1;
    return;
  }
  if (preflightOnly) {
    console.log("=== M18 FINAL ACCEPTANCE PREFLIGHT PASS ===");
    return;
  }
  const code = await runStructuredScriptChain(productExtensionsChecks, {
    label: "PRODUCT EXTENSIONS CHECK CHAIN",
  });
  process.exit(code);
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
