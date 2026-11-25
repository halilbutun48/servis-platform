import assert from "node:assert/strict";
import test from "node:test";

import {
  roomQuoteFloorFormInputsFromQuery,
  roomQuoteFloorFormPrefillToQuery,
} from "./roomQuoteFloorFormPrep.js";

test("ROOM teklif tabanı taslağı form sorgusuna ve form değerlerine aynı şekilde geri okunur", () => {
  const params = roomQuoteFloorFormPrefillToQuery({
    manualBaselineOperationalCostMinor: 100000,
    targetContributionBps: 2000,
    riskReserveBps: 500,
    quoteScenarioAmountMinor: 150000,
  });

  assert.deepEqual(
    roomQuoteFloorFormInputsFromQuery(params),
    {
      manualBaselineOperationalCostMinor: "100000",
      targetContributionBps: "2000",
      riskReserveBps: "500",
      quoteScenarioAmountMinor: "150000",
    },
  );
});

test("ROOM teklif tabanı form okuması geçersiz veya taşan değerleri kabul etmez", () => {
  assert.deepEqual(
    roomQuoteFloorFormInputsFromQuery(new URLSearchParams({
      manualBaselineOperationalCostMinor: "0",
      targetContributionBps: "10000",
      riskReserveBps: "-1",
      quoteScenarioAmountMinor: "not-a-number",
    })),
    {
      manualBaselineOperationalCostMinor: "",
      targetContributionBps: "",
      riskReserveBps: "",
      quoteScenarioAmountMinor: "",
    },
  );
});
