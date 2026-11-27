import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { prisma } from "../prisma.js";
import { ENV } from "../env.js";
import { signToken, verifyToken } from "./jwt.js";
import { issueAccessToken } from "./accessToken.js";
import { isPasskeyStepUpEnabled } from "./securityPolicy.js";
import { randomUUID } from "node:crypto";
import { verifyOwnerBootstrapGrant } from "./passkeyOwnerGrant.js";

export const PASSKEY_ROLES = new Set(["SUPER_ADMIN", "ROOM", "COMPANY"]);
export const PASSKEY_CHALLENGE_KINDS = Object.freeze({ REGISTRATION: "REGISTRATION", STEP_UP: "STEP_UP" });
export const PASSKEY_ENROLLMENT_ACTIONS = Object.freeze({
  INITIAL_ENROLLMENT: "INITIAL_ENROLLMENT",
  CROSS_DEVICE_ENROLLMENT: "CROSS_DEVICE_ENROLLMENT",
  RECOVERY: "RECOVERY",
});
export const PASSKEY_RECOVERY_STATUSES = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  CONSUMED: "CONSUMED",
  REVOKED: "REVOKED",
  CANCELED: "CANCELED",
  EXPIRED: "EXPIRED",
});
export const PASSKEY_ENROLLMENT_REQUEST_STATUSES = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  CONSUMED: "CONSUMED",
  CANCELED: "CANCELED",
  EXPIRED: "EXPIRED",
});
export const PASSKEY_OPERATION_ACTIONS = Object.freeze({
  ROOM_DRIVER_CREATE: "ROOM_DRIVER_CREATE",
  VEHICLE_DRIVER_BIND: "VEHICLE_DRIVER_BIND",
  ROOM_SHIFT_WRITE: "ROOM_SHIFT_WRITE",
  ENROLLMENT_APPROVAL_ISSUE: "ENROLLMENT_APPROVAL_ISSUE",
  DEVICE_REVOKE: "DEVICE_REVOKE",
});
export const PASSKEY_SESSION_STEP_UP_ACTION = "SESSION_STEP_UP";
export const PASSKEY_AUTHENTICATOR_ATTACHMENTS = Object.freeze({
  PLATFORM: "platform",
  CROSS_PLATFORM: "cross-platform",
});

function passkeyError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export function normalizePasskeyAuthenticatorAttachment(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized) return null;
  if (!Object.values(PASSKEY_AUTHENTICATOR_ATTACHMENTS).includes(normalized)) {
    throw passkeyError(400, "PASSKEY_AUTHENTICATOR_ATTACHMENT_INVALID", "Passkey kayıt yöntemi geçersiz.");
  }
  return normalized;
}

export function buildPasskeyAuthenticatorSelection(authenticatorAttachment = null) {
  const normalized = normalizePasskeyAuthenticatorAttachment(authenticatorAttachment);
  return {
    residentKey: "preferred",
    userVerification: "required",
    ...(normalized ? { authenticatorAttachment: normalized } : {}),
  };
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
}

function sameSecretHash(rawValue, expectedHash) {
  const actual = Buffer.from(sha256Hex(rawValue), "utf8");
  const expected = Buffer.from(String(expectedHash || ""), "utf8");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function recoveryToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function recoveryIdempotencyKey(value) {
  const normalized = String(value || "").trim();
  if (!normalized) {
    throw passkeyError(400, "PASSKEY_RECOVERY_IDEMPOTENCY_REQUIRED", "Kurtarma talebi için tek kullanımlı işlem kimliği gerekli.");
  }
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(normalized)) {
    throw passkeyError(400, "PASSKEY_RECOVERY_IDEMPOTENCY_INVALID", "Kurtarma talebi kimliği geçersiz.");
  }
  return normalized;
}

function enrollmentRequestIdempotencyKey(value) {
  const normalized = String(value || "").trim();
  if (!normalized) {
    throw passkeyError(400, "PASSKEY_ENROLLMENT_IDEMPOTENCY_REQUIRED", "İlk cihaz talebi için tek kullanımlı işlem kimliği gerekli.");
  }
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(normalized)) {
    throw passkeyError(400, "PASSKEY_ENROLLMENT_IDEMPOTENCY_INVALID", "İlk cihaz talebi kimliği geçersiz.");
  }
  return normalized;
}

function asBase64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function fromBase64Url(value) {
  return Uint8Array.from(Buffer.from(String(value || ""), "base64url"));
}

function positiveSeconds(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 900) : fallback;
}

export function getPasskeyConfig() {
  const rpID = String(ENV.WEBAUTHN_RP_ID || "").trim().toLowerCase();
  const origins = String(ENV.WEBAUTHN_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!rpID || !origins.length) {
    throw passkeyError(503, "PASSKEY_CONFIGURATION_INVALID", "Passkey güvenlik alanı henüz yapılandırılmadı.");
  }

  if (ENV.NODE_ENV === "production" && (!process.env.WEBAUTHN_RP_ID || !process.env.WEBAUTHN_ORIGINS)) {
    throw passkeyError(503, "PASSKEY_CONFIGURATION_INVALID", "Production Passkey origin bilgisi eksik.");
  }

  return {
    rpID,
    rpName: String(ENV.WEBAUTHN_RP_NAME || "SeferPakt").trim() || "SeferPakt",
    origins,
    challengeTtlSec: positiveSeconds(ENV.WEBAUTHN_CHALLENGE_TTL_SEC, 120),
    stepUpTtlSec: positiveSeconds(ENV.WEBAUTHN_STEP_UP_TTL_SEC, 300),
  };
}

export function assertPasskeyEnabled() {
  if (ENV.WEBAUTHN_ENABLED !== true) {
    throw passkeyError(503, "PASSKEY_PROVIDER_NOT_READY", "Passkey doğrulaması bu ortamda henüz etkin değil.");
  }
  return getPasskeyConfig();
}

export function assertPasskeyRole(user) {
  const role = String(user?.role || "").toUpperCase();
  if (!PASSKEY_ROLES.has(role)) {
    throw passkeyError(403, "PASSKEY_ROLE_NOT_ALLOWED", "Bu rolde güvenli cihaz kaydı kullanılamaz.");
  }
  return role;
}

function sessionBindingHash(req) {
  const auth = req.auth || {};
  const scope = tenantScope(req.user);
  return sha256Hex(JSON.stringify({
    userId: req.user?.id || null,
    sessionVersion: Number(auth.sv ?? req.user?.sessionVersion ?? 1),
    tokenId: auth.jti || auth.sid || auth.iat || null,
    roomId: scope.roomId,
    companyId: scope.companyId,
  }));
}

function tenantScope(user) {
  return {
    roomId: Number.isInteger(user?.roomId) ? user.roomId : null,
    companyId: Number.isInteger(user?.companyId) ? user.companyId : null,
  };
}

function normalizeAction(value) {
  const action = String(value || "").trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(action)) {
    throw passkeyError(400, "PASSKEY_ACTION_REQUIRED", "Güvenli işlem kapsamı belirtilmedi.");
  }
  return action;
}

export function hasOperationPasskeyStepUp(req, action) {
  return String(req?.passkeyStepUpAction || "").trim().toUpperCase()
    === String(action || "").trim().toUpperCase();
}

function normalizeEnrollmentAction(value, fallback = PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT) {
  const action = String(value || fallback).trim().toUpperCase();
  if (!Object.values(PASSKEY_ENROLLMENT_ACTIONS).includes(action)) {
    throw passkeyError(400, "PASSKEY_ENROLLMENT_ACTION_INVALID", "Güvenli cihaz kayıt türü geçersiz.");
  }
  return action;
}

function sameScope(user, row) {
  const scope = tenantScope(user);
  return scope.roomId === (row.roomId == null ? null : Number(row.roomId))
    && scope.companyId === (row.companyId == null ? null : Number(row.companyId));
}

export function classifyCrossDeviceEnrollmentRequest({ request, approval, currentSessionBindingHash, now = new Date() } = {}) {
  if (request?.action !== PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT) return null;
  if (request.status !== PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED) return request.status || "NOT_APPROVED";
  if (new Date(request.expiresAt).getTime() <= now.getTime()) return "REQUEST_EXPIRED";
  if (!approval
    || approval.consumedAt
    || approval.revokedAt
    || new Date(approval.expiresAt).getTime() <= now.getTime()) {
    return "APPROVAL_UNAVAILABLE";
  }
  if (request.sessionBindingHash !== currentSessionBindingHash) return "SESSION_CHANGED";
  return "READY";
}

