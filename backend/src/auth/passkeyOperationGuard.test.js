import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";

const { hasOperationPasskeyStepUp } = await import("./passkey.js");

test("operation-bound DEVICE_REVOKE proof satisfies the downstream re-auth guard", () => {
  assert.equal(hasOperationPasskeyStepUp({ passkeyStepUpAction: "DEVICE_REVOKE" }, "DEVICE_REVOKE"), true);
  assert.equal(hasOperationPasskeyStepUp({ passkeyStepUpAction: "SESSION_STEP_UP" }, "DEVICE_REVOKE"), false);
  assert.equal(hasOperationPasskeyStepUp({}, "DEVICE_REVOKE"), false);
});
