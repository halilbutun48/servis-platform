// backend/src/server.js
import express from "express";
import http from "http";
import net from "net";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { Server } from "socket.io";
import "dotenv/config";

import { ENV } from "./env.js";
import { ensureCanonicalDatabaseReady, ensureWorkerDatabaseReady, prisma, runtimeWriteFreezeController, workerPrisma } from "./prisma.js";
import { shouldEnforceCanonicalRuntime } from "./databaseTarget.js";
import { verifyToken } from "./auth/jwt.js";
import { authRequired, requireStepUp, requireStepUpWrite } from "./auth/middleware.js";
import { assertProductionStepUpConfig } from "./auth/securityPolicy.js";
import { scopeRoomsForUser } from "./ws/scope.js";
import { sanitizeRequestUrl } from "./lib/requestUrl.js";

import { authRouter } from "./routes/auth.js";
import { authStep2Router } from "./routes/auth_step2.js";
import { passkeyRouter } from "./routes/passkeys.js";
import { meRouter } from "./routes/me.js";
import { notificationsRouter } from "./routes/notifications.js";
import { etaRouter } from "./routes/eta.js";
import { geocodeRouter } from "./routes/geocode.js";
import { companyHubRouter } from "./routes/companyHub.js";
import { companyOverviewRouter } from "./routes/companyOverview.js";
import { planBuilderRouter } from "./routes/planBuilder.js";
import { liveRouter } from "./routes/live.js";
import { parentRouter } from "./routes/parent.js";
import { kvkkRouter } from "./routes/kvkk.js";
import logsRouter from "./routes/logs.js";
import reportsRouter from "./routes/reports.js";
import penaltiesRouter from "./routes/penalties.js";

import availabilityRoutes from "./routes/availability.js";

// Router export tipleri karışsa bile crash etmemek için namespace import
import * as vehiclesMod from "./routes/vehicles.js";
import * as driversMod from "./routes/drivers.js";
import * as shiftsMod from "./routes/shifts/index.js";
import * as gpsMod from "./routes/gps.js";
import * as telematicsMod from "./routes/telematics.js";
import * as requestsMod from "./routes/requests.js";
import * as driverMod from "./routes/driver.js";
import * as personelsMod from "./routes/personels.js";
import * as companyPersonelsMod from "./routes/companyPersonels.js";
import * as personelShiftsMod from "./routes/personelShifts.js";

import { adminRouter } from "./routes/admin.js";
import adminLogsRouter from "./routes/admin_logs.js";

// Public router’lar (io yok)
import * as companiesMod from "./routes/companies.js";
import * as roomsMod from "./routes/rooms.js";
import * as routeTemplatesMod from "./routes/routeTemplates.js";
import { offersRouter } from "./routes/offers.js";
import { checkinRouter } from "./routes/checkin.js";
import { organizationRouter } from "./routes/organization.js";
import { schoolParentInvitesRouter } from "./routes/schoolParentInvites.js";
import { passengerLinksRouter, publicPassengerLiveRouter } from "./routes/passengerLinks.js";
import * as personelAccessMod from "./routes/personelAccess.js";
import * as publicLeadMod from "./routes/public.js";
import * as publicLeadReviewMod from "./routes/publicLeadReview.js";
import * as operationProofMod from "./routes/operationProof.js";
import { aiRouter } from "./routes/ai.js";
import { observabilityRouter } from "./routes/observability.js";
import { fieldAcceptanceRouter } from "./routes/fieldAcceptance.js";
import { ssotAlignmentRouter } from "./routes/ssotAlignment.js";
import { commercialCoreRouter } from "./routes/commercialCore.js";
import { trustQualityRouter } from "./routes/trustQuality.js";
import { naturalCopilotRouter } from "./routes/naturalCopilot.js";
import { pilotLaunchGateRouter } from "./routes/pilotLaunchGate.js";
import { operationVerificationRouter } from "./routes/operationVerification.js";
import * as dashboardBulkMod from "./routes/dashboardBulk.js";
import { externalCostReferenceRouter } from "./externalCost/router.js";
import { reconciliationRouter } from "./routes/reconciliation.js";
import { costScenarioRouter, COST_SCENARIO_READ_ONLY_POST_PATH } from "./routes/costScenario.js";
import { accountingExportsRouter } from "./routes/accountingExports.js";

