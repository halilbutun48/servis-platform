import test from "node:test";
import assert from "node:assert/strict";
import {
  shouldDeferProductAwarenessForScreenHelp,
  shouldUseCanonicalSurfaceGuidance,
} from "./service.js";
import { resolveCanonicalConversationRequest } from "./chat/canonicalSemanticRequest.js";

test("canonical PERSONEL current-service surface guidance stays ahead of broad awareness fallback", () => {
  assert.equal(
    shouldDeferProductAwarenessForScreenHelp({
      genericCurrentSurfaceGuidance: true,
      canonicalSurfaceView: true,
      relationRecordRequest: false,
      unsupportedCompanyAdminSurface: false,
    }),
    true,
  );
});

test("record relation and unsupported company admin paths retain awareness ownership", () => {
  assert.equal(
    shouldDeferProductAwarenessForScreenHelp({
      genericCurrentSurfaceGuidance: true,
      relationRecordRequest: true,
    }),
    false,
  );
  assert.equal(
    shouldDeferProductAwarenessForScreenHelp({
      genericCurrentSurfaceGuidance: true,
      unsupportedCompanyAdminSurface: true,
    }),
    false,
  );
});

test("canonical PERSONEL VIEW surface is not blocked by a workflow intent", () => {
  assert.equal(
    shouldUseCanonicalSurfaceGuidance({
      screenPath: "/personel/my",
      canonicalSurfaceView: true,
      hasExplicitCandidateRecord: false,
      canonicalScreenContextHelp: false,
    }),
    true,
  );
  assert.equal(
    shouldUseCanonicalSurfaceGuidance({
      screenPath: "/personel/my",
      canonicalSurfaceView: true,
      hasExplicitCandidateRecord: true,
      canonicalScreenContextHelp: false,
    }),
    false,
  );
});

test("PERSONEL current-service colloquial view request keeps the operational situation owner", () => {
  const result = resolveCanonicalConversationRequest({
    message: "Bugün servisimi görebilir miyim?",
    user: { id: 301, role: "PERSONEL" },
    screenContext: {
      path: "/personel/my",
      label: "Servisim",
      role: "PERSONEL",
      surfaceRole: "PERSONEL",
      selectedEntityType: "service_request",
      selectedEntityId: 6,
    },
  });

  assert.equal(result.request.operation, "ASSESS_CURRENT_SITUATION");
  assert.equal(result.request.domain, "OPERATIONS");
  assert.equal(result.canonicalShape.taskType, "SITUATION");
});
