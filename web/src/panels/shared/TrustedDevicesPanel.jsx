import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getPasskeyRegistrationOptions,
  getPasskeyStepUpOptions,
  listPasskeyEnrollmentApprovals,
  listPasskeyDevices,
  revokePasskeyDevice,
  verifyPasskeyStepUp,
  verifyPasskeyRegistration,
} from "../../api";
import { getApiErrorInfo } from "../../utils/apiContract";
import { useSession } from "../../state/session";
import { startPasskeyAuthentication, startPasskeyRegistration } from "../../utils/passkey";

const SUPPORTED_ROLES = new Set(["SUPER_ADMIN", "ROOM", "COMPANY"]);

function humanizeError(error, fallback = "Güvenilir cihaz işlemi tamamlanamadı.") {
  const info = getApiErrorInfo(error, fallback);
  const messages = {
    PASSKEY_PROVIDER_NOT_READY: "Güvenilir cihaz doğrulaması bu ortamda henüz etkin değil. Mevcut güvenlik kontrolleriniz devam eder.",
    PASSKEY_CONFIGURATION_INVALID: "Güvenli cihaz kaydı bu ortamda henüz yapılandırılmadı.",
    PASSKEY_ROLE_NOT_ALLOWED: "Bu rolde güvenilir cihaz yönetimi kullanılamıyor.",
    CURRENT_PASSWORD_REQUIRED: "Devam etmek için mevcut şifrenizi yazın.",
    CURRENT_PASSWORD_INVALID: "Mevcut şifre doğrulanamadı. Bilgiyi kontrol edip tekrar deneyin.",
    PASSKEY_REGISTRATION_REAUTH_REQUIRED: "Bu hesapta güvenilir cihaz eklemek için mevcut ek güvenlik doğrulaması gerekiyor.",
    PASSKEY_ADMIN_APPROVAL_REAUTH_REQUIRED: "Kurum onayı vermek için yetkili yöneticinin ek güvenlik doğrulaması gerekiyor.",
    PASSKEY_ENROLLMENT_APPROVAL_REQUIRED: "İlk güvenilir cihaz kaydı için yetkili kurum onayı gerekiyor.",
    PASSKEY_ENROLLMENT_APPROVAL_REPLAY: "Bu kurum onayı daha önce kullanılmış veya süresi dolmuş.",
    PASSKEY_EXISTING_DEVICE_REQUIRED: "Yeni cihaz eklemek için mevcut güvenilir cihazınızı doğrulayın.",
    PASSKEY_STEP_UP_PROOF_INVALID: "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.",
    PASSKEY_REGISTRATION_INVALID: "Cihaz doğrulaması tamamlanamadı. İşlem yapılmadı; tekrar deneyebilirsiniz.",
    PASSKEY_ALREADY_REGISTERED: "Bu cihaz zaten hesabınıza eklenmiş.",
    PASSKEY_LAST_CREDENTIAL: "Son güvenilir cihaz kaldırılamaz. Önce yeni bir güvenilir cihaz ekleyin.",
    PASSKEY_CREDENTIAL_NOT_FOUND: "Güvenilir cihaz bulunamadı veya erişiminiz kaldırıldı.",
    PASSKEY_CHALLENGE_INVALID: "Güvenlik oturumu sona erdi. İşlemi yeniden başlatın.",
    PASSKEY_CHALLENGE_REPLAY: "Bu güvenlik işlemi daha önce tamamlandı. Yeni bir işlem başlatın.",
  };
  return messages[info.code] || (info.status === 403
    ? "Bu işlem için mevcut güvenlik doğrulaması veya yetkili hesap gerekir."
    : info.status === 503
      ? "Güvenilir cihaz doğrulaması bu ortamda hazır değil."
      : fallback);
}

function deviceTypeLabel(value) {
  const kind = String(value || "").toLowerCase();
  if (kind === "multidevice") return "Hesapla eşleşen cihaz";
  if (kind === "singledevice") return "Bu cihaza bağlı cihaz";
  return "Güvenilir cihaz";
}

