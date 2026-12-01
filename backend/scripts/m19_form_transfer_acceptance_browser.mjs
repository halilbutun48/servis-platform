import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import { getCanonicalBackupSourceIdentity } from "../src/ops/databaseBackupService.js";

let chromium;

const SOURCE_HEAD = String(process.env.M19_SOURCE_HEAD || "").trim();
const ACCEPTANCE_PROFILE = String(process.env.M19_ACCEPTANCE_PROFILE || "ISOLATED_M19").trim().toUpperCase();
const WEB_BASE_URL = String(process.env.WEB_BASE_URL || (ACCEPTANCE_PROFILE === "CANONICAL_DEMO" ? "http://127.0.0.1:55473" : "http://127.0.0.1:5173")).replace(/\/$/, "");
const DATABASE_URL = String(process.env.DATABASE_URL || "").trim();
const API_DATABASE_URL = String(process.env.M19_API_DATABASE_URL || "").trim();
const WORKER_DATABASE_URL = String(process.env.M19_WORKER_DATABASE_URL || "").trim();
const SNAPSHOT_DATABASE_URL = String(process.env.M19_SNAPSHOT_DATABASE_URL || DATABASE_URL).trim();
const ACCEPTANCE_TARGET = String(process.env.M19_ACCEPTANCE_TARGET || "").trim();
const LOCAL_DIFF_IDENTITY = String(process.env.M19_LOCAL_DIFF_IDENTITY || "").trim() || null;
const EXPECTED_API_ROLE = String(process.env.M19_EXPECTED_API_ROLE || "m19_app").trim();
const EXPECTED_WORKER_ROLE = String(process.env.M19_EXPECTED_WORKER_ROLE || "m19_worker").trim();
const EXPECTED_SNAPSHOT_ROLE = String(process.env.M19_EXPECTED_SNAPSHOT_ROLE || "m19_ro").trim();
const MIGRATION_BACKUP_ID = String(process.env.MIGRATION_BACKUP_ID || "").trim();
const MIGRATION_BACKUP_MANIFEST = String(process.env.MIGRATION_BACKUP_MANIFEST || "").trim();
const MIGRATION_BACKUP_ARCHIVE = String(process.env.MIGRATION_BACKUP_ARCHIVE || "").trim();
const BACKUP_SOURCE_HEAD = String(process.env.M19_BACKUP_SOURCE_HEAD || "").trim();
const M19_TARGET = Object.freeze(ACCEPTANCE_PROFILE === "CANONICAL_DEMO"
  ? { host: "127.0.0.1", port: "55471", database: "seferpakt_clean_demo", schema: "public" }
  : { host: "127.0.0.1", port: "55463", database: "m19_copilot", schema: "public" });
const ACCEPTANCE_TARGET_LABEL = ACCEPTANCE_PROFILE === "CANONICAL_DEMO"
  ? "127.0.0.1:55471/seferpakt_clean_demo"
  : "127.0.0.1:55463/m19_copilot";
const ACCEPTANCE_DATABASE_IDENTITY_LABEL = `${M19_TARGET.host}:${M19_TARGET.port}/${M19_TARGET.database}/${M19_TARGET.schema}`;
const OUTPUT_ROOT = path.resolve(process.env.M19_FORM_TRANSFER_OUTPUT || "backend/artifacts/browser-smoke/m19-form-transfer");
const PASSWORD = process.env.M19_DEMO_PASSWORD || "demo123";
const CHROMIUM_EXECUTABLE = String(process.env.M19_CHROMIUM_EXECUTABLE || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "")).trim();
const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
  { name: "1024", width: 1024, height: 900, isMobile: false, deviceScaleFactor: 1 },
  { name: "390", width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
  { name: "320", width: 320, height: 780, isMobile: true, deviceScaleFactor: 2 },
];

