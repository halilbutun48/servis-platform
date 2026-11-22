import express from "express";
import bcrypt from "bcryptjs";
import { authRequired } from "../auth/middleware.js";
import { isStepUpRole } from "../auth/securityPolicy.js";
import { ENV } from "../env.js";
import { httpError } from "../errors/http.js";
import { wrapAsyncRouterMethods } from "../middleware/asyncHandler.js";
import {
  assertPasskeyRole,
  createRegistrationOptions,
  createStepUpOptions,
  listCredentials,
  revokeCredential,
  verifyRegistration,
  verifyStepUp,
} from "../auth/passkey.js";

export const passkeyRouter = express.Router();
wrapAsyncRouterMethods(passkeyRouter);

function currentPassword(req) {
  return String(req.body?.currentPassword || "");
}

async function requireRegistrationReauth(req) {
  assertPasskeyRole(req.user);
  const password = currentPassword(req);
  if (!password) throw httpError(400, "CURRENT_PASSWORD_REQUIRED", "Güvenli cihaz kaydı için mevcut şifre gerekli.");
  const valid = await bcrypt.compare(password, req.user.passwordHash);
  if (!valid) throw httpError(401, "CURRENT_PASSWORD_INVALID", "Mevcut şifre doğrulanamadı.");

  // In production-like privileged sessions, the first credential registration
  // must not become a password-only TOTP bypass. Existing step-up remains
  // required until the new provider is independently accepted.
  if (ENV.NODE_ENV === "production" && isStepUpRole(req.user.role) && Number(req.auth?.stepUpUntil || 0) < Date.now()) {
    throw httpError(403, "PASSKEY_REGISTRATION_REAUTH_REQUIRED", "Güvenli cihaz kaydı için mevcut ek doğrulama oturumu gerekli.");
  }
}

passkeyRouter.post("/passkeys/registration/options", authRequired(), async (req, res) => {
  await requireRegistrationReauth(req);
  return res.json(await createRegistrationOptions({ req }));
});

passkeyRouter.post("/passkeys/registration/verify", authRequired(), async (req, res) => {
  assertPasskeyRole(req.user);
  const response = req.body?.response || req.body?.credential || req.body;
  return res.json(await verifyRegistration({
    req,
    response,
    challengeId: req.body?.challengeId,
    label: req.body?.label,
  }));
});

passkeyRouter.get("/security/devices", authRequired(), async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json({ ok: true, credentials: await listCredentials({ req }) });
});

passkeyRouter.post("/security/devices/:id/revoke", authRequired(), async (req, res) => {
  await requireRegistrationReauth(req);
  return res.json(await revokeCredential({ req, credentialRecordId: req.params.id }));
});

passkeyRouter.post("/passkeys/step-up/options", authRequired(), async (req, res) => {
  assertPasskeyRole(req.user);
  return res.json(await createStepUpOptions({ req, action: req.body?.action }));
});

passkeyRouter.post("/passkeys/step-up/verify", authRequired(), async (req, res) => {
  assertPasskeyRole(req.user);
  const response = req.body?.response || req.body?.credential || req.body;
  return res.json(await verifyStepUp({
    req,
    response,
    challengeId: req.body?.challengeId,
  }));
});

export default passkeyRouter;