function dateLabel(value) {
  if (!value) return "Belirtilmemiş";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Belirtilmemiş";
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

async function detectDeviceSupport() {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return { supported: false, platform: false };
  }
  let platform = false;
  try {
    platform = typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function"
      ? await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      : false;
  } catch {
    platform = false;
  }
  return { supported: true, platform };
}

export default function TrustedDevicesPanel() {
  const { token, me } = useSession();
  const [devices, setDevices] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [support, setSupport] = useState({ supported: true, platform: false });
  const [providerReady, setProviderReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [label, setLabel] = useState("");
  const [revokeId, setRevokeId] = useState("");
  const [revokePassword, setRevokePassword] = useState("");

  const supportedRole = SUPPORTED_ROLES.has(String(me?.role || "").toUpperCase());
  const loadDevices = useCallback(async () => {
    if (!token || !supportedRole) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await listPasskeyDevices(token);
      setDevices(Array.isArray(result?.credentials) ? result.credentials : []);
      const approvalResult = await listPasskeyEnrollmentApprovals(token).catch(() => ({ approvals: [] }));
      setApprovals(Array.isArray(approvalResult?.approvals) ? approvalResult.approvals : []);
      setProviderReady(true);
    } catch (nextError) {
      const info = getApiErrorInfo(nextError);
      setProviderReady(!["PASSKEY_PROVIDER_NOT_READY", "PASSKEY_CONFIGURATION_INVALID"].includes(info.code));
      setError(humanizeError(nextError, "Güvenilir cihazlar yüklenemedi."));
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, [supportedRole, token]);

  useEffect(() => {
    let active = true;
    detectDeviceSupport().then((result) => {
      if (active) setSupport(result);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const deviceSummary = useMemo(() => {
    if (!devices.length) return "Henüz kayıtlı güvenilir cihaz yok.";
    return `${devices.length} güvenilir cihaz kayıtlı.`;
  }, [devices.length]);
  const pendingApproval = approvals.find((item) => item?.action === "RECOVERY")
    || approvals.find((item) => item?.action === "INITIAL_ENROLLMENT")
    || null;

  async function register(e) {
    e?.preventDefault?.();
    setError("");
    setSuccess("");
    if (!currentPassword) {
      setError("Devam etmek için mevcut şifrenizi yazın.");
      return;
    }
    if (!support.supported) {
      setError("Bu cihaz güvenilir cihaz kaydını desteklemiyor. Güncel bir tarayıcı veya desteklenen başka bir cihazla tekrar deneyin.");
      return;
    }
    setBusy(true);
    try {
      if (!devices.length && !pendingApproval) {
        setError("İlk güvenilir cihaz kaydı için kurumunuzun yetkili yöneticisinden onay alın.");
        setBusy(false);
        return;
      }

      let passkeyStepUpToken = null;
      if (devices.length) {
        const stepUpPacket = await getPasskeyStepUpOptions({ token, action: "REGISTER_DEVICE" });
        const stepUpOptions = { ...stepUpPacket };
        const challengeId = stepUpOptions.challengeId;
        delete stepUpOptions.challengeId;
        delete stepUpOptions.expiresAt;
        delete stepUpOptions.action;
        const assertion = await startPasskeyAuthentication(stepUpOptions);
        const stepUpResult = await verifyPasskeyStepUp({ token, challengeId, response: assertion });
        passkeyStepUpToken = stepUpResult?.passkeyStepUpToken || null;
      }

      const options = await getPasskeyRegistrationOptions({
        token,
        currentPassword,
        label: label.trim() || undefined,
        ...(pendingApproval ? { enrollmentApprovalId: pendingApproval.id, enrollmentAction: pendingApproval.action } : {}),
        ...(passkeyStepUpToken ? { passkeyStepUpToken } : {}),
      });
      const response = await startPasskeyRegistration(options);
      await verifyPasskeyRegistration({ token, challengeId: options.challengeId, response, label: label.trim() || undefined });
      setCurrentPassword("");
      setLabel("");
      setSuccess("Güvenilir cihazınız eklendi. Bu cihazla yapılabilecek işlemler mevcut yetki kurallarıyla sınırlıdır.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(e) {
    e?.preventDefault?.();
    setError("");
    setSuccess("");
    if (!revokeId || !revokePassword) {
      setError("Cihazı kaldırmak için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      let passkeyStepUpToken = null;
      try {
        const stepUpPacket = await getPasskeyStepUpOptions({ token, action: "DEVICE_REVOKE" });
        const stepUpOptions = { ...stepUpPacket };
        const challengeId = stepUpOptions.challengeId;
        delete stepUpOptions.challengeId;
        delete stepUpOptions.expiresAt;
        delete stepUpOptions.action;
        const assertion = await startPasskeyAuthentication(stepUpOptions);
        const stepUpResult = await verifyPasskeyStepUp({ token, challengeId, response: assertion });
        passkeyStepUpToken = stepUpResult?.passkeyStepUpToken || null;
      } catch (stepUpError) {
        const info = getApiErrorInfo(stepUpError);
        // When the Passkey provider is intentionally disabled, the existing
        // TOTP/step-up guard remains authoritative on the server. Do not turn
        // a provider-readiness response into a security bypass.
        if (!["PASSKEY_PROVIDER_NOT_READY", "PASSKEY_CONFIGURATION_INVALID", "PASSKEY_SETUP_REQUIRED"].includes(info.code)) {
          throw stepUpError;
        }
      }
      await revokePasskeyDevice({ id: revokeId, currentPassword: revokePassword, token, passkeyStepUpToken });
      setRevokeId("");
      setRevokePassword("");
      setSuccess("Güvenilir cihaz kaldırıldı. Bu cihaz artık güvenlik doğrulaması için kullanılamaz.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError));
    } finally {
      setBusy(false);
    }
  }

  if (!supportedRole) {
    return (
      <div className="wrap wrap--fluid" data-testid="trusted-devices-unsupported">
        <section className="card">
          <div className="title">Güvenilir Cihazlar</div>
          <div className="muted" style={{ marginTop: 8 }}>Bu güvenlik alanı yalnızca yetkili yönetici ve operasyon hesaplarında kullanılabilir.</div>
        </section>
      </div>
    );
  }

  return (
    <div className="wrap wrap--fluid" data-testid="trusted-devices-panel">
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "start" }}>
          <div>
            <div className="title">Güvenilir Cihazlar</div>
            <div className="muted" style={{ marginTop: 6 }}>Hesabınıza güvenli giriş ve ilerideki doğrulamalar için tanımladığınız cihazları yönetin.</div>
          </div>
          <button type="button" className="btn sm" onClick={loadDevices} disabled={loading || busy}>Yenile</button>
        </div>

        {!providerReady ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            Güvenilir cihaz doğrulaması bu ortamda henüz etkin değil. Mevcut güvenlik kontrolleriniz devam eder; hazır olduğunda bu ekrandan kayıt başlatabilirsiniz.
          </div>
        ) : null}
        {!support.supported ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="WARN">
            Bu tarayıcı güvenilir cihaz kaydını desteklemiyor. Güncel bir tarayıcı veya desteklenen başka bir cihaz kullanın.
          </div>
        ) : null}
        {support.supported && !support.platform ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            Bu cihazda yerleşik doğrulama görünmüyor. Güvenlik anahtarı veya desteklenen başka bir doğrulama cihazı kullanabilirsiniz.
          </div>
        ) : null}
        {error ? <div className="err" style={{ marginTop: 12 }} role="alert">{error}</div> : null}
        {success ? <div className="panelMeta" style={{ marginTop: 12 }} role="status">{success}</div> : null}
      </section>

      <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-register">
        <div className="title" style={{ fontSize: 18 }}>Yeni güvenilir cihaz ekle</div>
        <div className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>
          {pendingApproval?.action === "RECOVERY"
            ? "Kurum kurtarma onayıyla yeni cihaz eklerken mevcut güvenilir cihazınız da doğrulanır."
            : devices.length
            ? "Yeni cihaz eklerken mevcut şifreniz ve mevcut güvenilir cihazınız birlikte doğrulanır."
            : "İlk cihaz kaydı, mevcut şifreniz ve yetkili kurum yöneticisinin kısa süreli onayı birlikte doğrulanınca açılır."}
        </div>
        {!devices.length && !pendingApproval ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            İlk güvenilir cihaz kaydı için kurum yöneticinizden onay isteyin. Yalnız cihaz kimliği veya şifre ile güvenlik kaydı başlatılmaz.
          </div>
        ) : null}
        {!devices.length && pendingApproval ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            Yetkili kurum onayı bulundu. Onay kısa süreli ve yalnız bu hesapta kullanılabilir.
          </div>
        ) : null}
        {pendingApproval?.action === "RECOVERY" ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            Hesap kurtarma onayı bulundu. Yeni cihaz başarıyla doğrulanırsa önceki güvenilir cihazlar iptal edilir.
          </div>
        ) : null}
        <form onSubmit={register} style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label className="muted">Cihaz adı (isteğe bağlı)
            <input data-testid="trusted-device-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Örn. Ofis bilgisayarı" disabled={busy || !providerReady} />
          </label>
          <label className="muted">Mevcut şifreniz
            <input data-testid="trusted-device-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" disabled={busy || !providerReady} />
          </label>
          <div className="panelMeta">Cihaz PIN'i veya biyometrik doğrulama tarayıcının kendi güvenli penceresinde alınır; SeferPakt bu bilgileri görmez ve saklamaz.</div>
          <button type="submit" className="btn primary" data-testid="trusted-device-add" disabled={busy || loading || !providerReady || !support.supported || (!devices.length && !pendingApproval)}>{busy ? "Doğrulanıyor..." : "Bu cihazı güvenilir olarak ekle"}</button>
        </form>
      </section>

      <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-list">
        <div className="title" style={{ fontSize: 18 }}>Kayıtlı cihazlar</div>
        <div className="muted" style={{ marginTop: 6 }}>{loading ? "Cihazlar yükleniyor..." : deviceSummary}</div>
        {!loading && devices.length ? (
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {devices.map((device) => (
              <div key={device.id} className="card" style={{ border: "1px solid rgba(255,255,255,0.10)" }} data-testid={`trusted-device-${device.id}`}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>{device.label || "Adsız güvenilir cihaz"}</div>
                    <div className="muted" style={{ marginTop: 5 }}>{deviceTypeLabel(device.credentialDeviceType)} • Kayıt: {dateLabel(device.createdAt)}</div>
                    <div className="muted" style={{ marginTop: 5 }}>{device.lastUsedAt ? `Son kullanım: ${dateLabel(device.lastUsedAt)}` : "Henüz kullanılmadı"}{device.userVerified ? " • Kullanıcı doğrulaması açık" : ""}</div>
                  </div>
                  <button type="button" className="btn sm" onClick={() => { setRevokeId(String(device.id)); setError(""); setSuccess(""); }} disabled={busy}>Bu cihazı kaldır</button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {revokeId ? (
        <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-revoke">
          <div className="title" style={{ fontSize: 18 }}>Cihazı kaldırmayı onayla</div>
          <div className="muted" style={{ marginTop: 6 }}>Kaldırılan cihaz yeniden güvenilir sayılmaz. Son güvenilir cihazınızı kaldıramazsınız.</div>
          <form onSubmit={revoke} style={{ display: "grid", gap: 10, marginTop: 12 }}>
            <label className="muted">Mevcut şifreniz
              <input data-testid="trusted-device-revoke-password" type="password" value={revokePassword} onChange={(e) => setRevokePassword(e.target.value)} autoComplete="current-password" disabled={busy} />
            </label>
            <div className="saActions">
              <button type="submit" className="btn primary" disabled={busy}>{busy ? "Kaldırılıyor..." : "Cihazı kaldır"}</button>
              <button type="button" className="btn" onClick={() => { setRevokeId(""); setRevokePassword(""); }} disabled={busy}>Vazgeç</button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-recovery">
        <div className="title" style={{ fontSize: 18 }}>Cihazınızı kaybettiyseniz</div>
        <div className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>Güvenilirliği yalnızca cihaz kimliğiyle geri vermiyoruz. Mevcut güvenlik doğrulamanızı kullanın veya kurumunuzun yetkili yöneticisiyle hesap kurtarma yolunu başlatın. Desteklenmeyen bir işlem yapılmış gibi gösterilmez.</div>
      </section>
    </div>
  );
}
