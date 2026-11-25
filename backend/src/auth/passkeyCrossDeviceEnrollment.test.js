import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.PASSKEY_RECOVERY_WINDOW_SEC = "900";
process.env.PASSKEY_RECOVERY_MAX_REQUESTS = "3";

const { ENV } = await import("../env.js");
const { createCrossDeviceEnrollmentRequest } = await import("./passkey.js");

const passwordHash = await bcrypt.hash("correct-password", 4);
const req = {
  user: { id: 7, role: "ROOM", roomId: 11, companyId: null, passwordHash },
  auth: { sv: 3, jti: "target-session-1" },
  headers: {},
  socket: { remoteAddress: "127.0.0.1" },
};

function bindingFor(request) {
  return crypto.createHash("sha256")
    .update(JSON.stringify({
      userId: request.user.id,
      sessionVersion: request.auth.sv,
      tokenId: request.auth.jti,
      roomId: request.user.roomId,
      companyId: request.user.companyId,
    }), "utf8")
    .digest("hex");
}

function makeDb({ existing = null, activeCount = 1 } = {}) {
  const writes = [];
  const audits = [];
  const db = {
    writes,
    audits,
    webAuthnCredential: { count: async () => activeCount },
    $transaction: async (callback) => callback({
      passkeyEnrollmentRequest: {
        findFirst: async () => existing,
        count: async () => 0,
        create: async ({ data }) => {
          writes.push(data);
          return {
            id: 91,
            action: data.action,
            status: data.status,
            expiresAt: data.expiresAt,
            createdAt: new Date(),
          };
        },
      },
      auditLog: { create: async ({ data }) => audits.push(data) },
    }),
  };
  return db;
}

test("cross-device request is bound to the current session and existing device", async () => {
  const db = makeDb();
  const result = await createCrossDeviceEnrollmentRequest({
    req,
    currentPassword: "correct-password",
    idempotencyKey: "cross-device-test-001",
    db,
  });

  assert.equal(result.action, "CROSS_DEVICE_ENROLLMENT");
  assert.equal(result.status, "PENDING");
  assert.equal(db.writes[0].action, "CROSS_DEVICE_ENROLLMENT");
  assert.equal(db.writes[0].sessionBindingHash, bindingFor(req));
  assert.ok(result.expiresAt.getTime() - Date.now() <= 900_000);
  assert.equal(db.audits[0].action, "AUTH_PASSKEY_CROSS_DEVICE_ENROLLMENT_REQUESTED");
});

test("cross-device request fails closed without an existing credential", async () => {
  await assert.rejects(
    () => createCrossDeviceEnrollmentRequest({
      req,
      currentPassword: "correct-password",
      idempotencyKey: "cross-device-test-002",
      db: makeDb({ activeCount: 0 }),
    }),
    (error) => error?.code === "PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED" && error?.status === 409,
  );
});

test("cross-device request rejects a pending request bound to another session", async () => {
  await assert.rejects(
    () => createCrossDeviceEnrollmentRequest({
      req,
      currentPassword: "correct-password",
      idempotencyKey: "cross-device-test-003",
      db: makeDb({
        existing: {
          id: 92,
          action: "CROSS_DEVICE_ENROLLMENT",
          status: "PENDING",
          expiresAt: new Date(Date.now() + 60_000),
          createdAt: new Date(),
          sessionBindingHash: "another-session-binding",
        },
      }),
    }),
    (error) => error?.code === "PASSKEY_CROSS_DEVICE_REQUEST_ACTIVE" && error?.status === 409,
  );
});

ENV.PASSKEY_RECOVERY_WINDOW_SEC = 3600;
