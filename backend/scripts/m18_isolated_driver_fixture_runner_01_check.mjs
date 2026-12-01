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
  'finalizeActiveFixtureShift',
  '`/api/driver/shifts/${fixture.shiftId}/route`',
  '`/api/driver/shifts/${fixture.shiftId}/stops/${stop.id}/skip`',
  '`/api/driver/shifts/${fixture.shiftId}/complete`',
  'COMPLETED_BY_DRIVER_FLOW',
  'activeShiftBinding',
  'preflightRuntime',
  'PREFLIGHT',
  'AUTO_PREPARE',
  'EXECUTE',
  'VERIFY',
  'CLEANUP',
  'PRESERVE',
  'CONTINUE',
  'failureClass',
  'PRODUCT_DEFECT',
  'HARNESS_DEFECT',
  'ENVIRONMENT_BLOCK',
  'AUTH_BLOCK',
  'readDriverAssignment',
  '"/api/driver/shifts/today"',
  'ASSIGNED_SHIFT_FIXTURE_BLOCKED',
  'hasValidShift',
  'request("POST", "/api/vehicles"',
  'request("POST", "/api/shifts"',
  'request("PUT", `/api/shifts/${fixture.shiftId}/approve`',
  'request("PUT", `/api/shifts/${fixture.shiftId}/reject`',
  'readFixtureRelationPresence',
  'readFixtureRoute',
  'routeSnapshotInputHash',
  'hubLat',
  'hubLng',
  'vehicleId',
  'absence.present === false',
  'secretOutput: "OMITTED"',
  'DEFAULT_PRODUCER_TIMEOUT_MS',
  '"all-panels": 600000',
  'cleanupOnly',
  'CLEANED_WITH_HISTORICAL_RETENTION',
  'driverHistoricalRetained',
  'includeArchived=1',
  'shiftAbsent',
  'ALREADY_ABSENT',
  'cleanup-only recovery',
  'cleanup-room-reauth-',
  'never ask for a second credential',
  '/^\\d{6}$/',
];

for (const fragment of requiredFragments) {
  assert.ok(source.includes(fragment), `fixture runner contract missing: ${fragment}`);
}

assert.ok(!source.includes("$queryRaw"), "fixture runner must not use direct SQL");
assert.ok(!source.includes("prisma."), "fixture runner must not use direct Prisma writes");
assert.ok(source.includes('request("POST", "/api/drivers"'), "fixture must use the supported driver create route");
assert.ok(source.includes('request("DELETE", `/api/vehicles/${fixture.vehicleId}`'), "fixture must use the supported vehicle cleanup route");
assert.ok(source.includes('request("DELETE", `/api/drivers/${fixture.driverId}`'), "fixture must use the supported driver cleanup route");
const vehicleIndex = source.indexOf('request("POST", "/api/vehicles"');
const shiftIndex = source.indexOf('request("POST", "/api/shifts"');
const approvalIndex = source.indexOf('request("PUT", `/api/shifts/${fixture.shiftId}/approve`');
const assignmentIndex = source.indexOf('assignmentPreflight = await readDriverAssignment(fixture)');
assert.ok(vehicleIndex >= 0 && shiftIndex > vehicleIndex && approvalIndex > shiftIndex && assignmentIndex > approvalIndex,
  "fixture must prepare vehicle, create shift, approve assignment, then read the driver assignment");
assert.ok(source.includes("DRIVER_FIXTURE_SHIFT_CREDENTIAL_BLOCKED"), "fixture must fail closed without the authorized COMPANY planning credential");
assert.ok(!source.includes("console.log(companyPassword)"), "company fixture secret must never be logged");
assert.ok(source.includes('const port = Number(url.port || "5432")'), "database preflight must bind scope to the resolved loopback port");
assert.ok(source.includes('(database === "seferpakt_clean_demo" && port === 55471)'), "canonical database port must remain rejected for isolated fixture runs");

const finalizeIndex = source.indexOf('async function finalizeActiveFixtureShift');
const relationIndex = source.indexOf('let relation = fixture.shiftId');
const cleanupReadbackIndex = source.indexOf('relation = await readFixtureRelationPresence(fixture)', relationIndex);
assert.ok(finalizeIndex >= 0 && relationIndex > finalizeIndex && cleanupReadbackIndex > relationIndex,
  "cleanup must finalize an active temporary shift through the existing DRIVER flow and read absence again");
assert.ok(source.includes('if (!relation.ok || relation.present)'),
  "cleanup must fail closed when active fixture relation absence cannot be proven");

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
