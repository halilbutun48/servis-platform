import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "..");
const read = (relative) => fs.readFileSync(path.join(backend, relative), "utf8");
const checks = [];
const passkey = read("src/auth/passkey.js");
const route = read("src/routes/passkeys.js");
const env = read("src/env.js");
const identity = read("prisma/schema/identity.prisma");
const migration = read("prisma/migrations/20261122120000_m18_passkey_foundation_01/migration.sql");

function assert(name, condition) {
  checks.push({ name, status: condition ? "PASS" : "FAIL" });
  if (!condition) throw new Error(`PASSKEY_P1_CONTRACT_FAIL:${name}`);
}

assert("feature_flag_defaults_disabled", env.includes('WEBAUTHN_ENABLED: (process.env.WEBAUTHN_ENABLED ?? "0") === "1"'));
assert("explicit_local_origin_and_rp", env.includes('WEBAUTHN_RP_ID') && env.includes('WEBAUTHN_ORIGINS'));
assert("registration_user_verification_required", passkey.includes('authenticatorSelection: { residentKey: "preferred", userVerification: "required" }'));
assert("assertion_user_verification_required", passkey.includes('userVerification: "required"'));
assert("origin_and_rp_are_verified", passkey.includes("expectedOrigin: origins") && passkey.includes("expectedRPID: challenge.rpId"));
assert("webauthn_buffers_are_bounded", passkey.includes("return Uint8Array.from(Buffer.from(String(value || \"\"), \"base64url\"))") && passkey.includes("userID: Uint8Array.from(Buffer.from(`seferpakt-user:${req.user.id}`, \"utf8\"))"));
assert("challenge_is_session_and_tenant_bound", passkey.includes("sessionBindingHash") && passkey.includes("roomId: scope.roomId") && passkey.includes("companyId: scope.companyId"));
assert("challenge_is_atomic_one_time", passkey.includes("consumedAt: null") && passkey.includes("updateMany") && passkey.includes("attempts: { increment: 1 }"));
assert("credential_counter_is_atomic", passkey.includes("counter: stored.counter") && passkey.includes("PASSKEY_COUNTER_REPLAY"));
assert("credential_revoke_is_scoped", passkey.includes("userId: req.user.id, revokedAt: null") && passkey.includes("PASSKEY_LAST_CREDENTIAL"));
assert("verification_errors_are_safe", passkey.includes('PASSKEY_ASSERTION_INVALID') && passkey.includes('PASSKEY_REGISTRATION_INVALID'));
assert("private_key_never_stored", !/privateKey|private_key/i.test(passkey));
assert("historical_totp_step_up_remains_guarded", route.includes("isStepUpRole") && route.includes("stepUpUntil") && route.includes("requireRegistrationReauth"));
assert("schema_has_credential_and_challenge", identity.includes("model WebAuthnCredential") && identity.includes("model WebAuthnChallenge"));
assert("migration_has_credential_and_challenge", migration.includes('CREATE TABLE "WebAuthnCredential"') && migration.includes('CREATE TABLE "WebAuthnChallenge"'));

console.log(JSON.stringify({ suite: "CONT-29-PASSKEY-P1-CONTRACT", status: "PASS", checks }, null, 2));
