import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync } from "node:crypto";
import {
  createOwnerBootstrapGrant,
  verifyOwnerBootstrapGrant,
} from "./passkeyOwnerGrant.js";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.PASSKEY_OWNER_BOOTSTRAP_ENABLED = "1";
process.env.PASSKEY_OWNER_BOOTSTRAP_PUBLIC_KEY = "test-public-key-not-used-by-gate-tests";
process.env.SEFERPAKT_DATABASE_MODE = "isolated-demo";

const { ENV } = await import("../env.js");
const { issueOwnerBootstrapApproval } = await import("./passkey.js");

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const nowMs = Date.parse("2026-11-24T20:00:00.000Z");

function grant(overrides = {}) {
  return createOwnerBootstrapGrant({
    privateKey,
    targetUserId: 1,
    requestId: 42,
    action: "INITIAL_ENROLLMENT",
    roomId: 7,
    ttlSec: 120,
    nowMs,
    ...overrides,
  });
}

test("owner grant verifies with target and tenant scope", () => {
  const token = grant();
  const result = verifyOwnerBootstrapGrant(token, { publicKey, nowMs: nowMs + 1000, maxTtlSec: 900 });
  assert.equal(result.targetUserId, 1);
  assert.equal(result.requestId, 42);
  assert.equal(result.roomId, 7);
  assert.equal(result.action, "INITIAL_ENROLLMENT");
  assert.match(result.fingerprint, /^[a-f0-9]{64}$/);
});

test("owner grant rejects tampering and signature substitution", () => {
  const token = grant();
  const [header, encodedPayload, signature] = token.split(".");
  const tamperedClaims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  tamperedClaims.targetUserId = 2;
  const tamperedPayload = Buffer.from(JSON.stringify(tamperedClaims), "utf8").toString("base64url");
  assert.throws(
    () => verifyOwnerBootstrapGrant(`${header}.${tamperedPayload}.${signature}`, { publicKey, nowMs }),
    (error) => error.code === "PASSKEY_OWNER_BOOTSTRAP_SIGNATURE_INVALID",
  );
});

test("owner grant rejects expiry and an excessive verification window", () => {
  const short = grant({ ttlSec: 60 });
  assert.throws(
    () => verifyOwnerBootstrapGrant(short, { publicKey, nowMs: nowMs + 60_001 }),
    (error) => error.code === "PASSKEY_OWNER_BOOTSTRAP_EXPIRED",
  );

  const bounded = grant({ ttlSec: 900 });
  assert.throws(
    () => verifyOwnerBootstrapGrant(bounded, { publicKey, nowMs: nowMs + 1000, maxTtlSec: 60 }),
    (error) => error.code === "PASSKEY_OWNER_BOOTSTRAP_WINDOW_INVALID",
  );
});

test("owner bootstrap stays fail-closed outside isolated DEMO mode", async () => {
  const previousMode = ENV.SEFERPAKT_DATABASE_MODE;
  ENV.SEFERPAKT_DATABASE_MODE = "production";
  await assert.rejects(
    issueOwnerBootstrapApproval({ req: { user: { id: 1, role: "SUPER_ADMIN" } }, grantToken: "unused", currentPassword: "unused", db: {} }),
    (error) => error.code === "PASSKEY_OWNER_BOOTSTRAP_NOT_ALLOWED" && error.status === 503,
  );
  ENV.SEFERPAKT_DATABASE_MODE = previousMode;
});

test("owner bootstrap rejects non-SUPER_ADMIN target sessions before grant use", async () => {
  await assert.rejects(
    issueOwnerBootstrapApproval({
      req: { user: { id: 1, role: "ROOM", roomId: 7, companyId: null } },
      grantToken: "unused",
      currentPassword: "unused",
      db: {},
    }),
    (error) => error.code === "PASSKEY_OWNER_BOOTSTRAP_TARGET_ROLE_NOT_ALLOWED" && error.status === 403,
  );
});
