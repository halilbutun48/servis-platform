import assert from "node:assert/strict";
import test from "node:test";
import { buildInteractiveDraftCardModel, draftCardActionPrompt } from "./interactiveDraftCardModel.js";

test("normalizes a demand draft with truthful missing status and field origins", () => {
  const model = buildInteractiveDraftCardModel({
    role: "assistant",
    text: "Talep taslağını hazırladım.",
    demandDraft: {
      demandTypeLabel: "Personel servis talebi",
      collectedFields: {
        headcount: { value: "35", source: "user" },
        location: { value: "Ankara → OSTİM", source: "extracted" },
      },
      missingFields: ["dateOrFrequency"],
      authorizedScope: { role: "COMPANY", companyId: 7 },
      formHandoff: { available: true, draftOnly: true, noWriteAction: true },
    },
  });

  assert.equal(model.type, "SERVICE_REQUEST");
  assert.equal(model.status, "MISSING");
  assert.equal(model.statusLabel, "Eksik bilgi var");
  assert.equal(model.fields.find((field) => field.key === "headcount")?.sourceLabel, "Kullanıcı söyledi");
  assert.deepEqual(model.missing, ["dateOrFrequency"]);
  assert.equal(model.draftOnly, true);
  assert.equal(model.rawAddressPresent, false);
});

test("normalizes budget and room-cost drafts without exposing raw address or coordinates", () => {
  const budget = buildInteractiveDraftCardModel({
    role: "assistant",
    budgetDraft: {
      budgetAmountMinor: 4500000,
      currencyCode: "TRY",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      missingFields: [],
      formHandoff: { available: true, draftOnly: true, noWriteAction: true },
    },
  });
  const cost = buildInteractiveDraftCardModel({
    role: "assistant",
    roomCostConversationState: {
      subject: "ROOM_COST_DRAFT",
      draft: { amountMinor: 125000, address: "gizli adres", lat: 39.9, lng: 32.8 },
      confirmationRequired: true,
    },
  });

  assert.equal(budget.status, "READY");
  assert.equal(budget.type, "COMPANY_BUDGET");
  assert.equal(cost.type, "ROOM_COST");
  assert.equal(cost.rawAddressPresent, false);
  assert.equal(cost.fields.some((field) => /address|lat|lng/i.test(field.key)), false);
});

test("transfer prompt stays on the existing form handoff and cancel stays draft-only", () => {
  assert.match(draftCardActionPrompt("COMPLETE"), /eksik bilgileri göster/i);
  assert.match(draftCardActionPrompt("EDIT"), /taslağı düzenle/i);
  assert.match(draftCardActionPrompt("CANCEL"), /taslağı iptal et/i);
  assert.equal(draftCardActionPrompt("TRANSFER"), "");
});

test("projects the existing guided shift workflow without pretending a redirect is a form transfer", () => {
  const model = buildInteractiveDraftCardModel({
    role: "assistant",
    activeTopic: "CREATE_SHIFT",
    contextSummary: "Rehberli vardiya akışı",
    safeNextStep: "Rehberli akışı başlat",
    workflowModel: { id: "COMPANY_GUIDED_NEW_PLAN" },
    workflowStepReference: { label: "Şirket konumu" },
    formHandoff: null,
  });
  assert.equal(model.type, "CREATE_SHIFT");
  assert.equal(model.title, "Vardiya planı taslağı");
  assert.equal(model.status, "READY");
  assert.equal(model.handoff, null);
  assert.equal(model.noWriteAction, true);
});
