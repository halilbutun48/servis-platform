import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const panelSource = fs.readFileSync(path.join(directory, "panels/shared/TrustedDevicesPanel.jsx"), "utf8");
const apiSource = fs.readFileSync(path.join(directory, "api.js"), "utf8");
const appSource = fs.readFileSync(path.join(directory, "App.jsx"), "utf8");
const navSource = fs.readFileSync(path.join(directory, "utils/roleNavigation.js"), "utf8");

test("trusted device UX keeps the safe enrollment and recovery boundary visible", () => {
  assert.match(panelSource, /getPasskeyRegistrationOptions/);
  assert.match(panelSource, /createPasskeyEnrollmentRequest/);
  assert.match(panelSource, /İlk cihaz kaydı için onay iste/);
  assert.match(panelSource, /createPasskeyCrossDeviceEnrollmentRequest/);
  assert.match(panelSource, /trusted-device-cross-device-request/);
  assert.match(panelSource, /Başka cihaz kayıt talebiniz mevcut güvenilir cihazınızın işlem bağlı Passkey onayını bekliyor/);
  assert.match(panelSource, /Başka cihaz kaydını onayla/);
  assert.match(panelSource, /CROSS_DEVICE_ENROLLMENT/);
  assert.match(panelSource, /INITIAL_ENROLLMENT/);
  assert.match(panelSource, /listPasskeyEnrollmentApprovals\(token\)/);
  assert.match(panelSource, /Yetkili kurum onayının süresi dolmuş/);
  assert.match(panelSource, /trusted-device-enrollment-approval/);
  assert.match(panelSource, /İlk cihaz kaydını onayla/);
  assert.match(panelSource, /ENROLLMENT_APPROVAL_ISSUE/);
  assert.match(panelSource, /passkeyStepUpToken/);
  assert.match(panelSource, /getOptionalAdminPasskeyStepUpToken/);
  assert.match(apiSource, /issuePasskeyEnrollmentApproval[\s\S]*x-passkey-step-up-token/);
  assert.match(apiSource, /issuePasskeyRecoveryApproval[\s\S]*x-passkey-step-up-token/);
  assert.match(apiSource, /cross-device-enrollment-requests/);
  assert.match(apiSource, /issuePasskeyOwnerBootstrapApproval[\s\S]*owner-bootstrap\/approvals/);
  assert.match(panelSource, /VITE_PASSKEY_OWNER_BOOTSTRAP_ENABLED/);
  assert.match(panelSource, /trusted-device-owner-bootstrap-grant/);
  assert.match(panelSource, /İzole yönetici onayını uygula/);
  assert.match(panelSource, /PASSKEY_OWNER_BOOTSTRAP_TARGET_MISMATCH/);
  assert.match(panelSource, /currentPassword/);
  assert.match(panelSource, /PASSKEY_REGISTRATION_REAUTH_REQUIRED/);
  assert.match(panelSource, /Son güvenilir cihaz kaldırılamaz/);
  assert.match(panelSource, /yalnızca cihaz kimliğiyle geri vermiyoruz/);
  assert.match(panelSource, /Hesap kurtarma onayı bulundu/);
  assert.match(panelSource, /önceki güvenilir cihazlar iptal edilir/);
  assert.match(panelSource, /Cihaz PIN'i veya biyometrik doğrulama tarayıcının kendi güvenli penceresinde alınır/);
  assert.doesNotMatch(panelSource, /challengeId.*Kullanıcı/);
});

test("trusted device UX is a real protected shared route with supported-role navigation", () => {
  assert.match(appSource, /TrustedDevicesPanel/);
  assert.match(appSource, /\/shared\/security-devices/);
  assert.match(navSource, /Güvenilir Cihazlar/);
  assert.match(navSource, /TRUSTED_DEVICES_ENTRY/);
});
