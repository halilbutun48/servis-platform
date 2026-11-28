import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(scriptsDir, "..");
const repoRoot = path.resolve(backendRoot, "..");
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const schema = read("backend/prisma/schema/identity.prisma");
const migration = read("backend/prisma/migrations/20261125210000_m18_passkey_cross_device_enrollment/migration.sql");
const passkey = read("backend/src/auth/passkey.js");
const routes = read("backend/src/routes/passkeys.js");
const api = read("web/src/api.js");
const panel = read("web/src/panels/shared/TrustedDevicesPanel.jsx");
const totpCard = read("web/src/panels/shared/TotpStepUpCard.jsx");

const checks = [];
function check(name, condition) {
  assert.ok(condition, name);
  checks.push(name);
}
function match(name, source, pattern) {
  check(name, pattern.test(source));
}

match("schema_has_cross_device_action", schema, /enum PasskeyEnrollmentAction\s*\{[\s\S]*CROSS_DEVICE_ENROLLMENT/);
match("schema_request_action_defaults_to_initial", schema, /model PasskeyEnrollmentRequest[\s\S]*action\s+PasskeyEnrollmentAction\s+@default\(INITIAL_ENROLLMENT\)/);
match("schema_request_binds_session", schema, /model PasskeyEnrollmentRequest[\s\S]*sessionBindingHash\s+String\?/);
match("schema_has_cross_device_indexes", schema, /@@index\(\[targetUserId, action, status, expiresAt\](?:,\s*map:\s*"[^"]+")?\)[\s\S]*@@index\(\[sessionBindingHash, status, expiresAt\](?:,\s*map:\s*"[^"]+")?\)/);

match("migration_adds_enum_value", migration, /ALTER TYPE "PasskeyEnrollmentAction" ADD VALUE 'CROSS_DEVICE_ENROLLMENT'/);
match("migration_adds_action_and_session_binding", migration, /ADD COLUMN "action" "PasskeyEnrollmentAction"[\s\S]*ADD COLUMN "sessionBindingHash" TEXT/);
match("migration_adds_query_indexes", migration, /CREATE INDEX "PasskeyEnrollmentRequest_targetUserId_action_status_expiresAt_idx"[\s\S]*CREATE INDEX "PasskeyEnrollmentRequest_sessionBindingHash_status_expiresAt_idx"/);

match("request_requires_existing_credential", passkey, /createCrossDeviceEnrollmentRequest[\s\S]*webAuthnCredential\.count[\s\S]*PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED/);
match("request_requires_current_password", passkey, /createCrossDeviceEnrollmentRequest[\s\S]*requireRecoveryPassword\(req, currentPassword\)/);
match("request_is_session_bound", passkey, /createCrossDeviceEnrollmentRequest[\s\S]*const binding = sessionBindingHash\(req\)[\s\S]*sessionBindingHash: binding/);
match("request_is_short_lived", passkey, /createCrossDeviceEnrollmentRequest[\s\S]*Math\.min\(windowSec, 900\)/);
match("request_is_idempotent_and_race_safe", passkey, /createCrossDeviceEnrollmentRequest[\s\S]*enrollmentRequestIdempotencyKey[\s\S]*PASSKEY_ENROLLMENT_CONCURRENT_REQUEST/);
match("request_has_audit", passkey, /AUTH_PASSKEY_CROSS_DEVICE_ENROLLMENT_REQUESTED/);

match("approval_requires_exact_action", passkey, /issueEnrollmentApproval[\s\S]*action: normalizedAction[\s\S]*enrollmentRequest/);
match("approval_requires_existing_credential", passkey, /PASSKEY_ENROLLMENT_ACTIONS\.CROSS_DEVICE_ENROLLMENT[\s\S]*webAuthnCredential\.count[\s\S]*PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED/);
match("approval_rejects_self_approval", passkey, /targetId === Number\(req\.user\.id\)/);
match("same_account_cross_approval_requires_distinct_session", passkey, /sameAccountCrossDeviceApproval[\s\S]*enrollmentRequest\.sessionBindingHash[\s\S]*sessionBindingHash\(req\)/);
match("approval_requires_request_scope", passkey, /action: normalizedAction[\s\S]*sameScope\(target, enrollmentRequest\)/);

match("registration_requires_cross_approval", passkey, /requestedAction === PASSKEY_ENROLLMENT_ACTIONS\.CROSS_DEVICE_ENROLLMENT[\s\S]*findEnrollmentApproval\([\s\S]*action: PASSKEY_ENROLLMENT_ACTIONS\.CROSS_DEVICE_ENROLLMENT/);
match("registration_challenge_keeps_action", passkey, /createChallenge\([\s\S]*action,[\s\S]*enrollmentApprovalId/);
match("registration_requires_origin_rp_and_uv", passkey, /expectedOrigin: origins[\s\S]*expectedRPID: challenge\.rpId[\s\S]*requireUserVerification: true/);
match("registration_consumes_cross_request", passkey, /const requestWhere = \{[\s\S]*status: PASSKEY_ENROLLMENT_REQUEST_STATUSES\.APPROVED/);
match("registration_consumes_session_bound_request", passkey, /sessionBindingHash: sessionBindingHash\(req\)/);
match("registration_consumes_cross_approval", passkey, /AUTH_PASSKEY_CROSS_DEVICE_ENROLLMENT_COMPLETED/);

match("route_is_authenticated", routes, /post\("\/passkeys\/cross-device-enrollment-requests", authRequired\(\)/);
match("client_calls_cross_device_route", api, /createPasskeyCrossDeviceEnrollmentRequest[\s\S]*cross-device-enrollment-requests/);
match("ui_exposes_cross_device_request", panel, /trusted-device-cross-device-request/);
match("ui_calls_cross_device_request_api", panel, /createPasskeyCrossDeviceEnrollmentRequest/);
match("ui_uses_action_bound_approval", panel, /request\.action \|\| "INITIAL_ENROLLMENT"/);
match("ui_requires_cross_approval_before_registration", panel, /const crossDeviceApproval = activeApproval\?\.action === "CROSS_DEVICE_ENROLLMENT"[\s\S]*devices\.length && !crossDeviceApproval/);
match("ui_supports_cancel", panel, /trusted-device-cross-device-cancel/);
match("ui_calls_cancel_api", panel, /cancelPasskeyEnrollmentRequest/);
match("totp_fallback_remains", totpCard, /setupTotp|TOTP|totp/i);

console.log(`CONT76_CROSS_DEVICE_ENROLLMENT_CONTRACT=PASS checks=${checks.length}`);
