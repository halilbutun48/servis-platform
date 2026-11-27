import { useCallback, useEffect, useState } from "react";
import { getTotpStatus, setupTotp, enableTotp, verifyTotp, getPasskeySessionStepUpOptions, verifyPasskeySessionStepUp } from "../../api";
import { useSession } from "../../state/session";
import { getStepUpProvider, isStepUpEnabled, isTotpStepUpEnabled } from "../../utils/stepUp";
import { startPasskeyAuthentication } from "../../utils/passkey";
import { financeUserFacingError, financeUserFacingText } from "./financeUserFacingLabels.js";

export default function TotpStepUpCard() {
  const { token, me, setToken } = useSession();
  const role = String(me?.role || "");
  const provider = getStepUpProvider();
  const providerReady = provider === "totp" ? isTotpStepUpEnabled() : false;
  const shouldShow = isStepUpEnabled() && provider !== "none" && (role === "ROOM" || role === "SUPER_ADMIN" || role === "COMPANY");
  const [busy, setBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  const refreshStatus = useCallback(async () => {
    if (!token || !shouldShow) return;
    try {
      const r = await getTotpStatus(token);
      setStatus(r);
      setErr("");
    } catch (e) {
      setErr(financeUserFacingError(e, "Güvenlik durumu şu anda okunamıyor."));
    }
  }, [shouldShow, token]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  if (!token || !shouldShow) return null;

  const statusProvider = String(status?.provider || provider || "");
  const statusProviderReady = typeof status?.providerReady === "boolean" ? status.providerReady : providerReady;
  const passkeyAvailable = status?.passkeyStepUpEnabled === true;
  const providerMessage = financeUserFacingText(status?.providerMessage, "");
  const isSmsProvider = statusProvider === "sms";

  if (provider !== "none" && !statusProviderReady && !passkeyAvailable) {
    return (
      <div className="card" style={{ marginBottom: 12, borderColor: "#8a6d1f" }}>
        <div className="title">Güvenlik — {isSmsProvider ? "Telefon doğrulaması" : "Ek güvenlik doğrulaması"}</div>
        <div className="muted" style={{ marginTop: 6 }}>
          {providerMessage || (isSmsProvider
            ? "Telefonla doğrulama henüz bağlanmadı. Bu ortamda ek doğrulama açık ancak telefon doğrulaması hazır değil."
            : "Ek güvenlik doğrulaması henüz bağlanmadı.")}
        </div>
      </div>
    );
  }

  if (!status?.required) return null;

  async function onSetup() {
    setBusy(true);
    setErr("");
    try {
      const r = await setupTotp(token);
      setSetupData(r);
      await refreshStatus();
    } catch (e) {
      setErr(financeUserFacingError(e, "Kurulum başlatılamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function onEnable() {
    setBusy(true);
    setErr("");
    try {
      await enableTotp(token, code);
      setSetupData(null);
      setCode("");
      await refreshStatus();
    } catch (e) {
      setErr(financeUserFacingError(e, "Kurulum doğrulanamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function onVerify() {
    setBusy(true);
    setErr("");
    try {
      const r = await verifyTotp(token, code);
      if (r?.token) setToken(r.token);
      setCode("");
      await refreshStatus();
    } catch (e) {
      setErr(financeUserFacingError(e, "Ek doğrulama tamamlanamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function onPasskeyVerify() {
    setPasskeyBusy(true);
    setErr("");
    try {
      const options = await getPasskeySessionStepUpOptions(token);
      const response = await startPasskeyAuthentication(options);
      const result = await verifyPasskeySessionStepUp({ challengeId: options.challengeId, response, token });
      if (result?.token) setToken(result.token);
      await refreshStatus();
    } catch (e) {
      setErr(financeUserFacingError(e, "Passkey doğrulaması tamamlanamadı."));
    } finally {
      setPasskeyBusy(false);
    }
  }

  const enabled = !!status?.enabled;
  const steppedUp = !!status?.stepUpSatisfied;
  const needsSetup = !enabled;
  const providerLabel = isSmsProvider ? "Telefon doğrulaması" : "Ek güvenlik doğrulaması";

  return (
    <div className="card" style={{ marginBottom: 12, borderColor: steppedUp ? "#1f7a1f" : "#8a6d1f" }}>
      <div className="title">Güvenlik — {providerLabel}</div>
      <div className="muted" style={{ marginTop: 6 }}>
        {steppedUp
          ? status?.stepUpMethod === "passkey"
            ? "Passkey doğrulaması aktif. Kritik işlem yetkileri için işlem bağlı doğrulama ayrıca istenir."
            : "Ek doğrulama aktif. Kritik işlemler bu oturumda açık."
          : needsSetup
          ? passkeyAvailable
            ? "Bu oturum kayıtlı Passkey ile doğrulanabilir. TOTP kurulumu yalnızca mevcut yedek doğrulama yolu olarak korunur."
            : `Bu rol için ${providerLabel} kurulumu zorunlu. Kritik taşımacılık firması / hizmet alan firma / süper yönetici işlemleri kurulum tamamlanmadan açılmaz.`
          : `${providerLabel} kurulu ama ek doğrulama yapılmamış. Kritik işlemler için kod doğrulayın.`}
      </div>

      {!steppedUp && passkeyAvailable ? (
        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
          <div className="muted">Kayıtlı güvenilir cihazınızla bu oturumu doğrulayabilirsiniz. Kritik işlemler için ayrı işlem doğrulaması korunur.</div>
          <button className="btn sm" disabled={passkeyBusy || busy} onClick={onPasskeyVerify}>
            {passkeyBusy ? "Passkey doğrulanıyor..." : "Passkey ile doğrula"}
          </button>
        </div>
      ) : null}

      {!steppedUp && !enabled ? (
        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
          {!setupData ? (
            <button className="btn sm" disabled={busy} onClick={onSetup}>{busy ? "..." : "Kurulum Başlat"}</button>
          ) : (
            <>
              <div className="muted">Kurulum anahtarı (teknik bilgi)</div>
              <code style={{ whiteSpace: "pre-wrap" }}>{setupData.manualEntryKey || setupData.secretBase32}</code>
              <div className="muted">Kurulum bağlantısı (teknik bilgi)</div>
              <code style={{ whiteSpace: "pre-wrap" }}>{setupData.otpauthUrl}</code>
              <label className="muted">
                Uygulamadaki 6 haneli kod
                <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn sm" disabled={busy} onClick={onEnable}>{busy ? "..." : "Kurulumu Doğrula"}</button>
                <button className="btn sm" disabled={busy} onClick={onSetup}>Yeni Secret Üret</button>
              </div>
            </>
          )}
        </div>
      ) : !steppedUp ? (
        <div style={{ marginTop: 10, display: "grid", gap: 8, maxWidth: 360 }}>
          <label className="muted">
            6 haneli kod
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
          </label>
          <button className="btn sm" disabled={busy} onClick={onVerify}>{busy ? "..." : "Ek doğrulamayı onayla"}</button>
        </div>
      ) : null}

      {err ? <div className="muted" style={{ color: "crimson", marginTop: 8 }}>{err}</div> : null}
    </div>
  );
}
