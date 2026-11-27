import { ENV } from "../env.js";

const LOCAL_DEV_MODES = new Set(["development", "local", "test"]);

function runtimeMode() {
  return String(process.env.NODE_ENV || ENV.NODE_ENV || ENV.APP_ENV || "development").toLowerCase();
}

function normalizeRole(role) {
  return String(role || "").trim().toUpperCase();
}

export function isProductionLike() {
  return runtimeMode() === "production";
}

export function isLocalDevMode() {
  return LOCAL_DEV_MODES.has(runtimeMode());
}

function normalizeStepUpProvider(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "totp" || raw === "sms" || raw === "none") return raw;
  return "";
}

// Production must never start with an explicitly disabled step-up policy or
// without at least one configured, supported provider. Local/test defaults
// intentionally remain unchanged; this guard protects only production-like
// startup and is also used by the deployment preflight.
export function getProductionStepUpConfigError() {
  if (!isProductionLike()) return null;

  const rawEnabled = String(ENV.STEP_UP_ENABLED ?? "").trim();
  const explicitProvider = normalizeStepUpProvider(ENV.STEP_UP_PROVIDER);
  const provider = explicitProvider || "totp";

  if (rawEnabled === "0") return "STEP_UP_PRODUCTION_DISABLED";
  if (provider === "none") return "STEP_UP_PRODUCTION_PROVIDER_DISABLED";

  const passkeyReady = ENV.PASSKEY_STEP_UP_ENABLED === true && ENV.WEBAUTHN_ENABLED === true;
  const totpReady = ENV.STEP_UP_TOTP_ENABLED === true && provider === "totp";
  if (!passkeyReady && !totpReady) return "STEP_UP_PRODUCTION_NO_READY_PROVIDER";

  return null;
}

export function assertProductionStepUpConfig() {
  const code = getProductionStepUpConfigError();
  if (!code) return true;
  const error = new Error(`Production step-up configuration rejected: ${code}`);
  error.code = code;
  throw error;
}

export function getStepUpProvider() {
  const explicit = normalizeStepUpProvider(ENV.STEP_UP_PROVIDER);
  if (explicit) return explicit;
  if (isProductionLike()) return "totp";
  return "none";
}

export function isGreenpackBypassAllowed(req) {
  const hdr = String(req?.headers?.["x-greenpack"] || "").trim();
  return hdr === "1" && isLocalDevMode() && ENV.GREENPACK_BYPASS_ENABLED === true && isTotpStepUpEnabled();
}

export function isStepUpEnabled() {
  const raw = String(ENV.STEP_UP_ENABLED ?? "").trim();
  const provider = getStepUpProvider();
  if (raw === "0") return false;
  if (provider === "none") return false;
  if (raw === "1") return true;
  if (isLocalDevMode()) return false;
  return true;
}

export function getStepUpRequiredRoles() {
  if (!isStepUpEnabled()) return new Set();
  const roles = String(ENV.STEP_UP_REQUIRED_ROLES || "SUPER_ADMIN,ROOM,COMPANY")
    .split(",")
    .map((x) => normalizeRole(x))
    .filter(Boolean);
  roles.push("COMPANY");
  return new Set(roles);
}

export function isStepUpRole(role) {
  if (!isStepUpEnabled()) return false;
  return getStepUpRequiredRoles().has(normalizeRole(role));
}

export function isTotpStepUpEnabled() {
  return isStepUpEnabled() && getStepUpProvider() === "totp" && ENV.STEP_UP_TOTP_ENABLED === true;
}

export function isSmsStepUpEnabled() {
  return isStepUpEnabled() && getStepUpProvider() === "sms";
}

export function isPasskeyStepUpEnabled() {
  return isStepUpEnabled() && ENV.PASSKEY_STEP_UP_ENABLED === true && ENV.WEBAUTHN_ENABLED === true;
}

export function isStepUpProviderReady() {
  const provider = getStepUpProvider();
  if (!isStepUpEnabled()) return false;
  if (provider === "totp") return isTotpStepUpEnabled();
  if (provider === "sms") return false;
  return false;
}

export function getAccessTokenExpiresInForUser(user) {
  const role = normalizeRole(user?.role);
  if (role === "DRIVER") {
    const driverTtl = String(ENV.DRIVER_ACCESS_TOKEN_EXPIRES_IN || "").trim();
    if (driverTtl) return driverTtl;
  }

  if (isStepUpRole(role)) {
    const privilegedTtl = String(ENV.PRIVILEGED_ACCESS_TOKEN_EXPIRES_IN || "").trim();
    if (privilegedTtl) return privilegedTtl;
  }

  return null;
}
