import { useMemo, useState } from "react";
import { draftCardEditPrompt, editableDraftValue } from "./interactiveDraftCardModel.js";

const FIELD_LABELS = Object.freeze({
  budgetAmountMinor: "Bütçe tutarı",
  manualBaselineOperationalCostMinor: "Maliyet tabanı",
  quoteFloorMinor: "Teklif tabanı",
  quoteScenarioAmountMinor: "Senaryo teklifi",
  targetContributionBps: "Hedef katkı",
  riskReserveBps: "Risk rezervi",
  periodStart: "Dönem başlangıcı",
  periodEnd: "Dönem bitişi",
  currencyCode: "Para birimi",
  dateOrFrequency: "Tarih / sıklık",
  periodHint: "Dönem özeti",
  headcount: "Kişi sayısı",
  direction: "Yön",
  location: "Konum özeti",
  category: "Gider türü",
  amountMinor: "Tutar",
  dosya: "Dosya",
  hazırSatır: "Hazır satır",
  toplamSatır: "Toplam satır",
  preparedRows: "Hazırlanan personel",
  totalRows: "Toplam personel",
  locationReadyRows: "Konumu hazır personel",
  missingRows: "Eksik / atlanan satır",
  locationReviewRows: "Konum incelemesi",
  invalidRows: "Geçersiz satır",
  duplicateRows: "Mükerrer satır",
  consentSignal: "KVKK onayı",
  existingContractRef: "Mevcut sözleşme",
  effectiveDate: "Yürürlük tarihi",
  description: "Açıklama",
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
  requesterRole: "Talebi hazırlayan",
  organization: "Yetkili kuruluş",
  serviceType: "Hizmet türü",
});

const EDITABLE_KEYS = new Set([
  "budgetAmountMinor", "manualBaselineOperationalCostMinor", "quoteFloorMinor", "quoteScenarioAmountMinor",
  "targetContributionBps", "riskReserveBps", "periodStart", "periodEnd", "currencyCode", "periodHint",
  "dateOrFrequency", "headcount", "direction", "location", "category", "amountMinor",
  "demandTypeLabel", "description", "consentSignal", "existingContractRef", "effectiveDate",
  "warningThresholdBps", "reportTab", "filterValue", "reportStatus", "selectedRecord",
  "shiftCount", "stopCount", "personnelCount", "startTime", "endTime", "workStartTime", "workEndTime", "route", "capacity", "notes",
]);

function labelFor(field) {
  return FIELD_LABELS[field?.key] || field?.label || field?.key || "Bilgi";
}

