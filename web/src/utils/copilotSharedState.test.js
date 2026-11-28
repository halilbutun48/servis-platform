import assert from "node:assert/strict";
import test from "node:test";
import { compactCopilotMessages, writeCopilotSharedState } from "./copilotSharedState.js";

test("shared copilot persistence redacts raw address text", () => {
  const previous = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  try {
    const messages = compactCopilotMessages([{ role: "user", text: "Adresim: Gebze, Organize Sanayi No: 12" }]);
    assert.doesNotMatch(messages[0].text, /Gebze|Organize Sanayi|No: 12/u);
    writeCopilotSharedState({ scopeKey: "auth:test", messages, draft: "Adres: Gebze, Organize Sanayi No: 12" });
    assert.doesNotMatch(values.get("psv1:copilot:shared-state:v1"), /Gebze|Organize Sanayi|No: 12/u);
  } finally {
    globalThis.localStorage = previous;
  }
});
