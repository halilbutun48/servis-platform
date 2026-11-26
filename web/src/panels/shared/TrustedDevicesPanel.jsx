import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getPasskeyRegistrationOptions,
  getPasskeyStepUpOptions,
  createPasskeyEnrollmentRequest,
  createPasskeyCrossDeviceEnrollmentRequest,
  getPasskeyEnrollmentRequest,
  listPasskeyEnrollmentRequests,
  createPasskeyRecoveryRequest,
  getPasskeyRecoveryRequest,
  listPasskeyRecoveryRequests,
  listPasskeyEnrollmentApprovals,
  listPasskeyDevices,
  cancelPasskeyEnrollmentRequest,
  cancelPasskeyRecoveryRequest,
  issuePasskeyEnrollmentApproval,
  issuePasskeyRecoveryApproval,
  issuePasskeyOwnerBootstrapApproval,
  revokePasskeyDevice,
  verifyPasskeyStepUp,
  verifyPasskeyRegistration,
} from "../../api";
import { getApiErrorInfo } from "../../utils/apiContract";
import { useSession } from "../../state/session";
import { startPasskeyAuthentication, startPasskeyRegistration } from "../../utils/passkey";
import {
  CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE,
  PASSKEY_REGISTRATION_STEPS,
  getCrossDeviceApprovalUnavailableMessage,
  getPasskeyRegistrationFailureMessage,
  isCrossDeviceApprovalUnavailable,
} from "../../utils/passkeyRegistrationFeedback";

const SUPPORTED_ROLES = new Set(["SUPER_ADMIN", "ROOM", "COMPANY"]);
const OWNER_BOOTSTRAP_ENABLED = import.meta.env.VITE_PASSKEY_OWNER_BOOTSTRAP_ENABLED === "1";

