import assert from "node:assert/strict";
import test from "node:test";

import { resolveCanonicalConversationRequest } from "./canonicalSemanticRequest.js";

const roomUser = { id: 17, role: "ROOM", roomId: 1 };
const operationHealthScreen = {
  path: "/room/operation-health",
  label: "Operasyon Sağlığı",
  role: "ROOM",
  surfaceRole: "ROOM",
  selectedEntityType: "SHIFT",
  selectedEntityId: 26,
};

const personelServiceScreen = {
  path: "/personel/my",
  label: "Servisim",
  role: "PERSONEL",
  surfaceRole: "PERSONEL",
  selectedEntityType: "SHIFT",
  selectedEntityId: 27,
  selectedLabel: "Vardiya #27",
};

test("PERSONEL Bugünkü servisim resolves to the authorized current shift", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Bugünkü servisim",
    user: { id: 301, role: "PERSONEL" },
    screenContext: personelServiceScreen,
    conversationState: {
      lastScreenPath: personelServiceScreen.path,
      selectedEntityType: "SHIFT",
      selectedEntityId: 27,
    },
  });

  assert.equal(result.validation.status, "VALID");
  assert.equal(result.canonicalShape.taskType, "SITUATION");
  assert.equal(result.canonicalShape.domain, "OPERATIONS");
  assert.equal(result.canonicalShape.targetEntityType, "SHIFT");
  assert.equal(result.request.operation, "ASSESS_CURRENT_SITUATION");
  assert.equal(result.request.domain, "OPERATIONS");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("ROOM Operation Health freshness follow-up stays on GPS metric owner", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Peki bu vardiyanın konumu güncel mi?",
    user: roomUser,
    screenContext: operationHealthScreen,
    conversationState: {
      lastScreenPath: operationHealthScreen.path,
      selectedEntityType: "SHIFT",
      selectedEntityId: 26,
    },
  });

  assert.equal(result.canonicalShape.operationHealthMetricIntent, true);
  assert.equal(result.canonicalShape.operationHealthMetricMode, "GPS_ISSUE_SUBSET");
  assert.equal(result.canonicalShape.taskType, "ISSUE");
  assert.equal(result.request.domain, "OPERATIONS");
  assert.equal(result.request.operation, "DIAGNOSE_CURRENT_ISSUE");
  assert.deepEqual(result.request.requestedFields, ["OPERATION_HEALTH_METRIC"]);
});

test("ROOM copilot selected-shift GPS freshness follow-up stays on the operation metric owner", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Peki bu vardiyanın konumu güncel mi?",
    user: roomUser,
    screenContext: {
      path: "/room/copilot",
      label: "Sefer Abi’ye Sor",
      role: "ROOM",
      surfaceRole: "ROOM",
      selectedEntityType: "shift",
      selectedEntityId: 26,
      selectedLabel: "#26 • APPROVED • DemoCompany",
    },
    conversationState: {
      lastScreenPath: "/room/copilot",
      selectedEntityType: "shift",
      selectedEntityId: 26,
      recentMessages: [
        { role: "user", content: "Bu sürücünün GPS durumu ne?" },
        { role: "assistant", content: "Vardiya #26 için durum: Onaylandı • sürücü: Driver One • konum: Konum bilgisi bilinmiyor • veri tazeliği: bilinmiyor." },
      ],
    },
  });

  assert.equal(result.canonicalShape.operationHealthMetricIntent, true);
  assert.equal(result.canonicalShape.operationHealthMetricMode, "GPS_ISSUE_SUBSET");
  assert.equal(result.canonicalShape.taskType, "ISSUE");
  assert.equal(result.request.domain, "OPERATIONS");
  assert.equal(result.request.operation, "DIAGNOSE_CURRENT_ISSUE");
  assert.deepEqual(result.request.requestedFields, ["OPERATION_HEALTH_METRIC"]);
});

test("COMPANY selected-shift screen follow-up stays on the existing shift surface", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Peki bu vardiya için hangi ekranı açmalıyım?",
    user: { id: 24, role: "COMPANY", companyId: 1 },
    screenContext: {
      path: "/company/copilot",
      label: "Sefer Abi’ye Sor",
      role: "COMPANY",
      surfaceRole: "COMPANY",
      selectedEntityType: "SHIFT",
      selectedEntityId: 26,
      selectedLabel: "#26 • APPROVED • DemoCompany",
    },
    conversationState: {
      lastScreenPath: "/company/copilot",
      selectedEntityType: "SHIFT",
      selectedEntityId: 26,
      recentMessages: [
        { role: "user", content: "Seçili vardiya 26'nın durumu nedir?" },
        { role: "assistant", content: "Vardiya #26 için durum: Onaylandı." },
      ],
    },
  });

  assert.equal(result.request.operation, "NAVIGATE_AUTHORIZED_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "NAVIGATE");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
  assert.equal(result.canonicalShape.workflowIntent, "OPEN_SHIFT_SURFACE");
});

