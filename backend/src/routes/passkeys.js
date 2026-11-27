import express from "express";
import bcrypt from "bcryptjs";
import { authRequired, requireRole, requireStepUpWrite } from "../auth/middleware.js";
import { isStepUpRole } from "../auth/securityPolicy.js";
import { ENV } from "../env.js";
import { httpError } from "../errors/http.js";
import { asyncHandler, wrapAsyncRouterMethods } from "../middleware/asyncHandler.js";
import {
  assertPasskeyRole,
  cancelEnrollmentRequest,
  cancelRecoveryRequest,
  createEnrollmentRequest,
  createCrossDeviceEnrollmentRequest,
  createRegistrationOptions,
  createRecoveryRequest,
  createSessionStepUpOptions,
  createStepUpOptions,
  getEnrollmentRequest,
  getRecoveryRequest,
  issueEnrollmentApproval,
  issueOwnerBootstrapApproval,
  hasOperationPasskeyStepUp,
  listEnrollmentApprovals,
  listEnrollmentRequests,
  listRecoveryRequests,
  listCredentials,
  revokeCredential,
  verifyRegistration,
  verifySessionStepUp,
  verifyStepUp,
} from "../auth/passkey.js";

export const passkeyRouter = express.Router();
wrapAsyncRouterMethods(passkeyRouter);

function currentPassword(req) {
  return String(req.body?.currentPassword || "");
}

async function requireRegistrationReauth(req, { operationAction = null } = {}) {
  assertPasskeyRole(req.user);
  const password = currentPassword(req);
  if (!password) throw httpError(400, "CURRENT_PASSWORD_REQUIRED", "Güvenli cihaz kaydı için mevcut şifre gerekli.");
  const valid = await bcrypt.compare(password, req.user.passwordHash);
  if (!valid) throw httpError(401, "CURRENT_PASSWORD_INVALID", "Mevcut şifre doğrulanamadı.");

  // requireStepUpWrite has already atomically consumed the exact operation
  // proof and marked the request. Keep the password re-authentication, but do
  // not demand a separate legacy session step-up for the same DEVICE_REVOKE
  // operation. This preserves both independent factors without rejecting the
  // operation-bound Passkey that just passed the canonical guard.
  if (operationAction && hasOperationPasskeyStepUp(req, operationAction)) return;

  // In production-like privileged sessions, the first credential registration
  // must not become a password-only TOTP bypass. Existing step-up remains
  // required until the new provider is independently accepted.
  const hasAdministratorApproval = Number(req.body?.enrollmentApprovalId || 0) > 0;
  if (!hasAdministratorApproval && ENV.NODE_ENV === "production" && isStepUpRole(req.user.role) && Number(req.auth?.stepUpUntil || 0) < Date.now()) {
    throw httpError(403, "PASSKEY_REGISTRATION_REAUTH_REQUIRED", "Güvenli cihaz kaydı için mevcut ek doğrulama oturumu gerekli.");
  }
}

passkeyRouter.post("/passkeys/enrollment-approvals", authRequired(), requireRole("ROOM", "SUPER_ADMIN"), requireStepUpWrite("ROOM", "SUPER_ADMIN"), asyncHandler(async (req, res) => {
  return res.json(await issueEnrollmentApproval({
    req,
    targetUserId: req.body?.targetUserId,
    action: req.body?.action,
    expiresInSec: req.body?.expiresInSec,
    recoveryRequestId: req.body?.recoveryRequestId,
    recoveryToken: req.body?.recoveryToken,
    enrollmentRequestId: req.body?.enrollmentRequestId,
  }));
}));

// CONT-75: the offline owner grant is independently issued and is only
// accepted by the isolated-DEMO-gated service function. It is deliberately
// separate from the normal admin approval route, which keeps TOTP/Passkey
// step-up requirements unchanged for production-like operation.
passkeyRouter.post("/passkeys/owner-bootstrap/approvals", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await issueOwnerBootstrapApproval({
    req,
    grantToken: req.body?.grant,
    currentPassword: req.body?.currentPassword,
    recoveryToken: req.body?.recoveryToken,
  }));
}));

