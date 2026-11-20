import assert from "node:assert/strict";
import test from "node:test";

import { resolveCopilotGuidedTarget } from "./copilotUiElementAnchor.js";

test("SUPER_ADMIN Denetim Paneli navigation resolves the live control", () => {
  const result = resolveCopilotGuidedTarget({
    user: { id: 77, role: "SUPER_ADMIN" },
    screenContext: {
      id: 6104,
      path: "/superadmin/copilot",
      label: "Sefer Abi Terminali",
      role: "SUPER_ADMIN",
      uiHints: {
        visibleButtons: [{
          label: "Denetim Paneli",
          targetKey: "superadmin:operations",
          semanticType: "button",
          identitySource: "CANONICAL",
        }],
      },
    },
    semanticPlan: {
      family: "UI_GUIDANCE",
      explicitUiGuidance: true,
      workflowIntent: "OPEN_SURFACE",
      typedRequest: { taskType: "SCREEN_CONTEXT", screenContextIntent: true, targetEntityType: "SURFACE" },
      canonicalRequest: {
        operation: "NAVIGATE_AUTHORIZED_SURFACE",
        currentRequest: { normalizedMeaning: "denetim paneli ac." },
      },
    },
    message: "Denetim Paneli aç.",
  });

  assert.equal(result.status, "FOUND");
  assert.equal(result.targetKey, "superadmin:operations");
  assert.equal(result.safeAction, "NAVIGATE");
});

test("CREATE_SHIFT BACK guidance resolves the live canonical Geri control", () => {
  const result = resolveCopilotGuidedTarget({
    user: { id: 91, role: "COMPANY", companyId: 14 },
    screenContext: {
      id: 2101,
      path: "/company",
      label: "Planlama Merkezi",
      role: "COMPANY",
      uiHints: {
        workflowState: {
          workflowId: "COMPANY_GUIDED_NEW_PLAN",
          activeStepOrdinal: 3,
          currentTargetKey: "company-shifts:step3:personnel-import",
          currentTargetLabel: "Dosya seç",
          source: "LIVE_UI",
        },
        visibleButtons: [
          { label: "Geri", targetKey: "company-shifts:step3:back", semanticType: "button", identitySource: "CANONICAL" },
          { label: "Dosya seç", targetKey: "company-shifts:step3:personnel-import", semanticType: "button", identitySource: "CANONICAL" },
        ],
      },
    },
    semanticPlan: {
      family: "CONTINUE_CURRENT_REASONING",
      workflowIntent: "CREATE_SHIFT",
      continuationAction: "BACK",
      continuationBasePlan: { family: "UI_GUIDANCE", workflowIntent: "CREATE_SHIFT" },
      typedRequest: { continuationAction: "BACK", taskType: "CONTINUE_CURRENT_REASONING" },
    },
    message: "geri dön",
  });

  assert.equal(result.status, "FOUND");
  assert.equal(result.targetKey, "company-shifts:step3:back");
  assert.equal(result.label, "Geri");
  assert.equal(result.identitySource, "CANONICAL");
});

test("CREATE_SHIFT continuation does not revive a stale menu target", () => {
  const result = resolveCopilotGuidedTarget({
    user: { id: 92, role: "COMPANY", companyId: 14 },
    screenContext: {
      id: 2101,
      path: "/company",
      label: "Planlama Merkezi",
      role: "COMPANY",
      uiHints: {
        visibleButtons: [
          { label: "Rehberi Başlat", targetKey: "company:guided-plan-start", semanticType: "button", identitySource: "CANONICAL" },
          { label: "Personel bağlantıları", targetKey: "company:access-links", semanticType: "button", identitySource: "CANONICAL" },
        ],
      },
    },
    semanticPlan: {
      family: "CONTINUE_CURRENT_REASONING",
      workflowIntent: "CREATE_SHIFT",
      continuationAction: "CONTINUE",
      currentTargetReference: { targetKey: "company:access-links" },
      continuationBasePlan: { family: "UI_GUIDANCE", workflowIntent: "CREATE_SHIFT" },
      typedRequest: { continuationAction: "CONTINUE", taskType: "CONTINUE_CURRENT_REASONING" },
    },
    message: "devam",
  });

  assert.equal(result.status, "FOUND");
  assert.equal(result.targetKey, "company:guided-plan-start");
  assert.equal(result.label, "Rehberi Başlat");
});
