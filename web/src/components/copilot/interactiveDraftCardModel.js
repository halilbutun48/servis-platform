import { redactCopilotText } from "../../utils/copilotSharedState.js";

const SOURCE_LABELS = Object.freeze({
  user: "Kullanıcı söyledi",
  extracted: "Sorudan çıkarıldı",
  default: "Varsayılan",
  form: "Mevcut formdan",
});

const EDITABLE_VALUE_LABELS = Object.freeze({
  direction: Object.freeze({
    round_trip: "Gidiş-dönüş",
    one_way: "Tek yön",
    pickup: "Toplama",
    dropoff: "Dağıtım",
  }),
  consentSignal: Object.freeze({
    "kvkk-consent-present": "KVKK onayı mevcut",
  }),
  serviceType: Object.freeze({
    "PERSONEL SERVIS TALEBI": "Personel servisi",
  }),
});

const HIDDEN_KEYS = /(?:^|_)(?:raw)?address|lat(?:itude)?|lng|lon(?:gitude)?|coordinate|geocode|secret|token|password|cookie|tckn/i;

const EDITABLE_LABELS = Object.freeze({
  budgetAmountMinor: "Bütçe tutarı",
  manualBaselineOperationalCostMinor: "Maliyet tabanı",
  quoteFloorMinor: "Teklif tabanı",
  quoteScenarioAmountMinor: "Senaryo teklifi",
  targetContributionBps: "Hedef katkı",
  riskReserveBps: "Risk rezervi",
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
  reportTab: "Rapor sekmesi",
  filterValue: "Filtre değeri",
  reportStatus: "Rapor durumu",
  selectedRecord: "Seçili kayıt",
  shiftCount: "Vardiya sayısı",
  stopCount: "Durak sayısı",
  personnelCount: "Personel sayısı",
  startTime: "Başlangıç saati",
  endTime: "Bitiş saati",
  workStartTime: "İşbaşı saati",
  workEndTime: "İşten çıkış saati",
  route: "Rota",
  capacity: "Kapasite",
  notes: "Not",
});

const EDITABLE_KEYS = new Set(Object.keys(EDITABLE_LABELS));

const CANONICAL_PERSONNEL_PREPARATION_METHODS = Object.freeze([
  Object.freeze({
    key: "FILE",
    label: "Excel / CSV yükle",
    description: "Mevcut personel import önizlemesi ve satır kontrolü",
  }),
  Object.freeze({
    key: "REGISTERED",
    label: "Kayıtlı personelden seç",
    description: "Yetkili şirket kayıtlarından seç ve listeye ekle",
  }),
  Object.freeze({
    key: "MANUAL",
    label: "Elle personel ekle",
    description: "Ad, konum ve doğrulama alanlarını tek tek tamamla",
  }),
]);

function safeText(value) {
  return String(value ?? "").trim();
}

export function editableDraftValue(field) {
  if (!field) return "";
  const key = safeText(field.key);
  if (["budgetAmountMinor", "manualBaselineOperationalCostMinor", "quoteFloorMinor", "quoteScenarioAmountMinor"].includes(key)) {
    const amountMinor = Number(field.value);
    if (Number.isSafeInteger(amountMinor)) return String(amountMinor / 100);
  }
  if (["targetContributionBps", "riskReserveBps"].includes(key)) {
    const basisPoints = Number(field.value);
    if (Number.isSafeInteger(basisPoints)) return String(basisPoints / 100);
  }
  return EDITABLE_VALUE_LABELS[key]?.[field.value] || safeText(field.value);
}