passkeyRouter.post("/passkeys/recovery-requests", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await createRecoveryRequest({
    req,
    currentPassword: req.body?.currentPassword,
    idempotencyKey: req.body?.idempotencyKey,
  }));
}));

passkeyRouter.post("/passkeys/enrollment-requests", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await createEnrollmentRequest({
    req,
    currentPassword: req.body?.currentPassword,
    idempotencyKey: req.body?.idempotencyKey,
  }));
}));

passkeyRouter.post("/passkeys/cross-device-enrollment-requests", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await createCrossDeviceEnrollmentRequest({
    req,
    currentPassword: req.body?.currentPassword,
    idempotencyKey: req.body?.idempotencyKey,
  }));
}));

passkeyRouter.get("/passkeys/enrollment-requests", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json(await listEnrollmentRequests({ req }));
}));

passkeyRouter.get("/passkeys/enrollment-requests/:id", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await getEnrollmentRequest({ req, enrollmentRequestId: req.params.id }));
}));

passkeyRouter.post("/passkeys/enrollment-requests/:id/cancel", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await cancelEnrollmentRequest({
    req,
    enrollmentRequestId: req.params.id,
    currentPassword: req.body?.currentPassword,
  }));
}));

passkeyRouter.get("/passkeys/recovery-requests", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await listRecoveryRequests({ req }));
}));

passkeyRouter.get("/passkeys/recovery-requests/:id", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await getRecoveryRequest({ req, recoveryRequestId: req.params.id }));
}));

passkeyRouter.post("/passkeys/recovery-requests/:id/cancel", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await cancelRecoveryRequest({
    req,
    recoveryRequestId: req.params.id,
    currentPassword: req.body?.currentPassword,
  }));
}));

passkeyRouter.get("/passkeys/enrollment-approvals", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json({ ok: true, approvals: await listEnrollmentApprovals({ req }) });
}));

passkeyRouter.post("/passkeys/registration/options", authRequired(), asyncHandler(async (req, res) => {
  await requireRegistrationReauth(req);
  return res.json(await createRegistrationOptions({
    req,
    enrollmentApprovalId: req.body?.enrollmentApprovalId,
    enrollmentAction: req.body?.enrollmentAction,
    passkeyStepUpToken: req.body?.passkeyStepUpToken,
    authenticatorAttachment: req.body?.authenticatorAttachment,
  }));
}));

passkeyRouter.post("/passkeys/registration/verify", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  const response = req.body?.response || req.body?.credential || req.body;
  return res.json(await verifyRegistration({
    req,
    response,
    challengeId: req.body?.challengeId,
    label: req.body?.label,
  }));
}));

passkeyRouter.get("/security/devices", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json({ ok: true, credentials: await listCredentials({ req }) });
}));

passkeyRouter.post("/security/devices/:id/revoke", authRequired(), requireStepUpWrite("ROOM", "SUPER_ADMIN", "COMPANY"), asyncHandler(async (req, res) => {
  await requireRegistrationReauth(req, { operationAction: "DEVICE_REVOKE" });
  return res.json(await revokeCredential({ req, credentialRecordId: req.params.id }));
}));

passkeyRouter.post("/passkeys/step-up/options", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json(await createStepUpOptions({ req, action: req.body?.action }));
}));

passkeyRouter.post("/passkeys/step-up/verify", authRequired(), asyncHandler(async (req, res) => {
  assertPasskeyRole(req.user);
  const response = req.body?.response || req.body?.credential || req.body;
  return res.json(await verifyStepUp({
    req,
    response,
    challengeId: req.body?.challengeId,
  }));
}));

passkeyRouter.post("/passkeys/session-step-up/options", authRequired(), asyncHandler(async (req, res) => {
  return res.json(await createSessionStepUpOptions({ req }));
}));

passkeyRouter.post("/passkeys/session-step-up/verify", authRequired(), asyncHandler(async (req, res) => {
  const response = req.body?.response || req.body?.credential || req.body;
  return res.json(await verifySessionStepUp({
    req,
    response,
    challengeId: req.body?.challengeId,
  }));
}));

export default passkeyRouter;
