import assert from "node:assert/strict";
import test from "node:test";

import { normalizeSeferAbiUserFacingPayload, normalizeTurkishComposition } from "./userFacingLanguageNormalizer.js";

test("TEST_SIMULATED route provenance is visible as DEMO without leaking the enum", () => {
  const rendered = normalizeTurkishComposition(
    "2 planlanan durak: TEST_SIMULATED DemoOrganizasyon Durak 2 • 6,44 km planlanan yol ağı mesafesi • gerçek GPS/sürüş kanıtı değil",
  );

  assert.match(rendered, /DEMO DemoOrganizasyon Durak 2/iu);
  assert.doesNotMatch(rendered, /TEST_SIMULATED|Bu durum için güvenli bir açıklama veremiyorum/iu);
  assert.match(rendered, /gerçek GPS\/konum\/sürüş kanıtı değil/iu);
});

test("mevcut UI handoff prefill değerleri kullanıcı dili normalizasyonunda bozulmaz", () => {
  const payload = normalizeSeferAbiUserFacingPayload({
    semanticPlan: { family: "SCREEN_CONTEXT" },
    quickActions: [{
      actionKind: "APPLY_REPORT_FILTER",
      label: "Rapor filtresini uygula",
      prefill: { reportTab: "shifts", filterValue: "22", periodStart: "2026-12-01" },
    }],
  });

  assert.equal(payload.quickActions[0].actionKind, "APPLY_REPORT_FILTER");
  assert.equal(payload.quickActions[0].prefill.reportTab, "shifts");
  assert.equal(payload.quickActions[0].prefill.filterValue, "22");
  assert.equal(payload.quickActions[0].prefill.periodStart, "2026-12-01");
});
