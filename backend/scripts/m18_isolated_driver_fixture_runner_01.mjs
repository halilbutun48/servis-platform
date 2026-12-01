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
const companyIdentifier = String(process.env.M18_DRIVER_FIXTURE_COMPANY_IDENTIFIER || "company@demo.com").trim();
// The existing secure handoff only asks for the authorized ROOM DEMO secret.
// Reuse that in memory for the canonical COMPANY planning login when the DEMO
// roles share the approved fixture secret; a different COMPANY secret can still
// be supplied explicitly. A failed login remains fail-closed and never writes a
// credential to logs or evidence.
const companyPassword = String(process.env.M18_DRIVER_FIXTURE_COMPANY_PASSWORD || process.env.DEMO_PASS || roomPassword).trim();
const DEFAULT_PRODUCER_TIMEOUT_MS = Object.freeze({
  mobile: 300000,
  premium: 300000,
  "all-panels": 600000,
});
const producerTimeoutMs = Number(process.env.M18_DRIVER_FIXTURE_TIMEOUT_MS || DEFAULT_PRODUCER_TIMEOUT_MS[runnerMode] || 180000);
const cleanupOnly = String(process.env.M18_DRIVER_FIXTURE_CLEANUP_ONLY || "").trim() === "1";
const cleanupDriverId = Number(process.env.M18_DRIVER_FIXTURE_CLEANUP_DRIVER_ID || 0);
const cleanupVehicleId = Number(process.env.M18_DRIVER_FIXTURE_CLEANUP_VEHICLE_ID || 0);
const cleanupShiftId = Number(process.env.M18_DRIVER_FIXTURE_CLEANUP_SHIFT_ID || 0);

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
  if (cleanupOnly && (![cleanupDriverId, cleanupVehicleId, cleanupShiftId].every((id) => Number.isInteger(id) && id > 0))) {
    throw new Error("DRIVER_FIXTURE_CLEANUP_TARGET_BLOCKED: cleanup-only mode requires positive driver, vehicle and shift ids");
  }
  if (!PRODUCERS[runnerMode]) {
    throw new Error(`DRIVER_FIXTURE_RUNNER_UNSUPPORTED: ${runnerMode}`);
  }
}

async function request(method, route, { token, body } = {}) {
  const headers = { "content-type": "application/json", "x-greenpack": "1" };
  if (token) headers.authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${apiBaseUrl}${route}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    return {
      status: 0,
      ok: false,
      json: null,
      errorClass: "ENVIRONMENT_BLOCK",
      errorMessage: String(error?.message || error),
    };
  }
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, ok: response.ok, json };
}

function classifyFailure(error) {
  const text = String(error?.message || error || "");
  if (/SCOPE_BLOCKED|RUNNER_UNSUPPORTED|TIMEOUT_BLOCKED|contract/i.test(text)) return "HARNESS_DEFECT";
  if (/status=0|health status=0|ECONN|fetch|network|timeout/i.test(text)) return "ENVIRONMENT_BLOCK";
  if (/CREDENTIAL|LOGIN_BLOCKED|AUTH|password|secret/i.test(text)) return "AUTH_BLOCK";
  if (/health|Redis|DB|port|environment/i.test(text)) return "ENVIRONMENT_BLOCK";
  return "PRODUCT_DEFECT";
}

function markPhase(phases, phase, status, details = {}) {
  phases.push({ phase, status, ...details });
}

function parseIsolatedDatabaseUrl(label, rawUrl) {
  if (!rawUrl) throw new Error(`DRIVER_FIXTURE_PREFLIGHT_HARNESS_BLOCKED: ${label} database URL is missing`);
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`DRIVER_FIXTURE_PREFLIGHT_HARNESS_BLOCKED: ${label} database URL is invalid`);
  }
  const database = url.pathname.replace(/^\//, "");
  const role = decodeURIComponent(url.username || "");
  const port = Number(url.port || "5432");
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`DRIVER_FIXTURE_PREFLIGHT_ENVIRONMENT_BLOCK: ${label} database is not loopback`);
  }
  if (!database || ["personel_db", "servisdb"].includes(database) || (database === "seferpakt_clean_demo" && port === 55471)) {
    throw new Error(`DRIVER_FIXTURE_PREFLIGHT_SCOPE_BLOCKED: ${label} database is not an isolated target`);
  }
  return { host: url.hostname, port: String(port), database, role };
}

