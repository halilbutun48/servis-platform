import test from "node:test";
import assert from "node:assert/strict";
import { isCanonicalScreenContextHelpPlan } from "./service.js";

function plan({ scopeTarget = "SELECTED_RECORD", objectClass = "SURFACE", operation = "EXPLAIN_CURRENT_SURFACE", screenContextIntent = true, writeBoundary = "NO_BUSINESS_WRITE" } = {}) {
  return {
    scopeTarget,
    typedRequest: { scopeTarget, screenContextIntent },
    canonicalRequest: {
      operation,
      semanticAction: { actionClass: "EXPLAIN", objectClass },
      safety: { writeBoundary },
    },
  };
}

test("selected-record follow-up keeps canonical surface guidance as the owner", () => {
  assert.equal(isCanonicalScreenContextHelpPlan(plan()), true);
});

test("current-screen surface guidance remains read-only and canonical", () => {
  assert.equal(isCanonicalScreenContextHelpPlan(plan({ scopeTarget: "CURRENT_SCREEN" })), true);
});

test("record explanation or business write does not enter surface guidance", () => {
  assert.equal(isCanonicalScreenContextHelpPlan(plan({ objectClass: "RECORD" })), false);
  assert.equal(isCanonicalScreenContextHelpPlan(plan({ writeBoundary: "BUSINESS_WRITE" })), false);
});
