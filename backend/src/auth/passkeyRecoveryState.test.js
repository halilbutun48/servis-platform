import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.SEFERPAKT_DATABASE_MODE = "isolated-demo";

const { recoveryRequestClientStatus } = await import("./passkey.js");

test("expired pending or approved recovery is never presented as active", () => {
  const now = new Date("2026-11-26T19:00:00.000Z");
  const expired = { status: "APPROVED", expiresAt: new Date("2026-11-26T18:59:59.000Z") };
  assert.equal(recoveryRequestClientStatus(expired, now), "EXPIRED");
});

test("consumed recovery remains consumed even when its expiry is in the past", () => {
  const now = new Date("2026-11-26T19:00:00.000Z");
  const consumed = { status: "CONSUMED", consumedAt: new Date("2026-11-26T18:45:00.000Z"), expiresAt: new Date("2026-11-26T18:30:00.000Z") };
  assert.equal(recoveryRequestClientStatus(consumed, now), "CONSUMED");
});

test("active approved recovery remains approved until consumed or expired", () => {
  const now = new Date("2026-11-26T19:00:00.000Z");
  const active = { status: "APPROVED", expiresAt: new Date("2026-11-26T19:05:00.000Z") };
  assert.equal(recoveryRequestClientStatus(active, now), "APPROVED");
});
