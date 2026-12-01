import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const panelSource = fs.readFileSync(new URL("./DriversPanel.jsx", import.meta.url), "utf8");
const cssSource = fs.readFileSync(new URL("../../index.css", import.meta.url), "utf8");

test("ROOM driver management keeps cards and actions responsive without changing handlers", () => {
  assert.match(panelSource, /className="roomDriversManagementGrid"/u);
  assert.match(panelSource, /className="roomDriversManagementList"/u);
  assert.match(panelSource, /className="roomDriversManagementActions"/u);
  assert.match(cssSource, /\.roomDriversManagementGrid\s*\{[^}]*grid-template-columns:\s*minmax\(0,/su);
  assert.match(cssSource, /\.roomDriversManagementGrid\s*\{[^}]*min-width:\s*0/su);
  assert.match(cssSource, /@media\s*\(max-width:\s*900px\)\s*\{[\s\S]*?\.roomDriversManagementGrid\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/su);
  assert.match(cssSource, /\.roomDriversManagementGrid\s*>\s*\*,[\s\S]*?\.roomDriversManagementList,[\s\S]*?\.roomDriversManagementTable\s*\{[\s\S]*?min-width:\s*0/su);
  assert.match(cssSource, /\.roomDriversManagementActions\s*\{[^}]*flex-wrap:\s*wrap/su);
  assert.match(panelSource, /async function createDriver/u);
  assert.match(panelSource, /async function resetPin/u);
  assert.match(panelSource, /async function resetDevice/u);
});
