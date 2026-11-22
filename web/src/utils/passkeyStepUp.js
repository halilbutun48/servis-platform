import { getPasskeyStepUpOptions, verifyPasskeyStepUp, api } from "../api";
import { startPasskeyAuthentication } from "./passkey";

// CONT-32 P3A: the browser asks for a real user-verified Passkey assertion
// only after the bounded write guard asks for it. The resulting proof is sent
// once in a header and is consumed atomically by the backend guard.
export async function getPasskeyOperationProof({ token, action } = {}) {
  const options = await getPasskeyStepUpOptions({ action, token });
  const response = await startPasskeyAuthentication(options);
  const verified = await verifyPasskeyStepUp({ challengeId: options.challengeId, response, token });
  return String(verified?.passkeyStepUpToken || "");
}

export async function apiWithPasskeyStepUp(path, options = {}, action) {
  try {
    return await api(path, options);
  } catch (error) {
    if (String(error?.code || "") !== "PASSKEY_STEP_UP_REQUIRED") throw error;
    const proof = await getPasskeyOperationProof({ token: options.token, action });
    if (!proof) throw error;
    return api(path, {
      ...options,
      headers: { ...(options.headers || {}), "X-Passkey-Step-Up-Token": proof },
    });
  }
}