function preflightDatabaseTargets() {
  const api = parseIsolatedDatabaseUrl("API", process.env.DATABASE_URL);
  const worker = parseIsolatedDatabaseUrl("WORKER", process.env.WORKER_DATABASE_URL);
  if (!api.role || !worker.role || api.role === worker.role) {
    throw new Error("DRIVER_FIXTURE_PREFLIGHT_HARNESS_BLOCKED: API and WORKER roles must be distinct");
  }
  return { api: { ...api, role: "OMITTED_FROM_EVIDENCE" }, worker: { ...worker, role: "OMITTED_FROM_EVIDENCE" } };
}

async function preflightRuntime() {
  const health = await request("GET", "/health");
  if (!health.ok || !health.json?.ok || health.json?.dbOk !== true) {
    throw new Error(`DRIVER_FIXTURE_PREFLIGHT_ENVIRONMENT_BLOCK: health status=${health.status}`);
  }
  const runtimeIdentity = String(health.json?.version || health.json?.build?.sourceHead || "").trim();
  if (!runtimeIdentity) {
    throw new Error("DRIVER_FIXTURE_PREFLIGHT_ENVIRONMENT_BLOCK: runtime identity is missing from health");
  }
  const database = preflightDatabaseTargets();
  return {
    ok: true,
    status: health.status,
    runtimeIdentity,
    dbOk: health.json.dbOk === true,
    database,
  };
}

async function createFixture(onFixtureReady) {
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

  const roomMe = await request("GET", "/api/me", { token: roomToken });
  const roomId = Number(roomMe.json?.roomId || roomMe.json?.user?.roomId || 0);
  if (!roomMe.ok || !roomId) throw new Error(`DRIVER_FIXTURE_ROOM_SCOPE_BLOCKED: status=${roomMe.status}`);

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
  const fixture = {
    roomToken,
    roomId,
    driverId,
    driverCode,
    temporaryPin,
    marker,
    vehicleId: null,
    shiftId: null,
    routeReadback: null,
    driverToken: null,
    companyToken: null,
  };
  onFixtureReady?.(fixture);
  if (!created.ok || !driverId || !driverCode || !/^\d{6}$/.test(temporaryPin)) {
    throw new Error(`DRIVER_FIXTURE_CREATE_BLOCKED: status=${created.status}`);
  }

  const vehicle = await request("POST", "/api/vehicles", {
    token: roomToken,
    body: {
      plate: `M18F-${String(Date.now()).slice(-6)}`,
      capacity: 16,
      speedLimitKmh: 90,
      note: marker,
    },
  });
  fixture.vehicleId = Number(vehicle.json?.id || vehicle.json?.vehicle?.id || 0) || null;
  if (!vehicle.ok || !fixture.vehicleId) {
    throw new Error(`DRIVER_FIXTURE_VEHICLE_BLOCKED: status=${vehicle.status}`);
  }

  if (!companyPassword) {
    throw new Error("DRIVER_FIXTURE_SHIFT_CREDENTIAL_BLOCKED: isolated COMPANY fixture credential is required to create the temporary planning shift");
  }

  const companyLogin = await request("POST", "/api/auth/login", {
    body: {
      identifier: companyIdentifier,
      password: companyPassword,
      deviceId: "m18-isolated-driver-fixture-company",
      deviceName: "M18 isolated fixture planning",
    },
  });
  const companyToken = String(companyLogin.json?.token || "");
  fixture.companyToken = companyToken || null;
  if (!companyLogin.ok || !companyToken) {
    throw new Error(`DRIVER_FIXTURE_COMPANY_LOGIN_BLOCKED: status=${companyLogin.status}`);
  }

  const now = Date.now();
  const shiftCreated = await request("POST", "/api/shifts", {
    token: companyToken,
    body: {
      roomId,
      startAt: new Date(now - 5 * 60_000).toISOString(),
      endAt: new Date(now + 2 * 60 * 60_000).toISOString(),
      status: "REQUESTED",
      direction: "INBOUND",
      pattern: "ONE_WAY",
      hubLat: 41.015137,
      hubLng: 28.98953,
      requiredPax: 1,
      stops: [{ name: "M18 isolated fixture stop", lat: 41.015137, lng: 28.97953, order: 1, type: "MANUAL" }],
    },
  });
  fixture.shiftId = Number(shiftCreated.json?.id || shiftCreated.json?.shift?.id || 0) || null;
  if (!shiftCreated.ok || !fixture.shiftId) {
    throw new Error(`DRIVER_FIXTURE_SHIFT_CREATE_BLOCKED: status=${shiftCreated.status}`);
  }

  const approved = await request("PUT", `/api/shifts/${fixture.shiftId}/approve`, {
    token: roomToken,
    body: { vehicleId: fixture.vehicleId, driverId: fixture.driverId },
  });
  if (!approved.ok) {
    throw new Error(`DRIVER_FIXTURE_SHIFT_ASSIGNMENT_BLOCKED: status=${approved.status}`);
  }

  return fixture;
}

