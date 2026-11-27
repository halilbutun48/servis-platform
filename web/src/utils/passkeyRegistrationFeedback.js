import { getApiErrorInfo } from "./apiContract.js";

export const PASSKEY_REGISTRATION_STEPS = Object.freeze({
  APPROVAL: "approval",
  STEP_UP: "step-up",
  OPTIONS: "registration-options",
  WEBAUTHN_CREATE: "webauthn-create",
  VERIFY: "registration-verify",
});

export const CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE =
  "Yetkili cihaz onayının süresi doldu veya artık geçerli değil. Yeni cihaz kayıt talebi açın; ardından yetkili cihazdan yeniden onay verin.";

export const CROSS_DEVICE_SESSION_CHANGED_MESSAGE =
  "Bu cihaz kayıt talebi önceki Android oturumuna bağlıydı. Güvenlik için yeni oturumda kullanılamaz. Talebi iptal edip bu oturumdan yeni talep açın; PC'den yeniden onay alın ve Android'de yeniden giriş yapmayın.";

const APPROVAL_EXPIRY_CODES = new Set([
  "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED",
  "PASSKEY_ENROLLMENT_APPROVAL_REPLAY",
  "PASSKEY_ENROLLMENT_REQUEST_INVALID",
  "PASSKEY_ENROLLMENT_REQUEST_NOT_ACTIVE",
]);

const BROWSER_ERROR_MESSAGES = Object.freeze({
  NotAllowedError: "Telefon doğrulaması açılmadı veya iptal edildi. Bu telefonu kaydet düğmesine yeniden basın; Android PIN/biyometri penceresi açıldığında doğrulamayı tamamlayın.",
  AbortError: "Telefon kaydı iptal edildi. Bu telefonu kaydet düğmesine yeniden basın.",
  InvalidStateError: "Bu telefon zaten kayıtlı olabilir. Kayıtlı cihazları kontrol edip yeniden deneyin.",
  NotSupportedError: "Bu telefonda gerekli Passkey doğrulaması desteklenmiyor. Güncel Chrome ve ekran kilidiyle tekrar deneyin.",
  SecurityError: "Kayıt güvenli alan doğrulamasında durdu. Aynı güvenli Chrome adresinde tekrar deneyin.",
  ConstraintError: "Telefon gerekli PIN/biyometri doğrulamasını sağlayamadı. Ekran kilidini açıp tekrar deneyin.",
  UnknownError: "Android güvenli doğrulaması kayıt isteğini tamamlayamadı. Ekran kilidini kontrol edip tekrar deneyin.",
});

const API_MESSAGES = Object.freeze({
  CURRENT_PASSWORD_REQUIRED: "Devam etmek için mevcut şifrenizi yazın.",
  CURRENT_PASSWORD_INVALID: "Mevcut şifre doğrulanamadı. Bilgiyi kontrol edip tekrar deneyin.",
  PASSKEY_REGISTRATION_REAUTH_REQUIRED: "Bu hesapta güvenilir cihaz eklemek için mevcut ek güvenlik doğrulaması gerekiyor.",
  PASSKEY_STEP_UP_PROOF_INVALID: "Mevcut güvenilir cihaz doğrulaması geçersiz veya süresi dolmuş. Yeniden doğrulayıp tekrar deneyin.",
  PASSKEY_REGISTRATION_INVALID: "Telefon doğrulaması sunucuda tamamlanamadı. Bu telefon henüz kaydedilmedi; Bu telefonu kaydet düğmesine yeniden basın.",
  PASSKEY_ALREADY_REGISTERED: "Bu telefon zaten hesabınıza eklenmiş. Kayıtlı cihazlar listesini kontrol edin.",
  PASSKEY_CHALLENGE_INVALID: "Güvenlik oturumu sona erdi. Bu telefonu kaydet düğmesine yeniden basın.",
  PASSKEY_CHALLENGE_REPLAY: "Bu güvenlik işlemi daha önce tamamlandı. Yeni bir kayıt başlatın.",
});

export function getPasskeyBrowserErrorName(error) {
  const name = error?.cause?.name || error?.name || "";
  return typeof name === "string" ? name.trim() : "";
}

export function isCrossDeviceApprovalUnavailable({ request, approval, approvalLoadFailed = false } = {}) {
  return !approvalLoadFailed
    && request?.status === "APPROVED"
    && !approval;
}

export function getCrossDeviceApprovalUnavailableMessage(request) {
  return request?.registrationState === "SESSION_CHANGED"
    ? CROSS_DEVICE_SESSION_CHANGED_MESSAGE
    : CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE;
}

export function getPasskeyRegistrationFailureMessage(error, step) {
  const info = getApiErrorInfo(error, "");
  if (APPROVAL_EXPIRY_CODES.has(info.code)) return CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE;
  if (API_MESSAGES[info.code]) return API_MESSAGES[info.code];

  if (step === PASSKEY_REGISTRATION_STEPS.WEBAUTHN_CREATE) {
    return BROWSER_ERROR_MESSAGES[getPasskeyBrowserErrorName(error)]
      || "Android doğrulama penceresi tamamlanamadı. Bu telefonu kaydet düğmesine yeniden basın; PIN/biyometri açıldığında doğrulayın.";
  }
  if (step === PASSKEY_REGISTRATION_STEPS.OPTIONS) {
    return "Telefon kaydı başlatılamadı. Bu telefonu kaydet düğmesine yeniden basın; geçerli onay varsa Android doğrulama penceresi açılır.";
  }
  if (step === PASSKEY_REGISTRATION_STEPS.VERIFY) {
    return "Telefon doğrulaması sunucuya ulaşmadı veya kayıt tamamlanmadı. Bu telefonu kaydet düğmesine yeniden basın; bu telefon henüz kaydedilmedi.";
  }
  if (step === PASSKEY_REGISTRATION_STEPS.STEP_UP) {
    return "Yetkili cihaz doğrulaması tamamlanamadı. Yetkili cihazda yeniden onaylayıp telefonda tekrar deneyin.";
  }
  return CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE;
}
