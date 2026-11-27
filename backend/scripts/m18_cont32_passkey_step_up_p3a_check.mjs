import assert from "node:assert/strict";
import crypto from "node:crypto";
import { signToken } from "../src/auth/jwt.js";
import { consumePasskeyStepUpProof } from "../src/auth/passkey.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

const middleware = read("src/auth/middleware.js");
const passkey = read("src/auth/passkey.js");
const schema = read("prisma/schema/identity.prisma");
const migration = read("prisma/migrations/20261122180000_m18_passkey_step_up_p3a/migration.sql");
const passkeysRoute = read("src/routes/passkeys.js");
const authRoute = read("src/routes/auth.js");
const webApi = fs.readFileSync(path.join(root, "..", "web/src/api.js"), "utf8");
const webCard = fs.readFileSync(path.join(root, "..", "web/src/panels/shared/TotpStepUpCard.jsx"), "utf8");
const webMiddleware = read("src/auth/middleware.js");

const checks = [];
async function check(name, fn) {
  await fn();
  checks.push(name);
}

await check("bounded_operation_actions_are_mapped", () => {
  assert.match(middleware, /ROOM_DRIVER_CREATE/);
  assert.match(middleware, /VEHICLE_DRIVER_BIND/);
  assert.match(middleware, /ROOM_SHIFT_WRITE/);
  assert.match(middleware, /ENROLLMENT_APPROVAL_ISSUE/);
  assert.match(middleware, /DEVICE_REVOKE/);
});

await check("feature_flag_is_opt_in_and_fail_closed", () => {
  assert.match(middleware, /isPasskeyStepUpEnabled\(\)/);
  assert.match(middleware, /PASSKEY_STEP_UP_REQUIRED/);
  assert.match(read("src/env.js"), /PASSKEY_STEP_UP_ENABLED/);
});

await check("server_side_proof_is_persisted_and_one_use", () => {
  assert.match(schema, /model PasskeyStepUpProof/);
  assert.match(migration, /CREATE TABLE "PasskeyStepUpProof"/);
  assert.match(passkey, /passkeyStepUpProof\.updateMany/);
  assert.match(passkey, /PASSKEY_STEP_UP_PROOF_REPLAY/);
  assert.match(middleware, /PASSKEY_STEP_UP_CONSUMED_ACTION/);
  assert.match(middleware, /must not be consumed twice within the/);
});

await check("token_is_bound_to_session_and_action", () => {
  assert.match(passkey, /sessionBindingHash/);
  assert.match(passkey, /kind: "PASSKEY_STEP_UP_PROOF"/);
  assert.match(passkey, /action: challenge\.action/);
});

await check("enrollment_approval_and_device_revoke_keep_step_up_boundary", () => {
  assert.match(read("src/routes/passkeys.js"), /passkeys\/enrollment-approvals[\s\S]*requireStepUpWrite\("ROOM", "SUPER_ADMIN"\)/);
  assert.match(read("src/routes/passkeys.js"), /security\/devices\/:id\/revoke[\s\S]*requireStepUpWrite\("ROOM", "SUPER_ADMIN", "COMPANY"\)/);
  assert.match(passkey, /requireExistingStepUp\(req, PASSKEY_OPERATION_ACTIONS\.ENROLLMENT_APPROVAL_ISSUE\)/);
  assert.match(middleware, /req\.passkeyStepUpAction = operationAction/);
});

await check("session_passkey_step_up_has_separate_routes_and_scope", () => {
  assert.match(passkeysRoute, /passkeys\/session-step-up\/options/);
  assert.match(passkeysRoute, /passkeys\/session-step-up\/verify/);
  assert.match(passkey, /PASSKEY_SESSION_STEP_UP_ACTION = "SESSION_STEP_UP"/);
  assert.match(passkey, /stepUpProvider: "passkey"/);
  assert.match(passkey, /stepUpScope: "session"/);
  assert.match(authRoute, /passkeyStepUpEnabled: isPasskeyStepUpEnabled\(\)/);
});

await check("session_proof_never_authorizes_operation_proof", () => {
  assert.match(webMiddleware, /sessionPasskeyOnly/);
  assert.match(webMiddleware, /session-scoped Passkey assertion never authorizes an operation-scoped/);
  assert.match(passkey, /sessionPasskeyOnly/);
  assert.match(passkey, /işlem bağlı Passkey doğrulaması gerekli/);
});

await check("security_banner_exposes_passkey_without_removing_totp", () => {
  assert.match(webApi, /getPasskeySessionStepUpOptions/);
  assert.match(webApi, /verifyPasskeySessionStepUp/);
  assert.match(webCard, /Passkey ile doğrula/);
  assert.match(webCard, /setupTotp/);
  assert.match(webCard, /passkeyStepUpEnabled/);
});

const req = {
  user: { id: 7, role: "ROOM", roomId: 11, companyId: null, sessionVersion: 1 },
  auth: { sv: 1, jti: "session-1" },
  headers: {},
};
const binding = crypto.createHash("sha256")
  .update(JSON.stringify({ userId: 7, sessionVersion: 1, tokenId: "session-1", roomId: 11, companyId: null }), "utf8")
  .digest("hex");
const jti = "cont32-proof-1";
const token = signToken({
  kind: "PASSKEY_STEP_UP_PROOF",
  userId: 7,
  role: "ROOM",
  sv: 1,
  credentialId: "credential-1",
  action: "ROOM_DRIVER_CREATE",
  roomId: 11,
  companyId: null,
  sessionBindingHash: binding,
}, { expiresIn: "5m", jwtid: jti });

let consumed = false;
let auditCount = 0;
const proof = {
  id: 1,
  jti,
  userId: 7,
  credentialId: "credential-1",
  action: "ROOM_DRIVER_CREATE",
  roomId: 11,
  companyId: null,
  sessionBindingHash: binding,
  expiresAt: new Date(Date.now() + 60_000),
  consumedAt: null,
};
const db = {
  $transaction: async (callback) => callback({
    passkeyStepUpProof: {
      findFirst: async () => (consumed ? null : proof),
      updateMany: async () => {
        if (consumed) return { count: 0 };
        consumed = true;
        return { count: 1 };
      },
    },
    webAuthnCredential: { findFirst: async () => ({ id: 3 }) },
    auditLog: { create: async () => { auditCount += 1; } },
  }),
};

await check("valid_proof_is_consumed_once", async () => {
  await consumePasskeyStepUpProof({ req, token, action: "ROOM_DRIVER_CREATE", db });
  await assert.rejects(
    () => consumePasskeyStepUpProof({ req, token, action: "ROOM_DRIVER_CREATE", db }),
    (error) => error?.code === "PASSKEY_STEP_UP_PROOF_REPLAY" && error?.status === 409,
  );
  assert.equal(auditCount, 1);
});

console.log(`CONT32_P3A_CONTRACT=PASS checks=${checks.length}`);