async function loadCleanupFixture() {
  const roomLogin = await request("POST", "/api/auth/login", {
    body: {
      email: roomIdentifier,
      password: roomPassword,
      deviceId: "m18-isolated-driver-fixture-cleanup-room",
      deviceName: "M18 isolated fixture cleanup",
    },
  });
  const roomToken = String(roomLogin.json?.token || "");
  if (!roomLogin.ok || !roomToken) throw new Error(`DRIVER_FIXTURE_ROOM_LOGIN_BLOCKED: status=${roomLogin.status}`);
  const roomMe = await request("GET", "/api/me", { token: roomToken });
  const roomId = Number(roomMe.json?.roomId || roomMe.json?.user?.roomId || 0);
  if (!roomMe.ok || !roomId) throw new Error(`DRIVER_FIXTURE_ROOM_SCOPE_BLOCKED: status=${roomMe.status}`);
  return {
    roomToken,
    roomId,
    driverId: cleanupDriverId,
    vehicleId: cleanupVehicleId,
    shiftId: cleanupShiftId,
    marker: "M18-DRIVER-FIXTURE-CLEANUP",
    driverCode: "",
    temporaryPin: "",
    routeReadback: null,
    driverToken: null,
    companyToken: null,
  };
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

async function finalizeActiveFixtureShift(fixture, relation) {
  const status = String(relation?.shiftBinding?.status || "").toUpperCase();
  if (!fixture?.shiftId || !fixture?.driverToken || !["APPROVED", "ACTIVE"].includes(status)) {
    return { ok: status === "DONE" || status === "REJECTED", status: status || "NO_SHIFT" };
  }

  const route = await request("GET", `/api/driver/shifts/${fixture.shiftId}/route`, { token: fixture.driverToken });
  if (!route.ok) return { ok: false, status: `cleanup-route-${route.status}` };

  const routeStops = Array.isArray(route.json?.routeStops)
    ? route.json.routeStops
    : (Array.isArray(route.json?.stops) ? route.json.stops : []);
  const pendingStops = routeStops.filter((stop) => String(stop?.state || "PENDING").toUpperCase() === "PENDING" && Number(stop?.id) > 0);
  for (const stop of pendingStops) {
    const skipped = await request("POST", `/api/driver/shifts/${fixture.shiftId}/stops/${stop.id}/skip`, {
      token: fixture.driverToken,
      body: {},
    });
    if (!skipped.ok && skipped.status !== 409) {
      return { ok: false, status: `cleanup-stop-${skipped.status}` };
    }
  }

  const completed = await request("POST", `/api/driver/shifts/${fixture.shiftId}/complete`, {
    token: fixture.driverToken,
    body: {},
  });
  return {
    ok: completed.ok || completed.status === 409,
    status: completed.ok ? "COMPLETED_BY_DRIVER_FLOW" : `cleanup-complete-${completed.status}`,
    skippedStopCount: pendingStops.length,
  };
}

async function cleanupFixture(fixture) {
  if (!fixture?.roomToken || !fixture?.driverId) {
    return { ok: true, status: "NO_FIXTURE", relationAbsent: true, vehicleAbsent: true };
  }
  try {
    // The producer may rotate or expire the ROOM session while it exercises
    // the role panels. Re-authenticate with the same in-memory secret before
    // cleanup; never ask for a second credential or reuse a stale token.
    const roomLogin = await request("POST", "/api/auth/login", {
      body: {
        email: roomIdentifier,
        password: roomPassword,
        deviceId: "m18-isolated-driver-fixture-cleanup-room",
        deviceName: "M18 isolated fixture cleanup",
      },
    });
    const refreshedRoomToken = String(roomLogin.json?.token || "");
    if (!roomLogin.ok || !refreshedRoomToken) {
      return { ok: false, status: `cleanup-room-reauth-${roomLogin.status}`, relationAbsent: false, vehicleAbsent: false, authBlocked: true };
    }
    fixture.roomToken = refreshedRoomToken;

    if (fixture.shiftId && !fixture.driverToken) {
      const login = await request("POST", "/api/auth/login", {
        body: {
          identifier: fixture.driverCode,
          password: fixture.temporaryPin,
          deviceId: "m18-isolated-driver-fixture-cleanup",
          deviceName: "M18 isolated fixture cleanup",
        },
      });
      fixture.driverToken = String(login.json?.token || "") || null;
    }

    let shiftRejected = true;
    if (fixture.shiftId) {
      const rejected = await request("PUT", `/api/shifts/${fixture.shiftId}/reject`, {
        token: fixture.roomToken,
        body: { reason: fixture.marker || "M18 isolated driver fixture cleanup" },
      });
      shiftRejected = rejected.ok || rejected.status === 404 || rejected.status === 409;
    }

    let relation = fixture.shiftId
      ? await readFixtureRelationPresence(fixture)
      : { ok: true, present: false, state: "NO_SHIFT_CREATED" };
    let shiftFinalized = null;
    if (!shiftRejected && relation.ok && relation.present) {
      shiftFinalized = await finalizeActiveFixtureShift(fixture, relation);
      if (shiftFinalized.ok) relation = await readFixtureRelationPresence(fixture);
    }
    if (!relation.ok || relation.present) {
      return { ok: false, status: "cleanup-relation-blocked", relation, shiftRejected, shiftFinalized };
    }

    let vehicleDeleted = true;
    let vehicleAbsent = true;
    let vehicleArchived = false;
    let vehicleActionStatus = "ALREADY_ABSENT";
    if (fixture.vehicleId) {
      const vehicles = await request("GET", "/api/vehicles", { token: fixture.roomToken });
      const rows = Array.isArray(vehicles.json) ? vehicles.json : Array.isArray(vehicles.json?.items) ? vehicles.json.items : [];
      vehicleAbsent = vehicles.ok && !rows.some((item) => Number(item?.id) === Number(fixture.vehicleId) || JSON.stringify(item || {}).includes(fixture.marker));
      let deletedVehicle = { ok: vehicleAbsent, status: vehicleAbsent ? 404 : null, json: null };
      if (!vehicleAbsent) {
        deletedVehicle = await request("DELETE", `/api/vehicles/${fixture.vehicleId}`, { token: fixture.roomToken });
        vehicleActionStatus = deletedVehicle.status;
      }
      vehicleDeleted = deletedVehicle.ok || deletedVehicle.status === 404;
      const activeVehicles = await request("GET", "/api/vehicles", { token: fixture.roomToken });
      const activeRows = Array.isArray(activeVehicles.json) ? activeVehicles.json : Array.isArray(activeVehicles.json?.items) ? activeVehicles.json.items : [];
      vehicleAbsent = activeVehicles.ok && !activeRows.some((item) => Number(item?.id) === Number(fixture.vehicleId) || JSON.stringify(item || {}).includes(fixture.marker));
      const allVehicles = await request("GET", "/api/vehicles?includeArchived=1", { token: fixture.roomToken });
      const allRows = Array.isArray(allVehicles.json) ? allVehicles.json : Array.isArray(allVehicles.json?.items) ? allVehicles.json.items : [];
      const retainedVehicle = allRows.find((item) => Number(item?.id) === Number(fixture.vehicleId)) || null;
      vehicleArchived = Boolean(deletedVehicle.json?.archived === true || retainedVehicle?.archivedAt);
      if (vehicleAbsent && vehicleArchived) vehicleActionStatus = "ARCHIVED_READBACK";
      if (!vehicleAbsent) return { ok: false, status: "cleanup-vehicle-blocked", vehicleDeleted, vehicleAbsent, vehicleArchived, vehicleActionStatus, relationAbsent: true, shiftFinalized };
    }

    const beforeDrivers = await request("GET", "/api/drivers", { token: fixture.roomToken });
    const beforeRows = Array.isArray(beforeDrivers.json) ? beforeDrivers.json : Array.isArray(beforeDrivers.json?.items) ? beforeDrivers.json.items : [];
    let driverAbsent = beforeDrivers.ok && !beforeRows.some((item) => Number(item?.id) === Number(fixture.driverId));
    let deleted = { ok: driverAbsent, status: driverAbsent ? 404 : null, json: null };
    if (!driverAbsent) {
      deleted = await request("DELETE", `/api/drivers/${fixture.driverId}`, { token: fixture.roomToken });
      driverAbsent = deleted.ok;
      if (!deleted.ok && deleted.status === 404) {
        const after404 = await readFixturePresence(fixture);
        driverAbsent = after404.ok && after404.present === false;
      }
    }
    const driverHistoricalRetained = !deleted.ok && deleted.json?.code === "HAS_SHIFT_HISTORY";
    let deviceReset = null;
    if (driverHistoricalRetained) {
      deviceReset = await request("POST", `/api/drivers/${fixture.driverId}/reset-device`, {
        token: fixture.roomToken,
        body: {},
      });
    }
    if (!deleted.ok && !driverHistoricalRetained && !driverAbsent) return { ok: false, status: deleted.status, vehicleDeleted, vehicleAbsent, vehicleArchived };
    const absence = await readFixturePresence(fixture);
    const relationAbsent = absence.ok && absence.present === false;
    const driverAccessCleared = driverAbsent || deviceReset?.ok === true;
    if (absence.ok && relationAbsent && vehicleDeleted && vehicleAbsent && driverAccessCleared) {
      return {
        ok: true,
        status: driverHistoricalRetained ? "CLEANED_WITH_HISTORICAL_RETENTION" : (deleted.status || "ALREADY_ABSENT"),
        absenceStatus: absence.status,
        vehicleAbsent,
        vehicleArchived,
        vehicleActionStatus,
        relationAbsent,
        driverAbsent,
        driverHistoricalRetained,
        deviceReset: deviceReset?.ok === true,
        shiftFinalized,
      };
    }
    return {
      ok: false,
      status: `cleanup-presence-${absence.status || "unknown"}`,
      vehicleAbsent,
      vehicleArchived,
      vehicleActionStatus,
      relationAbsent,
      driverAbsent,
      driverHistoricalRetained,
      deviceReset: deviceReset?.ok === true,
      shiftFinalized,
      relation: absence,
    };
  } catch {
    // The API may commit the supported delete and reset the connection before
    // the client receives the response. Confirm absence through the same
    // authorized ROOM read path instead of retrying an unknown mutation.
    try {
      const absence = await readFixturePresence(fixture);
      if (absence.ok && absence.present === false) return { ok: true, status: "transport-confirmed-clean", absenceStatus: absence.status, relationAbsent: true };
    } catch {
      // Keep the lifecycle blocked when absence cannot be proven.
    }
    return { ok: false, status: "cleanup-transport-blocked" };
  }
}

async function readFixtureRelationPresence(fixture) {
  if (!fixture?.roomToken || !fixture?.driverId || !fixture?.shiftId) return { ok: false, present: null, state: "NOT_READY" };
  const [today, shift, drivers] = await Promise.all([
    fixture.driverToken ? request("GET", "/api/driver/shifts/today", { token: fixture.driverToken }) : Promise.resolve(null),
    request("GET", `/api/shifts/${fixture.shiftId}`, { token: fixture.roomToken }),
    request("GET", "/api/drivers", { token: fixture.roomToken }),
  ]);
  const assigned = today?.json?.assigned || null;
  const driverRows = Array.isArray(drivers?.json) ? drivers.json : Array.isArray(drivers?.json?.items) ? drivers.json.items : [];
  const driverRow = driverRows.find((item) => Number(item?.id) === Number(fixture.driverId)) || null;
  const activeDriverRelation = Boolean(
    driverRow
      && (driverRow?.boundVehicle?.id
        || driverRow?.currentShift?.id
        || driverRow?.nextShift?.id
        || String(driverRow?.ops?.assignmentState || "NONE").toUpperCase() !== "NONE"),
  );
  const shiftStatus = String(shift.json?.status || "").toUpperCase();
  const activeShiftBinding = shift.ok
    && ["APPROVED", "ACTIVE"].includes(shiftStatus)
    && (Number(shift.json?.driverId || 0) === Number(fixture.driverId) || Number(shift.json?.vehicleId || 0) === Number(fixture.vehicleId));
  const relationPresent = Boolean(
    (today?.ok && Number(assigned?.id || 0) === Number(fixture.shiftId)) ||
    activeShiftBinding ||
    activeDriverRelation,
  );
  const routeReady = Boolean(
    shift.ok
      && Array.isArray(shift.json?.stops)
      && shift.json.stops.length > 0
      && String(shift.json?.routeSnapshotInputHash || "").trim(),
  );
  const shiftAbsent = shift.status === 404;
  return {
    ok: Boolean((shift.ok || shiftAbsent) && drivers?.ok && (today == null || today.ok)),
    present: relationPresent,
    shiftAbsent,
    routeReady,
    todayStatus: today?.status ?? null,
    shiftStatus: shift.status,
    shiftBinding: shift.ok ? { status: shift.json?.status || null, driverId: shift.json?.driverId || null, vehicleId: shift.json?.vehicleId || null } : null,
    driverReadback: driverRow
      ? { id: driverRow.id, assignmentState: driverRow?.ops?.assignmentState || null, boundVehicleId: driverRow?.boundVehicle?.id || null, currentShiftId: driverRow?.currentShift?.id || null, nextShiftId: driverRow?.nextShift?.id || null }
      : null,
  };
}

async function readFixtureRoute(fixture) {
  const shift = await request("GET", `/api/shifts/${fixture.shiftId}`, { token: fixture.roomToken });
  const routeReady = Boolean(
    shift.ok
      && Array.isArray(shift.json?.stops)
      && shift.json.stops.length > 0
      && String(shift.json?.routeSnapshotInputHash || "").trim(),
  );
  return {
    ok: shift.ok && routeReady,
    status: shift.status,
    routeReady,
    stopCount: Array.isArray(shift.json?.stops) ? shift.json.stops.length : 0,
    routeSnapshotInputHash: shift.ok ? shift.json?.routeSnapshotInputHash || null : null,
    routeSnapshotValidatedAt: shift.ok ? shift.json?.routeSnapshotValidatedAt || null : null,
  };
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
  fixture.driverToken = driverToken;

  const assigned = await request("GET", "/api/driver/shifts/today", { token: driverToken });
  if (!assigned.ok) {
    return { ok: false, status: assigned.status, state: "ASSIGNMENT_READ_BLOCKED" };
  }

  const row = assigned.json?.assigned || null;
  fixture.routeReadback = await readFixtureRoute(fixture);
  const hasValidShift = Boolean(
    row &&
      Number(row.driverId) === Number(fixture.driverId) &&
      ["APPROVED", "ACTIVE"].includes(String(row.status || "").toUpperCase()) &&
      Number(row.vehicleId) > 0 &&
      fixture.routeReadback.ok
  );

  return {
    ok: true,
    status: assigned.status,
    state: String(assigned.json?.assignmentState || "NONE"),
    assignedShiftId: Number(row?.id || 0) || null,
    hasValidShift,
    routeReadback: fixture.routeReadback,
  };
}

async function main() {
  let fixture = null;
  let producerStatus = 1;
  let producerOutcome = "NOT_STARTED";
  let cleanup = { ok: true, status: "NOT_RUN", relationAbsent: true, vehicleAbsent: true };
  let assignmentPreflight = { ok: false, state: "NOT_RUN" };
  let preflight = { ok: false, status: 0, runtimeIdentity: null, dbOk: false };
  let failureClass = null;
  let failureReason = null;
  let currentPhase = "PREFLIGHT";
  const lifecyclePhases = [];

  try {
    markPhase(lifecyclePhases, "PREFLIGHT", "RUNNING");
    assertSafeScope();
    preflight = await preflightRuntime();
    markPhase(lifecyclePhases, "PREFLIGHT", "PASS", {
      runtimeIdentity: preflight.runtimeIdentity,
      dbOk: preflight.dbOk,
    });

    currentPhase = "AUTO_PREPARE";
    markPhase(lifecyclePhases, "AUTO_PREPARE", "RUNNING");
    if (cleanupOnly) {
      fixture = await loadCleanupFixture();
      markPhase(lifecyclePhases, "AUTO_PREPARE", "PASS", { cleanupOnly: true, targetIds: "OMITTED_FROM_EVIDENCE" });
      currentPhase = "EXECUTE";
      markPhase(lifecyclePhases, "EXECUTE", "SKIP", { reason: "cleanup-only recovery" });
      currentPhase = "VERIFY";
      markPhase(lifecyclePhases, "VERIFY", "SKIP", { reason: "cleanup-only recovery" });
      producerOutcome = "CLEANUP_ONLY";
      producerStatus = 0;
    } else {
      fixture = await createFixture((createdFixture) => { fixture = createdFixture; });
      markPhase(lifecyclePhases, "AUTO_PREPARE", "PASS", { vehiclePrepared: true, shiftPrepared: true });

      currentPhase = "EXECUTE";
      markPhase(lifecyclePhases, "EXECUTE", "RUNNING");
      assignmentPreflight = await readDriverAssignment(fixture);
      if (!assignmentPreflight.ok) {
        producerOutcome = "AUTH_FIXTURE_BLOCKED";
        throw new Error(`DRIVER_FIXTURE_ASSIGNMENT_AUTH_BLOCKED: status=${assignmentPreflight.status}`);
      } else if (!assignmentPreflight.hasValidShift) {
        producerOutcome = "ASSIGNED_SHIFT_FIXTURE_BLOCKED";
        throw new Error(`DRIVER_FIXTURE_ASSIGNMENT_PRODUCT_BLOCKED: status=${assignmentPreflight.status}`);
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
        if (producerStatus !== 0) {
          throw new Error(`DRIVER_FIXTURE_PRODUCER_FAILED: outcome=${producerOutcome}`);
        }
      }
      markPhase(lifecyclePhases, "EXECUTE", "PASS", { producerOutcome });

      currentPhase = "VERIFY";
      markPhase(lifecyclePhases, "VERIFY", "RUNNING");
      if (assignmentPreflight.hasValidShift !== true || assignmentPreflight.assignedShiftId !== fixture.shiftId) {
        throw new Error("DRIVER_FIXTURE_VERIFY_BLOCKED: assignment readback is not bound to the created shift");
      }
      markPhase(lifecyclePhases, "VERIFY", "PASS", {
        assignedShiftId: assignmentPreflight.assignedShiftId,
        routeReady: assignmentPreflight.routeReadback?.ok === true,
      });
    }
  } catch (error) {
    failureClass = classifyFailure(error);
    failureReason = String(error?.message || error);
    const alreadyRecorded = lifecyclePhases.some((entry) => entry.phase === currentPhase && entry.status === "BLOCKED");
    if (!alreadyRecorded) markPhase(lifecyclePhases, currentPhase, "BLOCKED", { failureClass, reason: failureReason });
  } finally {
    currentPhase = "CLEANUP";
    markPhase(lifecyclePhases, "CLEANUP", "RUNNING");
    try {
      cleanup = await cleanupFixture(fixture);
      markPhase(lifecyclePhases, "CLEANUP", cleanup.ok ? "PASS" : "BLOCKED", {
        relationAbsent: cleanup.relationAbsent === true,
        vehicleAbsent: cleanup.vehicleAbsent === true,
        vehicleArchived: cleanup.vehicleArchived === true,
        driverAbsent: cleanup.driverAbsent === true,
        driverHistoricalRetained: cleanup.driverHistoricalRetained === true,
        shiftFinalized: cleanup.shiftFinalized ?? null,
      });
    } catch (error) {
      cleanup = { ok: false, status: "cleanup-exception", relationAbsent: false, vehicleAbsent: false };
      if (!failureClass) {
        failureClass = classifyFailure(error);
        failureReason = String(error?.message || error);
      }
      markPhase(lifecyclePhases, "CLEANUP", "BLOCKED", { failureClass, reason: failureReason });
    }
    markPhase(lifecyclePhases, "PRESERVE", cleanup.ok ? "PASS" : "BLOCKED", {
      secretOutput: "OMITTED",
      fixtureEvidence: "stdout-only",
    });
    markPhase(lifecyclePhases, "CONTINUE", cleanup.ok && !failureClass ? "READY" : "BLOCKED");
  }

  console.log(JSON.stringify({
    fixtureScope,
    runnerMode,
    fixtureMarker: fixture?.marker ?? null,
    driverId: fixture?.driverId ?? null,
    vehicleId: fixture?.vehicleId ?? null,
    shiftId: fixture?.shiftId ?? null,
    routeReadback: fixture?.routeReadback ?? null,
    secretOutput: "OMITTED",
    producerTimeoutMs,
    assignmentPreflight: {
      status: assignmentPreflight.status ?? null,
      state: assignmentPreflight.state,
      assignedShiftId: assignmentPreflight.assignedShiftId ?? null,
      hasValidShift: assignmentPreflight.hasValidShift === true,
      routeReadback: assignmentPreflight.routeReadback ?? null,
    },
    preflight,
    lifecyclePhases,
    failureClass,
    failureReason,
    producerOutcome,
    producerStatus,
    cleanupStatus: cleanup.status,
    cleanupEvidence: cleanup,
    cleanup: cleanup.ok ? "PASS" : "BLOCKED",
  }));

  if (producerStatus !== 0 || !cleanup.ok || failureClass) process.exitCode = 1;
}

main().catch((error) => fail(error?.message || String(error)));