async function hasActiveApprovalSource({ req, approval, action, db = prisma }) {
  const now = new Date();
  if ([PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT, PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT].includes(action)) {
    const requestId = Number(approval?.enrollmentRequestId || 0);
    if (!Number.isInteger(requestId) || requestId <= 0) return false;
    const request = await db.passkeyEnrollmentRequest.findUnique({ where: { id: requestId } });
    const requestAction = request?.action || PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT;
    return !!request
      && Number(request.targetUserId) === Number(req.user.id)
      && requestAction === action
      && request.status === PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED
      && !request.consumedAt
      && new Date(request.expiresAt).getTime() > now.getTime()
      && sameScope(req.user, request)
      && sameScope(req.user, approval)
      && (action !== PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT
        || request.sessionBindingHash === sessionBindingHash(req));
  }

  const recoveryId = Number(approval?.recoveryRequestId || 0);
  if (!Number.isInteger(recoveryId) || recoveryId <= 0) return false;
  const recovery = await db.passkeyRecoveryRequest.findUnique({ where: { id: recoveryId } });
  return !!recovery
    && Number(recovery.targetUserId) === Number(req.user.id)
    && recovery.status === PASSKEY_RECOVERY_STATUSES.APPROVED
    && !recovery.consumedAt
    && !recovery.revokedAt
    && new Date(recovery.expiresAt).getTime() > now.getTime()
    && sameScope(req.user, recovery)
    && sameScope(req.user, approval);
}

function requireExistingStepUp(req, passkeyAction = null) {
  const until = Number(req.auth?.stepUpUntil || 0);
  const passkeyVerified = passkeyAction && req.passkeyStepUpAction === passkeyAction;
  const sessionPasskeyOnly = String(req.auth?.stepUpProvider || "").toLowerCase() === "passkey"
    && String(req.auth?.stepUpScope || "").toLowerCase() === "session";
  if (sessionPasskeyOnly && !passkeyVerified) {
    throw passkeyError(403, "PASSKEY_ADMIN_APPROVAL_REAUTH_REQUIRED", "Bu kritik güvenlik onayı için işlem bağlı Passkey doğrulaması gerekli.");
  }
  if (!passkeyVerified && (!Number.isFinite(until) || until < Date.now())) {
    throw passkeyError(403, "PASSKEY_ADMIN_APPROVAL_REAUTH_REQUIRED", "Bu güvenlik onayı için mevcut ek doğrulama oturumu gerekli.");
  }
}

function assertOwnerBootstrapEnabled() {
  // Isolated test images may still use production-grade cookie/proxy
  // settings. The database-mode gate, not NODE_ENV alone, is the boundary
  // that prevents this path from existing in a production database.
  if (ENV.PASSKEY_OWNER_BOOTSTRAP_ENABLED !== true
    || String(ENV.SEFERPAKT_DATABASE_MODE || "").trim().toLowerCase() !== "isolated-demo"
    || !String(ENV.PASSKEY_OWNER_BOOTSTRAP_PUBLIC_KEY || "").trim()) {
    throw passkeyError(503, "PASSKEY_OWNER_BOOTSTRAP_NOT_ALLOWED", "Owner bootstrap yalnız açıkça yetkilendirilmiş izole DEMO ortamında kullanılabilir.");
  }
}

function ownerBootstrapScopeMatches(req, grant) {
  const scope = tenantScope(req.user);
  return scope.roomId === (grant.roomId == null ? null : Number(grant.roomId))
    && scope.companyId === (grant.companyId == null ? null : Number(grant.companyId));
}

export function verifyPasskeyStepUpProof({ req, token, action }) {
  const normalizedAction = normalizeAction(action);
  if (!token) throw passkeyError(403, "PASSKEY_EXISTING_DEVICE_REQUIRED", "Yeni güvenilir cihaz eklemek için mevcut güvenilir cihaz doğrulaması gerekli.");

  let decoded;
  try {
    decoded = verifyToken(String(token));
  } catch {
    throw passkeyError(401, "PASSKEY_STEP_UP_PROOF_INVALID", "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.");
  }

  const sameUser = Number(decoded?.userId) === Number(req.user?.id);
  const sameRole = String(decoded?.role || "") === String(req.user?.role || "");
  const sameSession = Number(decoded?.sv ?? 1) === Number(req.user?.sessionVersion ?? req.auth?.sv ?? 1);
  const sameTenant = Number(decoded?.roomId ?? null) === Number(req.user?.roomId ?? null)
    && Number(decoded?.companyId ?? null) === Number(req.user?.companyId ?? null);
  const sameSessionBinding = decoded?.sessionBindingHash === sessionBindingHash(req);
  const expiresAt = Number(decoded?.exp || 0) * 1000;
  if (decoded?.kind !== "PASSKEY_STEP_UP_PROOF" || decoded?.action !== normalizedAction || !sameUser || !sameRole || !sameSession || !sameTenant || !sameSessionBinding || !expiresAt || expiresAt <= Date.now()) {
    throw passkeyError(401, "PASSKEY_STEP_UP_PROOF_INVALID", "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.");
  }
  return decoded;
}

// A signed token is only a transport handle. Critical writes consume the
// server-side proof atomically so the same assertion cannot authorize a
// second request, even while the JWT is still within its short TTL.
export async function consumePasskeyStepUpProof({ req, token, action, db = prisma }) {
  const decoded = verifyPasskeyStepUpProof({ req, token, action });
  const jti = String(decoded?.jti || "").trim();
  if (!jti) throw passkeyError(401, "PASSKEY_STEP_UP_PROOF_INVALID", "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.");

  return db.$transaction(async (tx) => {
    const now = new Date();
    const normalizedAction = normalizeAction(action);
    const proof = await tx.passkeyStepUpProof.findFirst({
      where: { jti, userId: req.user.id, action: normalizedAction, consumedAt: null, expiresAt: { gt: now } },
    });
    if (!proof) throw passkeyError(409, "PASSKEY_STEP_UP_PROOF_REPLAY", "Bu güvenli işlem doğrulaması daha önce kullanılmış veya süresi dolmuş.");
    if (proof.sessionBindingHash !== sessionBindingHash(req)) {
      throw passkeyError(401, "PASSKEY_STEP_UP_PROOF_INVALID", "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.");
    }

    const credential = await tx.webAuthnCredential.findFirst({
      where: { userId: req.user.id, credentialId: proof.credentialId, revokedAt: null },
      select: { id: true },
    });
    if (!credential) throw passkeyError(403, "PASSKEY_CREDENTIAL_NOT_FOUND", "Bu güvenilir cihazın erişimi kaldırılmış.");

    const claimed = await tx.passkeyStepUpProof.updateMany({
      where: { id: proof.id, jti, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) throw passkeyError(409, "PASSKEY_STEP_UP_PROOF_REPLAY", "Bu güvenli işlem doğrulaması daha önce kullanılmış veya süresi dolmuş.");

    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_STEP_UP_CONSUMED", meta: { action: normalizedAction, proofId: proof.id, credentialId: proof.credentialId }, db: tx });
    return decoded;
  });
}

async function findEnrollmentApproval({ req, approvalId, action, db = prisma }) {
  const id = Number(approvalId);
  if (!Number.isInteger(id) || id <= 0) {
    throw passkeyError(403, "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED", "Bu kayıt için yetkili kurum onayı gerekli.");
  }
  const normalizedAction = normalizeEnrollmentAction(action);
  const approval = await db.passkeyEnrollmentApproval.findFirst({
    where: {
      id,
      targetUserId: req.user.id,
      action: normalizedAction,
      consumedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (!approval || !sameScope(req.user, approval)) {
    throw passkeyError(403, "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED", "Bu kayıt için geçerli kurum onayı bulunamadı.");
  }
  if (!(await hasActiveApprovalSource({ req, approval, action: normalizedAction, db }))) {
    throw passkeyError(403, "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED", "Bu kayıt için geçerli kurum onayı bulunamadı.");
  }
  return approval;
}

function recoveryRequestScopeMatches(req, recovery) {
  if (String(req.user?.role || "").toUpperCase() === "SUPER_ADMIN") return true;
  return sameScope(req.user, recovery);
}

async function requireRecoveryPassword(req, currentPassword) {
  const password = String(currentPassword || "");
  if (!password) throw passkeyError(400, "CURRENT_PASSWORD_REQUIRED", "Kurtarma talebi için mevcut şifre gerekli.");
  if (!(await bcrypt.compare(password, req.user.passwordHash))) {
    throw passkeyError(401, "CURRENT_PASSWORD_INVALID", "Mevcut şifre doğrulanamadı.");
  }
}

export async function createRecoveryRequest({ req, currentPassword, idempotencyKey, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  await requireRecoveryPassword(req, currentPassword);

  const normalizedIdempotencyKey = recoveryIdempotencyKey(idempotencyKey);
  const rawToken = recoveryToken();
  const tokenHash = sha256Hex(rawToken);
  const scope = tenantScope(req.user);
  const now = new Date();
  const windowSec = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_WINDOW_SEC) || 3600, 60), 86_400);
  const maxRequests = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_MAX_REQUESTS) || 3, 1), 10);
  const expiresAt = new Date(now.getTime() + Math.min(windowSec, 900) * 1000);

  const create = async (tx) => {
    const recentCount = await tx.passkeyRecoveryRequest.count({
      where: {
        targetUserId: req.user.id,
        createdAt: { gte: new Date(now.getTime() - windowSec * 1000) },
        status: { in: [PASSKEY_RECOVERY_STATUSES.PENDING, PASSKEY_RECOVERY_STATUSES.APPROVED] },
      },
    });
    if (recentCount >= maxRequests) {
      throw passkeyError(429, "PASSKEY_RECOVERY_RATE_LIMITED", "Çok sayıda kurtarma talebi oluşturuldu. Lütfen daha sonra tekrar deneyin.");
    }

    const created = await tx.passkeyRecoveryRequest.create({
      data: {
        targetUserId: req.user.id,
        roomId: scope.roomId,
        companyId: scope.companyId,
        status: PASSKEY_RECOVERY_STATUSES.PENDING,
        tokenHash,
        idempotencyKey: normalizedIdempotencyKey,
        expiresAt,
      },
      select: { id: true, status: true, expiresAt: true, createdAt: true },
    });
    await recordPasskeyAudit({
      req,
      action: "AUTH_PASSKEY_RECOVERY_REQUESTED",
      meta: { recoveryRequestId: created.id, expiresAt: created.expiresAt },
      db: tx,
    });
    return created;
  };

  try {
    const created = typeof db.$transaction === "function"
      ? await db.$transaction(create, { isolationLevel: "Serializable" })
      : await create(db);
    return { ok: true, recoveryRequestId: created.id, recoveryToken: rawToken, status: created.status, expiresAt: created.expiresAt, createdAt: created.createdAt };
  } catch (error) {
    if (error?.code === "P2002") throw passkeyError(409, "PASSKEY_RECOVERY_IDEMPOTENCY_REPLAY", "Bu kurtarma talebi daha önce oluşturuldu.");
    if (error?.code === "P2034") throw passkeyError(409, "PASSKEY_RECOVERY_CONCURRENT_REQUEST", "Eşzamanlı kurtarma talebi oluştu; lütfen mevcut talebi kullanın.");
    throw error;
  }
}

