// backend/src/env.js
// Tek yerde ENV okuma standardı (M0→M12)

const RUNTIME_MODE = String(process.env.NODE_ENV || process.env.APP_ENV || "development").toLowerCase();
const IS_PRODUCTION = RUNTIME_MODE === "production";
const JWT_SECRET_RAW = String(process.env.JWT_SECRET || "").trim();

if (IS_PRODUCTION && !JWT_SECRET_RAW) {
  throw new Error("JWT_SECRET is required in production");
}

export const ENV = {
  // Server
  PORT: Number(process.env.PORT ?? 3000),
  NODE_ENV: RUNTIME_MODE,
  APP_VERSION: process.env.APP_VERSION || process.env.npm_package_version || "dev",

  // Auth
  JWT_SECRET: JWT_SECRET_RAW || "dev-secret",
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN ?? "7d", // backward compatible default
  PRIVILEGED_ACCESS_TOKEN_EXPIRES_IN: process.env.PRIVILEGED_ACCESS_TOKEN_EXPIRES_IN ?? "1h",
  // ✅ M46.9: optional tighter access token TTL for DRIVER (e.g. "12h" or "1h")
  DRIVER_ACCESS_TOKEN_EXPIRES_IN: process.env.DRIVER_ACCESS_TOKEN_EXPIRES_IN ?? "",
  // ✅ M46.9: cap active refresh sessions per user (0 = unlimited)
  MAX_REFRESH_SESSIONS_PER_USER: Number(process.env.MAX_REFRESH_SESSIONS_PER_USER ?? 10),
  // ✅ M46.9: if session/device is bound, require deviceId on refresh (prod only)
  REFRESH_REQUIRE_DEVICE_ID_FOR_BOUND: (process.env.REFRESH_REQUIRE_DEVICE_ID_FOR_BOUND ?? "1") === "1",
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  // Step-up / provider toggle
  // 0 = disable all step-up checks, 1 = enable step-up checks, empty = mode-aware default
  STEP_UP_ENABLED: process.env.STEP_UP_ENABLED ?? "",
  STEP_UP_PROVIDER: process.env.STEP_UP_PROVIDER ?? "",
  STEP_UP_REQUIRED_ROLES: process.env.STEP_UP_REQUIRED_ROLES ?? "SUPER_ADMIN,ROOM,COMPANY",
  STEP_UP_TOTP_ENABLED: (process.env.STEP_UP_TOTP_ENABLED ?? (IS_PRODUCTION ? "1" : "0")) === "1",
  STEP_UP_TOTP_WINDOW_SEC: Number(process.env.STEP_UP_TOTP_WINDOW_SEC ?? 12 * 60 * 60),
  STEP_UP_TOTP_ISSUER: process.env.STEP_UP_TOTP_ISSUER ?? "Personel-Servis V1",
  TOTP_SECRET_VAULT_KEY: process.env.TOTP_SECRET_VAULT_KEY ?? "",
  // CONT-29 P1: disabled until the local or production origin is explicitly configured.
  WEBAUTHN_ENABLED: (process.env.WEBAUTHN_ENABLED ?? "0") === "1",
  WEBAUTHN_RP_NAME: process.env.WEBAUTHN_RP_NAME ?? "SeferPakt",
  WEBAUTHN_RP_ID: process.env.WEBAUTHN_RP_ID ?? (IS_PRODUCTION ? "" : "localhost"),
  WEBAUTHN_ORIGINS: process.env.WEBAUTHN_ORIGINS ?? (IS_PRODUCTION ? "" : "http://localhost:3000,http://localhost:5173"),
  WEBAUTHN_CHALLENGE_TTL_SEC: Number(process.env.WEBAUTHN_CHALLENGE_TTL_SEC ?? 120),
  WEBAUTHN_STEP_UP_TTL_SEC: Number(process.env.WEBAUTHN_STEP_UP_TTL_SEC ?? 300),
  // CONT-65: recovery requests are durable and administrator-approved; these
  // bounds only rate-limit pending requests and never grant critical access.
  PASSKEY_RECOVERY_WINDOW_SEC: Number(process.env.PASSKEY_RECOVERY_WINDOW_SEC ?? 3600),
  PASSKEY_RECOVERY_MAX_REQUESTS: Number(process.env.PASSKEY_RECOVERY_MAX_REQUESTS ?? 3),
  // CONT-32 P3A: opt-in alternate proof for bounded critical writes.
  // TOTP remains the default and is never disabled by this flag.
  PASSKEY_STEP_UP_ENABLED: (process.env.PASSKEY_STEP_UP_ENABLED ?? "0") === "1",
  // CONT-75: offline owner grant is isolated-DEMO only and fail-closed by default.
  PASSKEY_OWNER_BOOTSTRAP_ENABLED: (process.env.PASSKEY_OWNER_BOOTSTRAP_ENABLED ?? "0") === "1",
  PASSKEY_OWNER_BOOTSTRAP_PUBLIC_KEY: process.env.PASSKEY_OWNER_BOOTSTRAP_PUBLIC_KEY ?? "",
  PASSKEY_OWNER_BOOTSTRAP_MAX_TTL_SEC: Number(process.env.PASSKEY_OWNER_BOOTSTRAP_MAX_TTL_SEC ?? 900),
  SEFERPAKT_DATABASE_MODE: process.env.SEFERPAKT_DATABASE_MODE ?? "",
  GOOGLE_AUTH_ENABLED: (process.env.GOOGLE_AUTH_ENABLED ?? "0") === "1",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",

  // M46: AI Copilot Foundation
  AI_COPILOT_ENABLED: (process.env.AI_COPILOT_ENABLED ?? "1") === "1",

  // M18 bounded local semantic pilot. Disabled by default; when enabled it
  // may only emit an advisory proposal in DEMO_FIXTURE_ONLY maintenance mode.
  SEFER_ABI_LOCAL_MODEL_ENABLED: (process.env.SEFER_ABI_LOCAL_MODEL_ENABLED ?? "0") === "1",
  SEFER_ABI_LOCAL_MODEL_URL: process.env.SEFER_ABI_LOCAL_MODEL_URL ?? "",
  SEFER_ABI_LOCAL_MODEL_ALLOW_DOCKER_HOST: (process.env.SEFER_ABI_LOCAL_MODEL_ALLOW_DOCKER_HOST ?? "0") === "1",

  // M82.9: payment backbone activation gate
  // 0 = preparation / dormant, 1 = live-capable activation hook
  PAYMENT_BACKBONE_ENABLED: (process.env.PAYMENT_BACKBONE_ENABLED ?? "0") === "1",

  // M47.3: production resilience + edge security
  EDGE_SECURITY_ENABLED: (process.env.EDGE_SECURITY_ENABLED ?? "1") === "1",
  EDGE_SECURITY_HEADERS_ENABLED: (process.env.EDGE_SECURITY_HEADERS_ENABLED ?? "1") === "1",
  EDGE_BLOCK_SUSPICIOUS_UA: (process.env.EDGE_BLOCK_SUSPICIOUS_UA ?? "1") === "1",
  EDGE_BLOCK_TRACE_METHOD: (process.env.EDGE_BLOCK_TRACE_METHOD ?? "1") === "1",
  EDGE_BLOCKED_UA_NEEDLES: process.env.EDGE_BLOCKED_UA_NEEDLES ?? "sqlmap,nikto,masscan,nmap,zgrab,acunetix,nessus",
  EDGE_SNAPSHOT_WINDOW_MINUTES: Number(process.env.EDGE_SNAPSHOT_WINDOW_MINUTES ?? 60),
  EDGE_WARN_5XX_RATIO_PCT: Number(process.env.EDGE_WARN_5XX_RATIO_PCT ?? 3),
  EDGE_WARN_429_RATIO_PCT: Number(process.env.EDGE_WARN_429_RATIO_PCT ?? 5),
  TRUST_PROXY_HOPS: Number(process.env.TRUST_PROXY_HOPS ?? 1),
  // Forwarded HTTPS is accepted only from these explicitly trusted proxy
  // addresses/CIDRs. An empty value fails closed when REQUIRE_HTTPS=1.
  TRUSTED_PROXY_CIDRS: process.env.TRUSTED_PROXY_CIDRS ?? "",

  // M47.2: capacity / load baseline
  CAPACITY_BASELINE_ENABLED: (process.env.CAPACITY_BASELINE_ENABLED ?? "1") === "1",
  CAPACITY_BASELINE_WINDOW_MINUTES: Number(process.env.CAPACITY_BASELINE_WINDOW_MINUTES ?? 15),
  CAPACITY_BASELINE_WARN_RPM: Number(process.env.CAPACITY_BASELINE_WARN_RPM ?? 300),
  CAPACITY_BASELINE_WARN_P95_MS: Number(process.env.CAPACITY_BASELINE_WARN_P95_MS ?? 1200),
  CAPACITY_BASELINE_WARN_429_RATIO_PCT: Number(process.env.CAPACITY_BASELINE_WARN_429_RATIO_PCT ?? 5),
  CAPACITY_BASELINE_WARN_INFLIGHT: Number(process.env.CAPACITY_BASELINE_WARN_INFLIGHT ?? 60),
  CAPACITY_BASELINE_WARN_WS_CONNECTIONS: Number(process.env.CAPACITY_BASELINE_WARN_WS_CONNECTIONS ?? 500),
  CAPACITY_BASELINE_WARN_EVENT_LOOP_LAG_MS: Number(process.env.CAPACITY_BASELINE_WARN_EVENT_LOOP_LAG_MS ?? 250),

  // Redis
  REDIS_URL: process.env.REDIS_URL ?? "",
  RATE_LIMIT_STORE: (process.env.RATE_LIMIT_STORE ?? "").toLowerCase(),
  GPS_THROTTLE_STORE: (process.env.GPS_THROTTLE_STORE ?? "").toLowerCase(),

  // DB
  // Database target is intentionally empty when not explicitly configured.
  // The Prisma runtime applies the canonical/isolated fail-closed policy;
  // never silently fall back to the historical servisdb target.
  DATABASE_URL: process.env.DATABASE_URL ?? "",

  // GPS monitors
  GPS_STALE_SEC: Number(process.env.GPS_STALE_SEC ?? 40),
  GPS_OFFLINE_SEC: Number(process.env.GPS_OFFLINE_SEC ?? 120),

  // Security (M11)
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",
  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000),
  RATE_LIMIT_MAX: Number(process.env.RATE_LIMIT_MAX ?? 600),

  // ✅ M77: route-based rate limit (optional tuning)
  AUTH_RATE_LIMIT_WINDOW_MS: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
  AUTH_RATE_LIMIT_MAX: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 5),

  READ_RATE_LIMIT_WINDOW_MS: Number(process.env.READ_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
  READ_RATE_LIMIT_MAX: Number(process.env.READ_RATE_LIMIT_MAX ?? 120),

  WRITE_RATE_LIMIT_WINDOW_MS: Number(process.env.WRITE_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
  WRITE_RATE_LIMIT_MAX: Number(process.env.WRITE_RATE_LIMIT_MAX ?? 60),

  GPS_RATE_LIMIT_WINDOW_MS: Number(process.env.GPS_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
  GPS_RATE_LIMIT_MAX: Number(process.env.GPS_RATE_LIMIT_MAX ?? 60),

  // M93: auto-reached queue durability guardrails
  AUTO_REACHED_LOCK_TTL_MS: Number(process.env.AUTO_REACHED_LOCK_TTL_MS ?? 2 * 60 * 1000),
  AUTO_REACHED_PROCESSING_TTL_MS: Number(process.env.AUTO_REACHED_PROCESSING_TTL_MS ?? 5 * 60 * 1000),
  AUTO_REACHED_RECLAIM_SWEEP_MS: Number(process.env.AUTO_REACHED_RECLAIM_SWEEP_MS ?? 60 * 1000),
  AUTO_REACHED_MAX_ATTEMPTS: Number(process.env.AUTO_REACHED_MAX_ATTEMPTS ?? 3),
  AUTO_REACHED_QUEUE_DEPTH_WARN: Number(process.env.AUTO_REACHED_QUEUE_DEPTH_WARN ?? 500),
  AUTO_REACHED_PROCESSING_DEPTH_WARN: Number(process.env.AUTO_REACHED_PROCESSING_DEPTH_WARN ?? 50),
  AUTO_REACHED_CLAIMS_DEPTH_WARN: Number(process.env.AUTO_REACHED_CLAIMS_DEPTH_WARN ?? 50),
  AUTO_REACHED_DEAD_LETTER_DEPTH_WARN: Number(process.env.AUTO_REACHED_DEAD_LETTER_DEPTH_WARN ?? 1),
  AUTO_REACHED_OLDEST_CLAIM_AGE_MS_WARN: Number(process.env.AUTO_REACHED_OLDEST_CLAIM_AGE_MS_WARN ?? 120000),

  // Step 2.5 / M44: telematics ingest
  TELEMATICS_ENABLED: (process.env.TELEMATICS_ENABLED ?? "0") === "1",
  TELEMATICS_VENDOR_SECRET_GENERIC: process.env.TELEMATICS_VENDOR_SECRET_GENERIC ?? "",
  TELEMATICS_VENDOR_SECRET_TRACCAR: process.env.TELEMATICS_VENDOR_SECRET_TRACCAR ?? "",
  TELEMATICS_VENDOR_SHARED_SECRET: process.env.TELEMATICS_VENDOR_SHARED_SECRET ?? "",
  TELEMATICS_VENDOR_SHARED_SECRET_LEGACY_ALLOWED: (process.env.TELEMATICS_VENDOR_SHARED_SECRET_LEGACY_ALLOWED ?? "0") === "1",
  TELEMATICS_VENDOR_REPLAY_WINDOW_SEC: Number(process.env.TELEMATICS_VENDOR_REPLAY_WINDOW_SEC ?? 300),
  TELEMATICS_RATE_LIMIT_WINDOW_MS: Number(process.env.TELEMATICS_RATE_LIMIT_WINDOW_MS ?? 60 * 1000),
  TELEMATICS_RATE_LIMIT_MAX: Number(process.env.TELEMATICS_RATE_LIMIT_MAX ?? 240),
  TELEMATICS_HISTORY_MIN_SEC: Number(process.env.TELEMATICS_HISTORY_MIN_SEC ?? 30),
  TELEMATICS_HISTORY_MIN_METERS: Number(process.env.TELEMATICS_HISTORY_MIN_METERS ?? 50),

  // Test-only override flags
  GREENPACK_BYPASS_ENABLED: (process.env.GREENPACK_BYPASS_ENABLED ?? "0") === "1",

  // Step 1 foundation: export/download path limiter (WAF-style app guard)
  EXPORT_RATE_LIMIT_WINDOW_MS: Number(process.env.EXPORT_RATE_LIMIT_WINDOW_MS ?? 10 * 60 * 1000),
  EXPORT_RATE_LIMIT_MAX: Number(process.env.EXPORT_RATE_LIMIT_MAX ?? 10),

  // Log retention / cleanup (M10 + ops)
  // Default: keep 2 years for ApiRequest + AuditLog, shorter hot windows for telemetry/log fanout
  LOG_RETENTION_ENABLED: (process.env.LOG_RETENTION_ENABLED ?? "1") === "1",
  LOG_RETENTION_INTERVAL_HOURS: Number(process.env.LOG_RETENTION_INTERVAL_HOURS ?? 24),
  LOG_RETENTION_BATCH_SIZE: Number(process.env.LOG_RETENTION_BATCH_SIZE ?? 5000),
  API_REQUEST_RETENTION_DAYS: Number(process.env.API_REQUEST_RETENTION_DAYS ?? 730),
  AUDIT_LOG_RETENTION_DAYS: Number(process.env.AUDIT_LOG_RETENTION_DAYS ?? 730),

  // Hot retention, with archive snapshots keeping the long-term proof trail
  NOTIFICATION_RETENTION_DAYS: Number(process.env.NOTIFICATION_RETENTION_DAYS ?? 180),
  CHECKIN_EVENT_RETENTION_DAYS: Number(process.env.CHECKIN_EVENT_RETENTION_DAYS ?? 180),

  // ✅ M39: GPS points retention (30d hot window by default, archive snapshot keeps the long tail)
  GPS_POINT_RETENTION_DAYS: Number(process.env.GPS_POINT_RETENTION_DAYS ?? 30),

  // ✅ M45: backup policy / local snapshot output (archive layer)
  BACKUP_LOCAL_DIR: process.env.BACKUP_LOCAL_DIR ?? "/app/artifacts/backups",
  BACKUP_LOCAL_RETENTION_DAYS: Number(process.env.BACKUP_LOCAL_RETENTION_DAYS ?? 730),
  BACKUP_DUMP_FORMAT: process.env.BACKUP_DUMP_FORMAT ?? "custom",

  // ✅ M19: route learning (optional)
  OSRM_URL: process.env.OSRM_URL ?? "",
  ROUTE_LEARN_ENABLED: (process.env.ROUTE_LEARN_ENABLED ?? "0") === "1",
  ROUTE_LEARN_INTERVAL_MS: Number(process.env.ROUTE_LEARN_INTERVAL_MS ?? 30000),
  ROUTE_LEARN_MAX_SAMPLES: Number(process.env.ROUTE_LEARN_MAX_SAMPLES ?? 20),

  // ✅ M33.2: Plan Builder solver (optional)
  // When running with docker-compose, default is http://solver:8000
  PLAN_SOLVER_URL: process.env.PLAN_SOLVER_URL ?? "",

  // #2: provider selection is explicit; EPDK can be enabled without changing the actual-cost owners.
  EXTERNAL_REFERENCE_MANUAL_IMPORT_ENABLED:
    (process.env.EXTERNAL_REFERENCE_MANUAL_IMPORT_ENABLED ?? (IS_PRODUCTION ? "0" : "1")) === "1",
  EXTERNAL_REFERENCE_PROVIDER: process.env.EXTERNAL_REFERENCE_PROVIDER ?? "none",
  EXTERNAL_REFERENCE_CACHE_TTL_MS: Number(process.env.EXTERNAL_REFERENCE_CACHE_TTL_MS ?? 30 * 1000),
  EXTERNAL_REFERENCE_RETRY_MAX_ATTEMPTS: Number(process.env.EXTERNAL_REFERENCE_RETRY_MAX_ATTEMPTS ?? 2),
  EXTERNAL_REFERENCE_PROVIDER_TIMEOUT_MS: Number(process.env.EXTERNAL_REFERENCE_PROVIDER_TIMEOUT_MS ?? 8000),
  EPDK_PETROL_ENDPOINT: process.env.EPDK_PETROL_ENDPOINT ?? "https://lisansws.epdk.gov.tr/services/bildirimPetrolAkaryakitFiyatlari",
  EPDK_PETROL_QUERY_NO: Number(process.env.EPDK_PETROL_QUERY_NO ?? 72),
  EPDK_LPG_ENDPOINT: process.env.EPDK_LPG_ENDPOINT ?? "https://lisansws.epdk.gov.tr/services/bildirimLPGTarife",
  EPDK_LPG_QUERY_NO: process.env.EPDK_LPG_QUERY_NO ?? "",
  PLATFORM_REFERENCE_MIN_SAMPLE_COUNT: Number(process.env.PLATFORM_REFERENCE_MIN_SAMPLE_COUNT ?? 5),
  PLATFORM_REFERENCE_WINDOW_DAYS: Number(process.env.PLATFORM_REFERENCE_WINDOW_DAYS ?? 90),
};
