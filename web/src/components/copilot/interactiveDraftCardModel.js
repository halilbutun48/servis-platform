const SOURCE_LABELS = Object.freeze({
  user: "Kullanıcı söyledi",
  extracted: "Sorudan çıkarıldı",
  default: "Varsayılan",
  form: "Mevcut formdan",
});

const HIDDEN_KEYS = /(?:^|_)(?:raw)?address|lat(?:itude)?|lng|lon(?:gitude)?|coordinate|geocode|secret|token|password|cookie|tckn/i;

const EDITABLE_LABELS = Object.freeze({
  budgetAmountMinor: "Bütçe tutarı",
  periodStart: "Dönem başlangıcı",
  periodEnd: "Dönem bitişi",
  currencyCode: "Para birimi",
  periodHint: "Dönem",
  dateOrFrequency: "Tarih / sıklık",
  headcount: "Kişi sayısı",
  direction: "Yön",
  location: "Konum özeti",
  category: "Gider türü",
  amountMinor: "Tutar",
  demandTypeLabel: "Talep türü",
  description: "Açıklama",
  consentSignal: "KVKK onayı",
  existingContractRef: "Mevcut sözleşme",
  effectiveDate: "Yürürlük tarihi",
  warningThresholdBps: "Uyarı eşiği",
});

const EDITABLE_KEYS = new Set(Object.keys(EDITABLE_LABELS));

function safeText(value) {
  return String(value ?? "").trim();
}

function sourceLabel(source) {
  const key = safeText(source).toLowerCase();
  return SOURCE_LABELS[key] || "Hazırlanan değer";
}

function isObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function valueAndSource(value, key) {
  if (isObject(value) && Object.prototype.hasOwnProperty.call(value, "value")) {
    return { value: value.value, source: value.source || value.origin || "extracted", label: value.label || key };
  }
  return { value, source: "extracted", label: key };
}

function sanitizeFields(input) {
  const fields = [];
  let stripped = false;
  if (!isObject(input)) return { fields, stripped };
  Object.entries(input).forEach(([key, raw]) => {
    if (HIDDEN_KEYS.test(key)) {
      stripped = true;
      return;
    }
    const item = valueAndSource(raw, key);
    if (isObject(item.value) || Array.isArray(item.value)) return;
    const value = safeText(item.value);
    if (!value) return;
    fields.push({
      key,
      label: safeText(item.label) || key,
      value,
      source: safeText(item.source) || "extracted",
      sourceLabel: sourceLabel(item.source),
    });
  });
  return { fields, stripped };
}

function fieldMapFromDraft(draft) {
  if (isObject(draft?.collectedFields)) return draft.collectedFields;
  if (isObject(draft?.fields)) return draft.fields;
  const map = {};
  [
    "budgetAmountMinor", "currencyCode", "periodStart", "periodEnd", "periodHint",
    "headcount", "shiftCount", "category", "amountMinor", "direction", "dateOrFrequency",
    "demandTypeLabel", "description",
  ].forEach((key) => {
    if (draft?.[key] !== null && draft?.[key] !== undefined && draft?.[key] !== "") map[key] = draft[key];
  });
  return map;
}

function missingFor(draft) {
  return Array.isArray(draft?.missingFields) ? draft.missingFields.map((item) => safeText(item)).filter(Boolean) : [];
}

function modelForDraft({ draft, type, title, scope, handoff, warnings = [] }) {
  if (!draft) return null;
  const sanitized = sanitizeFields(fieldMapFromDraft(draft));
  const missing = missingFor(draft);
  const lifecycle = safeText(draft.lifecycle || draft.status || "").toUpperCase();
  const cancelled = draft.cancelled === true || lifecycle === "CANCELLED";
  const transferred = lifecycle === "TRANSFERRED" || draft.transferred === true;
  const saved = lifecycle === "SAVED" || draft.saved === true || draft.readbackVerified === true;
  const preparing = lifecycle === "PREPARING" || lifecycle === "DRAFTING";
  const status = cancelled ? "CANCELLED" : saved ? "SAVED" : transferred ? "TRANSFERRED" : missing.length ? "MISSING" : preparing ? "PREPARING" : "READY";
  const statusLabel = {
    CANCELLED: "İptal edildi",
    SAVED: "Form kaydı okundu",
    TRANSFERRED: "Forma aktarıldı; onay bekliyor",
    MISSING: "Eksik bilgi var",
    PREPARING: "Hazırlanıyor",
    READY: "Aktarıma hazır",
  }[status];
  return {
    id: safeText(draft.id || draft.draftId || `${type}:${scope?.companyId || scope?.roomId || "active"}`),
    type,
    title: title || "Sefer Abi taslağı",
    status,
    statusLabel,
    scope: isObject(scope) ? scope : null,
    fields: sanitized.fields,
    missing,
    warnings: [...(Array.isArray(warnings) ? warnings : []), ...(Array.isArray(draft.warnings) ? draft.warnings : [])].map(safeText).filter(Boolean),
    summary: safeText(draft.draftSummary || draft.nextSafeStep || "Taslak mevcut form sahibinin kontrolüne hazır."),
    handoff: isObject(handoff) ? handoff : null,
    draftOnly: draft.draftOnly !== false && draft.noWriteAction !== false,
    noWriteAction: draft.noWriteAction !== false,
    lifecycle: lifecycle || "PREPARING",
    rawAddressPresent: false,
    rawAddressStripped: sanitized.stripped,
  };
}