export async function createEnrollmentRequest({ req, currentPassword, idempotencyKey, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  await requireRecoveryPassword(req, currentPassword);

  const activeCount = await db.webAuthnCredential.count({ where: { userId: req.user.id, revokedAt: null } });
  if (activeCount > 0) throw passkeyError(409, "PASSKEY_ENROLLMENT_NOT_INITIAL", "Bu hesapta zaten etkin bir güvenilir cihaz var.");

  const normalizedIdempotencyKey = enrollmentRequestIdempotencyKey(idempotencyKey);
  const scope = tenantScope(req.user);
  const now = new Date();
  const windowSec = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_WINDOW_SEC) || 3600, 60), 86_400);
  const maxRequests = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_MAX_REQUESTS) || 3, 1), 10);
  const expiresAt = new Date(now.getTime() + Math.min(windowSec, 900) * 1000);

  const create = async (tx) => {
    const existing = await tx.passkeyEnrollmentRequest.findFirst({
      where: {
        targetUserId: req.user.id,
        status: { in: [PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED] },
        expiresAt: { gt: now },
      },
      select: { id: true, status: true, expiresAt: true, createdAt: true },
    });
    if (existing) return existing;

    const recentCount = await tx.passkeyEnrollmentRequest.count({
      where: {
        targetUserId: req.user.id,
        createdAt: { gte: new Date(now.getTime() - windowSec * 1000) },
        status: { in: [PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED] },
      },
    });
    if (recentCount >= maxRequests) {
      throw passkeyError(429, "PASSKEY_ENROLLMENT_RATE_LIMITED", "Çok sayıda ilk cihaz talebi oluşturuldu. Lütfen daha sonra tekrar deneyin.");
    }

    const created = await tx.passkeyEnrollmentRequest.create({
      data: {
        targetUserId: req.user.id,
        roomId: scope.roomId,
        companyId: scope.companyId,
        status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING,
        idempotencyKey: normalizedIdempotencyKey,
        expiresAt,
      },
      select: { id: true, status: true, expiresAt: true, createdAt: true },
    });
    await recordPasskeyAudit({
      req,
      action: "AUTH_PASSKEY_ENROLLMENT_REQUESTED",
      meta: { enrollmentRequestId: created.id, expiresAt: created.expiresAt },
      db: tx,
    });
    return created;
  };

  try {
    const created = typeof db.$transaction === "function"
      ? await db.$transaction(create, { isolationLevel: "Serializable" })
      : await create(db);
    return { ok: true, enrollmentRequestId: created.id, status: created.status, expiresAt: created.expiresAt, createdAt: created.createdAt };
  } catch (error) {
    if (error?.code === "P2002") throw passkeyError(409, "PASSKEY_ENROLLMENT_IDEMPOTENCY_REPLAY", "Bu ilk cihaz talebi daha önce oluşturuldu.");
    if (error?.code === "P2034") throw passkeyError(409, "PASSKEY_ENROLLMENT_CONCURRENT_REQUEST", "Eşzamanlı ilk cihaz talebi oluştu; mevcut talebi kullanın.");
    throw error;
  }
}