function redactAddressText(value) {
  const text = safeText(value);
  if (!text) return "";
  const addressLike = /(?:\badres\b|\bmah(?:allesi)?\.?\b|\bsok(?:ak|ağı)?\.?\b|\bcad(?:de|desi)?\.?\b|\bbulvar(?:ı)?\.?\b|\bno\s*[:#-]?\s*\d+)/iu;
  return addressLike.test(text) ? "Konum ayrıntısı gizlendi" : text;
}

function sanitizeFreeText(value) {
  const text = safeText(value);
  if (!text) return { value: "", stripped: false };
  const sharedRedaction = redactCopilotText(text);
  const valueAfterRedaction = sharedRedaction === text ? redactAddressText(text) : sharedRedaction;
  return {
    value: valueAfterRedaction,
    stripped: valueAfterRedaction !== text,
  };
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
  let rawAddressDetected = false;
  if (!isObject(input)) return { fields, stripped };
  Object.entries(input).forEach(([key, raw]) => {
    if (HIDDEN_KEYS.test(key)) {
      stripped = true;
      return;
    }
    const item = valueAndSource(raw, key);
    if (isObject(item.value) || Array.isArray(item.value)) return;
    const sanitizedValue = sanitizeFreeText(item.value);
    const value = sanitizedValue.value;
    if (!value) return;
    if (sanitizedValue.stripped) {
      stripped = true;
      rawAddressDetected = true;
    }
    fields.push({
      key,
      label: safeText(item.label) || key,
      value,
      source: safeText(item.source) || "extracted",
      sourceLabel: sourceLabel(item.source),
    });
  });
  return { fields, stripped, rawAddressDetected };
}

function fieldMapFromDraft(draft) {
  if (isObject(draft?.collectedFields)) return draft.collectedFields;
  if (isObject(draft?.fields)) return draft.fields;
  if (Array.isArray(draft?.fields)) {
    return Object.fromEntries(draft.fields
      .filter((field) => safeText(field?.key))
      .map((field) => [field.key, {
        value: field.value,
        source: field.source || field.origin || "extracted",
        label: field.label || field.key,
      }]));
  }
  const map = {};
  [
    "budgetAmountMinor", "manualBaselineOperationalCostMinor", "quoteFloorMinor", "quoteScenarioAmountMinor",
    "targetContributionBps", "riskReserveBps", "currencyCode", "periodStart", "periodEnd", "periodHint",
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

function personnelPreparationForDraft(draft) {
  const explicit = isObject(draft?.personnelPreparation) ? draft.personnelPreparation : null;
  const demandType = safeText(draft?.demandType || draft?.demandTypeLabel).toUpperCase();
  const headcount = Number(draft?.headcount ?? draft?.collectedFields?.headcount ?? 0);
  const applies = explicit?.required === true
    || demandType.includes("PERSONEL")
    || demandType.includes("SERVICE") && Number.isFinite(headcount) && headcount > 0;
  if (!applies) return null;

  const methods = (Array.isArray(explicit?.methods) ? explicit.methods : CANONICAL_PERSONNEL_PREPARATION_METHODS)
    .map((method) => ({
      key: safeText(method?.key).toUpperCase(),
      label: safeText(method?.label),
      description: safeText(method?.description),
    }))
    .filter((method) => method.key && method.label)
    .filter((method, index, list) => list.findIndex((candidate) => candidate.key === method.key) === index);

  return {
    required: true,
    draftOnly: true,
    noWriteAction: true,
    owner: "CANONICAL_PLANNING_CENTER",
    methods: methods.length ? methods : CANONICAL_PERSONNEL_PREPARATION_METHODS.map((method) => ({ ...method })),
  };
}

export function personnelPreparationHandoff(model, method) {
  if (!isObject(model)) return null;
  const preparationMethod = safeText(method?.key || method).toUpperCase();
  if (!['FILE', 'REGISTERED', 'MANUAL'].includes(preparationMethod)) return null;
  const fields = Array.isArray(model.fields) ? model.fields : [];
  const prefill = {};
  for (const key of ['location', 'headcount', 'direction', 'dateOrFrequency', 'shiftRef', 'note', 'consentSignal', 'workStartTime', 'workEndTime']) {
    const field = fields.find((item) => item?.key === key);
    const value = field?.value;
    if (value !== undefined && value !== null && String(value).trim()) prefill[key] = String(value).trim();
  }
  return {
    actionKind: 'OPEN_COMPANY_DEMAND_FORM',
    draftOnly: true,
    noWriteAction: true,
    preferNewPlan: true,
    prefill: {
      ...prefill,
      personnelPreparationMethod: preparationMethod,
    },
  };
}

function modelForDraft({ draft, type, title, scope, handoff, warnings = [], personnelPreparation = null }) {
  if (!draft) return null;
  const sanitized = sanitizeFields(fieldMapFromDraft(draft));
  const sanitizedSummary = sanitizeFreeText(draft.draftSummary || draft.nextSafeStep || "Taslak mevcut form sahibinin kontrolüne hazır.");
  const sourceWarnings = [...(Array.isArray(warnings) ? warnings : []), ...(Array.isArray(draft.warnings) ? draft.warnings : [])];
  const sanitizedWarningsWithMeta = sourceWarnings.map((warning) => sanitizeFreeText(warning));
  const sanitizedWarnings = sanitizedWarningsWithMeta.map((warning) => warning.value).map(safeText).filter(Boolean);
  const warningAddressDetected = sanitizedWarningsWithMeta.some((warning) => warning.stripped);
  const rawAddressPresent = sanitized.rawAddressDetected || sanitizedSummary.stripped || warningAddressDetected;
  const missing = missingFor(draft);
  const lifecycle = safeText(draft.lifecycle || draft.status || "").toUpperCase();
  const cancelled = draft.cancelled === true || lifecycle === "CANCELLED";
  const transferred = lifecycle === "TRANSFERRED" || draft.transferred === true;
  const saved = lifecycle === "SAVED" || draft.saved === true || draft.readbackVerified === true;
  const preparing = lifecycle === "PREPARING" || lifecycle === "DRAFTING";
  const requiresAuthorizedHandoff = draft.draftOnly !== false || draft.noWriteAction !== false;
  const handoffMissing = !preparing && requiresAuthorizedHandoff && !handoff?.available && !transferred && !saved;
  const effectiveMissing = handoffMissing ? [...missing, "yetkili form aktarımı"] : missing;
  const status = cancelled ? "CANCELLED" : saved ? "SAVED" : transferred ? "TRANSFERRED" : effectiveMissing.length ? "MISSING" : preparing ? "PREPARING" : "READY";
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
    missing: effectiveMissing,
    warnings: sanitizedWarnings,
    summary: sanitizedSummary.value,
    handoff: isObject(handoff) ? handoff : null,
    draftOnly: draft.draftOnly !== false && draft.noWriteAction !== false,
    noWriteAction: draft.noWriteAction !== false,
    lifecycle: lifecycle || "PREPARING",
    rawAddressPresent,
    rawAddressStripped: sanitized.stripped || sanitizedSummary.stripped || warningAddressDetected || handoffMissing,
    personnelPreparation: personnelPreparation || personnelPreparationForDraft(draft),
  };
}

export function buildInteractiveDraftCardModel(input, context = {}) {
  const source = input && input.draftCard ? input.draftCard : input;
  if (!isObject(source)) return null;

  if (source.structuredDraft) {
    const draft = source.structuredDraft;
    return modelForDraft({
      draft,
      type: safeText(draft.type || draft.kind || "STRUCTURED_DRAFT").toUpperCase(),
      title: draft.title || "Sefer Abi taslağı",
      scope: draft.authorizedScope || source.scope || context.scope,
      handoff: draft.formHandoff || source.formHandoff,
      warnings: draft.warnings,
      personnelPreparation: draft.personnelPreparation,
    });
  }

  if (source.demandDraft) {
    const draft = source.demandDraft;
    return modelForDraft({
      draft,
      type: "SERVICE_REQUEST",
      title: draft.demandTypeLabel || "Servis talebi taslağı",
      scope: draft.authorizedScope || context.scope,
      handoff: source.formHandoff || draft.formHandoff,
      warnings: draft.safetyNotes,
      personnelPreparation: draft.personnelPreparation,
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
    const totalRows = Number(summary.totalRows || 0);
    const acceptedRows = Number(summary.acceptedRows || 0);
    const skippedRows = Number(summary.skippedRows || Math.max(0, totalRows - acceptedRows));
    const needsReviewRows = Number(summary.needsReviewRows || 0);
    const failedRows = Number(summary.failedRows || skippedRows);
    const duplicateRows = Number(summary.duplicateRows || 0);
    const locationReadyRows = Number(summary.locationReadyRows || Math.max(0, acceptedRows - needsReviewRows));
    const readyRows = Math.max(0, Math.min(acceptedRows, locationReadyRows));
    const missingFields = [
      ...(acceptedRows < totalRows ? ["personel düzeltmesi"] : []),
      ...(needsReviewRows > 0 ? ["konum doğrulaması"] : []),
      ...(duplicateRows > 0 ? ["mükerrer satır kontrolü"] : []),
    ];
    return modelForDraft({
      draft: {
        draftOnly: true,
        noWriteAction: true,
        missingFields,
        draftSummary: `${readyRows}/${totalRows} satır önizlemede hazır.`,
        fields: {
          dosya: { value: preview.fileName, source: "user", label: "Dosya" },
          preparedRows: { value: `${acceptedRows}`, source: "extracted", label: "Hazırlanan personel" },
          totalRows: { value: `${totalRows}`, source: "extracted", label: "Toplam personel" },
          locationReadyRows: { value: `${readyRows}`, source: "extracted", label: "Hazır personel" },
          ...(skippedRows > 0 ? { missingRows: { value: `${skippedRows}`, source: "extracted", label: "Eksik / atlanan satır" } } : {}),
          ...(needsReviewRows > 0 ? { locationReviewRows: { value: `${needsReviewRows}`, source: "extracted", label: "Konum incelemesi" } } : {}),
          ...(failedRows > 0 ? { invalidRows: { value: `${failedRows}`, source: "extracted", label: "Geçersiz satır" } } : {}),
          ...(duplicateRows > 0 ? { duplicateRows: { value: `${duplicateRows}`, source: "extracted", label: "Mükerrer satır" } } : {}),
        },
      },
      type: "PERSONEL_IMPORT",
      title: "Personel dosyası hazırlığı",
      scope: context.scope,
      // The preview card is the user-controlled handoff boundary.  It must be
      // able to offer "Forma aktar" after validation, before the transient
      // handoff is written.  The drawer still performs the actual guarded,
      // draft-only handoff on that action; this marker does not write data.
      handoff: preview.formHandoff || {
        available: true,
        actionKind: "PERSONEL_IMPORT_TO_EXISTING_FORM",
        draftOnly: true,
        noWriteAction: true,
      },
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
    .filter(([key]) => allowed.has(key) && EDITABLE_KEYS.has(key) && !HIDDEN_KEYS.test(key))
    .map(([key, value]) => [key, sanitizeFreeText(value).value.slice(0, 180)])
    .filter(([, value]) => value)
    .slice(0, 8);
  if (!entries.length) return "";
  const fragments = entries.map(([key, value]) => {
    if (key === "headcount") return `${value} kişi olsun`;
    if (["budgetAmountMinor", "manualBaselineOperationalCostMinor", "quoteFloorMinor", "quoteScenarioAmountMinor"].includes(key)) return `${EDITABLE_LABELS[key]}: ${value} TL`;
    if (["targetContributionBps", "riskReserveBps"].includes(key)) return `${EDITABLE_LABELS[key]}: %${value}`;
    if (key === "location") return `Konum: ${redactAddressText(value)}`;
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
    if (key === "workStartTime") return `işbaşı saati ${value}`;
    if (key === "workEndTime") return `işten çıkış saati ${value}`;
    return `${EDITABLE_LABELS[key]}: ${value}`;
  });
  return `Taslağı güncelle: ${fragments.join("; ")}`;
}

