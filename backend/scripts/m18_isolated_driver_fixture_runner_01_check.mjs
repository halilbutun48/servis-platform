#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "../..");
const runnerPath = path.join(repoRoot, "backend/scripts/m18_isolated_driver_fixture_runner_01.mjs");
const source = fs.readFileSync(runnerPath, "utf8");

const requiredFragments = [
  '"isolated"',
  '"ISOLATED_DEMO_READONLY"',
  '"1"',
  'only loopback API is allowed',
  'timeout: producerTimeoutMs',
  'killSignal: "SIGTERM"',
  'finally',
  'readFixturePresence',
  'readDriverAssignment',
  '"/api/driver/shifts/today"',
  'ASSIGNED_SHIFT_FIXTURE_BLOCKED',
  'hasValidShift',
  'absence.present === false',
  'secretOutput: "OMITTED"',
  '/^\\d{6}$/',
];

for (const fragment of requiredFragments) {
  assert.ok(source.includes(fragment), `fixture runner contract missing: ${fragment}`);
}

assert.ok(!source.includes("$queryRaw"), "fixture runner must not use direct SQL");
assert.ok(!source.includes("prisma."), "fixture runner must not use direct Prisma writes");
assert.ok(source.includes('request("POST", "/api/drivers"'), "fixture must use the supported driver create route");
assert.ok(source.includes('request("DELETE", `/api/drivers/${fixture.driverId}`'), "fixture must use the supported driver cleanup route");

const negativeEnv = {
  ...process.env,
  M18_DRIVER_FIXTURE_API_URL: "https://example.invalid",
  SEFERPAKT_DATABASE_MODE: "isolated",
  M18_DRIVER_FIXTURE_SCOPE: "ISOLATED_DEMO_READONLY",
  M18_DRIVER_FIXTURE_CONFIRM: "1",
};
const negative = spawnSync(process.execPath, [runnerPath], {
  cwd: repoRoot,
  env: negativeEnv,
  encoding: "utf8",
  timeout: 10000,
});
assert.notEqual(negative.status, 0, "non-loopback fixture target must fail closed");
assert.match(`${negative.stdout || ""}\n${negative.stderr || ""}`, /only loopback API is allowed/);

console.log(JSON.stringify({
  check: "m18_isolated_driver_fixture_runner_01",
  result: "PASS",
  positive: "source contract covers isolated scope, timeout, finally cleanup, absence readback and secret omission",
  negative: "non-loopback API target rejected before any fixture mutation",
}));