import { startMonitors } from "./jobs/index.js";
import { apiRequestLog } from "./middleware/apiRequestLog.js";
import { getRedis } from "./redis/index.js";
import { startCapacityBaselineMonitor, capacityRequestStarted, capacityRequestFinished, capacityWsConnected, capacityWsDisconnected, getCapacityHealthSummary } from "./ops/capacityLoadBaseline.js";
import { edgeRequestContext, applyEdgeSecurityHeaders, edgeSecurityGuard, getEdgeSecurityHealthSummary } from "./ops/edgeSecurityBaseline.js";
import { pickExport, assertRouteFactories } from "./bootstrap/routeFactories.js";
import { mountCoreRoutes, mountIoRoutes } from "./bootstrap/routeMounts.js";
import { createApiRateLimiters } from "./bootstrap/rateLimits.js";
import { expressErrorHandler } from "./errors/http.js";
import { installSocketRelay } from "./ws/socketRelay.js";
import { createWriteFreezeMiddleware } from "./middleware/globalWriteFreeze.js";

import * as agreementsMod from "./routes/agreements.js";
import logger from "./lib/logger.js";

const vehiclesRouter = pickExport(vehiclesMod, "vehiclesRouter");
const driversRouter = pickExport(driversMod, "driversRouter");
const shiftsRouter = pickExport(shiftsMod, "shiftsRouter");
const gpsRouter = pickExport(gpsMod, "gpsRouter");
const telematicsRouter = pickExport(telematicsMod, "telematicsRouter");
const requestsRouter = pickExport(requestsMod, "requestsRouter");
const driverRouter = pickExport(driverMod, "driverRouter");
const personelsRouter = pickExport(personelsMod, "personelsRouter");
const companyPersonelsRouter = pickExport(companyPersonelsMod, "companyPersonelsRouter");
const personelShiftsRouter = pickExport(personelShiftsMod, "personelShiftsRouter");
const personelAccessRouter = pickExport(personelAccessMod, "personelAccessRouter");
const publicPersonelInviteRouter = pickExport(personelAccessMod, "publicPersonelInviteRouter");
const publicLeadsRouter = pickExport(publicLeadMod, "publicLeadsRouter");
const publicLeadReviewRouter = pickExport(publicLeadReviewMod, "publicLeadReviewRouter");
const operationProofRouter = pickExport(operationProofMod, "operationProofRouter");
const dashboardBulkRouter = pickExport(dashboardBulkMod, "dashboardBulkRouter");

const companiesRouter = pickExport(companiesMod, "companiesRouter");
const roomsRouter = pickExport(roomsMod, "roomsRouter");
const routeTemplatesRouter = pickExport(routeTemplatesMod, "routeTemplatesRouter");
const agreementsRouter = pickExport(agreementsMod, "agreementsRouter");
assertRouteFactories({
  vehiclesRouter,
  driversRouter,
  shiftsRouter,
  gpsRouter,
  telematicsRouter,
  requestsRouter,
  driverRouter,
  personelsRouter,
  companyPersonelsRouter,
  personelShiftsRouter,
  personelAccessRouter,
  publicPersonelInviteRouter,
  publicLeadsRouter,
  publicLeadReviewRouter,
  operationProofRouter,
  dashboardBulkRouter,
  companiesRouter,
  roomsRouter,
  routeTemplatesRouter,
});

const app = express();
startCapacityBaselineMonitor();

// M11: proxy / güvenlik baseline
app.disable("x-powered-by");
app.set("trust proxy", Math.max(0, Number(ENV.TRUST_PROXY_HOPS || 1)));

// M38: env mode flags (needed early)
const mode = String(process.env.NODE_ENV || ENV.NODE_ENV || ENV.APP_ENV || "development").toLowerCase();
const isProd = mode === "production";

function normalizeProxyAddress(value) {
  const raw = String(value || "").trim().replace(/^\[|\]$/gu, "");
  return raw.toLowerCase().startsWith("::ffff:") ? raw.slice(7) : raw;
}

function ipv4ToUint32(value) {
  const octets = String(value).split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return null;
  return (((octets[0] << 24) >>> 0) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
}

function isTrustedProxyAddress(remoteAddress, configuredCidrs) {
  const remote = normalizeProxyAddress(remoteAddress);
  if (!remote || !String(configuredCidrs || "").trim()) return false;
  return String(configuredCidrs)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .some((entry) => {
      const [networkRaw, prefixRaw] = entry.split("/", 2);
      const network = normalizeProxyAddress(networkRaw);
      if (!network) return false;
      if (!prefixRaw) return remote === network;
      if (net.isIP(remote) !== 4 || net.isIP(network) !== 4) return false;
      const prefix = Number(prefixRaw);
      if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
      const remoteInt = ipv4ToUint32(remote);
      const networkInt = ipv4ToUint32(network);
      if (remoteInt == null || networkInt == null) return false;
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      return (remoteInt & mask) === (networkInt & mask);
    });
}

// M38: prod guard — CORS_ORIGIN must not be "*" in production
if (isProd && String(ENV.CORS_ORIGIN || "").trim() === "*") {
  throw new Error('CORS_ORIGIN must not be "*" in production');
}

// Optional prod guard — redirect http->https when behind proxy
const requireHttps = isProd && String(process.env.REQUIRE_HTTPS || "0") === "1";


app.use(cors({ origin: ENV.CORS_ORIGIN === "*" ? true : ENV.CORS_ORIGIN }));
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);
if (requireHttps) {
  app.set("trust proxy", Math.max(0, Number(ENV.TRUST_PROXY_HOPS || 1)));
  app.use((req, res, next) => {
    const xf = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
    const trustedProxy = isTrustedProxyAddress(req.socket?.remoteAddress, ENV.TRUSTED_PROXY_CIDRS);
    if (trustedProxy && req.secure && xf === "https") return next();
    const host = req.headers.host;
    if (!host) return res.status(400).send("Bad Request");
    return res.redirect(301, "https://" + host + req.originalUrl);
  });
}