function humanizeError(error, fallback = "Güvenilir cihaz işlemi tamamlanamadı.") {
  const info = getApiErrorInfo(error, fallback);
  const messages = {
    PASSKEY_PROVIDER_NOT_READY: "Güvenilir cihaz doğrulaması bu ortamda henüz etkin değil. Mevcut güvenlik kontrolleriniz devam eder.",
    PASSKEY_CONFIGURATION_INVALID: "Güvenli cihaz kaydı bu ortamda henüz yapılandırılmadı.",
    PASSKEY_ROLE_NOT_ALLOWED: "Bu rolde güvenilir cihaz yönetimi kullanılamıyor.",
    CURRENT_PASSWORD_REQUIRED: "Devam etmek için mevcut şifrenizi yazın.",
    CURRENT_PASSWORD_INVALID: "Mevcut şifre doğrulanamadı. Bilgiyi kontrol edip tekrar deneyin.",
    PASSKEY_REGISTRATION_REAUTH_REQUIRED: "Bu güvenlik işlemi için mevcut ek güvenlik doğrulaması gerekiyor.",
    PASSKEY_ADMIN_APPROVAL_REAUTH_REQUIRED: "Kurum onayı vermek için yetkili yöneticinin ek güvenlik doğrulaması gerekiyor.",
    PASSKEY_ENROLLMENT_APPROVAL_REQUIRED: "İlk güvenilir cihaz onayı bulunamadı veya süresi doldu. Yetkili yöneticiden yeniden onay isteyin.",
    PASSKEY_ENROLLMENT_APPROVAL_REPLAY: "Bu kurum onayı daha önce kullanılmış veya süresi dolmuş.",
    PASSKEY_ENROLLMENT_REQUEST_REQUIRED: "İlk cihaz kaydı için önce yetkili onay talebi oluşturun.",
    PASSKEY_ENROLLMENT_REQUEST_INVALID: "İlk cihaz talebi geçersiz, başka bir kuruma ait veya süresi dolmuş.",
    PASSKEY_ENROLLMENT_REQUEST_NOT_ACTIVE: "İlk cihaz talebi artık etkin değil.",
    PASSKEY_ENROLLMENT_ADMIN_REQUIRED: "İlk cihaz taleplerini yalnızca yetkili yöneticiler görebilir.",
    PASSKEY_ENROLLMENT_SCOPE_DENIED: "Bu ilk cihaz talebi için yetkiniz yok.",
    PASSKEY_ENROLLMENT_RATE_LIMITED: "Çok sayıda ilk cihaz talebi oluşturuldu. Lütfen daha sonra tekrar deneyin.",
    PASSKEY_ENROLLMENT_IDEMPOTENCY_REPLAY: "Bu ilk cihaz talebi daha önce oluşturuldu.",
    PASSKEY_ENROLLMENT_CONCURRENT_REQUEST: "Eşzamanlı ilk cihaz talebi oluştu. Mevcut talebi kullanın.",
    PASSKEY_CROSS_DEVICE_EXISTING_DEVICE_REQUIRED: "Çapraz cihaz kaydı için önce mevcut güvenilir cihaz gerekir.",
    PASSKEY_CROSS_DEVICE_REQUEST_ACTIVE: "Bu hesapta başka bir oturum için bekleyen cihaz talebi var.",
    PASSKEY_EXISTING_DEVICE_REQUIRED: "Yeni cihaz eklemek için mevcut güvenilir cihazınızı doğrulayın.",
    PASSKEY_STEP_UP_PROOF_INVALID: "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş.",
    PASSKEY_REGISTRATION_INVALID: "Cihaz doğrulaması tamamlanamadı. İşlem yapılmadı; tekrar deneyebilirsiniz.",
    PASSKEY_ALREADY_REGISTERED: "Bu cihaz zaten hesabınıza eklenmiş.",
    PASSKEY_LAST_CREDENTIAL: "Son güvenilir cihaz kaldırılamaz. Önce yeni bir güvenilir cihaz ekleyin.",
    PASSKEY_CREDENTIAL_NOT_FOUND: "Güvenilir cihaz bulunamadı veya erişiminiz kaldırıldı.",
    PASSKEY_CHALLENGE_INVALID: "Güvenlik oturumu sona erdi. İşlemi yeniden başlatın.",
    PASSKEY_CHALLENGE_REPLAY: "Bu güvenlik işlemi daha önce tamamlandı. Yeni bir işlem başlatın.",
    PASSKEY_RECOVERY_RATE_LIMITED: "Çok sayıda kurtarma talebi oluşturuldu. Lütfen daha sonra tekrar deneyin.",
    PASSKEY_RECOVERY_IDEMPOTENCY_REPLAY: "Bu kurtarma talebi daha önce oluşturuldu. Mevcut talebi kullanın.",
    PASSKEY_RECOVERY_ADMIN_REQUIRED: "Kurtarma taleplerini yalnızca yetkili yöneticiler görebilir.",
    PASSKEY_RECOVERY_SCOPE_DENIED: "Bu kurtarma talebi için yetkiniz yok.",
    PASSKEY_RECOVERY_PROOF_REQUIRED: "Kurtarma onayı için talep kodu ve yetkili yönetici gerekir.",
    PASSKEY_RECOVERY_PROOF_INVALID: "Kurtarma onay kodu geçersiz veya süresi dolmuş.",
    PASSKEY_RECOVERY_REQUEST_NOT_ACTIVE: "Kurtarma talebi artık etkin değil.",
    PASSKEY_OWNER_BOOTSTRAP_NOT_ALLOWED: "Bu güvenli kurulum yalnız yetkili izole DEMO ortamında kullanılabilir.",
    PASSKEY_OWNER_BOOTSTRAP_NOT_CONFIGURED: "İzole yönetici kurulum anahtarı bu ortamda yapılandırılmadı.",
    PASSKEY_OWNER_BOOTSTRAP_INVALID: "Yönetici kurulum yetkisi geçersiz.",
    PASSKEY_OWNER_BOOTSTRAP_EXPIRED: "Yönetici kurulum yetkisinin süresi dolmuş.",
    PASSKEY_OWNER_BOOTSTRAP_WINDOW_INVALID: "Yönetici kurulum yetkisinin geçerlilik süresi uygun değil.",
    PASSKEY_OWNER_BOOTSTRAP_SIGNATURE_INVALID: "Yönetici kurulum yetkisi doğrulanamadı.",
    PASSKEY_OWNER_BOOTSTRAP_TARGET_MISMATCH: "Bu kurulum yetkisi bu hesaba ait değil.",
    PASSKEY_OWNER_BOOTSTRAP_TARGET_ROLE_NOT_ALLOWED: "Bu özel kurulum yalnızca SUPER_ADMIN hesabı için kullanılabilir.",
    PASSKEY_OWNER_BOOTSTRAP_SCOPE_DENIED: "Bu kurulum yetkisinin kurum kapsamı bu hesapla eşleşmiyor.",
    PASSKEY_OWNER_BOOTSTRAP_REPLAY: "Bu yönetici kurulum yetkisi daha önce kullanılmış.",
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

function localRegistrationDevice() {
  const userAgent = typeof navigator === "undefined" ? "" : String(navigator.userAgent || "");
  if (/Windows NT/i.test(userAgent)) return { targetLabel: "Bu bilgisayarı", platformLabel: "Windows Hello / bu bilgisayarın yerleşik Passkey'i" };
  if (/Android/i.test(userAgent)) return { targetLabel: "Bu telefonu", platformLabel: "Bu telefonun yerleşik Passkey'i" };
  if (/iPad/i.test(userAgent)) return { targetLabel: "Bu tableti", platformLabel: "Bu tabletin yerleşik Passkey'i" };
  if (/iPhone|iPod/i.test(userAgent)) return { targetLabel: "Bu telefonu", platformLabel: "Bu telefonun yerleşik Passkey'i" };
  if (/Macintosh|Mac OS X/i.test(userAgent)) return { targetLabel: "Bu Mac'i", platformLabel: "Bu Mac'in yerleşik Passkey'i" };
  return { targetLabel: "Bu cihazı", platformLabel: "Bu cihazın yerleşik Passkey'i" };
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
  const [recoveryRequest, setRecoveryRequest] = useState(null);
  const [enrollmentRequest, setEnrollmentRequest] = useState(null);
  const [crossDeviceRequest, setCrossDeviceRequest] = useState(null);
  const [recoveryToken, setRecoveryToken] = useState("");
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoveryCancelPassword, setRecoveryCancelPassword] = useState("");
  const [recoveryRequests, setRecoveryRequests] = useState([]);
  const [enrollmentRequests, setEnrollmentRequests] = useState([]);
  const [approvalRequestId, setApprovalRequestId] = useState("");
  const [approvalToken, setApprovalToken] = useState("");
  const [ownerBootstrapGrant, setOwnerBootstrapGrant] = useState("");
  const [approvalLoadFailed, setApprovalLoadFailed] = useState(false);
  const [registrationAttachment, setRegistrationAttachment] = useState("");

  const supportedRole = SUPPORTED_ROLES.has(String(me?.role || "").toUpperCase());
  const localDevice = localRegistrationDevice();
  const adminRecovery = ["ROOM", "SUPER_ADMIN"].includes(String(me?.role || "").toUpperCase());
  const ownerBootstrapEligible = OWNER_BOOTSTRAP_ENABLED && String(me?.role || "").toUpperCase() === "SUPER_ADMIN";
  const loadDevices = useCallback(async ({ preserveRecoveryCompletion = false } = {}) => {
    if (!token || !supportedRole) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await listPasskeyDevices(token);
      setDevices(Array.isArray(result?.credentials) ? result.credentials : []);
      let approvalResult = { approvals: [] };
      try {
        approvalResult = await listPasskeyEnrollmentApprovals(token);
        setApprovalLoadFailed(false);
      } catch {
        setApprovalLoadFailed(true);
      }
      setApprovals(Array.isArray(approvalResult?.approvals) ? approvalResult.approvals : []);
      let ownRecovery = null;
      try {
        const storedId = window.localStorage.getItem(`seferpakt_passkey_recovery_request_${me?.id || "current"}`);
        if (storedId) ownRecovery = (await getPasskeyRecoveryRequest({ id: storedId, token }))?.request || null;
        if (!storedId && preserveRecoveryCompletion) ownRecovery = { status: "CONSUMED", consumedAt: new Date().toISOString() };
      } catch {
        try { window.localStorage.removeItem(`seferpakt_passkey_recovery_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      }
      setRecoveryRequest(ownRecovery);
      let ownEnrollment = null;
      try {
        const storedId = window.localStorage.getItem(`seferpakt_passkey_enrollment_request_${me?.id || "current"}`);
        if (storedId) ownEnrollment = (await getPasskeyEnrollmentRequest({ id: storedId, token }))?.request || null;
      } catch {
        try { window.localStorage.removeItem(`seferpakt_passkey_enrollment_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      }
      setEnrollmentRequest(ownEnrollment);
      let ownCrossDevice = null;
      try {
        const storedId = window.localStorage.getItem(`seferpakt_passkey_cross_device_request_${me?.id || "current"}`);
        if (storedId) ownCrossDevice = (await getPasskeyEnrollmentRequest({ id: storedId, token }))?.request || null;
      } catch {
        try { window.localStorage.removeItem(`seferpakt_passkey_cross_device_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      }
      setCrossDeviceRequest(ownCrossDevice);
      if (adminRecovery) {
        const enrollmentResult = await listPasskeyEnrollmentRequests(token).catch(() => ({ requests: [] }));
        setEnrollmentRequests(Array.isArray(enrollmentResult?.requests) ? enrollmentResult.requests : []);
        const recoveryResult = await listPasskeyRecoveryRequests(token).catch(() => ({ requests: [] }));
        setRecoveryRequests(Array.isArray(recoveryResult?.requests) ? recoveryResult.requests : []);
      } else {
        setRecoveryRequests([]);
      }
      setProviderReady(true);
    } catch (nextError) {
      const info = getApiErrorInfo(nextError);
      setProviderReady(!["PASSKEY_PROVIDER_NOT_READY", "PASSKEY_CONFIGURATION_INVALID"].includes(info.code));
      setError(humanizeError(nextError, "Güvenilir cihazlar yüklenemedi."));
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, [adminRecovery, me?.id, supportedRole, token]);

  useEffect(() => {
    let active = true;
    detectDeviceSupport().then((result) => {
      if (active) {
        setSupport(result);
        setRegistrationAttachment((current) => current || (result.platform ? "platform" : ""));
      }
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
  const recoveryApproval = approvals.find((item) => item?.action === "RECOVERY") || null;
  const crossDeviceApproval = approvals.find((item) => item?.action === "CROSS_DEVICE_ENROLLMENT"
    && (!crossDeviceRequest?.id || String(item.enrollmentRequestId) === String(crossDeviceRequest.id))) || null;
  const initialApproval = approvals.find((item) => item?.action === "INITIAL_ENROLLMENT") || null;
  const pendingApproval = recoveryApproval || crossDeviceApproval || initialApproval;
  const crossDeviceRequestStatus = crossDeviceApproval?.action === "CROSS_DEVICE_ENROLLMENT"
    ? "APPROVED"
    : crossDeviceRequest?.status;
  const crossDeviceApprovalReady = crossDeviceApproval?.action === "CROSS_DEVICE_ENROLLMENT";
  const crossDeviceApprovalUnavailable = isCrossDeviceApprovalUnavailable({
    request: crossDeviceRequest ? { ...crossDeviceRequest, status: crossDeviceRequestStatus } : null,
    approval: crossDeviceApproval,
    approvalLoadFailed,
  });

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
    let registrationStep = PASSKEY_REGISTRATION_STEPS.APPROVAL;
    let registrationAction = null;
    try {
      let activeApproval = pendingApproval;
      if (!devices.length || pendingApproval) {
        let approvalResult;
        try {
          approvalResult = await listPasskeyEnrollmentApprovals(token);
          setApprovalLoadFailed(false);
        } catch {
          setApprovalLoadFailed(true);
          setError("Yetkili cihaz onayı alınamadı. Sayfayı yenileyip tekrar deneyin.");
          return;
        }
        const freshApprovals = Array.isArray(approvalResult?.approvals) ? approvalResult.approvals : [];
        setApprovals(freshApprovals);
        activeApproval = pendingApproval
          ? freshApprovals.find((item) => item?.action === pendingApproval.action) || null
          : freshApprovals.find((item) => item?.action === "RECOVERY")
            || freshApprovals.find((item) => item?.action === "INITIAL_ENROLLMENT")
            || null;
      }
      if (!devices.length && !activeApproval) {
        if (pendingApproval) {
          setError(CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE);
        } else {
          setError("İlk güvenilir cihaz kaydı için kurumunuzun yetkili yöneticisinden onay alın.");
        }
        return;
      }
      if (pendingApproval && !activeApproval) {
        setError(CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE);
        return;
      }

      let passkeyStepUpToken = null;
      const crossDeviceApproval = activeApproval?.action === "CROSS_DEVICE_ENROLLMENT";
      registrationAction = activeApproval?.action || null;
      if (devices.length && !crossDeviceApproval) {
        registrationStep = PASSKEY_REGISTRATION_STEPS.STEP_UP;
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

      registrationStep = PASSKEY_REGISTRATION_STEPS.OPTIONS;
      const options = await getPasskeyRegistrationOptions({
        token,
        currentPassword,
        label: label.trim() || undefined,
        ...(activeApproval ? { enrollmentApprovalId: activeApproval.id, enrollmentAction: activeApproval.action } : {}),
        ...(passkeyStepUpToken ? { passkeyStepUpToken } : {}),
        authenticatorAttachment: registrationAttachment || undefined,
      });
      registrationStep = PASSKEY_REGISTRATION_STEPS.WEBAUTHN_CREATE;
      const response = await startPasskeyRegistration(options);
      registrationStep = PASSKEY_REGISTRATION_STEPS.VERIFY;
      await verifyPasskeyRegistration({ token, challengeId: options.challengeId, response, label: label.trim() || undefined });
      const recoveryCompleted = registrationAction === "RECOVERY";
      setCurrentPassword("");
      setLabel("");
      setSuccess(recoveryCompleted
        ? "Kurtarma tamamlandı. Yeni güvenilir cihazınızla devam edebilirsiniz."
        : registrationAction === "CROSS_DEVICE_ENROLLMENT"
        ? registrationAttachment === "cross-platform"
          ? "Telefonla QR üzerinden güvenilir cihaz doğrulaması tamamlandı."
          : `${localDevice.targetLabel} güvenilir cihaz olarak kaydedildi.`
        : "Güvenilir cihazınız eklendi. Bu cihazla yapılabilecek işlemler mevcut yetki kurallarıyla sınırlıdır.");
      try { window.localStorage.removeItem(`seferpakt_passkey_cross_device_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      if (recoveryCompleted) {
        try { window.localStorage.removeItem(`seferpakt_passkey_recovery_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      }
      await loadDevices({ preserveRecoveryCompletion: recoveryCompleted });
    } catch (nextError) {
      setError(getPasskeyRegistrationFailureMessage(nextError, registrationStep));
    } finally {
      setBusy(false);
    }
  }

  async function requestEnrollment() {
    setError("");
    setSuccess("");
    if (!currentPassword) {
      setError("İlk cihaz onayı istemek için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      const idempotencyKey = typeof crypto?.randomUUID === "function"
        ? crypto.randomUUID()
        : `enrollment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await createPasskeyEnrollmentRequest({ token, currentPassword, idempotencyKey });
      try { window.localStorage.setItem(`seferpakt_passkey_enrollment_request_${me?.id || "current"}`, String(result.enrollmentRequestId)); } catch { /* status remains visible in this session */ }
      setEnrollmentRequest({ id: result.enrollmentRequestId, status: result.status, expiresAt: result.expiresAt, createdAt: result.createdAt });
      setCurrentPassword("");
      setSuccess("İlk cihaz kaydı için onay talebi oluşturuldu. Yetkili kurum yöneticisinin onayı bekleniyor.");
    } catch (nextError) {
      setError(humanizeError(nextError, "İlk cihaz onay talebi oluşturulamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function requestCrossDeviceEnrollment() {
    setError("");
    setSuccess("");
    if (!currentPassword) {
      setError("Başka cihazda kayıt talebi oluşturmak için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      const idempotencyKey = typeof crypto?.randomUUID === "function"
        ? crypto.randomUUID()
        : `cross-device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await createPasskeyCrossDeviceEnrollmentRequest({ token, currentPassword, idempotencyKey });
      try { window.localStorage.setItem(`seferpakt_passkey_cross_device_request_${me?.id || "current"}`, String(result.enrollmentRequestId)); } catch { /* status remains visible in this session */ }
      setCrossDeviceRequest({ id: result.enrollmentRequestId, action: result.action, status: result.status, expiresAt: result.expiresAt, createdAt: result.createdAt });
      setCurrentPassword("");
      setSuccess("Başka cihaz için kayıt talebi oluşturuldu. Mevcut güvenilir cihazınızdan işlem bağlı Passkey onayı bekleniyor.");
    } catch (nextError) {
      setError(humanizeError(nextError, "Başka cihaz kayıt talebi oluşturulamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function applyOwnerBootstrapApproval() {
    setError("");
    setSuccess("");
    if (!ownerBootstrapGrant.trim()) {
      setError("İzole yönetici kurulum yetkisini girin.");
      return;
    }
    if (!currentPassword) {
      setError("Devam etmek için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      await issuePasskeyOwnerBootstrapApproval({
        grant: ownerBootstrapGrant.trim(),
        currentPassword,
        recoveryToken: recoveryToken || undefined,
        token,
      });
      setOwnerBootstrapGrant("");
      setCurrentPassword("");
      setSuccess("İzole yönetici onayı uygulandı. Bu sayfadan Windows Hello veya cihaz doğrulamasıyla kaydı tamamlayın.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError, "İzole yönetici onayı uygulanamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function approveEnrollment(request) {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const passkeyStepUpToken = await getOptionalAdminPasskeyStepUpToken();
      await issuePasskeyEnrollmentApproval({ token, targetUserId: request.targetUserId, enrollmentRequestId: request.id, action: request.action || "INITIAL_ENROLLMENT", passkeyStepUpToken });
      setSuccess(request.action === "CROSS_DEVICE_ENROLLMENT"
        ? "Başka cihaz kayıt talebi onaylandı. Hedef cihaz kendi oturumundan kaydı tamamlayabilir."
        : "İlk cihaz talebi onaylandı. Hedef kullanıcı kendi ekranından kaydı tamamlayabilir.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError, "İlk cihaz talebi onaylanamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function getOptionalAdminPasskeyStepUpToken() {
    try {
      const stepUpPacket = await getPasskeyStepUpOptions({ token, action: "ENROLLMENT_APPROVAL_ISSUE" });
      const stepUpOptions = { ...stepUpPacket };
      const challengeId = stepUpOptions.challengeId;
      delete stepUpOptions.challengeId;
      delete stepUpOptions.expiresAt;
      delete stepUpOptions.action;
      const assertion = await startPasskeyAuthentication(stepUpOptions);
      const stepUpResult = await verifyPasskeyStepUp({ token, challengeId, response: assertion });
      return stepUpResult?.passkeyStepUpToken || null;
    } catch (stepUpError) {
      const info = getApiErrorInfo(stepUpError);
      // Keep the existing TOTP step-up fallback during the controlled
      // migration. A missing Passkey must never become an authorization
      // bypass, and unexpected provider/browser failures remain visible.
      if (["PASSKEY_PROVIDER_NOT_READY", "PASSKEY_CONFIGURATION_INVALID", "PASSKEY_SETUP_REQUIRED"].includes(info.code)) {
        return null;
      }
      throw stepUpError;
    }
  }

  async function rejectEnrollment(request) {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await cancelPasskeyEnrollmentRequest({ id: request.id, token });
      setSuccess("İlk cihaz talebi reddedildi. Hedef kullanıcı yeni bir talep oluşturabilir.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError, "İlk cihaz talebi reddedilemedi."));
    } finally {
      setBusy(false);
    }
  }

  async function cancelEnrollment() {
    setError("");
    setSuccess("");
    if (!enrollmentRequest?.id) return;
    if (!currentPassword) {
      setError("İlk cihaz talebini iptal etmek için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      await cancelPasskeyEnrollmentRequest({ id: enrollmentRequest.id, currentPassword, token });
      try { window.localStorage.removeItem(`seferpakt_passkey_enrollment_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      setEnrollmentRequest((current) => ({ ...current, status: "CANCELED" }));
      setCurrentPassword("");
      setSuccess("İlk cihaz talebi iptal edildi.");
    } catch (nextError) {
      setError(humanizeError(nextError));
    } finally {
      setBusy(false);
    }
  }

  async function cancelCrossDeviceEnrollment() {
    if (!crossDeviceRequest?.id) return;
    setError("");
    setSuccess("");
    if (!currentPassword) {
      setError("Başka cihaz kayıt talebini iptal etmek için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      await cancelPasskeyEnrollmentRequest({ id: crossDeviceRequest.id, currentPassword, token });
      try { window.localStorage.removeItem(`seferpakt_passkey_cross_device_request_${me?.id || "current"}`); } catch { /* ignore storage failure */ }
      setCrossDeviceRequest((current) => ({ ...current, status: "CANCELED" }));
      setCurrentPassword("");
      setSuccess("Başka cihaz kayıt talebi iptal edildi.");
    } catch (nextError) {
      setError(humanizeError(nextError, "Başka cihaz kayıt talebi iptal edilemedi."));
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

  async function requestRecovery(e) {
    e?.preventDefault?.();
    setError("");
    setSuccess("");
    if (!recoveryPassword) {
      setError("Kurtarma talebi için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      const idempotencyKey = typeof crypto?.randomUUID === "function"
        ? crypto.randomUUID()
        : `recovery-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await createPasskeyRecoveryRequest({ token, currentPassword: recoveryPassword, idempotencyKey });
      try { window.localStorage.setItem(`seferpakt_passkey_recovery_request_${me?.id || "current"}`, String(result.recoveryRequestId)); } catch { /* status remains visible in this session */ }
      setRecoveryRequest({ id: result.recoveryRequestId, status: result.status, expiresAt: result.expiresAt, createdAt: result.createdAt });
      setRecoveryToken(String(result.recoveryToken || ""));
      setRecoveryPassword("");
      setSuccess("Kurtarma talebi oluşturuldu. Yetkili kurum yöneticisinin onayı olmadan yeni cihaz bağlanmaz.");
    } catch (nextError) {
      setError(humanizeError(nextError, "Kurtarma talebi oluşturulamadı."));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRecovery() {
    if (!recoveryRequest?.id) return;
    setError("");
    setSuccess("");
    if (!recoveryCancelPassword) {
      setError("Talebi iptal etmek için mevcut şifrenizi yazın.");
      return;
    }
    setBusy(true);
    try {
      await cancelPasskeyRecoveryRequest({ id: recoveryRequest.id, currentPassword: recoveryCancelPassword, token });
      setRecoveryRequest((current) => ({ ...current, status: "CANCELED", canceledAt: new Date().toISOString() }));
      setRecoveryToken("");
      setRecoveryCancelPassword("");
      setSuccess("Kurtarma talebi iptal edildi. Bu talep artık yeni cihaz bağlayamaz.");
    } catch (nextError) {
      setError(humanizeError(nextError, "Kurtarma talebi iptal edilemedi."));
    } finally {
      setBusy(false);
    }
  }

  async function approveRecovery(e) {
    e?.preventDefault?.();
    setError("");
    setSuccess("");
    const request = recoveryRequests.find((item) => String(item.id) === String(approvalRequestId));
    if (!request || !approvalToken) {
      setError("Bir kurtarma talebi ve tek kullanımlık onay kodu seçin.");
      return;
    }
    setBusy(true);
    try {
      const passkeyStepUpToken = await getOptionalAdminPasskeyStepUpToken();
      await issuePasskeyRecoveryApproval({
        token,
        targetUserId: request.targetUserId,
        recoveryRequestId: request.id,
        recoveryToken: approvalToken,
        passkeyStepUpToken,
      });
      setApprovalRequestId("");
      setApprovalToken("");
      setSuccess("Kurtarma onayı verildi. Onay kısa süre içinde yalnız ilgili hesapta kullanılabilir.");
      await loadDevices();
    } catch (nextError) {
      setError(humanizeError(nextError, "Kurtarma onayı verilemedi."));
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
            : pendingApproval?.action === "CROSS_DEVICE_ENROLLMENT"
            ? registrationAttachment === "cross-platform"
              ? "Yetkili cihaz onayı alındı. Telefonla QR üzerinden doğrulamayı seçtiyseniz telefonun kendi Passkey penceresinde işlemi tamamlayın."
              : `Yetkili cihaz onayı alındı. ${localDevice.targetLabel} kaydet düğmesine basın; ${localDevice.platformLabel} penceresi açıldığında doğrulamayı tamamlayın.`
            : crossDeviceRequestStatus === "PENDING"
            ? "Başka cihaz kayıt talebiniz mevcut güvenilir cihazınızın işlem bağlı Passkey onayını bekliyor."
            : devices.length
            ? "Yeni cihaz eklerken mevcut şifreniz ve mevcut güvenilir cihazınız birlikte doğrulanır."
            : "İlk cihaz kaydı, mevcut şifreniz ve yetkili kurum yöneticisinin kısa süreli onayı birlikte doğrulanınca açılır."}
        </div>
        {!devices.length && !pendingApproval ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            {enrollmentRequest?.status === "PENDING"
              ? "İlk cihaz onay talebiniz yetkili kurum yöneticisinin incelemesini bekliyor."
              : "İlk güvenilir cihaz kaydı için kurum yöneticinizden onay isteyin. Yalnız cihaz kimliği veya şifre ile güvenlik kaydı başlatılmaz."}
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
        {crossDeviceRequestStatus === "PENDING" ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            Başka cihaz talebi beklemede. Onay gelince bu sayfayı yenileyip kaydı tamamlayabilirsiniz.
          </div>
        ) : null}
        {crossDeviceApprovalUnavailable ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="WARN" data-testid="trusted-device-cross-device-expired">
            {getCrossDeviceApprovalUnavailableMessage(crossDeviceRequest)}
          </div>
        ) : null}
        <form onSubmit={register} style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label className="muted">Cihaz adı (isteğe bağlı)
            <input data-testid="trusted-device-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Örn. Ofis bilgisayarı" disabled={busy || !providerReady} />
          </label>
          <label className="muted">Mevcut şifreniz
            <input data-testid="trusted-device-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" disabled={busy || !providerReady} />
          </label>
          {support.platform ? (
            <label className="muted">Kayıt yöntemi
              <select data-testid="trusted-device-registration-attachment" value={registrationAttachment || "platform"} onChange={(e) => setRegistrationAttachment(e.target.value)} disabled={busy || !providerReady}>
                <option value="platform">{localDevice.platformLabel}</option>
                <option value="cross-platform">Telefonla QR / başka cihaz üzerinden doğrulama</option>
              </select>
            </label>
          ) : null}
          <div className="panelMeta">Cihaz PIN'i veya biyometrik doğrulama tarayıcının kendi güvenli penceresinde alınır; SeferPakt bu bilgileri görmez ve saklamaz.</div>
          {!devices.length && !pendingApproval && enrollmentRequest?.status !== "PENDING" ? (
            <button type="button" className="btn" data-testid="trusted-device-enrollment-request" onClick={requestEnrollment} disabled={busy || loading || !providerReady}>
              İlk cihaz kaydı için onay iste
            </button>
          ) : null}
          {enrollmentRequest?.status === "PENDING" ? (
            <button type="button" className="btn" data-testid="trusted-device-enrollment-cancel" onClick={cancelEnrollment} disabled={busy}>
              İlk cihaz talebini iptal et
            </button>
          ) : null}
          {devices.length && (!crossDeviceRequestStatus?.match?.(/^(PENDING|APPROVED)$/) || crossDeviceApprovalUnavailable) ? (
            <button type="button" className="btn" data-testid="trusted-device-cross-device-request" onClick={requestCrossDeviceEnrollment} disabled={busy || loading || !providerReady}>
              {crossDeviceApprovalUnavailable ? "Yeni cihaz kayıt talebi aç" : "Başka cihaz için kayıt onayı iste"}
            </button>
          ) : null}
          {crossDeviceRequestStatus === "PENDING" || crossDeviceRequestStatus === "APPROVED" ? (
            <button type="button" className="btn" data-testid="trusted-device-cross-device-cancel" onClick={cancelCrossDeviceEnrollment} disabled={busy || loading || !providerReady}>
              Başka cihaz talebini iptal et
            </button>
          ) : null}
          <button type="submit" className="btn primary" data-testid="trusted-device-add" disabled={busy || loading || !providerReady || !support.supported || crossDeviceApprovalUnavailable || (!devices.length && !pendingApproval) || (devices.length && crossDeviceRequestStatus === "PENDING")}>
            {busy ? "Kaydediliyor..." : crossDeviceApprovalReady
              ? registrationAttachment === "cross-platform" ? "Telefonla QR üzerinden kaydet" : `${localDevice.targetLabel} kaydet`
              : `${localDevice.targetLabel} güvenilir cihaz olarak ekle`}
          </button>
        </form>
        {ownerBootstrapEligible ? (
          <div className="panelMeta" style={{ marginTop: 14 }} data-testid="trusted-device-owner-bootstrap">
            <div style={{ fontWeight: 700 }}>İzole yönetici kurulumu</div>
            <div style={{ marginTop: 6, lineHeight: 1.5 }}>
              Bu bölüm yalnız sentetik DEMO ortamında, işletim sistemi tarafından ayrı üretilmiş kısa süreli tek kullanımlık yetki içindir. Yetki SeferPakt'a kaydedilmez; parola ve kurum kapsamı yine doğrulanır.
            </div>
            <label className="muted" style={{ display: "grid", gap: 6, marginTop: 10 }}>
              Tek kullanımlık yönetici yetkisi
              <input data-testid="trusted-device-owner-bootstrap-grant" type="password" value={ownerBootstrapGrant} onChange={(e) => setOwnerBootstrapGrant(e.target.value)} autoComplete="off" spellCheck="false" disabled={busy || !providerReady} />
            </label>
            <button type="button" className="btn" style={{ marginTop: 10 }} onClick={applyOwnerBootstrapApproval} disabled={busy || loading || !providerReady || !ownerBootstrapGrant.trim()}>
              İzole yönetici onayını uygula
            </button>
          </div>
        ) : null}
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

      {adminRecovery ? (
        <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-enrollment-approval">
          <div className="title" style={{ fontSize: 18 }}>Bekleyen ilk cihaz kayıt talepleri</div>
          <div className="muted" style={{ marginTop: 6 }}>Yalnız yetkili kurum kapsamındaki talepleri görürsünüz. Onay vermek mevcut yönetici ek doğrulaması gerektirir.</div>
          {enrollmentRequests.length ? (
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              {enrollmentRequests.map((request) => (
                <div key={request.id} className="panelMeta" data-testid={`trusted-device-enrollment-request-${request.id}`}>
                  <div>{request.targetUser?.fullName || request.targetUser?.email || "Kullanıcı"} — {request.targetUser?.role || "hesap"}</div>
                  <div className="muted" style={{ marginTop: 4 }}>Tenant: ROOM {request.roomId ?? "-"} / COMPANY {request.companyId ?? "-"} • Son geçerlilik: {dateLabel(request.expiresAt)}</div>
                  <div className="saActions" style={{ marginTop: 8 }}>
                    <button type="button" className="btn primary" onClick={() => approveEnrollment(request)} disabled={busy}>
                      {request.action === "CROSS_DEVICE_ENROLLMENT" ? "Başka cihaz kaydını onayla" : "İlk cihaz kaydını onayla"}
                    </button>
                    <button type="button" className="btn" onClick={() => rejectEnrollment(request)} disabled={busy}>
                      {request.action === "CROSS_DEVICE_ENROLLMENT" ? "Talebi reddet" : "Reddet"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="panelMeta" style={{ marginTop: 12 }}>Bekleyen ilk cihaz kayıt talebi yok.</div>}
        </section>
      ) : null}

      <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-recovery">
        <div className="title" style={{ fontSize: 18 }}>Cihazınızı kaybettiyseniz</div>
        <div className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>Güvenilirliği yalnızca cihaz kimliğiyle geri vermiyoruz. Mevcut güvenlik doğrulamanız ve yetkili kurum onayı olmadan yeni cihaz bağlanmaz.</div>
        {recoveryRequest?.status ? (
          <div className="panelMeta" style={{ marginTop: 12 }} data-status="INFO">
            {recoveryRequest.status === "PENDING" ? "Kurtarma talebiniz yetkili kurum yöneticisinin onayını bekliyor."
              : recoveryRequest.status === "APPROVED" ? "Kurtarma talebiniz onaylandı. Bu oturumda yeni cihaz bağlama adımını tamamlayın."
                : recoveryRequest.status === "CONSUMED" ? "Kurtarma talebi kullanıldı. Yeni cihazınızla devam edebilirsiniz."
                  : "Bu kurtarma talebi artık kullanılamaz."}
            {recoveryToken ? (
              <div style={{ marginTop: 8 }}>
                <div className="muted">Tek kullanımlık onay kodunu yalnız yetkili kurum yöneticinize güvenli kanaldan iletin:</div>
                <code data-testid="trusted-device-recovery-token" style={{ display: "block", marginTop: 6, wordBreak: "break-all" }}>{recoveryToken}</code>
              </div>
            ) : null}
            {(recoveryRequest.status === "PENDING" || recoveryRequest.status === "APPROVED") ? (
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                <label className="muted">İptal için mevcut şifreniz
                  <input data-testid="trusted-device-recovery-cancel-password" type="password" value={recoveryCancelPassword} onChange={(e) => setRecoveryCancelPassword(e.target.value)} autoComplete="current-password" disabled={busy} />
                </label>
                <button type="button" className="btn sm" onClick={cancelRecovery} disabled={busy}>Kurtarma talebini iptal et</button>
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={requestRecovery} style={{ display: "grid", gap: 10, marginTop: 12 }}>
            <label className="muted">Mevcut şifreniz
              <input data-testid="trusted-device-recovery-password" type="password" value={recoveryPassword} onChange={(e) => setRecoveryPassword(e.target.value)} autoComplete="current-password" disabled={busy || !providerReady} />
            </label>
            <div className="panelMeta">Talep oluşturmak erişim vermez. Yetkili yönetici onayı, süre sınırı ve yeni cihaz doğrulaması birlikte gerekir.</div>
            <button type="submit" className="btn primary" data-testid="trusted-device-recovery-request" disabled={busy || loading || !providerReady}>Güvenli kurtarma talebi oluştur</button>
          </form>
        )}
      </section>

      {adminRecovery ? (
        <section className="card" style={{ marginTop: 12 }} data-testid="trusted-device-recovery-approval">
          <div className="title" style={{ fontSize: 18 }}>Bekleyen kurtarma talepleri</div>
          <div className="muted" style={{ marginTop: 6 }}>Yalnız yetkili kurum kapsamındaki talepleri görürsünüz. Onay vermek için mevcut yönetici ek doğrulamanız da gerekir.</div>
          {recoveryRequests.length ? (
            <form onSubmit={approveRecovery} style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label className="muted">Kurtarma talebi
                <select value={approvalRequestId} onChange={(e) => setApprovalRequestId(e.target.value)} disabled={busy}>
                  <option value="">Talep seçin</option>
                  {recoveryRequests.map((item) => <option key={item.id} value={item.id}>{item.targetUser?.fullName || item.targetUser?.email || "Kullanıcı"} — {item.targetUser?.role || "hesap"}</option>)}
                </select>
              </label>
              <label className="muted">Tek kullanımlık onay kodu
                <input type="password" value={approvalToken} onChange={(e) => setApprovalToken(e.target.value)} autoComplete="off" disabled={busy} />
              </label>
              <button type="submit" className="btn primary" disabled={busy || !approvalRequestId || !approvalToken}>Kurtarmayı onayla</button>
            </form>
          ) : <div className="panelMeta" style={{ marginTop: 12 }}>Bekleyen kurtarma talebi yok.</div>}
        </section>
      ) : null}
    </div>
  );
}
