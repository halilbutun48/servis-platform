import assert from "node:assert/strict";
import test from "node:test";
import { getApiErrorInfo, makeHttpError } from "./apiContract.js";

test("TOTP setup guard remains 403 while its user-facing message stays Turkish", () => {
  const error = makeHttpError(403, {
    error: {
      code: "TOTP_SETUP_REQUIRED",
      message: "TOTP_SETUP_REQUIRED",
    },
  });

  assert.equal(error.status, 403);
  assert.equal(error.code, "TOTP_SETUP_REQUIRED");
  assert.equal(error.message, "Bu işlem için ek güvenlik doğrulamasını tamamlamanız gerekiyor.");
  assert.doesNotMatch(error.message, /TOTP_SETUP_REQUIRED/);

  const info = getApiErrorInfo(error);
  assert.equal(info.status, 403);
  assert.equal(info.code, "TOTP_SETUP_REQUIRED");
  assert.equal(info.message, "Bu işlem için ek güvenlik doğrulamasını tamamlamanız gerekiyor.");
});
