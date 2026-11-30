import assert from "node:assert/strict";
import test from "node:test";

import { buildShiftCostInputs } from "./costScenario.js";

test("shift cost inputs include evidenced empty kilometres in total distance", () => {
  const inputs = buildShiftCostInputs({
    routeSnapshotDistanceM: 6250,
    emptyDistanceKm: 4.8,
    emptyDistanceEvidenceRef: "SEFERPAKT_DEMO_2026_CANONICAL_V1:GARAGE_ROUTE_3",
    emptyDistanceReason: "verified depot reposition distance",
  });

  assert.equal(inputs.serviceDistanceKm, 6.25);
  assert.equal(inputs.emptyDistanceKm, 4.8);
  assert.equal(inputs.totalDistanceKm, 11.05);
});

test("shift cost inputs keep total distance fail-closed without empty-distance evidence", () => {
  const inputs = buildShiftCostInputs({
    routeSnapshotDistanceM: 6250,
    emptyDistanceKm: 4.8,
  });

  assert.equal(inputs.serviceDistanceKm, 6.25);
  assert.equal(inputs.emptyDistanceKm, undefined);
  assert.equal(inputs.totalDistanceKm, 6.25);
});
