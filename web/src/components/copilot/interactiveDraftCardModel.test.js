import assert from "node:assert/strict";
import test from "node:test";
import { buildInteractiveDraftCardModel, draftCardActionPrompt, draftCardEditPrompt, editableDraftValue, personnelPreparationHandoff } from "./interactiveDraftCardModel.js";

test("shows Turkish editable values instead of internal draft enums", () => {
  assert.equal(editableDraftValue({ key: "direction", value: "round_trip" }), "Gidiş-dönüş");
  assert.equal(editableDraftValue({ key: "consentSignal", value: "kvkk-consent-present" }), "KVKK onayı mevcut");
  assert.match(draftCardEditPrompt({ fields: [{ key: "workStartTime" }] }, { workStartTime: "08:00" }), /işbaşı saati 08:00/u);
});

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

test("builds the canonical no-write demand handoff before a shift exists", () => {
  const model = buildInteractiveDraftCardModel({
    demandDraft: {
      demandTypeLabel: "Personel servis talebi",
      collectedFields: {
        headcount: { value: "35", source: "user" },
        dateOrFrequency: { value: "hafta içi", source: "extracted" },
      },
      missingFields: ["shiftRef", "location", "consentSignal"],
      authorizedScope: { role: "COMPANY", companyId: 7 },
    },
  });

  const handoff = personnelPreparationHandoff(model, "FILE");
  assert.deepEqual(handoff, {
    actionKind: "OPEN_COMPANY_DEMAND_FORM",
    draftOnly: true,
    noWriteAction: true,
    preferNewPlan: true,
    prefill: {
      headcount: "35",
      dateOrFrequency: "hafta içi",
      personnelPreparationMethod: "FILE",
    },
  });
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

test("ROOM quote-floor handoff card exposes canonical financial values", () => {
  const model = buildInteractiveDraftCardModel({
    formHandoff: {
      actionKind: "OPEN_ROOM_QUOTE_FLOOR_FORM",
      available: true,
      prefill: {
        manualBaselineOperationalCostMinor: 6500000,
        quoteFloorMinor: 8531250,
        quoteScenarioAmountMinor: null,
        targetContributionBps: 2000,
        riskReserveBps: 500,
        currencyCode: "TRY",
      },
    },
  });

  const values = Object.fromEntries(model.fields.map((field) => [field.key, field.value]));
  assert.equal(model.type, "ROOM_QUOTE_FLOOR");
  assert.equal(values.manualBaselineOperationalCostMinor, "6500000");
  assert.equal(values.quoteFloorMinor, "8531250");
  assert.equal(values.targetContributionBps, "2000");
  assert.equal(values.riskReserveBps, "500");
  assert.equal(model.missing.length, 0);
  assert.match(draftCardEditPrompt(model, { quoteFloorMinor: "90000" }), /Teklif tabanı: 90000 TL/u);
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
  assert.equal(model.status, "MISSING");
  assert.match(model.missing.join(" "), /yetkili form aktarımı/u);
  assert.equal(model.handoff, null);
  assert.equal(model.noWriteAction, true);
});

test("builds a Turkish card edit prompt from safe draft fields without persisting raw address data", () => {
  const model = buildInteractiveDraftCardModel({
    role: "assistant",
    demandDraft: {
      collectedFields: {
        headcount: { value: "35", source: "user" },
        location: { value: "Ankara → OSTİM", source: "extracted" },
        address: { value: "gizli adres", source: "user" },
      },
      missingFields: ["consentSignal"],
      authorizedScope: { role: "COMPANY", companyId: 7 },
    },
  });

  const prompt = draftCardEditPrompt(model, {
    headcount: "40",
    consentSignal: "KVKK onayım var",
    address: "gizli adres",
  });

  assert.equal(prompt, "Taslağı güncelle: 40 kişi olsun; KVKK onayım var");
  assert.doesNotMatch(prompt, /gizli adres/u);
});

test("redacts raw addresses from notes, descriptions, summaries, warnings and edit prompts", () => {
  const rawAddress = "Çınar Mahallesi Atatürk Caddesi No:12";
  const model = buildInteractiveDraftCardModel({
    demandDraft: {
      collectedFields: {
        notes: { value: `Toplanma notu: ${rawAddress}`, source: "user" },
        description: { value: `Personel listesi ${rawAddress} üzerinden hazırlandı`, source: "extracted" },
      },
      draftSummary: `Adres: ${rawAddress}`,
      missingFields: [],
      warnings: [`Konum: ${rawAddress} doğrulama bekliyor`],
      authorizedScope: { role: "COMPANY", companyId: 7 },
    },
  });

  const visible = JSON.stringify({
    fields: model.fields,
    summary: model.summary,
    warnings: model.warnings,
  });
  assert.equal(model.rawAddressPresent, true);
  assert.doesNotMatch(visible, /Çınar|Atatürk|No:12/u);
  assert.match(visible, /gizlendi/u);

  const prompt = draftCardEditPrompt(model, { notes: rawAddress });
  assert.doesNotMatch(prompt, /Çınar|Atatürk|No:12/u);
  assert.match(prompt, /gizlendi/u);
});

test("keeps an explicitly preparing draft truthful", () => {
  const model = buildInteractiveDraftCardModel({
    role: "assistant",
    demandDraft: {
      lifecycle: "PREPARING",
      collectedFields: { headcount: { value: "35", source: "user" } },
      missingFields: [],
      authorizedScope: { role: "COMPANY", companyId: 7 },
    },
  });

  assert.equal(model.status, "PREPARING");
  assert.equal(model.statusLabel, "Hazırlanıyor");
});

test("personnel card exposes real preparation and location review counts", () => {
  const model = buildInteractiveDraftCardModel({
    personelImportPreview: {
      fileName: "personel.csv",
      summary: {
        totalRows: 35,
        acceptedRows: 30,
        skippedRows: 5,
        needsReviewRows: 3,
        failedRows: 2,
        duplicateRows: 1,
        locationReadyRows: 27,
      },
      warnings: [],
      formHandoff: null,
    },
  });

  const values = Object.fromEntries(model.fields.map((field) => [field.key, field.value]));
  assert.equal(values.preparedRows, "30");
  assert.equal(values.totalRows, "35");
  assert.equal(values.locationReadyRows, "27");
  assert.equal(values.missingRows, "5");
  assert.equal(values.locationReviewRows, "3");
  assert.equal(values.invalidRows, "2");
  assert.equal(values.duplicateRows, "1");
});

test("service draft exposes all canonical personnel preparation methods before a shift exists", () => {
  const model = buildInteractiveDraftCardModel({
    demandDraft: {
      demandType: "PERSONEL_SERVICE",
      headcount: "35",
      draftOnly: true,
      noWriteAction: true,
      missingFields: ["direction"],
      formHandoff: {
        actionKind: "OPEN_COMPANY_DEMAND_FORM",
        available: true,
        draftOnly: true,
        noWriteAction: true,
        prefill: { headcount: "35" },
      },
    },
  });

  assert.equal(model.personnelPreparation.required, true);
  assert.deepEqual(
    model.personnelPreparation.methods.map((method) => method.key),
    ["FILE", "REGISTERED", "MANUAL"],
  );
  assert.equal(model.personnelPreparation.methods[0].label, "Excel / CSV yükle");
  assert.equal(model.personnelPreparation.draftOnly, true);
});

test("personnel card stays missing until location review is resolved", () => {
  const model = buildInteractiveDraftCardModel({
    personelImportPreview: {
      fileName: "personel.csv",
      summary: {
        totalRows: 1,
        acceptedRows: 1,
        skippedRows: 0,
        needsReviewRows: 1,
        locationReadyRows: 0,
        failedRows: 0,
        duplicateRows: 0,
      },
      warnings: ["Adres var, koordinat yok"],
      formHandoff: { available: true },
    },
  });

  assert.equal(model.status, "MISSING");
  assert.ok(model.missing.includes("konum doğrulaması"));
  assert.equal(model.fields.find((field) => field.key === "locationReadyRows")?.value, "0");
  assert.equal(model.fields.find((field) => field.key === "preparedRows")?.label, "Hazırlanan personel");
  assert.equal(model.fields.find((field) => field.key === "locationReadyRows")?.label, "Hazır personel");
  assert.equal(model.summary, "0/1 satır önizlemede hazır.");
});

test("personnel card exposes guarded form handoff after a complete preview", () => {
  const model = buildInteractiveDraftCardModel({
    personelImportPreview: {
      fileName: "personel.xlsx",
      summary: {
        totalRows: 2,
        acceptedRows: 2,
        skippedRows: 0,
        needsReviewRows: 0,
        locationReadyRows: 2,
        failedRows: 0,
        duplicateRows: 0,
      },
      warnings: [],
      formHandoff: null,
    },
  });

  assert.equal(model.status, "READY");
  assert.equal(model.missing.length, 0);
  assert.equal(model.handoff?.available, true);
  assert.equal(model.handoff?.draftOnly, true);
  assert.equal(model.handoff?.noWriteAction, true);
});

test("normalizes canonical structured drafts for shift, agreement and report owners", () => {
  const model = buildInteractiveDraftCardModel({
    structuredDraft: {
      type: "SHIFT",
      title: "Vardiya planı taslağı",
      lifecycle: "READY",
      authorizedScope: { role: "COMPANY", companyId: 7 },
      fields: {
        headcount: { value: "35", source: "user" },
        startTime: { value: "08:00", source: "extracted", label: "Başlangıç saati" },
        existingContractRef: { value: "207", source: "form" },
      },
      missingFields: [],
      formHandoff: { available: true, draftOnly: true, noWriteAction: true },
    },
  });

  assert.equal(model.type, "SHIFT");
  assert.equal(model.status, "READY");
  assert.equal(model.scope?.companyId, 7);
  assert.equal(model.fields.find((field) => field.key === "existingContractRef")?.sourceLabel, "Mevcut formdan");
  assert.equal(model.handoff?.available, true);
});

test("agreement parameter draft stays visibly incomplete until a canonical source shift exists", () => {
  const model = buildInteractiveDraftCardModel({
    structuredDraft: {
      type: "AGREEMENT_PARAMETERS",
      title: "Sözleşme parametreleri taslağı",
      lifecycle: "DRAFTING",
      authorizedScope: { role: "COMPANY", companyId: 7 },
      fields: {
        existingContractRef: { value: "9", source: "extracted" },
        effectiveDate: { value: "2026-12-01", source: "extracted" },
      },
      missingFields: ["yetkili kaynak vardiya"],
      formHandoff: { available: false, draftOnly: true, noWriteAction: true },
      draftOnly: true,
      noWriteAction: true,
    },
  });

  assert.equal(model.type, "AGREEMENT_PARAMETERS");
  assert.equal(model.status, "MISSING");
  assert.deepEqual(model.missing, ["yetkili kaynak vardiya"]);
  assert.equal(model.handoff?.available, false);
  assert.equal(model.noWriteAction, true);
});

test("structured draft redacts raw location data and keeps missing report filters truthful", () => {
  const model = buildInteractiveDraftCardModel({
    structuredDraft: {
      type: "REPORT_FILTER",
      title: "Rapor filtresi taslağı",
      lifecycle: "PREPARING",
      fields: {
        reportTab: { value: "Vardiyalar", source: "form" },
        rawAddress: { value: "gizli adres", source: "user" },
      },
      missingFields: ["filterValue"],
      warnings: ["Filtre değeri seçilmedi"],
      draftOnly: true,
      noWriteAction: true,
    },
  });

  assert.equal(model.type, "REPORT_FILTER");
  assert.equal(model.status, "MISSING");
  assert.deepEqual(model.missing, ["filterValue"]);
  assert.equal(model.fields.some((field) => /address/i.test(field.key)), false);
  assert.equal(model.rawAddressPresent, false);
});
