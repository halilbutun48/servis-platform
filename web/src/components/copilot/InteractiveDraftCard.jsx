
const FIELD_LABELS = Object.freeze({
  budgetAmountMinor: "Bütçe tutarı",
  periodStart: "Dönem başlangıcı",
  periodEnd: "Dönem bitişi",
  currencyCode: "Para birimi",
  dateOrFrequency: "Tarih / sıklık",
  headcount: "Kişi sayısı",
  direction: "Yön",
  location: "Konum özeti",
  category: "Gider türü",
  amountMinor: "Tutar",
  dosya: "Dosya",
  hazırSatır: "Hazır satır",
  toplamSatır: "Toplam satır",
});

function labelFor(field) {
  return FIELD_LABELS[field?.key] || field?.label || field?.key || "Bilgi";
}

function scopeText(scope) {
  if (!scope || typeof scope !== "object") return "Mevcut yetkili ekran bağlamı";
  const role = String(scope.role || "").trim();
  const tenant = scope.companyId || scope.roomId || scope.organizationId;
  return tenant ? `${role || "Yetkili"} bağlamı · kayıt kapsamı doğrulandı` : `${role || "Yetkili"} bağlamı`;
}

export default function InteractiveDraftCard({ model, onAction }) {
  if (!model) return null;
  const canTransfer = model.status !== "CANCELLED"
    && model.status !== "SAVED"
    && model.missing.length === 0
    && model.handoff?.available === true;
  const send = (kind) => onAction?.({ kind, model });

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

      {model.fields.length ? (
        <div className="copilotInteractiveDraftFields" aria-label="Hazırlanan değerler">
          {model.fields.map((field) => (
            <div key={field.key} className="copilotInteractiveDraftField">
              <span>{labelFor(field)}</span>
              <strong>{field.value}</strong>
              <small>{field.sourceLabel}</small>
            </div>
          ))}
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
        <button type="button" className="btn sm copilotToolBtn" disabled={model.status === "CANCELLED" || model.status === "SAVED"} onClick={() => send("COMPLETE")}>
          Bilgileri tamamla
        </button>
        <button type="button" className="btn sm copilotToolBtn" disabled={model.status === "CANCELLED" || model.status === "SAVED"} onClick={() => send("EDIT")}>
          Düzenle
        </button>
        <button type="button" className="btn sm copilotToolBtn copilotInteractiveDraftPrimary" disabled={!canTransfer} onClick={() => send("TRANSFER")}>
          Forma aktar
        </button>
        <button type="button" className="btn sm copilotToolBtn" disabled={model.status === "CANCELLED" || model.status === "SAVED"} onClick={() => send("CANCEL")}>
          Taslağı iptal et
        </button>
      </div>
    </section>
  );
}

