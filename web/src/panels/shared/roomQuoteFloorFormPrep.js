export const ROOM_QUOTE_FLOOR_FORM_PREP_VERSION = "M19-ROOM-QUOTE-FLOOR-FORM-PREP-01";

const QUERY_FIELDS = Object.freeze([
  "manualBaselineOperationalCostMinor",
  "targetContributionBps",
  "riskReserveBps",
  "quoteScenarioAmountMinor",
]);

function safeIntegerString(value, { minimum = 0, maximum = 1e15 } = {}) {
  const text = String(value ?? "").trim();
  if (!text || !/^\d+$/u.test(text)) return "";
  const number = Number(text);
  return Number.isSafeInteger(number) && number >= minimum && number <= maximum ? String(number) : "";
}

export function roomQuoteFloorFormInputsFromQuery(queryLike) {
  const get = typeof queryLike?.get === "function" ? (key) => queryLike.get(key) : (key) => queryLike?.[key];
  return {
    manualBaselineOperationalCostMinor: safeIntegerString(get("manualBaselineOperationalCostMinor"), { minimum: 1 }),
    targetContributionBps: safeIntegerString(get("targetContributionBps"), { maximum: 9999 }),
    riskReserveBps: safeIntegerString(get("riskReserveBps"), { maximum: 100000 }),
    quoteScenarioAmountMinor: safeIntegerString(get("quoteScenarioAmountMinor")),
  };
}

export function roomQuoteFloorFormPrefillToQuery(prefill = {}) {
  const params = new URLSearchParams();
  const inputs = roomQuoteFloorFormInputsFromQuery(prefill);
  QUERY_FIELDS.forEach((key) => {
    if (inputs[key]) params.set(key, inputs[key]);
  });
  return params;
}
