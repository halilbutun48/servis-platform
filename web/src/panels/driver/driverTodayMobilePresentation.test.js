import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const panelSource = fs.readFileSync(new URL("./TodayPanel.jsx", import.meta.url), "utf8");
const cssSource = fs.readFileSync(new URL("../../index.css", import.meta.url), "utf8");

test("driver today shifts keep a usable labelled mobile presentation", () => {
  assert.match(panelSource, /className="tbl driverTodayShiftTable"/u);
  assert.match(panelSource, /data-label="ID"/u);
  assert.match(panelSource, /data-label="Durum"/u);
  assert.match(panelSource, /data-label="Başlangıç"/u);
  assert.match(panelSource, /data-label="Bitiş"/u);
  assert.match(panelSource, /data-label="Aksiyon"/u);
  assert.match(cssSource, /@media \(max-width: 480px\) \{[\s\S]*\.driverTodayShiftTable[\s\S]*display: block;/u);
  assert.match(cssSource, /\.driverTodayShiftTable td::before[\s\S]*content: attr\(data-label\)/u);
  assert.match(cssSource, /\.driverTodayShiftTable td:last-child button[\s\S]*min-width: 120px/u);
});