function valueFor(field) {
  if (!field) return "";
  if (field.key === "requesterRole" && field.value === "[REDACTED]") return "Yetkili kullanıcı";
  if (["budgetAmountMinor", "manualBaselineOperationalCostMinor", "quoteFloorMinor", "quoteScenarioAmountMinor"].includes(field.key)) {
    const amountMinor = Number(field.value);
    if (Number.isSafeInteger(amountMinor)) return `${(amountMinor / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
  }
  if (["targetContributionBps", "riskReserveBps"].includes(field.key)) {
    const basisPoints = Number(field.value);
    if (Number.isSafeInteger(basisPoints)) return `${(basisPoints / 100).toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`;
  }
  return editableDraftValue(field);
}

function scopeText(scope) {
  if (!scope || typeof scope !== "object") return "Mevcut yetkili ekran bağlamı";
  const role = String(scope.role || "").trim();
  const tenant = scope.companyId || scope.roomId || scope.organizationId;
  return tenant ? `${role || "Yetkili"} bağlamı · kayıt kapsamı doğrulandı` : `${role || "Yetkili"} bağlamı`;
}

export default function InteractiveDraftCard({ model, onAction }) {
  const currentModel = model || { id: "", status: "CANCELLED", lifecycle: "", fields: [], missing: [] };
  const editableFields = useMemo(() => {
    const known = new Map();
    (Array.isArray(currentModel.fields) ? currentModel.fields : []).forEach((field) => {
      if (EDITABLE_KEYS.has(field?.key)) known.set(field.key, field);
    });
    (Array.isArray(currentModel.missing) ? currentModel.missing : []).forEach((key) => {
      if (EDITABLE_KEYS.has(key) && !known.has(key)) {
        known.set(key, { key, label: FIELD_LABELS[key] || key, value: "", sourceLabel: "Eksik zorunlu bilgi" });
      }
    });
    return Array.from(known.values());
  }, [currentModel.fields, currentModel.missing]);
  const initialValues = useMemo(() => Object.fromEntries(editableFields.map((field) => [field.key, editableDraftValue(field)])), [editableFields]);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState(initialValues);

  if (!model) return null;

  const canTransfer = model.status !== "CANCELLED"
    && model.status !== "SAVED"
    && model.missing.length === 0
    && model.handoff?.available === true;
  const send = (kind, payload = null) => onAction?.({ kind, model, ...(payload ? { method: payload } : {}) });
  const beginEditing = () => {
    if (editableFields.length) {
      setValues(initialValues);
      setEditing(true);
      return;
    }
    send("COMPLETE");
  };
  const saveEditing = () => {
    const prompt = draftCardEditPrompt(model, values);
    if (!prompt) return;
    onAction?.({ kind: "EDIT_VALUES", model, values, prompt });
    setEditing(false);
  };

  return (
    <section className="copilotInteractiveDraftCard" data-testid="copilot-interactive-draft-card" aria-label={`${model.title} taslak kartı`}>
      <div className="copilotInteractiveDraftCardHead">
        <div>
          <div className="copilotInteractiveDraftCardEyebrow">Yapılandırılmış taslak</div>
          <h3>{model.title}</h3>
        </div>
        <span className={`copilotInteractiveDraftStatus copilotInteractiveDraftStatus--${model.status.toLowerCase()}`}>{model.statusLabel}</span>
      </div>
      <div className="copilotInteractiveDraftScope">Yetkili bağlam: {scopeText(model.scope)}</div>

      {model.summary ? <p className="copilotInteractiveDraftSummary">{model.summary}</p> : null}

      {model.personnelPreparation?.required && Array.isArray(model.personnelPreparation.methods) ? (
        <div className="copilotInteractiveDraftPersonnelMethods" data-testid="copilot-personnel-preparation-methods">
          <div className="copilotInteractiveDraftPersonnelMethodsTitle">Personeli bu taslağa nasıl eklemek istersin?</div>
          <div className="copilotInteractiveDraftPersonnelMethodsHint">
            Bu seçim yalnız mevcut Planlama Merkezi formuna taşınır; vardiya veya iş kaydı kendiliğinden oluşturulmaz.
          </div>
          <div className="copilotInteractiveDraftActions">
            {model.personnelPreparation.methods.map((method) => (
              <button
                key={method.key}
                type="button"
                className="btn sm copilotToolBtn"
                data-personnel-preparation-method={method.key}
                disabled={model.status === "CANCELLED" || model.status === "SAVED"}
                title={method.description || undefined}
                onClick={() => send("PERSONNEL_METHOD", method)}
              >
                {method.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {model.fields.length ? (
        <div className="copilotInteractiveDraftFields" aria-label="Hazırlanan değerler">
          {model.fields.map((field) => (
            <div key={field.key} className="copilotInteractiveDraftField">
              <span>{labelFor(field)}</span>
              <strong>{valueFor(field)}</strong>
              <small>{field.sourceLabel}</small>
            </div>
          ))}
        </div>
      ) : null}

      {editing ? (
        <div className="copilotInteractiveDraftEditor" data-testid="copilot-draft-editor" aria-label="Taslak alanlarını düzenle">
          <div className="copilotInteractiveDraftEditorHint">Değişiklikler yalnız bu taslağı günceller. Forma aktarım ve iş kaydı ayrı adımdır.</div>
          {editableFields.map((field) => (
            <label key={field.key} className="copilotInteractiveDraftEditField">
              <span>{FIELD_LABELS[field.key] || field.label || field.key}</span>
              <input
                type="text"
                value={values[field.key] || ""}
                aria-label={`Taslak alanı ${FIELD_LABELS[field.key] || field.label || field.key}`}
                placeholder={field.key === "location" ? "Konum özeti; sokak adresi yazma" : "Değer girin"}
                onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
              />
            </label>
          ))}
          <div className="copilotInteractiveDraftEditorActions">
            <button type="button" className="btn sm copilotToolBtn copilotInteractiveDraftPrimary" onClick={saveEditing} disabled={!draftCardEditPrompt(model, values)}>
              Değişiklikleri uygula
            </button>
            <button type="button" className="btn sm copilotToolBtn" onClick={() => { setEditing(false); setValues(initialValues); }}>
              Vazgeç
            </button>
          </div>
        </div>
      ) : null}

      {model.missing.length ? (
        <div className="copilotInteractiveDraftNotice copilotInteractiveDraftNotice--warning" role="status">
          <strong>Eksik zorunlu bilgi:</strong> {model.missing.map((item) => FIELD_LABELS[item] || item).join(", ")}
        </div>
      ) : null}
      {model.warnings.length ? (
        <div className="copilotInteractiveDraftNotice" role="status">
          <strong>Kontrol notu:</strong> {model.warnings.slice(0, 3).join(" • ")}
        </div>
      ) : null}
      {model.draftOnly ? <div className="copilotInteractiveDraftNoWrite">Bu kart yalnızca hazırlık ve önizlemedir; açık form onayı olmadan iş kaydı oluşturulmaz.</div> : null}

      <div className="copilotInteractiveDraftActions">
        <button type="button" className="btn sm copilotToolBtn" disabled={editing || model.status === "CANCELLED" || model.status === "SAVED"} onClick={beginEditing}>
          Bilgileri tamamla
        </button>
        <button type="button" className="btn sm copilotToolBtn" disabled={editing || model.status === "CANCELLED" || model.status === "SAVED"} onClick={beginEditing}>
          Düzenle
        </button>
        <button type="button" className="btn sm copilotToolBtn copilotInteractiveDraftPrimary" disabled={editing || !canTransfer} onClick={() => send("TRANSFER")}>
          Forma aktar
        </button>
        <button type="button" className="btn sm copilotToolBtn" disabled={model.status === "CANCELLED" || model.status === "SAVED"} onClick={() => send("CANCEL")}>
          Taslağı iptal et
        </button>
      </div>
    </section>
  );
}

