#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../..");

const apiBaseUrl = String(process.env.M18_DRIVER_FIXTURE_API_URL || process.env.API_BASE_URL || "http://127.0.0.1:3000")
  .trim()
  .replace(/\/$/, "");
const fixtureScope = String(process.env.M18_DRIVER_FIXTURE_SCOPE || "").trim();
const databaseMode = String(process.env.SEFERPAKT_DATABASE_MODE || "").trim();
const confirmation = String(process.env.M18_DRIVER_FIXTURE_CONFIRM || "").trim();
const runnerMode = String(process.env.M18_DRIVER_FIXTURE_RUNNER || "all-panels").trim();
const roomIdentifier = String(process.env.M18_DRIVER_FIXTURE_ROOM_IDENTIFIER || "room@demo.com").trim();
const roomPassword = String(process.env.M18_DRIVER_FIXTURE_ROOM_PASSWORD || process.env.DEMO_PASS || "").trim();
const producerTimeoutMs = Number(process.env.M18_DRIVER_FIXTURE_TIMEOUT_MS || 180000);

const PRODUCERS = Object.freeze({
  mobile: "backend/scripts/ux_mobile_all_roles_panel_audit_01.mjs",
  premium: "backend/scripts/ux_live_panel_premium_smoke_01.mjs",
  "all-panels": "backend/scripts/ux_all_panels_reality_audit_01.mjs",
});

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function assertSafeScope() {
  let url;
  try {
    url = new URL(apiBaseUrl);
  } catch {
    throw new Error("DRIVER_FIXTURE_SCOPE_BLOCKED: invalid API URL");
  }

  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("DRIVER_FIXTURE_SCOPE_BLOCKED: only loopback API is allowed");
  }
  if (databaseMode !== "isolated") {
    throw new Error("DRIVER_FIXTURE_SCOPE_BLOCKED: SEFERPAKT_DATABASE_MODE must be isolated");
  }
  if (fixtureScope !== "ISOLATED_DEMO_READONLY") {
    throw new Error("DRIVER_FIXTURE_SCOPE_BLOCKED: fixture scope must be ISOLATED_DEMO_READONLY");
  }
  if (confirmation !== "1") {
    throw new Error("DRIVER_FIXTURE_SCOPE_BLOCKED: explicit fixture confirmation is required");
  }
  if (!roomPassword) {
    throw new Error("DRIVER_FIXTURE_CREDENTIAL_BLOCKED: ROOM fixture credential must be supplied by the environment");
  }
  if (!Number.isInteger(producerTimeoutMs) || producerTimeoutMs < 30000 || producerTimeoutMs > 600000) {
    throw new Error("DRIVER_FIXTURE_TIMEOUT_BLOCKED: timeout must be an integer between 30000 and 600000 ms");
  }
  if (!PRODUCERS[runnerMode]) {
    throw new Error(`DRIVER_FIXTURE_RUNNER_UNSUPPORTED: ${runnerMode}`);
  }
}

async function request(method, route, { token, body } = {}) {
  const headers = { "content-type": "application/json", "x-greenpack": "1" };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${apiBaseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, ok: response.ok, json };
}

async function createFixture() {
  const roomLogin = await request("POST", "/api/auth/login", {
    body: {
      email: roomIdentifier,
      password: roomPassword,
      deviceId: "m18-isolated-driver-fixture-room",
      deviceName: "M18 isolated fixture runner",
    },
  });
  const roomToken = String(roomLogin.json?.token || "");
  if (!roomLogin.ok || !roomToken) throw new Error(`DRIVER_FIXTURE_ROOM_LOGIN_BLOCKED: status=${roomLogin.status}`);

  const suffix = `${Date.now()}-${process.pid}`;
  const marker = `M18-DRIVER-FIXTURE-${suffix}`;
  const created = await request("POST", "/api/drivers", {
    token: roomToken,
    body: {
      fullName: marker,
      phone: `90555${String(Date.now()).slice(-8)}`,
      deviceInfo: `M18-ISOLATED-${suffix}`,
    },
  });
  const driverId = Number(created.json?.id || created.json?.driver?.id || 0);
  const driverCode = String(created.json?.issuedCredentials?.driverCode || "").trim();
  const temporaryPin = String(created.json?.issuedCredentials?.temporaryPin || "").trim();
  const fixture = { roomToken, driverId, driverCode, temporaryPin, marker };
  if (!created.ok || !driverId || !driverCode || !/^\d{6}$/.test(temporaryPin)) {
    const cleanup = await cleanupFixture(fixture);
    throw new Error(`DRIVER_FIXTURE_CREATE_BLOCKED: status=${created.status}`);
  }

  return fixture;
}

async function readFixturePresence(fixture) {
  const rows = await request("GET", "/api/drivers", { token: fixture.roomToken });
  if (!rows.ok) return { ok: false, status: rows.status, present: null };
  const items = Array.isArray(rows.json) ? rows.json : Array.isArray(rows.json?.items) ? rows.json.items : [];
  const present = items.some((item) => {
    const serialized = JSON.stringify(item || {});
    return Number(item?.id) === Number(fixture.driverId) || serialized.includes(fixture.marker);
  });
  return { ok: true, status: rows.status, present };
}