app.use(edgeRequestContext);
app.use(applyEdgeSecurityHeaders);
app.use(edgeSecurityGuard);
app.use(express.json({ limit: "1mb" }));
// Global business-write gate. Safe reads continue during freeze; all
// mutating requests fail closed before request-log persistence or route code.
app.use(createWriteFreezeMiddleware({
  controller: runtimeWriteFreezeController,
  readOnlyPostPaths: [COST_SCENARIO_READ_ONLY_POST_PATH],
}));
app.use((req, res, next) => {
  capacityRequestStarted();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    capacityRequestFinished();
  };
  res.on("finish", finish);
  res.on("close", finish);
  next();
});
morgan.token("url", (req) => sanitizeRequestUrl(req.originalUrl || req.url || ""));
app.use(morgan("dev"));

// M10: request log (must be early)
app.use(apiRequestLog({ writeFreezeController: runtimeWriteFreezeController }));

const rateLimitStoreMode = String(ENV.RATE_LIMIT_STORE || process.env.RATE_LIMIT_STORE || "").toLowerCase();

const {
  authLimiter,
  authActionLimiter,
  gpsLimiter,
  telematicsLimiter,
  exportLimiter,
  apiLimiterMiddleware,
} = createApiRateLimiters({
  ENV,
  isProd,
  verifyToken,
  rateLimitStoreMode,
  getRedis,
});

// Auth (cok siki)
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/google", authLimiter);
app.use("/api/auth/parent-invite", authLimiter);
app.use("/api/auth/personel-invite", authLimiter);
app.use("/api/auth/refresh", authActionLimiter);
app.use("/api/auth/logout", authActionLimiter);
app.use("/api/auth/driver/change-pin", authActionLimiter);

// GPS ingest (ayri kova)
app.use("/api/gps", gpsLimiter);
app.use("/api/telematics", telematicsLimiter);

// Export/download endpoints (WAF-style ayri kova)
app.use("/api/logs/export", exportLimiter);
app.use("/api/admin/logs/export", exportLimiter);

// Genel API (GET / write ayrimi)
app.use("/api", apiLimiterMiddleware);

// Health (M10+M11: db ping + uptime + version)
app.get("/health", async (req, res) => {
  const t0 = Date.now();
  let dbOk = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  res.json({
    ok: true, // geriye dönük uyum
    ts: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    dbOk,
    dbLatencyMs: Date.now() - t0,
    version: ENV.APP_VERSION,
    capacity: getCapacityHealthSummary(),
    edgeSecurity: getEdgeSecurityHealthSummary(),
  });
});

// Server + Socket.IO
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: ENV.CORS_ORIGIN === "*" ? true : ENV.CORS_ORIGIN } });
const stopSocketRelay = installSocketRelay(io, {
  redisUrl: ENV.REDIS_URL,
  writeFreezeController: runtimeWriteFreezeController,
});

mountCoreRoutes(app, {
  authStep2Router,
  authRouter,
  passkeyRouter,
  publicPassengerLiveRouter,
  authRequired,
  requireStepUp,
  requireStepUpWrite,
  meRouter,
  notificationsRouter,
  kvkkRouter,
  logsRouter,
  reportsRouter,
  penaltiesRouter,
  etaRouter,
  geocodeRouter,
  companyHubRouter,
  companyOverviewRouter,
  planBuilderRouter,
  liveRouter,
  observabilityRouter,
  fieldAcceptanceRouter,
  ssotAlignmentRouter,
  commercialCoreRouter,
  trustQualityRouter,
  naturalCopilotRouter,
  pilotLaunchGateRouter,
  operationVerificationRouter,
  dashboardBulkRouter,
  parentRouter,
  schoolParentInvitesRouter,
  personelAccessRouter,
  publicPersonelInviteRouter,
  publicLeadsRouter,
  publicLeadReviewRouter,
  operationProofRouter,
  companiesRouter,
  roomsRouter,
  routeTemplatesRouter,
  availabilityRoutes,
  adminLogsRouter,
  adminRouter,
  externalCostReferenceRouter,
  reconciliationRouter,
  costScenarioRouter,
  accountingExportsRouter,
}, io);