test("COMPANY previous product answer navigation stays in the same authorized product context", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Az önce gösterdiğin kaydı nereden açabilirim?",
    user: { id: 24, role: "COMPANY", companyId: 1 },
    screenContext: {
      path: "/company",
      label: "Planlama Merkezi",
      role: "COMPANY",
      surfaceRole: "COMPANY",
    },
    conversationState: {
      lastSettledResult: {
        semanticPlan: {
          family: "ENTITY_LOOKUP",
          dialogueTopic: "PRODUCT",
          requestedDomains: ["FINANCE"],
        },
      },
    },
  });

  assert.equal(result.canonicalShape.taskType, "RETURN_TO_PRODUCT");
  assert.equal(result.request.operation, "NAVIGATE_AUTHORIZED_SURFACE");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("DRIVER Bugün route command opens the authorized Rota surface", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Rota ekranını aç",
    user: { id: 9, role: "DRIVER" },
    screenContext: {
      path: "/driver/today",
      label: "Bugün",
      role: "DRIVER",
      surfaceRole: "DRIVER",
      selectedEntityType: "SHIFT",
      selectedEntityId: 19,
    },
  });

  assert.equal(result.request.operation, "NAVIGATE_AUTHORIZED_SURFACE");
  assert.equal(result.request.capability, "OPEN_SHIFT_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "NAVIGATE");
  assert.equal(result.canonicalShape.workflowIntent, "OPEN_SHIFT_SURFACE");
});

test("ORGANIZATION named agreements request with bul navigates to the authorized surface", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Sözleşmeler sayfasını bul.",
    user: { id: 31, role: "ORGANIZATION", organizationId: 1 },
    screenContext: {
      path: "/organization/operations",
      label: "Organizasyon Operasyonları",
      role: "ORGANIZATION",
      surfaceRole: "ORGANIZATION",
      selectedEntityType: null,
      selectedEntityId: null,
    },
  });

  assert.equal(result.request.operation, "NAVIGATE_AUTHORIZED_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "NAVIGATE");
  assert.equal(result.canonicalShape.workflowIntent, "OPEN_AGREEMENTS_SURFACE");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("COMPANY vardiyalar ekranını görüntüle keeps surface navigation", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Vardiyalar ekranını görüntüle",
    user: { id: 24, role: "COMPANY", companyId: 1 },
    screenContext: {
      path: "/company/planning-center",
      label: "Planlama Merkezi",
      role: "COMPANY",
      surfaceRole: "COMPANY",
    },
  });

  assert.equal(result.request.operation, "VIEW_AUTHORIZED_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "VIEW");
  assert.equal(result.request.semanticAction.objectClass, "SHIFT");
  assert.equal(result.canonicalShape.workflowIntent, "OPEN_SHIFT_SURFACE");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("COMPANY shift progression preserves the shift domain", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Planlama Merkezi ekranına geçip vardiya akışını gösterir misin?",
    user: { id: 24, role: "COMPANY", companyId: 1 },
    screenContext: {
      path: "/company/planning-center",
      label: "Planlama Merkezi",
      role: "COMPANY",
      surfaceRole: "COMPANY",
    },
  });

  assert.equal(result.request.operation, "NAVIGATE_AUTHORIZED_SURFACE");
  assert.equal(result.request.domain, "SHIFTS");
  assert.equal(result.request.semanticAction.actionClass, "NAVIGATE");
  assert.equal(result.canonicalShape.workflowIntent, "OPEN_SHIFT_SURFACE");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("selected agreement does not demote deictic current-screen help to field lookup", () => {
  const result = resolveCanonicalConversationRequest({
    message: "burda naparım",
    user: { id: 24, role: "COMPANY", companyKind: "SCHOOL", companyId: 1 },
    screenContext: {
      path: "/school/agreements",
      label: "Sözleşmeler",
      role: "COMPANY",
      surfaceRole: "SCHOOL",
      selectedEntityType: "AGREEMENT",
      selectedEntityId: 18,
      selectedLabel: "Sözleşme #18",
    },
    conversationState: {
      lastScreenPath: "/school/agreements",
      lastScreenLabel: "Sözleşmeler",
      selectedEntityType: "AGREEMENT",
      selectedEntityId: 18,
      selectedLabel: "Sözleşme #18",
    },
  });

  assert.equal(result.canonicalShape.taskType, "SCREEN_CONTEXT");
  assert.equal(result.request.operation, "EXPLAIN_CURRENT_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "EXPLAIN");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("selected agreement keeps deictic capability help on the current surface", () => {
  const result = resolveCanonicalConversationRequest({
    message: "burada ne yapabilirim",
    user: { id: 24, role: "COMPANY", companyKind: "SCHOOL", companyId: 1 },
    screenContext: {
      path: "/school/agreements",
      label: "Sözleşmeler",
      role: "COMPANY",
      surfaceRole: "SCHOOL",
      selectedEntityType: "AGREEMENT",
      selectedEntityId: 18,
      selectedLabel: "Sözleşme #18",
    },
    conversationState: {
      lastScreenPath: "/school/agreements",
      lastScreenLabel: "Sözleşmeler",
      selectedEntityType: "AGREEMENT",
      selectedEntityId: 18,
      selectedLabel: "Sözleşme #18",
    },
  });

  assert.equal(result.canonicalShape.taskType, "SCREEN_CONTEXT");
  assert.equal(result.request.operation, "EXPLAIN_CURRENT_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "EXPLAIN");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});

test("named route inventory stays on the current DRIVER surface without a selected route", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Rota ekranında hangi duraklar var?",
    user: { id: 9, role: "DRIVER" },
    screenContext: {
      path: "/driver/route",
      label: "Rota",
      role: "DRIVER",
      surfaceRole: "DRIVER",
      selectedEntityType: null,
      selectedEntityId: null,
      selectedLabel: null,
    },
  });

  assert.equal(result.canonicalShape.taskType, "SCREEN_CONTEXT");
  assert.equal(result.request.operation, "EXPLAIN_CURRENT_SURFACE");
  assert.equal(result.request.semanticAction.actionClass, "EXPLAIN");
  assert.equal(result.request.safety.writeBoundary, "NO_BUSINESS_WRITE");
});
