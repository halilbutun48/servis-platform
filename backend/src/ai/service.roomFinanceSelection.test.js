import test from "node:test";
import assert from "node:assert/strict";
import {
  isRoomFinancialScreenSummaryIntent,
  isRoomCostScenarioSurfaceQuestion,
  isCompanyBudgetDraftEvidenceFollowUp,
  isExplicitRoomQuoteFloorFormRequest,
  hasSelectedFinancialMetricQuestion,
  resolveCopilotHandoffScreenContext,
} from "./service.js";

const summaryPlan = {
  canonicalRequest: {
    operation: "ASSESS_CURRENT_RISK",
    domain: "FINANCE",
    candidateEntityRefs: [],
  },
};

test("ROOM finans ekranı özeti seçili kayıt bağlamını tüketmez", () => {
  assert.equal(isRoomFinancialScreenSummaryIntent({
    semanticPlan: summaryPlan,
    screenContext: {
      path: "/room/agreements",
      selectedEntityType: "agreement",
      selectedEntityId: 195,
    },
    message: "Sözleşme #195 için hakediş ve fatura mutabakatı ne durumda?",
  }), false);
});

test("ROOM finans ekranı özeti seçili kayıt yokken çalışır", () => {
  assert.equal(isRoomFinancialScreenSummaryIntent({
    semanticPlan: summaryPlan,
    screenContext: { path: "/room/financial-operations" },
    message: "Hakediş ve fatura riskleri neler?",
  }), true);
});

test("ROOM maliyet senaryosu sorusu görünür önizleme bağlamına bağlanır", () => {
  assert.equal(isRoomCostScenarioSurfaceQuestion({
    user: { role: "ROOM" },
    screenContext: { path: "/room/cost-scenarios" },
    message: "Bu senaryo gerçekleşmiş ödeme veya kesin kâr mı?",
  }), true);
});

test("ROOM maliyet senaryosu semantiği başka rol veya yüzeye taşmaz", () => {
  assert.equal(isRoomCostScenarioSurfaceQuestion({
    user: { role: "COMPANY" },
    screenContext: { path: "/room/cost-scenarios" },
    message: "Bu maliyet senaryosu nedir?",
  }), false);
  assert.equal(isRoomCostScenarioSurfaceQuestion({
    user: { role: "ROOM" },
    screenContext: { path: "/room/financial-operations" },
    message: "Bu maliyet senaryosu nedir?",
  }), false);
});

test("COMPANY draft budget evidence follow-up stays on the selected financial context", () => {
  assert.equal(isCompanyBudgetDraftEvidenceFollowUp({
    user: { role: "COMPANY" },
    screenContext: {
      path: "/company/financial-operations",
      structuredFacts: { selectedBudgetPlanId: 1, budgetStatus: "DRAFT" },
    },
    message: "Peki gerçekleşen harcama var mı?",
  }), true);
  assert.equal(isCompanyBudgetDraftEvidenceFollowUp({
    user: { role: "ROOM" },
    screenContext: {
      path: "/company/financial-operations",
      structuredFacts: { selectedBudgetPlanId: 1, budgetStatus: "DRAFT" },
    },
    message: "Peki gerçekleşen harcama var mı?",
  }), false);
});

test("ROOM açık teklif tabanı form isteği risk sınıfından bağımsız olarak kanonik forma aktarım yoluna alınır", () => {
  assert.equal(isExplicitRoomQuoteFloorFormRequest({
    user: { role: "ROOM", roomId: 1 },
    screenContext: { path: "/room/financial-operations", selectedEntityType: "shift", selectedEntityId: 13 },
    message: "Bu servis için teklif tabanım kaç TL ve hangi giderlere dayanıyor? Teklif tabanını göster; açıkça forma aktar.",
  }), true);
  assert.equal(isExplicitRoomQuoteFloorFormRequest({
    user: { role: "COMPANY" },
    screenContext: { path: "/room/financial-operations" },
    message: "Teklif tabanını göster; açıkça forma aktar.",
  }), false);
  assert.equal(isExplicitRoomQuoteFloorFormRequest({
    user: { role: "ROOM", roomId: 1 },
    screenContext: { path: "/room/offers" },
    message: "Teklif tabanını göster; açıkça forma aktar.",
  }), false);
});

test("ROOM seçili teklif üzerindeki açık teklif tabanı sorusu risk değerlendirmesine düşmez", () => {
  assert.equal(hasSelectedFinancialMetricQuestion({
    screenContext: {
      path: "/room/offers",
      role: "ROOM",
      selectedEntityType: "offer",
      selectedEntityId: 18,
      selectedRelatedEntityType: "shift",
      selectedRelatedEntityId: 13,
    },
    message: "Bu servis için teklif tabanım kaç TL ve hangi maliyetlere dayanıyor?",
  }), true);
});

test("ROOM seçili teklif üzerindeki açık risk sorusu teklif tabanı yoluna taşınmaz", () => {
  assert.equal(hasSelectedFinancialMetricQuestion({
    screenContext: {
      path: "/room/offers",
      role: "ROOM",
      selectedEntityType: "offer",
      selectedEntityId: 18,
    },
    message: "Bu teklifin riskleri neler?",
  }), false);
});

test("ROOM tam ekran copilot handoff finans yüzeyinin bağlamını korur", () => {
  const resolved = resolveCopilotHandoffScreenContext({
    user: { role: "ROOM", roomId: 1 },
    screenContext: {
      path: "/room/copilot",
      sourceScreenPath: "/room/financial-operations",
      selectedEntityType: "shift",
      selectedEntityId: 13,
    },
  });
  assert.equal(resolved.path, "/room/financial-operations");
  assert.equal(resolved.selectedEntityId, 13);
});

test("ROOM copilot handoff başka rolün finans yüzeyine yükselmez", () => {
  const resolved = resolveCopilotHandoffScreenContext({
    user: { role: "ROOM", roomId: 1 },
    screenContext: {
      path: "/room/copilot",
      sourceScreenPath: "/company/financial-operations",
      selectedEntityType: "agreement",
      selectedEntityId: 1,
    },
  });
  assert.equal(resolved.path, "/room/copilot");
});