// Socket auth: token -> decode -> DB user -> join scopes
io.use(async (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers["x-auth-token"] ||
      (socket.handshake.headers.authorization || "").replace(/^Bearer\s+/i, "");

    if (!token) return next(new Error("missing token"));

    const decoded = verifyToken(String(token));
    const userId = decoded?.userId ?? decoded?.id;
    if (!userId) return next(new Error("invalid token payload"));

    const user = await prisma.user.findUnique({ where: { id: Number(userId) } });
    if (!user) return next(new Error("invalid user"));

    const tokenSv = Number(decoded?.sv ?? decoded?.sessionVersion ?? 1);
    const userSv = Number(user?.sessionVersion ?? 1);
    if (Number.isFinite(tokenSv) && Number.isFinite(userSv) && tokenSv !== userSv) {
      return next(new Error("session revoked"));
    }

    socket.user = user;
    return next();
  } catch {
    return next(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  capacityWsConnected();
  socket.on("disconnect", () => capacityWsDisconnected());
  const user = socket.user;
  const rooms = scopeRoomsForUser(user);
  rooms.forEach((r) => socket.join(r));
  socket.emit("ws:ready", { userId: user.id, role: user.role, rooms });
});

mountIoRoutes(app, io, {
  vehiclesRouter,
  driversRouter,
  shiftsRouter,
  gpsRouter,
  telematicsRouter,
  requestsRouter,
  driverRouter,
  personelsRouter,
  companyPersonelsRouter,
  passengerLinksRouter,
  personelShiftsRouter,
  personelAccessRouter,
  publicPersonelInviteRouter,
  publicLeadsRouter,
  publicLeadReviewRouter,
  agreementsRouter,
  offersRouter,
  checkinRouter,
  organizationRouter,
  aiRouter,
  workerPrisma,
  writeFreezeController: runtimeWriteFreezeController,
});

app.use(expressErrorHandler);
// Background monitors are started only after the explicitly configured worker
// connection has been established. Health must never hide a missing or stuck
// worker database path behind a healthy API connection.
let stopMonitors = () => {};

let shuttingDown = false;

async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    stopSocketRelay?.();
  } catch {}
  try {
    await stopMonitors?.();
  } catch {}
  // Socket.IO owns the upgraded HTTP/WebSocket connections. Calling only
  // server.close() waits indefinitely when a browser keeps a live socket,
  // which prevents nodemon from replacing the child after SIGTERM.
  try {
    await io.close();
  } catch {}
  try {
    await prisma.$disconnect();
  } catch {}
  try {
    await workerPrisma?.$disconnect?.();
  } catch {}
  process.exit(exitCode);
}

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

async function startServer() {
  assertProductionStepUpConfig();
  if (shouldEnforceCanonicalRuntime()) {
    const canonicalIdentity = await ensureCanonicalDatabaseReady({ client: prisma });
    logger.info(`[startup] canonical DEMO database ready database=${canonicalIdentity.databaseName} schema=${canonicalIdentity.schema} migration_count=${canonicalIdentity.migrationCount} current_user=${canonicalIdentity.currentUser || "unknown"}`);
  }
  const workerIdentity = await ensureWorkerDatabaseReady({ workerClient: workerPrisma });
  logger.info(`[startup] worker database ready current_user=${workerIdentity.currentUser || "unknown"} session_user=${workerIdentity.sessionUser || "unknown"}`);
  if (String(process.env.SEFERPAKT_DATABASE_MODE || "").trim() === "isolated") {
    await runtimeWriteFreezeController.ensureInitialized({
      owner: "isolated-runtime-bootstrap",
      changeControlId: "ISOLATED_RUNTIME_BOOTSTRAP",
    });
    logger.info("[startup] isolated write-freeze state verified");
  }
  stopMonitors = startMonitors(io, {
    writeFreezeController: runtimeWriteFreezeController,
    workerPrisma,
  });
  server.listen(ENV.PORT, () => {
    logger.info(`✅ API listening on http://localhost:${ENV.PORT}`);
  });
}

startServer().catch((error) => {
  logger.error(`[startup] server unavailable: ${error?.code || "WORKER_DATABASE_CONNECT_FAILED"}`);
  void shutdown(1).catch(() => process.exit(1));
});




