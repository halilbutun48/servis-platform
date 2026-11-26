import assert from "node:assert/strict";
import test from "node:test";

import {
  CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE,
  PASSKEY_REGISTRATION_STEPS,
  getPasskeyBrowserErrorName,
  getPasskeyRegistrationFailureMessage,
  isCrossDeviceApprovalUnavailable,
} from "./passkeyRegistrationFeedback.js";

test("browser ceremony keeps the original browser error name for safe classification", () => {
  const error = { name: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: { name: "NotAllowedError" } };
  assert.equal(getPasskeyBrowserErrorName(error), "NotAllowedError");
  assert.match(getPasskeyRegistrationFailureMessage(error, PASSKEY_REGISTRATION_STEPS.WEBAUTHN_CREATE), /PIN\/biyometri/);
});

test("approval expiry gives the user a new request path", () => {
  assert.equal(isCrossDeviceApprovalUnavailable({
    request: { status: "APPROVED", expiresAt: "2099-01-01T00:00:00.000Z" },
    approval: null,
  }), true);
  assert.equal(isCrossDeviceApprovalUnavailable({
    request: { status: "APPROVED", expiresAt: "2099-01-01T00:00:00.000Z" },
    approval: { action: "CROSS_DEVICE_ENROLLMENT" },
  }), false);
  assert.match(getPasskeyRegistrationFailureMessage({ code: "PASSKEY_ENROLLMENT_APPROVAL_REPLAY" }, PASSKEY_REGISTRATION_STEPS.OPTIONS), /Yeni cihaz kayıt talebi/);
  assert.match(CROSS_DEVICE_APPROVAL_EXPIRED_MESSAGE, /yeniden onay/);
});

test("registration options and verification failures identify their stage", () => {
  assert.match(getPasskeyRegistrationFailureMessage(new Error("network"), PASSKEY_REGISTRATION_STEPS.OPTIONS), /Telefon kaydı başlatılamadı/);
  assert.match(getPasskeyRegistrationFailureMessage({ code: "PASSKEY_REGISTRATION_INVALID" }, PASSKEY_REGISTRATION_STEPS.VERIFY), /sunucuda tamamlanamadı/);
  assert.match(getPasskeyRegistrationFailureMessage({ name: "AbortError" }, PASSKEY_REGISTRATION_STEPS.WEBAUTHN_CREATE), /iptal edildi/);
});
