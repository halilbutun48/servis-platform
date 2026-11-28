import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./ShiftPeopleTab.jsx", import.meta.url), "utf8");
const actionContext = source.match(/buildShiftPeopleTabActions\(\{([\s\S]*?)\}\);/u)?.[1] || "";

test("shift people actions receive persisted-stop mapping helpers", () => {
  assert.match(actionContext, /\bmapPersistedStopsForDisplay,\s/);
  assert.match(actionContext, /\bstripHubStop,\s/);
});

test("personel dosyası açık onaydan önce iş verisine yazmaz", () => {
  const importPreviewPhase = source.match(/async function importFile\(file\)\s*\{([\s\S]*?)\n\s*\}\n\n\s*async function confirmImport/u)?.[1] || "";
  assert.doesNotMatch(importPreviewPhase, /importPeopleToBackendApi/);
  assert.match(source, /const \[pendingImport, setPendingImport\] = useState\(null\)/u);
  assert.match(source, /onConfirmImport=\{confirmImport\}/u);
  assert.match(source, /setPendingImport\(null\);/u);
});
