import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

// Browser ceremony helpers are intentionally separate from the existing
// TOTP UI. They are not wired into critical writes until the backend proof
// token is consumed by the canonical step-up guard in a later acceptance step.
export async function startPasskeyRegistration(optionsJSON) {
  return startRegistration({ optionsJSON });
}

export async function startPasskeyAuthentication(optionsJSON) {
  return startAuthentication({ optionsJSON });
}