export function buildInteractiveDraftCardModel(input, context = {}) {
  const source = input && input.draftCard ? input.draftCard : input;
  if (!isObject(source)) return null;

  if (source.demandDraft) {
    const draft = source.demandDraft;
    return modelForDraft({
      draft,
      type: "SERVICE_REQUEST",
      title: draft.demandTypeLabel || "Servis talebi taslağı",
      scope: draft.authorizedScope || context.scope,
      handoff: source.formHandoff || draft.formHandoff,
      warnings: draft.safetyNotes,
    });
  }
  if (source.budgetDraft) {
    const draft = source.budgetDraft;
    return modelForDraft({
      draft,
      type: "COMPANY_BUDGET",
      title: "COMPANY bütçe taslağı",
      scope: draft.authorizedScope || context.scope,
      handoff: source.formHandoff || draft.formHandoff,
      warnings: draft.safetyNotes,
    });
  }
  if (source.roomCostConversationState) {
    const state = source.roomCostConversationState;
    const draft = state.draft && isObject(state.draft) ? state.draft : state;
    return modelForDraft({
      draft: { ...draft, missingFields: state.missingFields || draft.missingFields, draftOnly: true, noWriteAction: true },
      type: "ROOM_COST",
      title: "ROOM maliyet taslağı",
      scope: context.scope,
      handoff: source.formHandoff,
    });
  }
  if (source.formHandoff && ["OPEN_ROOM_QUOTE_FLOOR_FORM", "OPEN_ROOM_COST_FORM"].includes(safeText(source.formHandoff.actionKind).toUpperCase())) {
    const type = safeText(source.formHandoff.actionKind).toUpperCase() === "OPEN_ROOM_QUOTE_FLOOR_FORM" ? "ROOM_QUOTE_FLOOR" : "ROOM_COST";
    return modelForDraft({
      draft: { ...source.formHandoff.prefill, draftOnly: true, noWriteAction: true, missingFields: source.formHandoff.available ? [] : ["formHandoff"] },
      type,
      title: type === "ROOM_QUOTE_FLOOR" ? "ROOM teklif tabanı taslağı" : "ROOM maliyet taslağı",
      scope: context.scope,
      handoff: source.formHandoff,
    });
  }
  if (source.personelImportPreview) {
    const preview = source.personelImportPreview;
    const summary = preview.summary || {};
    return modelForDraft({
      draft: {
        draftOnly: true,
        noWriteAction: true,
        missingFields: Number(summary.acceptedRows || 0) < Number(summary.totalRows || 0) ? ["personel düzeltmesi"] : [],
        draftSummary: `${Number(summary.acceptedRows || 0)}/${Number(summary.totalRows || 0)} satır önizlemede hazır.`,
        fields: {
          dosya: { value: preview.fileName, source: "user", label: "Dosya" },
          hazırSatır: { value: `${Number(summary.acceptedRows || 0)}`, source: "extracted", label: "Hazır satır" },
          toplamSatır: { value: `${Number(summary.totalRows || 0)}`, source: "extracted", label: "Toplam satır" },
        },
      },
      type: "PERSONEL_IMPORT",
      title: "Personel dosyası hazırlığı",
      scope: context.scope,
      handoff: preview.formHandoff || null,
      warnings: Array.isArray(preview.warnings) ? preview.warnings.map((item) => item?.message || item) : [],
    });
  }
  const workflowIntent = safeText(source.workflowModel?.intent || source.semanticPlan?.workflowIntent || "").toUpperCase();
  const isShiftDraft = workflowIntent === "CREATE_SHIFT"
    || workflowIntent === "SHIFT"
    || safeText(source.activeTopic).toUpperCase() === "SHIFT"
    || safeText(source.activeTopic).toUpperCase() === "VARDİYA";
  if (source.workflowModel || source.semanticPlan?.workflowIntent || isShiftDraft) {
    const plan = source.semanticPlan || {};
    const step = source.workflowStepReference || plan.workflowStepReference || null;
    const availability = source.workflowDraftAvailability || plan.workflowDraftAvailability || null;
    const taskState = source.taskState || plan.taskState || null;
    const fields = {
      ...(step?.label ? { step: { value: step.label, source: "form", label: "Sıradaki adım" } } : {}),
      ...(source.safeNextStep ? { next: { value: source.safeNextStep, source: "form", label: "Güvenli sonraki adım" } } : {}),
      ...(availability?.count != null ? { availableDrafts: { value: String(availability.count), source: "form", label: "Uygun kayıtlı taslak" } } : {}),
      ...(taskState?.currentSurface?.label ? { surface: { value: taskState.currentSurface.label, source: "form", label: "Yetkili ekran" } } : {}),
    };
    return modelForDraft({
      draft: {
        fields,
        missingFields: source.workflowPreconditionBlocked ? ["workflowPrecondition"] : [],
        draftOnly: true,
        noWriteAction: true,
        draftSummary: source.contextSummary || source.safeNextStep || "Mevcut yetkili akış taslağı hazır.",
      },
      type: String(source.activeTopic || plan.activeTopic || "WORKFLOW").toUpperCase(),
      title: String(source.activeTopic || plan.activeTopic || "Sefer Abi hazırlığı").toLowerCase().includes("shift") || String(source.activeTopic || plan.activeTopic || "").toUpperCase().includes("VARDİYA")
        ? "Vardiya planı taslağı"
        : "Sefer Abi hazırlık taslağı",
      scope: source.scope || context.scope,
      handoff: source.formHandoff || null,
      warnings: source.roleBoundary ? [source.roleBoundary] : [],
    });
  }
  return null;
}