const ROLE_CASES = [
  {
    role: "ROOM",
    identifier: process.env.M19_ROOM_EMAIL || "room@demo.com",
    route: "/room/financial-operations?view=quote-profitability",
    prompt: "Bu servis için teklif tabanım kaç TL ve hangi giderlere dayanıyor? Teklif tabanını göster; açıkça forma aktar.",
    actionKind: "OPEN_ROOM_QUOTE_FLOOR_FORM",
  },
  {
    role: "COMPANY",
    identifier: process.env.M19_COMPANY_EMAIL || "company@demo.com",
    route: "/company",
    prompt: "Ankara Sincan'dan OSTİM'e 45 kişi için hafta içi sabah-akşam personel servisi; 1 Aralık 2026'dan itibaren, KVKK onayım var. Taslağı hazırla ve açıkça forma aktar.",
    actionKind: "OPEN_COMPANY_DEMAND_FORM",
  },
];

const report = {
  source: "REAL_PLAYWRIGHT_M19_FORM_TRANSFER_ACCEPTANCE",
  sourceHead: SOURCE_HEAD,
  webBaseUrl: WEB_BASE_URL,
  databaseTarget: null,
  backup: null,
  status: "NOT_RUN",
  viewports: VIEWPORTS.map(({ name, width, height }) => ({ name, width, height })),
  cases: [],
  database: { status: "NOT_CONFIGURED", before: null, after: null },
  runtime: {
    operatorSupplied: Boolean(process.env.M19_ACCEPTANCE_RUNTIME_ID),
    id: process.env.M19_ACCEPTANCE_RUNTIME_ID || null,
    sourceHead: SOURCE_HEAD,
    localDiffIdentity: LOCAL_DIFF_IDENTITY,
    acceptanceTarget: ACCEPTANCE_TARGET || null,
    acceptanceProfile: ACCEPTANCE_PROFILE,
    databaseConnections: null,
  },
  blockers: [],
};

function fail(message) {
  throw new Error(`M19_FORM_TRANSFER_FAIL ${message}`);
}