async function cleanupFixture(fixture) {
  if (!fixture?.roomToken || !fixture?.driverId) return { ok: false, status: 0 };
  try {
    const deleted = await request("DELETE", `/api/drivers/${fixture.driverId}`, { token: fixture.roomToken });
    if (!deleted.ok) return { ok: false, status: deleted.status };
    const absence = await readFixturePresence(fixture);
    if (absence.ok && absence.present === false) {
      return { ok: true, status: deleted.status, absenceStatus: absence.status };
    }
    return { ok: false, status: `cleanup-presence-${absence.status || "unknown"}` };
  } catch {
    // The API may commit the supported delete and reset the connection before
    // the client receives the response. Confirm absence through the same
    // authorized ROOM read path instead of retrying an unknown mutation.
    try {
      const absence = await readFixturePresence(fixture);
      if (absence.ok && absence.present === false) return { ok: true, status: "transport-confirmed-clean", absenceStatus: absence.status };
    } catch {
      // Keep the lifecycle blocked when absence cannot be proven.
    }
    return { ok: false, status: "cleanup-transport-blocked" };
  }
}

async function readDriverAssignment(fixture) {
  const login = await request("POST", "/api/auth/login", {
    body: {
      identifier: fixture.driverCode,
      password: fixture.temporaryPin,
      deviceId: "m18-isolated-driver-fixture-preflight",
      deviceName: "M18 isolated fixture preflight",
    },
  });
  const driverToken = String(login.json?.token || "");
  if (!login.ok || !driverToken) {
    return { ok: false, status: login.status, state: "DRIVER_LOGIN_BLOCKED" };
  }

  const assigned = await request("GET", "/api/driver/shifts/today", { token: driverToken });
  if (!assigned.ok) {
    return { ok: false, status: assigned.status, state: "ASSIGNMENT_READ_BLOCKED" };
  }

  const row = assigned.json?.assigned || null;
  const hasValidShift = Boolean(
    row &&
      Number(row.driverId) === Number(fixture.driverId) &&
      ["APPROVED", "ACTIVE"].includes(String(row.status || "").toUpperCase()) &&
      Number(row.vehicleId) > 0
  );

  return {
    ok: true,
    status: assigned.status,
    state: String(assigned.json?.assignmentState || "NONE"),
    assignedShiftId: Number(row?.id || 0) || null,
    hasValidShift,
  };
}

async function main() {
  assertSafeScope();
  let fixture = null;
  let producerStatus = 1;
  let producerOutcome = "NOT_STARTED";
  let cleanup = { ok: false, status: 0 };
  let assignmentPreflight = { ok: false, state: "NOT_RUN" };
  try {
    fixture = await createFixture();
    assignmentPreflight = await readDriverAssignment(fixture);
    if (!assignmentPreflight.ok) {
      producerOutcome = "AUTH_FIXTURE_BLOCKED";
    } else if (!assignmentPreflight.hasValidShift) {
      producerOutcome = "ASSIGNED_SHIFT_FIXTURE_BLOCKED";
    } else {
      const producerEnv = {
        ...process.env,
        DRIVER_DEMO_IDENTIFIER: fixture.driverCode,
        DRIVER_DEMO_PIN: fixture.temporaryPin,
        M18_SMOKE_FIXTURE_ID: fixture.marker,
        M18_SMOKE_FIXTURE_SCOPE: fixtureScope,
        SEFERPAKT_DATABASE_MODE: databaseMode,
      };
      const producer = spawnSync(process.execPath, [path.join(repoRoot, PRODUCERS[runnerMode])], {
        cwd: repoRoot,
        env: producerEnv,
        stdio: "inherit",
        timeout: producerTimeoutMs,
        killSignal: "SIGTERM",
      });
      producerStatus = Number.isInteger(producer.status) ? producer.status : 1;
      if (producer.error?.code === "ETIMEDOUT" || (producer.status === null && producer.signal)) {
        producerOutcome = "TIMEOUT";
      } else if (producer.error) {
        producerOutcome = `ERROR:${producer.error.code || "UNKNOWN"}`;
      } else if (producer.status === 0) {
        producerOutcome = "PASS";
      } else {
        producerOutcome = `EXIT_${producer.status ?? "UNKNOWN"}`;
      }
    }
  } finally {
    cleanup = await cleanupFixture(fixture);
  }

  console.log(JSON.stringify({
    fixtureScope,
    runnerMode,
    fixtureMarker: fixture.marker,
    driverId: fixture.driverId,
    secretOutput: "OMITTED",
    producerTimeoutMs,
    assignmentPreflight: {
      status: assignmentPreflight.status ?? null,
      state: assignmentPreflight.state,
      assignedShiftId: assignmentPreflight.assignedShiftId ?? null,
      hasValidShift: assignmentPreflight.hasValidShift === true,
    },
    producerOutcome,
    producerStatus,
    cleanupStatus: cleanup.status,
    cleanup: cleanup.ok ? "PASS" : "BLOCKED",
  }));

  if (producerStatus !== 0 || !cleanup.ok) process.exitCode = 1;
}

main().catch((error) => fail(error?.message || String(error)));
