//web/src/api.js
import { getApiErrorInfo, getApiErrorMessage } from "./utils/apiContract";
import { makeHttpError } from "./utils/apiContract";
import { cachedGet, clearUiDataCache } from "./utils/uiDataCache";

const DEFAULT_READ_TTL_MS = 10 * 60 * 1000;
const DEFAULT_READ_DELAY_MS = 80;

export function getToken() {
  return (localStorage.getItem("token") || "").trim();
}

export function setToken(t) {
  localStorage.setItem("token", (t || "").trim());
}

export function clearToken() {
  localStorage.removeItem("token");
}

function getOrCreateBrowserDeviceId() {
  try {
    const key = "personel_servis_browser_device_id";
    const existing = String(localStorage.getItem(key) || "").trim();
    if (existing) return existing;
    const fresh = `web-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `web-fallback-${Date.now().toString(36)}`;
  }
}

function buildQueryString(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value == null || value === "") continue;
    query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

export async function api(path, { method = "GET", body, token, signal, headers: extraHeaders } = {}) {
  const verb = String(method || "GET").toUpperCase();
  const headers = { "Content-Type": "application/json", ...(extraHeaders || {}) };

  const t = ((token ?? getToken()) || "").trim();
  if (t) headers.Authorization = `Bearer ${t}`;

  const res = await fetch(path, {
    cache: "no-store",
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  const ct = res.headers.get("content-type") || "";

  if (!res.ok) {
    // Try JSON first if advertised
    if (ct.includes("application/json")) {
      const json = await res.json().catch(() => null);
      throw makeHttpError(res.status, json || { message: res.statusText });
    }

    // Fallback: text
    const txt = await res.text().catch(() => "");
    throw makeHttpError(res.status, txt || res.statusText);
  }

  const result = ct.includes("application/json") ? await res.json() : await res.text();
  if (verb !== "GET") {
    clearUiDataCache();
  }
  return result;
}
// ✅ convenience helpers (panel işlemleri için ortak HTTP istemcisi)
api.get = (path, opts = {}) => api(path, { ...opts, method: "GET" });
api.post = (path, body, opts = {}) => api(path, { ...opts, method: "POST", body });
api.patch = (path, body, opts = {}) => api(path, { ...opts, method: "PATCH", body });
api.put = (path, body, opts = {}) => api(path, { ...opts, method: "PUT", body });
api.del = (path, opts = {}) => api(path, { ...opts, method: "DELETE" });

export async function submitPublicLead(payload = {}) {
  return api("/api/public/leads", {
    method: "POST",
    body: payload,
  });
}

export async function listPublicLeadReviewQueue(params = {}, { token } = {}) {
  const qs = buildQueryString(params);
  return cachedGet(`/api/admin/public-leads${qs}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function updatePublicLeadReviewStatus(leadId, payload = {}, { token } = {}) {
  return api(`/api/admin/public-leads/${encodeURIComponent(String(leadId || ""))}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function reportNoShow({ token, childId = null, reason = "Bugün gelmiyorum", durationDays = null } = {}) {
  return api("/api/penalties/self/no-show", {
    method: "POST",
    token,
    body: {
      ...(childId != null ? { childId: Number(childId) } : {}),
      reason,
      ...(durationDays != null ? { durationDays: Number(durationDays) } : {}),
    },
  });
}

export async function createBoardingChangeRequest(payload = {}, { token } = {}) {
  return api("/api/requests", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function getBoardingChangeRequestContext(params = {}, { token } = {}) {
  const qs = buildQueryString(params);
  return cachedGet(`/api/requests/context${qs}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function listMyBoardingChangeRequests(params = {}, { token } = {}) {
  const qs = buildQueryString(params);
  return cachedGet(`/api/requests/mine${qs}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function login(identifier, password) {
  // login'de token yok, o yüzden Authorization göndermiyoruz
  const body = { identifier, password, deviceId: getOrCreateBrowserDeviceId() };
  const res = await fetch("/api/auth/login", {
    cache: "no-store",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const ct = res.headers.get("content-type") || "";

  if (!res.ok) {
    if (ct.includes("application/json")) {
      const json = await res.json().catch(() => null);
      throw makeHttpError(res.status, json || { message: res.statusText });
    }
    const txt = await res.text().catch(() => "");
    throw makeHttpError(res.status, txt || res.statusText);
  }

  const data = await res.json(); // { token }
  if (!data?.token) throw new Error("Login response token yok");
  setToken(data.token);
  return data;
}


export async function getTotpStatus(token) {
  return cachedGet("/api/auth/totp/status", { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function setupTotp(token) {
  return api("/api/auth/totp/setup", { method: "POST", token, body: {} });
}

export async function enableTotp(token, code) {
  return api("/api/auth/totp/enable", { method: "POST", token, body: { code } });
}

export async function verifyTotp(token, code) {
  return api("/api/auth/totp/verify", { method: "POST", token, body: { code } });
}

// CONT-29 P1 foundation. These helpers do not replace the existing TOTP
// guard yet; the corrective integration remains opt-in until accepted.
export async function getPasskeyRegistrationOptions({ currentPassword, token, label, enrollmentApprovalId, enrollmentAction, passkeyStepUpToken, authenticatorAttachment } = {}) {
  return api("/api/auth/passkeys/registration/options", {
    method: "POST",
    token,
    body: {
      currentPassword,
      ...(label ? { label } : {}),
      ...(enrollmentApprovalId ? { enrollmentApprovalId } : {}),
      ...(enrollmentAction ? { enrollmentAction } : {}),
      ...(passkeyStepUpToken ? { passkeyStepUpToken } : {}),
      ...(authenticatorAttachment ? { authenticatorAttachment } : {}),
    },
  });
}

export async function verifyPasskeyRegistration({ challengeId, response, token, label } = {}) {
  return api("/api/auth/passkeys/registration/verify", {
    method: "POST",
    token,
    body: { challengeId, response, ...(label ? { label } : {}) },
  });
}

export async function listPasskeyDevices(token) {
  return cachedGet("/api/auth/security/devices", { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function listPasskeyEnrollmentApprovals(token) {
  return api("/api/auth/passkeys/enrollment-approvals", { method: "GET", token });
}

export async function createPasskeyEnrollmentRequest({ currentPassword, idempotencyKey, token } = {}) {
  return api("/api/auth/passkeys/enrollment-requests", {
    method: "POST",
    token,
    body: { currentPassword, idempotencyKey },
  });
}

export async function createPasskeyCrossDeviceEnrollmentRequest({ currentPassword, idempotencyKey, token } = {}) {
  return api("/api/auth/passkeys/cross-device-enrollment-requests", {
    method: "POST",
    token,
    body: { currentPassword, idempotencyKey },
  });
}

export async function listPasskeyEnrollmentRequests(token) {
  return api("/api/auth/passkeys/enrollment-requests", { method: "GET", token });
}

export async function getPasskeyEnrollmentRequest({ id, token } = {}) {
  return api(`/api/auth/passkeys/enrollment-requests/${encodeURIComponent(String(id || ""))}`, { method: "GET", token });
}

export async function cancelPasskeyEnrollmentRequest({ id, currentPassword, token } = {}) {
  return api(`/api/auth/passkeys/enrollment-requests/${encodeURIComponent(String(id || ""))}/cancel`, {
    method: "POST",
    token,
    body: { currentPassword },
  });
}

export async function issuePasskeyEnrollmentApproval({ targetUserId, enrollmentRequestId, action = "INITIAL_ENROLLMENT", token, passkeyStepUpToken } = {}) {
  return api("/api/auth/passkeys/enrollment-approvals", {
    method: "POST",
    token,
    headers: passkeyStepUpToken ? { "x-passkey-step-up-token": passkeyStepUpToken } : undefined,
    body: { targetUserId, action, enrollmentRequestId },
  });
}

export async function createPasskeyRecoveryRequest({ currentPassword, idempotencyKey, token } = {}) {
  return api("/api/auth/passkeys/recovery-requests", {
    method: "POST",
    token,
    body: { currentPassword, idempotencyKey },
  });
}

export async function listPasskeyRecoveryRequests(token) {
  return api("/api/auth/passkeys/recovery-requests", { method: "GET", token });
}

export async function getPasskeyRecoveryRequest({ id, token } = {}) {
  return api(`/api/auth/passkeys/recovery-requests/${encodeURIComponent(String(id || ""))}`, { method: "GET", token });
}

export async function cancelPasskeyRecoveryRequest({ id, currentPassword, token } = {}) {
  return api(`/api/auth/passkeys/recovery-requests/${encodeURIComponent(String(id || ""))}/cancel`, {
    method: "POST",
    token,
    body: { currentPassword },
  });
}

export async function issuePasskeyRecoveryApproval({ targetUserId, recoveryRequestId, recoveryToken, token, passkeyStepUpToken } = {}) {
  return api("/api/auth/passkeys/enrollment-approvals", {
    method: "POST",
    token,
    headers: passkeyStepUpToken ? { "x-passkey-step-up-token": passkeyStepUpToken } : undefined,
    body: { targetUserId, action: "RECOVERY", recoveryRequestId, recoveryToken },
  });
}

export async function issuePasskeyOwnerBootstrapApproval({ grant, currentPassword, recoveryToken, token } = {}) {
  return api("/api/auth/passkeys/owner-bootstrap/approvals", {
    method: "POST",
    token,
    body: { grant, currentPassword, ...(recoveryToken ? { recoveryToken } : {}) },
  });
}

export async function revokePasskeyDevice({ id, currentPassword, token, passkeyStepUpToken } = {}) {
  return api(`/api/auth/security/devices/${encodeURIComponent(String(id || ""))}/revoke`, {
    method: "POST",
    token,
    headers: passkeyStepUpToken ? { "x-passkey-step-up-token": passkeyStepUpToken } : undefined,
    body: { currentPassword },
  });
}

export async function getPasskeyStepUpOptions({ action, token } = {}) {
  return api("/api/auth/passkeys/step-up/options", { method: "POST", token, body: { action } });
}

export async function verifyPasskeyStepUp({ challengeId, response, token } = {}) {
  return api("/api/auth/passkeys/step-up/verify", {
    method: "POST",
    token,
    body: { challengeId, response },
  });
}

export async function getPasskeySessionStepUpOptions(token) {
  return api("/api/auth/passkeys/session-step-up/options", { method: "POST", token, body: {} });
}

export async function verifyPasskeySessionStepUp({ challengeId, response, token } = {}) {
  return api("/api/auth/passkeys/session-step-up/verify", {
    method: "POST",
    token,
    body: { challengeId, response },
  });
}

export async function googleLogin(credential, { inviteToken, deviceId, testProfile } = {}) {
  const res = await fetch("/api/auth/google", {
    cache: "no-store",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential, inviteToken, deviceId, testProfile }),
  });

  const ct = res.headers.get("content-type") || "";
  if (!res.ok) {
    if (ct.includes("application/json")) {
      const json = await res.json().catch(() => null);
      throw makeHttpError(res.status, json || { message: res.statusText });
    }
    const txt = await res.text().catch(() => "");
    throw makeHttpError(res.status, txt || res.statusText);
  }

  const data = await res.json();
  if (!data?.token) throw new Error("Google login response token yok");
  setToken(data.token);
  return data;
}


export async function changeDriverPin(currentPin, newPin, token) {
  return api("/api/auth/driver/change-pin", { method: "POST", token, body: { currentPin, newPin } });
}

export async function changePassword({ currentPassword, newPassword, confirmPassword, token }) {
  return api("/api/auth/change-password", {
    method: "POST",
    token,
    body: { currentPassword, newPassword, confirmPassword },
  });
}

export async function listPersonelAccessInvites(token, take = 100) {
  return cachedGet(`/api/company/personel-invites?take=${encodeURIComponent(String(take || 100))}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function createPersonelAccessInvite({ token, personelId }) {
  return api("/api/company/personel-invites", {
    method: "POST",
    token,
    body: { personelId: Number(personelId) },
  });
}

export async function revokePersonelAccessInvite({ token, id }) {
  return api(`/api/company/personel-invites/${Number(id)}/revoke`, {
    method: "POST",
    token,
    body: {},
  });
}

export async function getPersonelInviteInfo(tokenValue) {
  return cachedGet(`/api/auth/personel-invite/info?token=${encodeURIComponent(String(tokenValue || ""))}`, { ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function acceptPersonelInvite(body) {
  return api("/api/auth/personel-invite/accept", {
    method: "POST",
    body,
  });
}

export async function getOperationProofSummary(params = {}, { token } = {}) {
  return cachedGet(`/api/operation-proof/summary${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function postOperationProofManualNote(payload, { token } = {}) {
  return api("/api/operation-proof/manual-note", {
    method: "POST",
    token,
    body: payload,
  });
}

export function normalizeOperationProofError(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorInfo(error, fallbackMessage);
}

export function normalizeOperationProofErrorMessage(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorMessage(error, fallbackMessage);
}

export async function getQualityProofSignalSummary(params = {}, { token } = {}) {
  return cachedGet(`/api/trust-quality/proof-signals/summary${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export function normalizeQualityProofError(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorInfo(error, fallbackMessage);
}

export function normalizeQualityProofErrorMessage(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorMessage(error, fallbackMessage);
}

export async function getQualityDraftScoreSummary(params = {}, { token } = {}) {
  return cachedGet(`/api/trust-quality/draft-score/summary${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export function normalizeQualityDraftError(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorInfo(error, fallbackMessage);
}

export function normalizeQualityDraftErrorMessage(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorMessage(error, fallbackMessage);
}

export async function getQualityReviewDecisionSummary(params = {}, { token } = {}) {
  return cachedGet(`/api/trust-quality/review-decision/summary${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function postQualityReviewDecision(payload, { token } = {}) {
  return api("/api/trust-quality/review-decision", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function getQualityReviewDecisionHistory(params = {}, { token } = {}) {
  return cachedGet(`/api/trust-quality/review-decision/history${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function getPaymentBackboneReadinessPreview(params = {}, { token } = {}) {
  return cachedGet(`/api/commercial-core/payment-backbone/readiness/preview${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function getPaymentBackboneReadinessPreviewCsv(params = {}, { token } = {}) {
  return cachedGet(`/api/commercial-core/payment-backbone/readiness/preview.csv${buildQueryString(params)}`, { token, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function getInvoiceCollectionSummary(invoiceId, { token, signal } = {}) {
  return api(`/api/commercial-core/room/financial-operations/invoices/${Number(invoiceId)}/collections`, { token, signal });
}

export async function getCompanyInvoicePaymentSummary(invoiceId, { token, signal } = {}) {
  return api(`/api/commercial-core/company/financial-operations/invoices/${Number(invoiceId)}/collections`, { token, signal });
}

export async function createRoomIncomeChain(agreementId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/agreements/${Number(agreementId)}/income-chain`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function createInvoiceCollectionDraft(invoiceId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/invoices/${Number(invoiceId)}/collections/drafts`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function createCompanyPaymentDeclarationDraft(invoiceId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/company/financial-operations/invoices/${Number(invoiceId)}/collections/drafts`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function confirmInvoiceCollectionDraft(collectionId, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/collections/${Number(collectionId)}/confirm`, {
    method: "POST",
    token,
    body: {},
  });
}

export async function cancelInvoiceCollectionDraft(collectionId, reason = "", { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/collections/${Number(collectionId)}/cancel`, {
    method: "POST",
    token,
    body: { reason },
  });
}

export async function reverseInvoiceCollection(collectionId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/collections/${Number(collectionId)}/reverse`, {
    method: "POST",
    token,
    body: payload,
  });
}

export function getRoomFinancialOperationsPreview(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/commercial-core/room/financial-operations/preview${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export function getRoomIncomePeriodCorrections(params = {}, { token, signal } = {}) {
  return api(`/api/commercial-core/room/financial-operations/income-period-corrections${buildQueryString(params)}`, { token, signal });
}

export async function completeRoomTestSimulatedService(shiftId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/shifts/${Number(shiftId)}/test-simulated-completion`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function createRoomIncomePeriodCorrection(payload = {}, { token } = {}) {
  return api("/api/commercial-core/room/financial-operations/income-period-corrections", {
    method: "POST",
    token,
    body: payload,
  });
}

export function upsertRoomCostAllocationLine(entryId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/costs/${Number(entryId)}/allocation-lines`, {
    method: "POST",
    token,
    body: { ...payload, confirmed: true },
  });
}

export function autoAllocateRoomCostByCanonicalUsage(entryId, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/costs/${Number(entryId)}/auto-allocation`, {
    method: "POST",
    token,
    body: { confirmed: true },
  });
}

export function getCurrentRoomQuoteFloorDraft(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/commercial-core/room/financial-operations/quote-floor-drafts/current${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export async function createRoomQuoteFloorDraft(payload = {}, { token } = {}) {
  return api("/api/commercial-core/room/financial-operations/quote-floor-drafts", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateRoomQuoteFloorDraft(draftId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/quote-floor-drafts/${Number(draftId)}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function applyRoomQuoteFloorDraft(draftId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/quote-floor-drafts/${Number(draftId)}/apply`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function archiveRoomQuoteFloorDraft(draftId, payload = {}, { token } = {}) {
  return api(`/api/commercial-core/room/financial-operations/quote-floor-drafts/${Number(draftId)}/archive`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function sendCostedRoomAgreementQuote(agreementId, payload = {}, { token } = {}) {
  return api(`/api/agreements/${Number(agreementId)}/counter`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function sendRoomOfferCounter(offerId, payload = {}, { token } = {}) {
  return api(`/api/offers/${Number(offerId)}/counter`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export function getCompanyFinancialOperationsPreview(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/company/overview/financial-operations/preview${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export function getExternalCostReference(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/external-cost-references${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export function getExternalCostReferenceLayers(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/external-cost-references/layers${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export function getCostScenarioBaseline(token, scope = "COMPANY", params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/cost-scenarios/baseline${buildQueryString({ ...params, scope })}`, { token, signal, force, ttlMs, delayMs });
}

export async function postCostScenarioPreview(payload = {}, { token } = {}) {
  return api("/api/cost-scenarios/preview", {
    method: "POST",
    token,
    body: payload,
  });
}

export function getCurrentCompanyBudgetPlan(token, params = {}, { signal, force = false, ttlMs = DEFAULT_READ_TTL_MS, delayMs = DEFAULT_READ_DELAY_MS } = {}) {
  return cachedGet(`/api/company/overview/financial-operations/budget-plans/current${buildQueryString(params)}`, { token, signal, force, ttlMs, delayMs });
}

export async function createCompanyBudgetPlan(payload = {}, { token } = {}) {
  return api("/api/company/overview/financial-operations/budget-plans", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateCompanyBudgetPlan(planId, payload = {}, { token } = {}) {
  return api(`/api/company/overview/financial-operations/budget-plans/${Number(planId)}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function submitCompanyBudgetPlan(planId, payload = {}, { token } = {}) {
  return api(`/api/company/overview/financial-operations/budget-plans/${Number(planId)}/submit`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function approveCompanyBudgetPlan(planId, payload = {}, { token } = {}) {
  return api(`/api/company/overview/financial-operations/budget-plans/${Number(planId)}/approve`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function activateCompanyBudgetPlan(planId, payload = {}, { token } = {}) {
  return api(`/api/company/overview/financial-operations/budget-plans/${Number(planId)}/activate`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function archiveCompanyBudgetPlan(planId, payload = {}, { token } = {}) {
  return api(`/api/company/overview/financial-operations/budget-plans/${Number(planId)}/archive`, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function validateAccountingExport(payload = {}, { token } = {}) {
  return api("/api/accounting-exports/validate", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function previewAccountingExport(payload = {}, { token } = {}) {
  return api("/api/accounting-exports/preview", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function generateAccountingExport(payload = {}, { token } = {}) {
  const headers = { "Content-Type": "application/json" };
  const resolvedToken = ((token ?? getToken()) || "").trim();
  if (resolvedToken) headers.Authorization = `Bearer ${resolvedToken}`;
  const response = await fetch("/api/accounting-exports/generate", {
    cache: "no-store",
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => "");
    throw makeHttpError(response.status, body || { message: response.statusText });
  }
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  return {
    blob,
    filename: filenameMatch?.[1] || "seferpakt_muhasebe_aktarim.json",
    exportId: response.headers.get("x-accounting-export-id") || "",
    contractVersion: response.headers.get("x-accounting-contract-version") || "",
    idempotencyKey: response.headers.get("x-accounting-idempotency-key") || "",
    checksum: response.headers.get("x-accounting-checksum") || "",
  };
}

export async function getAgreementQualityPaymentBridgePreview(agreementId, { token, signal } = {}) {
  return cachedGet(`/api/agreements/${Number(agreementId)}/quality-payment-bridge`, { token, signal, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export async function getAgreementSeferScorePreview(agreementId, { token, signal } = {}) {
  const payload = await cachedGet(`/api/agreements/${Number(agreementId)}/sefer-score-preview`, { token, signal, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
  return payload?.seferScorePreview ?? payload;
}

export async function getAgreementPlatformFeePreview(agreementId, { token, signal } = {}) {
  const payload = await cachedGet(`/api/agreements/${Number(agreementId)}/platform-fee-preview`, { token, signal, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
  return payload?.platformFeePreview ?? payload;
}

export async function getReconciliationPreview(agreementId, params = {}, { token, signal } = {}) {
  const query = buildQueryString({ agreementId, ...params });
  return cachedGet(`/api/reconciliation/preview${query}`, { token, signal, ttlMs: DEFAULT_READ_TTL_MS, delayMs: DEFAULT_READ_DELAY_MS });
}

export function normalizeQualityReviewDecisionError(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorInfo(error, fallbackMessage);
}

export function normalizeQualityReviewDecisionErrorMessage(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorMessage(error, fallbackMessage);
}

export function normalizePaymentPreviewError(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorInfo(error, fallbackMessage);
}

export function normalizePaymentPreviewErrorMessage(error, fallbackMessage = "İşlem başarısız.") {
  return getApiErrorMessage(error, fallbackMessage);
}