async function verifyBackupEvidence() {
  if (!SOURCE_HEAD) fail("M19_SOURCE_HEAD gerekli; runner kaynak HEAD'i örtük varsayamaz");
  if (!MIGRATION_BACKUP_ID) fail("MIGRATION_BACKUP_ID gerekli");
  if (!MIGRATION_BACKUP_MANIFEST) fail("MIGRATION_BACKUP_MANIFEST gerekli");
  const manifestPath = path.resolve(MIGRATION_BACKUP_MANIFEST);
  let metadata;
  try {
    metadata = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch (error) {
    fail(`backup manifest okunamadı: ${String(error?.message || error).slice(0, 240)}`);
  }
  if (metadata.backupId !== MIGRATION_BACKUP_ID) fail("backup manifest ID'si MIGRATION_BACKUP_ID ile eşleşmiyor");
  if (metadata.status !== "VERIFIED" || metadata.restoreState !== "RESTORE_TESTED") {
    fail("backup manifest VERIFIED + RESTORE_TESTED değil");
  }
  if (ACCEPTANCE_PROFILE === "CANONICAL_DEMO") {
    if (!BACKUP_SOURCE_HEAD) fail("canonical backup için M19_BACKUP_SOURCE_HEAD gerekli");
    if (metadata.sourceGitHead !== BACKUP_SOURCE_HEAD) {
      fail("canonical backup sourceGitHead üretici HEAD ile eşleşmiyor");
    }
    const currentBackupSourceIdentity = getCanonicalBackupSourceIdentity();
    const evidenceBackupSourceIdentity = metadata.sourceProvenanceIdentity;
    if (!evidenceBackupSourceIdentity?.digest) {
      fail("canonical backup sourceProvenanceIdentity eksik");
    }
    if (evidenceBackupSourceIdentity.digest !== currentBackupSourceIdentity.digest) {
      fail("canonical backup sourceProvenanceIdentity güncel üreticiyle eşleşmiyor");
    }
  } else if (metadata.sourceGitHead !== SOURCE_HEAD) {
    fail("backup sourceGitHead runner HEAD ile eşleşmiyor");
  }
  const source = metadata.sourceDatabaseIdentity || {};
  if (source.host !== M19_TARGET.host || String(source.port) !== M19_TARGET.port
    || source.database !== M19_TARGET.database || source.schema !== M19_TARGET.schema) {
    fail(`backup kaynak DB kimliği ${ACCEPTANCE_DATABASE_IDENTITY_LABEL} değil`);
  }
  const archivePath = path.resolve(MIGRATION_BACKUP_ARCHIVE || path.join(path.dirname(manifestPath), String(metadata.backupFile || "")));
  let archiveBytes;
  try {
    archiveBytes = await readFile(archivePath);
    await stat(archivePath);
  } catch (error) {
    fail(`backup arşivi okunamadı: ${String(error?.message || error).slice(0, 240)}`);
  }
  const checksum = createHash("sha256").update(archiveBytes).digest("hex");
  if (checksum.toLowerCase() !== String(metadata.checksum || "").toLowerCase()) fail("backup arşiv SHA-256 manifest ile eşleşmiyor");
  report.backup = {
    backupId: metadata.backupId,
    archivePath,
    manifestPath,
    checksum,
    status: metadata.status,
    restoreState: metadata.restoreState,
    sourceDatabaseIdentity: source,
    sourceGitHead: metadata.sourceGitHead,
    runnerSourceHead: SOURCE_HEAD,
    sourceProvenanceDigest: metadata.sourceProvenanceIdentity?.digest || null,
  };
}

function normalizeDbTarget(rawUrl) {
  if (!rawUrl) return null;
  const parsed = new URL(rawUrl);
  return {
    protocol: parsed.protocol,
    host: parsed.hostname,
    port: parsed.port || (parsed.protocol === "postgresql:" ? "5432" : ""),
    database: parsed.pathname.replace(/^\//, "").split("?")[0],
    schema: parsed.searchParams.get("schema") || "public",
    username: decodeURIComponent(parsed.username || ""),
  };
}

function isM19Target(target) {
  return Boolean(target
    && target.host === M19_TARGET.host
    && String(target.port) === M19_TARGET.port
    && target.database === M19_TARGET.database
    && target.schema === M19_TARGET.schema);
}

function assertAllowedDbTarget(target, label = "DATABASE_URL") {
  if (!target) return;
  if (isM19Target(target)) {
    if (ACCEPTANCE_TARGET !== ACCEPTANCE_TARGET_LABEL) {
      fail(`${label} için M19_ACCEPTANCE_TARGET=${ACCEPTANCE_TARGET_LABEL} gerekli`);
    }
    if (ACCEPTANCE_PROFILE === "ISOLATED_M19") {
      if (process.env.MIGRATION_APPROVAL !== "APPROVED") {
        fail("M19 izole hedefi için MIGRATION_APPROVAL=APPROVED gerekli");
      }
      if (!String(process.env.MIGRATION_CHANGE_CONTROL_ID || "").trim()) {
        fail("M19 izole hedefi için gerçek MIGRATION_CHANGE_CONTROL_ID gerekli");
      }
      if (!MIGRATION_BACKUP_ID) {
        fail("M19 izole hedefi için gerçek MIGRATION_BACKUP_ID gerekli");
      }
    }
    return;
  }
  if (String(target.port) === M19_TARGET.port || target.database === M19_TARGET.database) {
    fail(`${label} ${ACCEPTANCE_TARGET_LABEL} dışı hedef olmalı veya açık M19 hedef doğrulaması sağlamalı`);
  }
}

async function inspectDatabaseConnection(label, rawUrl, expectedRole) {
  if (!rawUrl) fail(`${label} bağlantısı eksik`);
  const target = normalizeDbTarget(rawUrl);
  assertAllowedDbTarget(target, `${label}_DATABASE_URL`);
  if (!isM19Target(target)) fail(`${label} bağlantısı ${ACCEPTANCE_DATABASE_IDENTITY_LABEL} değil`);
  if (!expectedRole) fail(`${label} beklenen rolü eksik`);
  const prisma = new PrismaClient({ datasources: { db: { url: rawUrl } } });
  try {
    const rows = await prisma.$queryRawUnsafe(`
      SELECT
        current_database() AS database_name,
        current_schema() AS schema_name,
        current_user AS current_user,
        session_user AS session_user,
        has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
        has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create,
        has_table_privilege(current_user, 'public."RoomQuoteFloorDraft"', 'SELECT') AS quote_select,
        has_table_privilege(current_user, 'public."RoomQuoteFloorDraft"', 'INSERT') AS quote_insert,
        has_table_privilege(current_user, 'public."RoomQuoteFloorDraft"', 'UPDATE') AS quote_update,
        has_table_privilege(current_user, 'public."RoomQuoteFloorDraft"', 'DELETE') AS quote_delete,
        has_table_privilege(current_user, 'public."CompanyBudgetPlan"', 'SELECT') AS budget_select,
        has_table_privilege(current_user, 'public."CompanyBudgetPlan"', 'INSERT') AS budget_insert,
        has_table_privilege(current_user, 'public."CompanyBudgetPlan"', 'UPDATE') AS budget_update,
        has_table_privilege(current_user, 'public."CompanyBudgetPlan"', 'DELETE') AS budget_delete
    `);
    const row = rows?.[0] || {};
    if (row.database_name !== M19_TARGET.database || row.schema_name !== M19_TARGET.schema) {
      fail(`${label} DB kimliği beklenen M19 hedefiyle eşleşmiyor`);
    }
    if (row.current_user !== expectedRole || row.session_user !== expectedRole) {
      fail(`${label} rolü beklenen ${expectedRole} değil`);
    }
    if (!row.schema_usage || !row.quote_select || !row.budget_select) {
      fail(`${label} gerekli public/SELECT izinlerine sahip değil`);
    }
    if (label === "SNAPSHOT" && (row.schema_create || row.quote_insert || row.quote_update || row.quote_delete || row.budget_insert || row.budget_update || row.budget_delete)) {
      fail("SNAPSHOT rolü salt-okunur sözleşmesini ihlal ediyor");
    }
    if (label === "WORKER" && (row.budget_insert || row.budget_update || row.budget_delete)) {
      fail("WORKER rolü finansal tablo yazma iznine sahip");
    }
    return {
      label,
      target: { host: target.host, port: target.port, database: target.database, schema: target.schema },
      role: row.current_user,
      sessionRole: row.session_user,
      privileges: {
        schemaUsage: Boolean(row.schema_usage),
        schemaCreate: Boolean(row.schema_create),
        quoteSelect: Boolean(row.quote_select),
        quoteInsert: Boolean(row.quote_insert),
        quoteUpdate: Boolean(row.quote_update),
        quoteDelete: Boolean(row.quote_delete),
        budgetSelect: Boolean(row.budget_select),
        budgetInsert: Boolean(row.budget_insert),
        budgetUpdate: Boolean(row.budget_update),
        budgetDelete: Boolean(row.budget_delete),
      },
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function verifyM19DatabaseConnections() {
  if (!(ACCEPTANCE_PROFILE === "ISOLATED_M19" || ACCEPTANCE_PROFILE === "CANONICAL_DEMO")) return null;
  if (!API_DATABASE_URL || !WORKER_DATABASE_URL || !SNAPSHOT_DATABASE_URL) {
    fail("M19 API, WORKER ve SNAPSHOT bağlantılarının üçü de gerekli");
  }
  const api = await inspectDatabaseConnection("API", API_DATABASE_URL, EXPECTED_API_ROLE);
  const worker = await inspectDatabaseConnection("WORKER", WORKER_DATABASE_URL, EXPECTED_WORKER_ROLE);
  const snapshot = await inspectDatabaseConnection("SNAPSHOT", SNAPSHOT_DATABASE_URL, EXPECTED_SNAPSHOT_ROLE);
  const roles = [api.role, worker.role, snapshot.role];
  if (new Set(roles).size !== roles.length) fail("API, WORKER ve SNAPSHOT rolleri ayrı olmalı");
  return { api, worker, snapshot };
}

function safeJson(value) {
  try {
    return JSON.parse(String(value || ""));
  } catch {
    return null;
  }
}

function trimText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function isAllowedNonBusinessRequest(request) {
  const method = request.method().toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  const url = request.url();
  if (!url.includes("/api/")) return true;
  return /\/api\/(?:auth\/|ai\/copilot(?:\/feedback)?(?:\?|$)|health(?:\/|\?|$)|.*(?:preview|calculate|search|geocode|route|reference|summary)(?:\/|\?|$))/iu.test(url);
}

async function installStorageProbe(context) {
  await context.addInitScript(() => {
    const keyPattern = /companyDemandFormPrep|companyBudgetFormPrep|roomCostFormPrep/iu;
    const trace = () => {
      window.__m19FormTransferTrace = window.__m19FormTransferTrace || { writes: [], reads: [] };
      return window.__m19FormTransferTrace;
    };
    const originalSetItem = Storage.prototype.setItem;
    const originalGetItem = Storage.prototype.getItem;
    Storage.prototype.setItem = function patchedSetItem(key, value) {
      if (keyPattern.test(String(key))) trace().writes.push({ key: String(key), value: String(value) });
      return originalSetItem.call(this, key, value);
    };
    Storage.prototype.getItem = function patchedGetItem(key) {
      const value = originalGetItem.call(this, key);
      if (keyPattern.test(String(key))) trace().reads.push({ key: String(key), value });
      return value;
    };
  });
}

async function openRolePage(page, spec) {
  await page.goto(`${WEB_BASE_URL}/#/`, { waitUntil: "domcontentloaded", timeout: 30000 });
  const identifier = page.locator('input[autocomplete="username"]');
  if (await identifier.count()) {
    await identifier.fill(spec.identifier);
    await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
    await page.waitForTimeout(700);
  }
  await page.goto(`${WEB_BASE_URL}/#${spec.route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1200);
  if (await page.locator('input[autocomplete="username"]').count()) fail(`${spec.role} login did not establish a session`);
  if (spec.role === "ROOM") {
    const offerList = page.getByRole("listbox", { name: "Teklif seç veya ara" });
    await offerList.waitFor({ state: "visible", timeout: 15000 });
    const firstOffer = offerList.getByRole("option").first();
    await firstOffer.waitFor({ state: "visible", timeout: 15000 });
    // Register before the click so the first canonical preview request cannot
    // race past the acceptance harness.
    const previewResponse = page.waitForResponse(
      (response) => response.url().includes("/api/commercial-core/room/financial-operations/preview")
        && response.request().method() === "GET"
        && response.status() === 200,
      { timeout: 15000 },
    ).catch(() => null);
    await firstOffer.click();
    await page.waitForURL(/focusShiftId=\d+/u, { timeout: 15000 });
    // The form handoff must observe the same canonical preview that the user
    // just selected. Asking Sefer Abi before this response arrives loses the
    // quote-floor facts and turns a valid handoff into a false negative.
    await previewResponse;
    await page.waitForTimeout(1000);
  }
}

async function askCopilot(page, prompt) {
  const launcher = page.getByRole("button", { name: /Sefer Abi.?ye Sor/i }).first();
  await launcher.waitFor({ state: "visible", timeout: 15000 });
  await launcher.click();
  const composer = page.locator(".copilotDrawer textarea").last();
  await composer.waitFor({ state: "visible", timeout: 10000 });
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/api/ai/copilot") && response.request().method() === "POST",
    { timeout: 30000 },
  );
  await composer.fill(prompt);
  await composer.press("Enter");
  const response = await responsePromise;
  const payload = await response.json().catch(() => ({}));
  if (response.status() !== 200) fail(`copilot response status ${response.status()}`);
  const reply = trimText(payload?.reply || payload?.summary);
  if (!reply) fail("copilot response has no visible reply");
  await page.locator(".copilotMsg.assistant").filter({ hasText: reply.slice(0, 80) }).last().waitFor({ state: "visible", timeout: 20000 });
  return payload;
}

async function clickFormHandoff(page, payload, actionKind) {
  const actions = [
    ...(Array.isArray(payload?.quickActions) ? payload.quickActions : []),
    ...(Array.isArray(payload?.linkedGuides) ? payload.linkedGuides : []),
  ];
  const action = actions.find((item) => String(item?.actionKind || "").toUpperCase() === actionKind);
  if (!action) fail(`missing ${actionKind} quick action`);
  const actionLabel = trimText(action.label);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const actionButton = page.getByRole("button", { name: actionLabel, exact: true }).last();
    if (!(await actionButton.count())) fail(`handoff action button is absent: ${actionLabel}`);
    if (!(await actionButton.isVisible().catch(() => false))) {
      const details = page.locator(".copilotDrawer details").filter({ hasText: "Sonraki adımlar" }).last();
      if (await details.count()) await details.locator("summary").click().catch(() => {});
    }
    try {
      await actionButton.waitFor({ state: "visible", timeout: 10000 });
      await actionButton.click({ timeout: 10000 });
      return action;
    } catch (error) {
      if (attempt === 2) throw error;
      await page.waitForTimeout(300);
    }
  }
  fail(`handoff action could not be clicked: ${actionLabel}`);
}

function roomExpectedPrefill(action) {
  const prefill = action?.prefill || {};
  return {
    manualBaselineOperationalCostMinor: String(prefill.manualBaselineOperationalCostMinor || ""),
    targetContributionBps: String(prefill.targetContributionBps || ""),
    riskReserveBps: String(prefill.riskReserveBps || ""),
    quoteScenarioAmountMinor: prefill.quoteScenarioAmountMinor == null ? "" : String(prefill.quoteScenarioAmountMinor),
  };
}

function companyExpectedPrefill(action) {
  const prefill = action?.prefill || {};
  return {
    location: String(prefill.location || "").slice(0, 120),
    headcount: String(prefill.headcount || "").replace(/[^0-9]/g, "").slice(0, 4),
    direction: String(prefill.direction || "").slice(0, 24),
    dateOrFrequency: String(prefill.dateOrFrequency || "").slice(0, 120),
    note: String(prefill.note || "").slice(0, 180),
    clocks: Array.isArray(prefill.clocks) ? prefill.clocks.map((value) => String(value || "").trim()).filter(Boolean).slice(0, 4) : [],
    weekMask: Number.isInteger(Number(prefill.weekMask)) && Number(prefill.weekMask) >= 1 && Number(prefill.weekMask) <= 127 ? Number(prefill.weekMask) : null,
  };
}

async function roomCase(page, action) {
  const expected = roomExpectedPrefill(action);
  await page.waitForURL(/view=quote-profitability/u, { timeout: 15000 });
  const hash = new URL(page.url()).hash;
  const query = new URLSearchParams(hash.split("?")[1] || "");
  for (const [key, value] of Object.entries(expected)) {
    if (value && query.get(key) !== value) fail(`ROOM ${key} was not carried to the form`);
  }
  // The quote-profitability view renders its own canonical acceptance cards;
  // quote-profitability-summary belongs to the non-quote summary branch.
  await page.getByTestId("quote-evaluation-flow").waitFor({ state: "visible", timeout: 15000 });
  await page.getByTestId("quote-selected-context").waitFor({ state: "visible", timeout: 15000 });
  await page.getByTestId("quote-canonical-cost-source-active").waitFor({ state: "attached", timeout: 15000 });
  const storageTrace = await page.evaluate(() => window.__m19FormTransferTrace || { writes: [], reads: [] });
  return { handoff: { actionKind: action.actionKind, prefill: expected, query: Object.fromEntries(query.entries()) }, storageTrace, visibleForm: true };
}

async function companyCase(page, action) {
  const expected = companyExpectedPrefill(action);
  await page.waitForURL(/#\/company(?:$|[/?])/u, { timeout: 15000 });
  const dialog = page.locator('[role="dialog"][aria-modal="true"]').last();
  await dialog.waitFor({ state: "visible", timeout: 15000 });
  const storageTrace = await page.evaluate(() => window.__m19FormTransferTrace || { writes: [], reads: [] });
  const read = storageTrace.reads.filter((item) => /companyDemandFormPrep/iu.test(item.key)).at(-1);
  const consumed = safeJson(read?.value);
  // The canonical COMPANY owner accepts the event launchContext directly;
  // sessionStorage is only the reload-safe handoff fallback.  Verify either
  // source, then prove the same values reached the visible form.
  const received = consumed?.prefill || expected;
  if (consumed && (consumed.draftOnly !== true || consumed.noWriteAction !== true)) {
    fail("COMPANY form consumed a handoff without draft-only/no-write flags");
  }
  for (const key of ["location", "headcount", "direction", "dateOrFrequency", "note"]) {
    if (String(received[key] || "") !== String(expected[key] || "")) fail(`COMPANY ${key} was changed before form consumption`);
  }
  const inputValues = await dialog.locator("input").evaluateAll((nodes) => nodes.map((node) => String(node.value || "")));
  if (expected.location && !inputValues.includes(expected.location)) fail("COMPANY location did not appear in the opened form");
  return {
    handoff: { actionKind: action.actionKind, prefill: expected, consumed, source: consumed ? "SESSION_STORAGE" : "EVENT_LAUNCH_CONTEXT" },
    storageTrace,
    visibleForm: true,
    inputValues,
  };
}

async function runCase(spec, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    deviceScaleFactor: viewport.deviceScaleFactor,
    locale: "tr-TR",
  });
  await installStorageProbe(context);
  const page = await context.newPage();
  const writes = [];
  const browserErrors = [];
  page.on("request", (request) => {
    if (!isAllowedNonBusinessRequest(request)) writes.push({ method: request.method(), url: request.url() });
  });
  page.on("console", (message) => { if (message.type() === "error") browserErrors.push({ type: "console", text: message.text() }); });
  page.on("pageerror", (error) => browserErrors.push({ type: "pageerror", text: String(error?.message || error) }));
  const result = { role: spec.role, viewport: viewport.name, status: "NOT_PROVEN", writes, browserErrors };
  try {
    await openRolePage(page, spec);
    const payload = await askCopilot(page, spec.prompt);
    const action = await clickFormHandoff(page, payload, spec.actionKind);
    result.reply = trimText(payload.reply || payload.summary);
    result.semantic = {
      actionKind: action.actionKind,
      draftOnly: action.draftOnly === true,
      noWriteAction: action.noWriteAction === true,
    };
    if (action.draftOnly !== true || action.noWriteAction !== true) fail(`${spec.role} handoff is not draft-only/no-write`);
    result.form = spec.role === "ROOM" ? await roomCase(page, action) : await companyCase(page, action);
    await page.waitForTimeout(500);
    if (writes.length) fail(`${spec.role} produced business write requests: ${JSON.stringify(writes)}`);
    if (browserErrors.length) fail(`${spec.role} produced browser errors: ${JSON.stringify(browserErrors.slice(-5))}`);
    result.screenshot = path.join(OUTPUT_ROOT, `${spec.role.toLowerCase()}-${viewport.name}.png`);
    await mkdir(OUTPUT_ROOT, { recursive: true });
    await page.screenshot({ path: result.screenshot, fullPage: false });
    result.status = "PASS";
  } catch (error) {
    result.status = "NOT_PROVEN";
    result.error = String(error?.message || error);
  } finally {
    await context.close();
  }
  return result;
}

async function snapshotBusinessData() {
  if (!SNAPSHOT_DATABASE_URL) return null;
  const target = normalizeDbTarget(SNAPSHOT_DATABASE_URL);
  assertAllowedDbTarget(target, "SNAPSHOT_DATABASE_URL");
  report.databaseTarget = target;
  const prisma = new PrismaClient({ datasources: { db: { url: SNAPSHOT_DATABASE_URL } } });
  const tables = ["RoomQuoteFloorDraft", "RoomCostEntry", "Agreement", "Shift", "CompanyBudgetPlan"];
  const result = {};
  try {
    for (const table of tables) {
      const rows = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS count FROM "${table}"`);
      result[table] = Number(rows?.[0]?.count || 0);
    }
  } finally {
    await prisma.$disconnect();
  }
  return result;
}

async function probeWebRuntime() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${WEB_BASE_URL}/`, { signal: controller.signal });
    return { reachable: response.ok, status: response.status };
  } catch (error) {
    return { reachable: false, status: 0, error: String(error?.message || error).slice(0, 240) };
  } finally {
    clearTimeout(timeout);
  }
}

let browser;
try {
  if (!(ACCEPTANCE_PROFILE === "ISOLATED_M19" || ACCEPTANCE_PROFILE === "CANONICAL_DEMO")) {
    fail("M19_ACCEPTANCE_PROFILE ISOLATED_M19 veya CANONICAL_DEMO olmalı");
  }
  await verifyBackupEvidence();
  const dbTarget = normalizeDbTarget(SNAPSHOT_DATABASE_URL);
  assertAllowedDbTarget(dbTarget, "SNAPSHOT_DATABASE_URL");
  report.databaseTarget = dbTarget;
  report.runtime.databaseConnections = await verifyM19DatabaseConnections();
  report.database.before = await snapshotBusinessData();
  if (!SNAPSHOT_DATABASE_URL) report.blockers.push("Salt-okunur SNAPSHOT_DATABASE_URL verilmedi; DB önce/sonra business-count kanıtı hazırlanmış ama çalıştırılmadı.");
  const playwrightSpecifier = process.env.M19_PLAYWRIGHT_MODULE
    ? pathToFileURL(path.resolve(process.env.M19_PLAYWRIGHT_MODULE)).href
    : "@playwright/test";
  const playwrightModule = await import(playwrightSpecifier);
  chromium = playwrightModule.chromium || playwrightModule.default?.chromium || playwrightModule["module.exports"]?.chromium;
  if (!chromium) fail("Playwright modülünde chromium export'u bulunamadı");
  const webProbe = await probeWebRuntime();
  report.runtime.webProbe = webProbe;
  if (!webProbe.reachable) {
    report.blockers.push(`M19 isolated web runtime is unreachable at ${WEB_BASE_URL}; operator must provide the documented isolated same-build web/API runtime.`);
    report.cases = ROLE_CASES.flatMap((spec) => VIEWPORTS.map((viewport) => ({
      role: spec.role,
      viewport: viewport.name,
      status: "ENVIRONMENT_BLOCK",
    })));
  } else {
    const launchOptions = { headless: true };
    if (CHROMIUM_EXECUTABLE && existsSync(CHROMIUM_EXECUTABLE)) launchOptions.executablePath = CHROMIUM_EXECUTABLE;
    browser = await chromium.launch(launchOptions);
    for (const spec of ROLE_CASES) {
      for (const viewport of VIEWPORTS) {
        const result = await runCase(spec, viewport);
        report.cases.push(result);
      }
    }
    report.database.after = await snapshotBusinessData();
  }
  if (report.database.before && report.database.after) {
    report.database.unchanged = JSON.stringify(report.database.before) === JSON.stringify(report.database.after);
    if (!report.database.unchanged) report.blockers.push("Business tablo sayaçları browser akışı öncesi/sonrası eşleşmedi.");
  }
  const failed = report.cases.filter((item) => item.status !== "PASS");
  report.status = failed.length || report.blockers.length ? "NOT_PROVEN" : "PASS";
  if (failed.length) report.blockers.push(`${failed.length} viewport/rol case'i PASS olmadı.`);
} catch (error) {
  report.status = "NOT_PROVEN";
  report.blockers.push(String(error?.message || error));
} finally {
  if (browser) await browser.close();
  await mkdir(OUTPUT_ROOT, { recursive: true });
  const reportPath = path.join(OUTPUT_ROOT, "m19-form-transfer.json");
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ ...report, reportPath }, null, 2));
  if (report.status !== "PASS") process.exitCode = 2;
}
