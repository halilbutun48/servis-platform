import crypto from "node:crypto";

export const PASSKEY_OWNER_GRANT_AUDIENCE = "seferpakt-passkey-owner-bootstrap";
export const PASSKEY_OWNER_GRANT_HEADER = Object.freeze({ alg: "EdDSA", typ: "SPK-OWNER-GRANT", v: 1 });

function ownerGrantError(code, message, status = 403) {
  return Object.assign(new Error(message), { code, status });
}

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeJson(segment, code) {
  try {
    return JSON.parse(Buffer.from(String(segment || ""), "base64url").toString("utf8"));
  } catch {
    throw ownerGrantError(code, "Owner bootstrap yetkisinin biçimi geçersiz.");
  }
}

function positiveInteger(value, field) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_INVALID", `Owner bootstrap ${field} geçersiz.`);
  }
  return number;
}

function nullablePositiveInteger(value, field) {
  if (value == null) return null;
  return positiveInteger(value, field);
}

function normalizeClaims(rawClaims, { nowMs = Date.now(), maxTtlSec = 900 } = {}) {
  const claims = rawClaims && typeof rawClaims === "object" ? rawClaims : {};
  const grantId = String(claims.grantId || "").trim();
  const action = String(claims.action || "").trim().toUpperCase();
  const audience = String(claims.audience || "").trim();
  const issuedAt = Number(claims.issuedAt);
  const expiresAt = Number(claims.expiresAt);
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(grantId)
    || !["INITIAL_ENROLLMENT", "RECOVERY"].includes(action)
    || audience !== PASSKEY_OWNER_GRANT_AUDIENCE
    || !Number.isFinite(issuedAt)
    || !Number.isFinite(expiresAt)) {
    throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_INVALID", "Owner bootstrap yetkisinin kapsamı geçersiz.");
  }
  if (issuedAt > nowMs + 60_000 || expiresAt <= nowMs || expiresAt <= issuedAt) {
    throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_EXPIRED", "Owner bootstrap yetkisi süresi dolmuş veya henüz geçerli değil.");
  }
  const maxWindowMs = Math.min(Math.max(Number(maxTtlSec) || 900, 60), 900) * 1000;
  if (expiresAt - nowMs > maxWindowMs || expiresAt - issuedAt > maxWindowMs) {
    throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_WINDOW_INVALID", "Owner bootstrap yetkisinin süresi izin verilen aralıktan uzun.");
  }
  return Object.freeze({
    version: 1,
    grantId,
    audience,
    action,
    targetUserId: positiveInteger(claims.targetUserId, "hedef kullanıcı"),
    requestId: positiveInteger(claims.requestId, "talep"),
    roomId: nullablePositiveInteger(claims.roomId, "ROOM kapsamı"),
    companyId: nullablePositiveInteger(claims.companyId, "COMPANY kapsamı"),
    issuedAt,
    expiresAt,
  });
}

export function ownerGrantFingerprint(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken || ""), "utf8").digest("hex");
}

export function createOwnerBootstrapGrant({ privateKey, targetUserId, requestId, action, roomId = null, companyId = null, ttlSec = 600, nowMs = Date.now(), grantId = crypto.randomUUID() } = {}) {
  if (!privateKey) throw ownerGrantError("PASSKEY_OWNER_SIGNING_KEY_REQUIRED", "Owner bootstrap imzalama anahtarı gerekli.", 500);
  const boundedTtlSec = Math.min(Math.max(Number(ttlSec) || 600, 60), 900);
  const claims = normalizeClaims({
    grantId,
    audience: PASSKEY_OWNER_GRANT_AUDIENCE,
    action,
    targetUserId,
    requestId,
    roomId,
    companyId,
    issuedAt: nowMs,
    expiresAt: nowMs + boundedTtlSec * 1000,
  }, { nowMs });
  const header = base64UrlJson(PASSKEY_OWNER_GRANT_HEADER);
  const payload = base64UrlJson(claims);
  const signingInput = `${header}.${payload}`;
  const signature = crypto.sign(null, Buffer.from(signingInput, "utf8"), privateKey).toString("base64url");
  return `${signingInput}.${signature}`;
}

export function verifyOwnerBootstrapGrant(rawToken, { publicKey, nowMs = Date.now(), maxTtlSec = 900 } = {}) {
  if (!publicKey) throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_NOT_CONFIGURED", "Owner bootstrap doğrulama anahtarı yapılandırılmadı.", 503);
  const token = String(rawToken || "").trim();
  const parts = token.split(".");
  if (parts.length !== 3) throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_INVALID", "Owner bootstrap yetkisinin biçimi geçersiz.");
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = decodeJson(encodedHeader, "PASSKEY_OWNER_BOOTSTRAP_INVALID");
  if (JSON.stringify(header) !== JSON.stringify(PASSKEY_OWNER_GRANT_HEADER)) {
    throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_INVALID", "Owner bootstrap imza türü geçersiz.");
  }
  const payload = decodeJson(encodedPayload, "PASSKEY_OWNER_BOOTSTRAP_INVALID");
  let valid = false;
  try {
    const verificationKey = publicKey?.type === "public" ? publicKey : crypto.createPublicKey(publicKey);
    valid = crypto.verify(
      null,
      Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8"),
      verificationKey,
      Buffer.from(encodedSignature, "base64url"),
    );
  } catch {
    valid = false;
  }
  if (!valid) throw ownerGrantError("PASSKEY_OWNER_BOOTSTRAP_SIGNATURE_INVALID", "Owner bootstrap imzası doğrulanamadı.");
  return Object.freeze({
    ...normalizeClaims(payload, { nowMs, maxTtlSec }),
    fingerprint: ownerGrantFingerprint(token),
  });
}
