import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";

const { buildPasskeyAuthenticatorSelection, normalizePasskeyAuthenticatorAttachment } = await import("./passkey.js");

test("registration keeps the existing QR-capable default when no attachment is selected", () => {
  assert.deepEqual(buildPasskeyAuthenticatorSelection(), {
    residentKey: "preferred",
    userVerification: "required",
  });
});

test("registration can explicitly request the local platform authenticator", () => {
  assert.deepEqual(buildPasskeyAuthenticatorSelection("platform"), {
    residentKey: "preferred",
    userVerification: "required",
    authenticatorAttachment: "platform",
  });
  assert.equal(normalizePasskeyAuthenticatorAttachment("PLATFORM"), "platform");
});

test("registration can explicitly keep QR and other cross-platform authenticators", () => {
  assert.deepEqual(buildPasskeyAuthenticatorSelection("cross-platform"), {
    residentKey: "preferred",
    userVerification: "required",
    authenticatorAttachment: "cross-platform",
  });
});

test("registration rejects an unknown attachment without weakening the ceremony", () => {
  assert.throws(
    () => buildPasskeyAuthenticatorSelection("remote-or-anything"),
    (error) => error?.code === "PASSKEY_AUTHENTICATOR_ATTACHMENT_INVALID" && error?.status === 400,
  );
});