// CONT-76: a second physical device is authorized by the existing device on a
// separate browser session. The request is bound to the target session hash;
// an approval cannot be used from another login, browser, tenant, or account.
export async function createCrossDeviceEnrollmentRequest({ req, currentPassword, idempotencyKey, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  await requireRecoveryPassword(req, currentPassword);

  const activeCount = await db.webAuthnCredential.count({ where: { userId: req.user.id, revokedAt: null } });
  if (activeCount === 0) {
    throw passkeyError(409, "PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED", "Çapraz cihaz kaydı için önce mevcut güvenilir cihaz gerekli.");
  }

  const normalizedIdempotencyKey = enrollmentRequestIdempotencyKey(idempotencyKey);
  const binding = sessionBindingHash(req);
  const scope = tenantScope(req.user);
  const now = new Date();
  const windowSec = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_WINDOW_SEC) || 3600, 60), 86_400);
  const maxRequests = Math.min(Math.max(Number(ENV.PASSKEY_RECOVERY_MAX_REQUESTS) || 3, 1), 10);
  const expiresAt = new Date(now.getTime() + Math.min(windowSec, 900) * 1000);

  const create = async (tx) => {
    let existing = await tx.passkeyEnrollmentRequest.findFirst({
      where: {
        targetUserId: req.user.id,
        action: PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT,
        status: { in: [PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED] },
        consumedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, action: true, status: true, expiresAt: true, createdAt: true, sessionBindingHash: true },
    });
    // A request can outlive its short-lived approval. Do not return that stale
    // APPROVED row as if it still opened registration; allow the user to create
    // a fresh request while preserving the existing PENDING/idempotent guard.
    if (existing?.status === PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED) {
      const activeApproval = await tx.passkeyEnrollmentApproval.findFirst({
        where: {
          enrollmentRequestId: existing.id,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (!activeApproval) existing = null;
    }
    if (existing) {
      if (existing.sessionBindingHash !== binding) {
        throw passkeyError(409, "PASSKEY_CROSS_DEVICE_REQUEST_ACTIVE", "Bu hesapta başka bir oturum için bekleyen cihaz talebi var.");
      }
      return existing;
    }

    const recentCount = await tx.passkeyEnrollmentRequest.count({
      where: {
        targetUserId: req.user.id,
        action: PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT,
        createdAt: { gte: new Date(now.getTime() - windowSec * 1000) },
        status: { in: [PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED] },
      },
    });
    if (recentCount >= maxRequests) {
      throw passkeyError(429, "PASSKEY_ENROLLMENT_RATE_LIMITED", "Çok sayıda cihaz talebi oluşturuldu. Lütfen daha sonra tekrar deneyin.");
    }

    const created = await tx.passkeyEnrollmentRequest.create({
      data: {
        targetUserId: req.user.id,
        roomId: scope.roomId,
        companyId: scope.companyId,
        action: PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT,
        sessionBindingHash: binding,
        status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING,
        idempotencyKey: normalizedIdempotencyKey,
        expiresAt,
      },
      select: { id: true, action: true, status: true, expiresAt: true, createdAt: true },
    });
    await recordPasskeyAudit({
      req,
      action: "AUTH_PASSKEY_CROSS_DEVICE_ENROLLMENT_REQUESTED",
      meta: { enrollmentRequestId: created.id, expiresAt: created.expiresAt },
      db: tx,
    });
    return created;
  };

  try {
    const created = typeof db.$transaction === "function"
      ? await db.$transaction(create, { isolationLevel: "Serializable" })
      : await create(db);
    return { ok: true, enrollmentRequestId: created.id, action: created.action, status: created.status, expiresAt: created.expiresAt, createdAt: created.createdAt };
  } catch (error) {
    if (error?.code === "P2002") throw passkeyError(409, "PASSKEY_ENROLLMENT_IDEMPOTENCY_REPLAY", "Bu cihaz talebi daha önce oluşturuldu.");
    if (error?.code === "P2034") throw passkeyError(409, "PASSKEY_ENROLLMENT_CONCURRENT_REQUEST", "Eşzamanlı cihaz talebi oluştu; mevcut talebi kullanın.");
    throw error;
  }
}

export async function getEnrollmentRequest({ req, enrollmentRequestId, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const id = Number(enrollmentRequestId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_ENROLLMENT_REQUEST_REQUIRED", "İlk cihaz talebi bulunamadı.");
  const row = await db.passkeyEnrollmentRequest.findFirst({
    where: { id, targetUserId: req.user.id },
    select: {
      id: true,
      action: true,
      roomId: true,
      companyId: true,
      status: true,
      expiresAt: true,
      approvedAt: true,
      consumedAt: true,
      canceledAt: true,
      createdAt: true,
      sessionBindingHash: true,
    },
  });
  if (!row || !sameScope(req.user, row)) throw passkeyError(404, "PASSKEY_ENROLLMENT_REQUEST_NOT_FOUND", "İlk cihaz talebi bulunamadı.");
  let registrationState = null;
  if (row.action === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT) {
    const approval = await db.passkeyEnrollmentApproval.findFirst({
      where: { enrollmentRequestId: row.id },
      select: { expiresAt: true, consumedAt: true, revokedAt: true },
    });
    registrationState = classifyCrossDeviceEnrollmentRequest({
      request: row,
      approval,
      currentSessionBindingHash: sessionBindingHash(req),
    });
  }
  const { sessionBindingHash: _sessionBindingHash, ...publicRow } = row;
  return {
    ok: true,
    request: {
      ...publicRow,
      ...(registrationState ? { registrationState } : {}),
    },
  };
}

export async function listEnrollmentRequests({ req, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const role = String(req.user?.role || "").toUpperCase();
  if (!new Set(["ROOM", "SUPER_ADMIN"]).has(role)) {
    throw passkeyError(403, "PASSKEY_ENROLLMENT_ADMIN_REQUIRED", "İlk cihaz taleplerini yalnızca yetkili yöneticiler görebilir.");
  }
  const scope = tenantScope(req.user);
  if (role === "ROOM" && !Number.isInteger(scope.roomId)) {
    throw passkeyError(403, "PASSKEY_ENROLLMENT_SCOPE_DENIED", "Kurum kapsamı doğrulanamadı.");
  }
  const requests = await db.passkeyEnrollmentRequest.findMany({
    where: {
      status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING,
      expiresAt: { gt: new Date() },
      ...(role === "ROOM" ? { roomId: scope.roomId } : {}),
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      targetUserId: true,
      action: true,
      roomId: true,
      companyId: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      targetUser: { select: { fullName: true, email: true, role: true, roomId: true, companyId: true } },
    },
  });
  return { ok: true, requests };
}

export async function cancelEnrollmentRequest({ req, enrollmentRequestId, currentPassword, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const id = Number(enrollmentRequestId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_ENROLLMENT_REQUEST_REQUIRED", "İlk cihaz talebi bulunamadı.");
  const row = await db.passkeyEnrollmentRequest.findUnique({ where: { id } });
  if (!row) throw passkeyError(404, "PASSKEY_ENROLLMENT_REQUEST_NOT_FOUND", "İlk cihaz talebi bulunamadı.");
  const isTarget = row.targetUserId === Number(req.user.id) && sameScope(req.user, row);
  const role = String(req.user.role || "").toUpperCase();
  const isAdmin = new Set(["ROOM", "SUPER_ADMIN"]).has(role) && (role === "SUPER_ADMIN" || sameScope(req.user, row));
  if (!isTarget && !isAdmin) throw passkeyError(403, "PASSKEY_ENROLLMENT_SCOPE_DENIED", "Bu ilk cihaz talebini yönetme yetkiniz yok.");
  if (isTarget) await requireRecoveryPassword(req, currentPassword);
  if (isAdmin && !isTarget) requireExistingStepUp(req, PASSKEY_OPERATION_ACTIONS.ENROLLMENT_APPROVAL_ISSUE);

  const canceled = await db.$transaction(async (tx) => {
    const updated = await tx.passkeyEnrollmentRequest.updateMany({
      where: { id, status: { in: [PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED] }, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.CANCELED, canceledAt: new Date() },
    });
    if (updated.count !== 1) throw passkeyError(409, "PASSKEY_ENROLLMENT_REQUEST_NOT_ACTIVE", "İlk cihaz talebi artık etkin değil.");
    await tx.passkeyEnrollmentApproval.updateMany({ where: { enrollmentRequestId: id, consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_ENROLLMENT_CANCELED", meta: { enrollmentRequestId: id }, db: tx });
    return updated;
  });
  return { ok: true, canceled: canceled.count === 1 };
}

export function recoveryRequestClientStatus(row, now = new Date()) {
  const expiresAtMs = row?.expiresAt ? new Date(row.expiresAt).getTime() : NaN;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const expired = Number.isFinite(expiresAtMs)
    && Number.isFinite(nowMs)
    && expiresAtMs <= nowMs
    && !row?.consumedAt
    && !row?.canceledAt
    && [PASSKEY_RECOVERY_STATUSES.PENDING, PASSKEY_RECOVERY_STATUSES.APPROVED].includes(row?.status);
  return expired ? "EXPIRED" : row?.status;
}

export async function getRecoveryRequest({ req, recoveryRequestId, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const id = Number(recoveryRequestId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_RECOVERY_REQUEST_REQUIRED", "Kurtarma talebi bulunamadı.");
  const row = await db.passkeyRecoveryRequest.findFirst({
    where: { id, targetUserId: req.user.id },
    select: { id: true, status: true, expiresAt: true, approvedAt: true, consumedAt: true, canceledAt: true, createdAt: true },
  });
  if (!row || !recoveryRequestScopeMatches(req, { roomId: req.user.roomId, companyId: req.user.companyId })) {
    throw passkeyError(404, "PASSKEY_RECOVERY_REQUEST_NOT_FOUND", "Kurtarma talebi bulunamadı.");
  }
  const status = recoveryRequestClientStatus(row);
  return { ok: true, request: status === row.status ? row : { ...row, status } };
}

export async function listRecoveryRequests({ req, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const role = String(req.user?.role || "").toUpperCase();
  if (!new Set(["ROOM", "SUPER_ADMIN"]).has(role)) {
    throw passkeyError(403, "PASSKEY_RECOVERY_ADMIN_REQUIRED", "Kurtarma taleplerini yalnızca yetkili yöneticiler görebilir.");
  }
  const scope = tenantScope(req.user);
  if (role === "ROOM" && !Number.isInteger(scope.roomId)) {
    throw passkeyError(403, "PASSKEY_RECOVERY_SCOPE_DENIED", "Kurum kapsamı doğrulanamadı.");
  }
  const where = {
    status: { in: [PASSKEY_RECOVERY_STATUSES.PENDING, PASSKEY_RECOVERY_STATUSES.APPROVED] },
    expiresAt: { gt: new Date() },
    ...(role === "ROOM" ? { roomId: scope.roomId } : {}),
  };
  const requests = await db.passkeyRecoveryRequest.findMany({
    where,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      targetUserId: true,
      status: true,
      expiresAt: true,
      approvedAt: true,
      createdAt: true,
      targetUser: { select: { fullName: true, email: true, role: true } },
    },
  });
  return { ok: true, requests };
}

export async function cancelRecoveryRequest({ req, recoveryRequestId, currentPassword, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const id = Number(recoveryRequestId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_RECOVERY_REQUEST_REQUIRED", "Kurtarma talebi bulunamadı.");

  const row = await db.passkeyRecoveryRequest.findUnique({ where: { id } });
  if (!row) throw passkeyError(404, "PASSKEY_RECOVERY_REQUEST_NOT_FOUND", "Kurtarma talebi bulunamadı.");
  const isTarget = row.targetUserId === Number(req.user.id) && recoveryRequestScopeMatches(req, row);
  const isAdmin = new Set(["ROOM", "SUPER_ADMIN"]).has(String(req.user.role || "").toUpperCase()) && recoveryRequestScopeMatches(req, row);
  if (!isTarget && !isAdmin) throw passkeyError(403, "PASSKEY_RECOVERY_SCOPE_DENIED", "Bu kurtarma talebini yönetme yetkiniz yok.");
  if (isTarget) await requireRecoveryPassword(req, currentPassword);
  if (isAdmin && !isTarget) requireExistingStepUp(req, PASSKEY_OPERATION_ACTIONS.ENROLLMENT_APPROVAL_ISSUE);

  const canceled = await db.$transaction(async (tx) => {
    const updated = await tx.passkeyRecoveryRequest.updateMany({
      where: { id, status: { in: [PASSKEY_RECOVERY_STATUSES.PENDING, PASSKEY_RECOVERY_STATUSES.APPROVED] }, consumedAt: null, revokedAt: null },
      data: { status: PASSKEY_RECOVERY_STATUSES.CANCELED, canceledAt: new Date() },
    });
    if (updated.count !== 1) throw passkeyError(409, "PASSKEY_RECOVERY_REQUEST_NOT_ACTIVE", "Kurtarma talebi artık etkin değil.");
    await tx.passkeyEnrollmentApproval.updateMany({ where: { recoveryRequestId: id, consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_RECOVERY_CANCELED", meta: { recoveryRequestId: id }, db: tx });
    return updated;
  });
  return { ok: true, canceled: canceled.count === 1 };
}

export async function issueEnrollmentApproval({ req, targetUserId, action, expiresInSec = 600, recoveryRequestId = null, recoveryToken: rawRecoveryToken = null, enrollmentRequestId = null, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  requireExistingStepUp(req, PASSKEY_OPERATION_ACTIONS.ENROLLMENT_APPROVAL_ISSUE);

  const issuerRole = String(req.user.role || "").toUpperCase();
  if (!new Set(["ROOM", "SUPER_ADMIN"]).has(issuerRole)) {
    throw passkeyError(403, "PASSKEY_APPROVAL_ISSUER_NOT_ALLOWED", "Bu kurum onayını yalnızca yetkili yönetici verebilir.");
  }

  const targetId = Number(targetUserId);
  const normalizedAction = normalizeEnrollmentAction(action);
  const sameAccountCrossDeviceApproval = normalizedAction === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT
    && targetId === Number(req.user.id);
  if (!Number.isInteger(targetId) || targetId <= 0 || (targetId === Number(req.user.id) && !sameAccountCrossDeviceApproval)) {
    throw passkeyError(400, "PASSKEY_APPROVAL_TARGET_INVALID", "Güvenli cihaz onayı için farklı bir hedef kullanıcı gerekir.");
  }
  const target = await db.user.findUnique({
    where: { id: targetId },
    select: { id: true, role: true, roomId: true, companyId: true },
  });
  if (!target) throw passkeyError(404, "PASSKEY_APPROVAL_TARGET_NOT_FOUND", "Hedef kullanıcı bulunamadı.");
  assertPasskeyRole(target);

  if (issuerRole === "ROOM" && (target.roomId !== req.user.roomId || target.role === "SUPER_ADMIN")) {
    throw passkeyError(403, "PASSKEY_APPROVAL_SCOPE_DENIED", "Bu kullanıcı için kurum onayı verme yetkiniz yok.");
  }
  if (normalizedAction === PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT) {
    const activeCount = await db.webAuthnCredential.count({ where: { userId: target.id, revokedAt: null } });
    if (activeCount > 0) throw passkeyError(409, "PASSKEY_ENROLLMENT_NOT_INITIAL", "Bu hesapta zaten etkin bir güvenilir cihaz var.");
  }
  if (normalizedAction === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT) {
    const activeCount = await db.webAuthnCredential.count({ where: { userId: target.id, revokedAt: null } });
    if (activeCount === 0) throw passkeyError(409, "PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED", "Çapraz cihaz kaydı için hedef hesapta mevcut güvenilir cihaz gerekli.");
  }

  const boundedExpiry = Math.min(Math.max(Number(expiresInSec) || 600, 60), 900);
  const createApproval = async (tx) => {
    let recovery = null;
    let enrollmentRequest = null;
    if ([PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT, PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT].includes(normalizedAction)) {
      const requestId = Number(enrollmentRequestId);
      if (!Number.isInteger(requestId) || requestId <= 0) {
        throw passkeyError(400, "PASSKEY_ENROLLMENT_REQUEST_REQUIRED", "Güvenilir cihaz onayı için geçerli talep gerekli.");
      }
      enrollmentRequest = await tx.passkeyEnrollmentRequest.findFirst({
        where: {
          id: requestId,
          targetUserId: target.id,
          status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      const requestAction = enrollmentRequest?.action || PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT;
      if (!enrollmentRequest || requestAction !== normalizedAction || !sameScope(target, enrollmentRequest)) {
        throw passkeyError(403, "PASSKEY_ENROLLMENT_REQUEST_INVALID", "Güvenilir cihaz talebi geçersiz, başka bir kuruma ait veya süresi dolmuş.");
      }
      if (sameAccountCrossDeviceApproval) {
        const issuerActiveCount = await tx.webAuthnCredential.count({ where: { userId: req.user.id, revokedAt: null } });
        if (issuerActiveCount === 0 || !enrollmentRequest.sessionBindingHash || enrollmentRequest.sessionBindingHash === sessionBindingHash(req)) {
          throw passkeyError(403, "PASSKEY_CROSS_DEVICE_APPROVAL_REQUIRES_EXISTING_DEVICE_SESSION", "Başka cihaz talebi farklı bir oturumdaki mevcut güvenilir cihazdan onaylanmalıdır.");
        }
      }
    }
    if (normalizedAction === PASSKEY_ENROLLMENT_ACTIONS.RECOVERY) {
      const requestId = Number(recoveryRequestId);
      if (!Number.isInteger(requestId) || requestId <= 0 || !String(rawRecoveryToken || "")) {
        throw passkeyError(400, "PASSKEY_RECOVERY_PROOF_REQUIRED", "Kurtarma onayı için geçerli talep doğrulaması gerekli.");
      }
      recovery = await tx.passkeyRecoveryRequest.findFirst({
        where: {
          id: requestId,
          targetUserId: target.id,
          status: PASSKEY_RECOVERY_STATUSES.PENDING,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!recovery || recovery.roomId !== target.roomId || recovery.companyId !== target.companyId || !sameSecretHash(rawRecoveryToken, recovery.tokenHash)) {
        throw passkeyError(403, "PASSKEY_RECOVERY_PROOF_INVALID", "Kurtarma talebi doğrulanamadı veya süresi doldu.");
      }
    }

    const created = await tx.passkeyEnrollmentApproval.create({
      data: {
        targetUserId: target.id,
        issuerUserId: req.user.id,
        action: normalizedAction,
        roomId: target.roomId,
        companyId: target.companyId,
        recoveryRequestId: recovery?.id || null,
        enrollmentRequestId: enrollmentRequest?.id || null,
        expiresAt: new Date(Date.now() + boundedExpiry * 1000),
      },
      select: { id: true, action: true, expiresAt: true, createdAt: true },
    });

    if (recovery) {
      const approved = await tx.passkeyRecoveryRequest.updateMany({
        where: { id: recovery.id, status: PASSKEY_RECOVERY_STATUSES.PENDING, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { status: PASSKEY_RECOVERY_STATUSES.APPROVED, approvedByUserId: req.user.id, approvedAt: new Date() },
      });
      if (approved.count !== 1) throw passkeyError(409, "PASSKEY_RECOVERY_APPROVAL_REPLAY", "Bu kurtarma talebi daha önce onaylanmış veya iptal edilmiş.");
    }

    if (enrollmentRequest) {
      const approved = await tx.passkeyEnrollmentRequest.updateMany({
        where: { id: enrollmentRequest.id, status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED, approvedByUserId: req.user.id, approvedAt: new Date() },
      });
      if (approved.count !== 1) throw passkeyError(409, "PASSKEY_ENROLLMENT_APPROVAL_REPLAY", "Bu ilk cihaz talebi daha önce onaylanmış veya iptal edilmiş.");
    }

    await recordPasskeyAudit({
      req,
      action: "AUTH_PASSKEY_ENROLLMENT_APPROVAL_ISSUED",
      meta: { targetUserId: target.id, targetRole: target.role, approvalAction: normalizedAction, recoveryRequestId: recovery?.id || null, enrollmentRequestId: enrollmentRequest?.id || null, expiresAt: created.expiresAt },
      db: tx,
    });
    return created;
  };

  const created = typeof db.$transaction === "function" ? await db.$transaction(createApproval) : await createApproval(db);
  return { ok: true, approvalId: created.id, action: created.action, expiresAt: created.expiresAt, createdAt: created.createdAt };
}

// CONT-75: an offline owner grant is the isolated-DEMO root of trust for the
// first/last administrator only. It is not a password-only or self-approval
// path: the target still proves account possession, while the signed grant is
// independently issued, scope-bound, short-lived, and consumed transactionally.
export async function issueOwnerBootstrapApproval({ req, grantToken, currentPassword, recoveryToken: rawRecoveryToken = null, db = prisma }) {
  assertOwnerBootstrapEnabled();
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  if (String(req.user.role || "").toUpperCase() !== "SUPER_ADMIN") {
    throw passkeyError(403, "PASSKEY_OWNER_BOOTSTRAP_TARGET_ROLE_NOT_ALLOWED", "Bu özel kurulum yalnızca SUPER_ADMIN hesabı için kullanılabilir.");
  }
  await requireRecoveryPassword(req, currentPassword);

  const grant = verifyOwnerBootstrapGrant(grantToken, {
    publicKey: ENV.PASSKEY_OWNER_BOOTSTRAP_PUBLIC_KEY,
    maxTtlSec: ENV.PASSKEY_OWNER_BOOTSTRAP_MAX_TTL_SEC,
  });
  if (grant.targetUserId !== Number(req.user.id)) {
    throw passkeyError(403, "PASSKEY_OWNER_BOOTSTRAP_TARGET_MISMATCH", "Owner bootstrap yetkisi bu hesaba ait değil.");
  }
  if (!ownerBootstrapScopeMatches(req, grant)) {
    throw passkeyError(403, "PASSKEY_OWNER_BOOTSTRAP_SCOPE_DENIED", "Owner bootstrap yetkisinin kurum kapsamı bu hesapla eşleşmiyor.");
  }

  const action = normalizeEnrollmentAction(grant.action);
  const now = new Date();
  const createApproval = async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, role: true, roomId: true, companyId: true },
    });
    if (!target || target.role !== "SUPER_ADMIN" || !sameScope(req.user, target)) {
      throw passkeyError(403, "PASSKEY_OWNER_BOOTSTRAP_SCOPE_DENIED", "Owner bootstrap hedef kapsamı doğrulanamadı.");
    }

    let enrollmentRequest = null;
    let recovery = null;
    if (action === PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT) {
      const activeCount = await tx.webAuthnCredential.count({ where: { userId: target.id, revokedAt: null } });
      if (activeCount > 0) throw passkeyError(409, "PASSKEY_ENROLLMENT_NOT_INITIAL", "Bu hesapta zaten etkin bir güvenilir cihaz var.");
      enrollmentRequest = await tx.passkeyEnrollmentRequest.findFirst({
        where: {
          id: grant.requestId,
          targetUserId: target.id,
          status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING,
          consumedAt: null,
          expiresAt: { gt: now },
        },
      });
      if (!enrollmentRequest || !sameScope(req.user, enrollmentRequest)) {
        throw passkeyError(403, "PASSKEY_ENROLLMENT_REQUEST_INVALID", "İlk cihaz talebi geçersiz, başka bir kuruma ait veya süresi dolmuş.");
      }
    } else {
      recovery = await tx.passkeyRecoveryRequest.findFirst({
        where: {
          id: grant.requestId,
          targetUserId: target.id,
          status: PASSKEY_RECOVERY_STATUSES.PENDING,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
      });
      if (!recovery
        || !sameScope(req.user, recovery)
        || !sameSecretHash(rawRecoveryToken, recovery.tokenHash)) {
        throw passkeyError(403, "PASSKEY_RECOVERY_PROOF_INVALID", "Kurtarma talebi doğrulanamadı veya süresi doldu.");
      }
    }

    const requestExpiresAt = action === PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT
      ? enrollmentRequest.expiresAt
      : recovery.expiresAt;
    const approvalExpiresAt = new Date(Math.min(Number(grant.expiresAt), new Date(requestExpiresAt).getTime()));
    const ownerGrant = await tx.passkeyOwnerBootstrapGrant.create({
      data: {
        grantId: grant.grantId,
        targetUserId: target.id,
        action,
        roomId: target.roomId,
        companyId: target.companyId,
        requestId: grant.requestId,
        issuedAt: new Date(grant.issuedAt),
        expiresAt: approvalExpiresAt,
        consumedAt: now,
        signatureFingerprint: grant.fingerprint,
      },
      select: { id: true },
    });
    const approval = await tx.passkeyEnrollmentApproval.create({
      data: {
        targetUserId: target.id,
        issuerUserId: null,
        issuerType: "OWNER_BOOTSTRAP",
        ownerGrantId: ownerGrant.id,
        action,
        roomId: target.roomId,
        companyId: target.companyId,
        enrollmentRequestId: enrollmentRequest?.id || null,
        recoveryRequestId: recovery?.id || null,
        expiresAt: approvalExpiresAt,
      },
      select: { id: true, action: true, expiresAt: true, createdAt: true },
    });

    if (enrollmentRequest) {
      const updated = await tx.passkeyEnrollmentRequest.updateMany({
        where: { id: enrollmentRequest.id, status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.PENDING, consumedAt: null, expiresAt: { gt: now } },
        data: { status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED, approvedByUserId: null, approvedAt: now },
      });
      if (updated.count !== 1) throw passkeyError(409, "PASSKEY_ENROLLMENT_APPROVAL_REPLAY", "Bu ilk cihaz talebi artık etkin değil.");
    }
    if (recovery) {
      const updated = await tx.passkeyRecoveryRequest.updateMany({
        where: { id: recovery.id, status: PASSKEY_RECOVERY_STATUSES.PENDING, consumedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { status: PASSKEY_RECOVERY_STATUSES.APPROVED, approvedByUserId: null, approvedAt: now },
      });
      if (updated.count !== 1) throw passkeyError(409, "PASSKEY_RECOVERY_APPROVAL_REPLAY", "Bu kurtarma talebi artık etkin değil.");
    }

    await recordPasskeyAudit({
      req,
      user: null,
      action: "AUTH_PASSKEY_OWNER_BOOTSTRAP_APPROVAL_ISSUED",
      meta: {
        ownerGrantId: ownerGrant.id,
        grantFingerprint: grant.fingerprint,
        grantId: grant.grantId,
        targetUserId: target.id,
        approvalAction: action,
        requestId: grant.requestId,
        expiresAt: approval.expiresAt,
      },
      db: tx,
    });
    return approval;
  };

  try {
    const created = typeof db.$transaction === "function"
      ? await db.$transaction(createApproval, { isolationLevel: "Serializable" })
      : await createApproval(db);
    return { ok: true, approvalId: created.id, action: created.action, expiresAt: created.expiresAt, createdAt: created.createdAt, issuerType: "OWNER_BOOTSTRAP" };
  } catch (error) {
    if (error?.code === "P2002") throw passkeyError(409, "PASSKEY_OWNER_BOOTSTRAP_REPLAY", "Bu owner bootstrap yetkisi daha önce kullanılmış.");
    throw error;
  }
}

export async function listEnrollmentApprovals({ req, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const approvals = await db.passkeyEnrollmentApproval.findMany({
    where: { targetUserId: req.user.id, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, action: true, enrollmentRequestId: true, recoveryRequestId: true, roomId: true, companyId: true, expiresAt: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const valid = [];
  for (const approval of approvals) {
    if (await hasActiveApprovalSource({ req, approval, action: approval.action, db })) {
      valid.push({
        id: approval.id,
        action: approval.action,
        enrollmentRequestId: approval.enrollmentRequestId,
        recoveryRequestId: approval.recoveryRequestId,
        expiresAt: approval.expiresAt,
        createdAt: approval.createdAt,
      });
    }
  }
  return valid;
}

async function createChallenge({ req, kind, action = null, enrollmentApprovalId = null, config, db = prisma }) {
  const challenge = asBase64Url(crypto.randomBytes(32));
  const scope = tenantScope(req.user);
  const now = Date.now();
  const expiresAt = new Date(now + config.challengeTtlSec * 1000);
  const created = await db.webAuthnChallenge.create({
    data: {
      userId: req.user.id,
      kind,
      action,
      role: req.user.role,
      roomId: scope.roomId,
      companyId: scope.companyId,
      sessionBindingHash: sessionBindingHash(req),
      enrollmentApprovalId: enrollmentApprovalId || null,
      challenge,
      challengeHash: sha256Hex(challenge),
      rpId: config.rpID,
      expectedOriginsJson: JSON.stringify(config.origins),
      expiresAt,
    },
    select: { id: true, expiresAt: true },
  });
  return { challenge, challengeId: created.id, expiresAt: created.expiresAt };
}

async function consumeChallenge({ req, challengeId, kind, db = prisma }) {
  const id = Number(challengeId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_CHALLENGE_REQUIRED", "Passkey doğrulama oturumu bulunamadı.");
  const now = new Date();

  return db.$transaction(async (tx) => {
    const scope = tenantScope(req.user);
    const row = await tx.webAuthnChallenge.findFirst({
      where: {
        id,
        userId: req.user.id,
        kind,
        role: req.user.role,
        roomId: scope.roomId,
        companyId: scope.companyId,
        sessionBindingHash: sessionBindingHash(req),
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });
    if (!row) throw passkeyError(401, "PASSKEY_CHALLENGE_INVALID", "Passkey doğrulama oturumu geçersiz veya süresi dolmuş.");

    const claimed = await tx.webAuthnChallenge.updateMany({
      where: { id: row.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now, attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) throw passkeyError(409, "PASSKEY_CHALLENGE_REPLAY", "Passkey doğrulama oturumu daha önce kullanılmış.");
    return row;
  });
}

async function recordPasskeyAudit({ req, action, user, meta = {}, db = prisma }) {
  await db.auditLog.create({
    data: {
      actorUserId: user?.id || req.user?.id || null,
      actorRole: user?.role || req.user?.role || null,
      action,
      entity: "User",
      entityId: user?.id || req.user?.id || null,
      meta: {
        ...meta,
        ip: req.headers["x-forwarded-for"]?.toString()?.split(",")[0]?.trim() || req.socket?.remoteAddress || null,
        ua: req.headers["user-agent"]?.toString() || null,
      },
    },
  });
}

export async function createRegistrationOptions({ req, enrollmentApprovalId = null, enrollmentAction = null, passkeyStepUpToken = null, authenticatorAttachment = null, db = prisma }) {
  const config = assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const requestedAuthenticatorAttachment = normalizePasskeyAuthenticatorAttachment(authenticatorAttachment);
  const active = await db.webAuthnCredential.findMany({
    where: { userId: req.user.id, revokedAt: null },
    select: { credentialId: true, transports: true },
  });
  const requestedAction = String(enrollmentAction || "").trim().toUpperCase();
  let action = "REGISTER_DEVICE";
  let approval = null;
  if (requestedAction === PASSKEY_ENROLLMENT_ACTIONS.RECOVERY) {
    approval = await findEnrollmentApproval({ req, approvalId: enrollmentApprovalId, action: PASSKEY_ENROLLMENT_ACTIONS.RECOVERY, db });
    action = PASSKEY_ENROLLMENT_ACTIONS.RECOVERY;
  } else if (requestedAction === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT) {
    if (active.length === 0) {
      throw passkeyError(409, "PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED", "Çapraz cihaz kaydı için mevcut güvenilir cihaz gerekli.");
    }
    approval = await findEnrollmentApproval({ req, approvalId: enrollmentApprovalId, action: PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT, db });
    action = PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT;
  } else if (active.length === 0) {
    approval = await findEnrollmentApproval({
      req,
      approvalId: enrollmentApprovalId,
      action: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
      db,
    });
    action = PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT;
  } else {
    await consumePasskeyStepUpProof({ req, token: passkeyStepUpToken, action, db });
  }

  const pending = await createChallenge({
    req,
    kind: PASSKEY_CHALLENGE_KINDS.REGISTRATION,
    action,
    enrollmentApprovalId: approval?.id || null,
    config,
    db,
  });
  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: config.rpID,
    userName: req.user.email,
    userDisplayName: req.user.fullName || req.user.email,
    userID: Uint8Array.from(Buffer.from(`seferpakt-user:${req.user.id}`, "utf8")),
    challenge: fromBase64Url(pending.challenge),
    timeout: 60_000,
    attestationType: "none",
    authenticatorSelection: buildPasskeyAuthenticatorSelection(requestedAuthenticatorAttachment),
    excludeCredentials: active.map((item) => ({
      id: item.credentialId,
      ...(Array.isArray(item.transports) && item.transports.length ? { transports: item.transports } : {}),
    })),
  });
  await recordPasskeyAudit({
    req,
    action: "AUTH_PASSKEY_REGISTRATION_OPTIONS_ISSUED",
    meta: {
      challengeId: pending.challengeId,
      enrollmentAction: action,
      enrollmentApprovalId: approval?.id || null,
      requestedAuthenticatorAttachment,
    },
    db,
  });
  return { ...options, challengeId: pending.challengeId, expiresAt: pending.expiresAt };
}

export async function verifyRegistration({ req, response, challengeId, label = null, db = prisma }) {
  const challenge = await consumeChallenge({ req, challengeId, kind: PASSKEY_CHALLENGE_KINDS.REGISTRATION, db });
  const origins = JSON.parse(challenge.expectedOriginsJson);
  let result;
  try {
    result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origins,
      expectedRPID: challenge.rpId,
      requireUserVerification: true,
    });
  } catch {
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_REGISTER_FAIL", meta: { reason: "VERIFICATION_FAILED" }, db });
    throw passkeyError(401, "PASSKEY_REGISTRATION_INVALID", "Passkey kaydı doğrulanamadı.");
  }
  if (!result.verified || !result.registrationInfo?.credential) {
    throw passkeyError(401, "PASSKEY_REGISTRATION_INVALID", "Passkey kaydı doğrulanamadı.");
  }

  const registrationCredential = result.registrationInfo.credential;
  const credentialId = String(registrationCredential.id || "");
  const createCredential = async (tx) => {
    const approvalId = Number(challenge.enrollmentApprovalId || 0) || null;
    let approval = null;
    if (approvalId) {
      approval = await findEnrollmentApproval({ req, approvalId, action: challenge.action, db: tx });
    }

    const created = await tx.webAuthnCredential.create({
      data: {
        userId: req.user.id,
        credentialId,
        publicKeyBase64Url: Buffer.from(registrationCredential.publicKey).toString("base64url"),
        counter: BigInt(registrationCredential.counter || 0),
        transports: registrationCredential.transports || null,
        credentialDeviceType: result.registrationInfo.credentialDeviceType || null,
        backedUp: result.registrationInfo.credentialBackedUp === true,
        userVerified: result.registrationInfo.userVerified === true,
        label: String(label || "").trim().slice(0, 80) || null,
      },
      select: { id: true, credentialId: true, label: true, createdAt: true },
    });

    if (approval && approval.action === PASSKEY_ENROLLMENT_ACTIONS.RECOVERY) {
      await tx.webAuthnCredential.updateMany({
        where: { userId: req.user.id, revokedAt: null, id: { not: created.id } },
        data: { revokedAt: new Date() },
      });
    }

    if (approval) {
      const consumed = await tx.passkeyEnrollmentApproval.updateMany({
        where: { id: approval.id, targetUserId: req.user.id, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) throw passkeyError(409, "PASSKEY_ENROLLMENT_APPROVAL_REPLAY", "Bu kurum onayı daha önce kullanılmış veya süresi dolmuş.");

      if (approval.action === PASSKEY_ENROLLMENT_ACTIONS.RECOVERY) {
        const recoveryConsumed = await tx.passkeyRecoveryRequest.updateMany({
          where: {
            id: approval.recoveryRequestId || 0,
            targetUserId: req.user.id,
            status: PASSKEY_RECOVERY_STATUSES.APPROVED,
            consumedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { status: PASSKEY_RECOVERY_STATUSES.CONSUMED, consumedAt: new Date() },
        });
        if (recoveryConsumed.count !== 1) throw passkeyError(409, "PASSKEY_RECOVERY_REPLAY", "Bu kurtarma talebi daha önce kullanılmış veya süresi dolmuş.");

        await tx.refreshSession.updateMany({
          where: { userId: req.user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.user.update({ where: { id: req.user.id }, data: { sessionVersion: { increment: 1 } } });
        await recordPasskeyAudit({
          req,
          action: "AUTH_PASSKEY_RECOVERY_COMPLETED",
          meta: { recoveryRequestId: approval.recoveryRequestId, credentialRecordId: created.id },
          db: tx,
        });
      }
      if ([PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT, PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT].includes(approval.action) && approval.enrollmentRequestId) {
        const requestWhere = {
          id: approval.enrollmentRequestId,
          targetUserId: req.user.id,
          action: approval.action,
          status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.APPROVED,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          ...(approval.action === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT
            ? { sessionBindingHash: sessionBindingHash(req) }
            : {}),
        };
        const consumedRequest = await tx.passkeyEnrollmentRequest.updateMany({
          where: requestWhere,
          data: { status: PASSKEY_ENROLLMENT_REQUEST_STATUSES.CONSUMED, consumedAt: new Date() },
        });
        if (consumedRequest.count !== 1) throw passkeyError(409, "PASSKEY_ENROLLMENT_REQUEST_REPLAY", "Bu ilk cihaz talebi daha önce kullanılmış veya süresi dolmuş.");
        if (approval.action === PASSKEY_ENROLLMENT_ACTIONS.CROSS_DEVICE_ENROLLMENT) {
          await recordPasskeyAudit({
            req,
            action: "AUTH_PASSKEY_CROSS_DEVICE_ENROLLMENT_COMPLETED",
            meta: { enrollmentRequestId: approval.enrollmentRequestId, enrollmentApprovalId: approval.id, credentialRecordId: created.id },
            db: tx,
          });
        }
      }
    }

    await recordPasskeyAudit({
      req,
      action: "AUTH_PASSKEY_REGISTERED",
      meta: { credentialRecordId: created.id, enrollmentAction: challenge.action, enrollmentApprovalId: approval?.id || null },
      db: tx,
    });
    return created;
  };

  try {
    const created = typeof db.$transaction === "function" ? await db.$transaction((tx) => createCredential(tx)) : await createCredential(db);
    return { ok: true, credential: created };
  } catch (error) {
    if (error?.code === "P2002") throw passkeyError(409, "PASSKEY_ALREADY_REGISTERED", "Bu Passkey zaten kayıtlı.");
    throw error;
  }
}

export async function listCredentials({ req, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  return db.webAuthnCredential.findMany({
    where: { userId: req.user.id, revokedAt: null },
    select: { id: true, label: true, credentialDeviceType: true, backedUp: true, userVerified: true, createdAt: true, lastUsedAt: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function revokeCredential({ req, credentialRecordId, db = prisma }) {
  assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const id = Number(credentialRecordId);
  if (!Number.isInteger(id) || id <= 0) throw passkeyError(400, "PASSKEY_CREDENTIAL_REQUIRED", "Güvenli cihaz seçilmedi.");
  const activeCount = await db.webAuthnCredential.count({ where: { userId: req.user.id, revokedAt: null } });
  if (activeCount <= 1) throw passkeyError(409, "PASSKEY_LAST_CREDENTIAL", "Son güvenli cihaz kaldırılamaz; önce yeni bir güvenli cihaz ekleyin.");
  const result = await db.webAuthnCredential.updateMany({
    where: { id, userId: req.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count !== 1) throw passkeyError(404, "PASSKEY_CREDENTIAL_NOT_FOUND", "Güvenli cihaz bulunamadı.");
  await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_REVOKED", meta: { credentialRecordId: id }, db });
  return { ok: true, revoked: true };
}

export async function createStepUpOptions({ req, action, db = prisma }) {
  const config = assertPasskeyEnabled();
  assertPasskeyRole(req.user);
  const normalizedAction = normalizeAction(action);
  const credentials = await db.webAuthnCredential.findMany({
    where: { userId: req.user.id, revokedAt: null },
    select: { credentialId: true, transports: true },
  });
  if (!credentials.length) throw passkeyError(403, "PASSKEY_SETUP_REQUIRED", "Önce bu kullanıcı için güvenli cihaz kaydedin.");
  const pending = await createChallenge({ req, kind: PASSKEY_CHALLENGE_KINDS.STEP_UP, action: normalizedAction, config, db });
  const options = await generateAuthenticationOptions({
    rpID: config.rpID,
    challenge: fromBase64Url(pending.challenge),
    timeout: 60_000,
    userVerification: "required",
    allowCredentials: credentials.map((item) => ({
      id: item.credentialId,
      ...(Array.isArray(item.transports) && item.transports.length ? { transports: item.transports } : {}),
    })),
  });
  return { ...options, challengeId: pending.challengeId, action: normalizedAction, expiresAt: pending.expiresAt };
}

function assertPasskeySessionStepUpEnabled() {
  if (!isPasskeyStepUpEnabled()) {
    throw passkeyError(503, "PASSKEY_STEP_UP_NOT_READY", "Passkey ek doğrulaması bu ortamda henüz etkin değil.");
  }
  return assertPasskeyEnabled();
}

export async function createSessionStepUpOptions({ req, db = prisma }) {
  assertPasskeySessionStepUpEnabled();
  assertPasskeyRole(req.user);
  return createStepUpOptions({ req, action: PASSKEY_SESSION_STEP_UP_ACTION, db });
}

export async function verifyStepUp({ req, response, challengeId, db = prisma }) {
  const challenge = await consumeChallenge({ req, challengeId, kind: PASSKEY_CHALLENGE_KINDS.STEP_UP, db });
  const credentialId = String(response?.id || "").trim();
  if (!credentialId) throw passkeyError(400, "PASSKEY_CREDENTIAL_REQUIRED", "Passkey bilgisi bulunamadı.");
  const stored = await db.webAuthnCredential.findFirst({
    where: { userId: req.user.id, credentialId, revokedAt: null },
  });
  if (!stored) throw passkeyError(403, "PASSKEY_CREDENTIAL_NOT_FOUND", "Bu kullanıcı için güvenli cihaz bulunamadı.");

  const origins = JSON.parse(challenge.expectedOriginsJson);
  const previousCounter = Number(stored.counter);
  let result;
  try {
    result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origins,
      expectedRPID: challenge.rpId,
      requireUserVerification: true,
      credential: {
        id: stored.credentialId,
        publicKey: fromBase64Url(stored.publicKeyBase64Url),
        counter: previousCounter,
        transports: Array.isArray(stored.transports) ? stored.transports : undefined,
      },
    });
  } catch {
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_STEP_UP_FAIL", meta: { reason: "VERIFICATION_FAILED" }, db });
    throw passkeyError(401, "PASSKEY_ASSERTION_INVALID", "Passkey doğrulaması tamamlanamadı.");
  }
  if (!result.verified || result.authenticationInfo?.userVerified !== true) {
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_STEP_UP_FAIL", meta: { reason: "VERIFICATION_FAILED" }, db });
    throw passkeyError(401, "PASSKEY_ASSERTION_INVALID", "Passkey doğrulaması tamamlanamadı.");
  }

  const nextCounter = Number(result.authenticationInfo.newCounter || 0);
  if (previousCounter !== 0 && nextCounter <= previousCounter) {
    await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_STEP_UP_FAIL", meta: { reason: "COUNTER_REPLAY" }, db });
    throw passkeyError(409, "PASSKEY_COUNTER_REPLAY", "Passkey kullanım sayacı beklenmeyen bir duruma geldi.");
  }

  const updated = await db.webAuthnCredential.updateMany({
    where: { id: stored.id, userId: req.user.id, revokedAt: null, counter: stored.counter },
    data: { counter: BigInt(nextCounter), lastUsedAt: new Date(), userVerified: true },
  });
  if (updated.count !== 1) throw passkeyError(409, "PASSKEY_COUNTER_REPLAY", "Passkey doğrulaması eşzamanlı olarak tekrarlandı.");

  const expiresIn = positiveSeconds(ENV.WEBAUTHN_STEP_UP_TTL_SEC, 300);
  const jti = randomUUID();
  const binding = sessionBindingHash(req);
  await db.passkeyStepUpProof.create({
    data: {
      jti,
      userId: req.user.id,
      credentialId: stored.credentialId,
      action: challenge.action,
      roomId: req.user.roomId ?? null,
      companyId: req.user.companyId ?? null,
      sessionBindingHash: binding,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    },
  });
  const passkeyStepUpToken = signToken({
    kind: "PASSKEY_STEP_UP_PROOF",
    userId: req.user.id,
    role: req.user.role,
    sv: Number(req.user.sessionVersion ?? 1),
    credentialId: stored.credentialId,
    action: challenge.action,
    roomId: req.user.roomId ?? null,
    companyId: req.user.companyId ?? null,
    sessionBindingHash: binding,
  }, { expiresIn, jwtid: jti });
  await recordPasskeyAudit({ req, action: "AUTH_PASSKEY_STEP_UP_OK", meta: { action: challenge.action, credentialRecordId: stored.id }, db });
  return { ok: true, action: challenge.action, passkeyStepUpToken, expiresIn };
}

export async function verifySessionStepUp({ req, response, challengeId, db = prisma }) {
  assertPasskeySessionStepUpEnabled();
  assertPasskeyRole(req.user);
  const verified = await verifyStepUp({ req, response, challengeId, db });
  if (verified.action !== PASSKEY_SESSION_STEP_UP_ACTION) {
    throw passkeyError(400, "PASSKEY_SESSION_STEP_UP_ACTION_INVALID", "Oturum ek doğrulama işlemi geçersiz.");
  }

  await consumePasskeyStepUpProof({
    req,
    token: verified.passkeyStepUpToken,
    action: PASSKEY_SESSION_STEP_UP_ACTION,
    db,
  });

  const stepUpUntil = Date.now() + verified.expiresIn * 1000;
  const token = issueAccessToken(req.user, {
    stepUpUntil,
    stepUpProvider: "passkey",
    stepUpScope: "session",
  });
  await recordPasskeyAudit({
    req,
    action: "AUTH_PASSKEY_SESSION_STEP_UP_OK",
    meta: { stepUpUntil, scope: "session" },
    db,
  });
  return { ok: true, token, stepUpUntil, stepUpProvider: "passkey", stepUpScope: "session" };
}