export function draftCardActionPrompt(action) {
  switch (safeText(action).toUpperCase()) {
    case "COMPLETE": return "Eksik bilgileri göster";
    case "EDIT": return "Taslağı düzenle";
    case "CANCEL": return "Taslağı iptal et";
    default: return "";
  }
}

export function draftCardEditPrompt(model, values) {
  if (!isObject(model) || !isObject(values)) return "";
  const allowed = new Set([
    ...(Array.isArray(model.fields) ? model.fields.map((field) => safeText(field?.key)) : []),
    ...(Array.isArray(model.missing) ? model.missing.map(safeText) : []),
  ]);
  const entries = Object.entries(values)
    .filter(([key, value]) => allowed.has(key) && EDITABLE_KEYS.has(key) && !HIDDEN_KEYS.test(key))
    .map(([key, value]) => [key, safeText(value).slice(0, 180)])
    .filter(([, value]) => value)
    .slice(0, 8);
  if (!entries.length) return "";
  const fragments = entries.map(([key, value]) => {
    if (key === "headcount") return `${value} kişi olsun`;
    if (key === "location") return `Konum: ${value}`;
    if (key === "consentSignal") return /^kvkk\b/iu.test(value) ? value : `KVKK ${value}`;
    if (key === "direction") {
      const normalized = value.toLowerCase();
      if (normalized.includes("round_trip") || normalized.includes("gidiş dönüş") || normalized.includes("gidis donus")) return "sabah-akşam gidiş dönüş";
      if (normalized.includes("inbound") || normalized.includes("sadece sabah")) return "sadece sabah gidişi";
      if (normalized.includes("outbound") || normalized.includes("sadece akşam")) return "sadece akşam dönüşü";
    }
    if (key === "effectiveDate") return `yürürlük tarihi ${value}`;
    if (key === "existingContractRef") return `mevcut sözleşme #${value}`;
    if (key === "dateOrFrequency") return `servis ${value}`;
    return `${EDITABLE_LABELS[key]}: ${value}`;
  });
  return `Taslağı güncelle: ${fragments.join("; ")}`;
}

