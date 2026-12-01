import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { formatDateTimeTR } from "../../utils/time.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const routePanelSource = fs.readFileSync(path.join(here, "RoutePanel.jsx"), "utf8");

test("driver route renders shift boundaries with the canonical Turkish timezone formatter", () => {
  assert.match(routePanelSource, /formatDateTimeTR\(shift\.startAt\)/);
  assert.match(routePanelSource, /formatDateTimeTR\(shift\.endAt\)/);
  assert.doesNotMatch(routePanelSource, /Başlangıç:\s*\{String\(shift\.startAt\)\}/u);
  assert.doesNotMatch(routePanelSource, /Bitiş:\s*\{String\(shift\.endAt\)\}/u);
  assert.match(formatDateTimeTR("2026-12-01T06:00:00.000Z"), /01\.12\.2026 09:00/u);
  assert.match(formatDateTimeTR("2026-12-01T08:00:00.000Z"), /01\.12\.2026 11:00/u);
});

test("driver route uses one ordered stop collection for summary and map", () => {
  assert.match(routePanelSource, /\{orderedStops\.length\s*\?\s*\(/u);
  assert.match(routePanelSource, /stops=\{orderedStops\}/u);
  assert.match(routePanelSource, /driverRoute:\$\{shift\?\.id \?\? "x"\}:\$\{orderedStops\.length\}/u);
});
