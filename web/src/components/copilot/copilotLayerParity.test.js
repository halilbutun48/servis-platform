import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

test("shared Sefer Abi drawer stays interactive above route guidance", () => {
  assert.match(css, /\.copilotDrawer\s*\{[\s\S]*?z-index:\s*4310;[\s\S]*?pointer-events:\s*auto;/);
  assert.match(css, /\.copilotDrawer\s*>\s*\*\s*\{\s*pointer-events:\s*auto;\s*\}/);
  assert.match(css, /\.copilotDrawerHeader\s*\{\s*pointer-events:\s*auto;\s*\}/);
  assert.match(css, /\.copilotDrawer \.copilotChatSurface\s*\{[\s\S]*?pointer-events:\s*auto;[\s\S]*?overscroll-behavior:\s*contain;/);
  assert.match(css, /\.copilotDrawer \.copilotComposer,\s*\.copilotDrawer \.copilotComposerInputRow\s*\{\s*pointer-events:\s*auto;/);

  const drawer = readFileSync(new URL("./FloatingCopilotDrawer.jsx", import.meta.url), "utf8");
  const draftCard = readFileSync(new URL("./InteractiveDraftCard.jsx", import.meta.url), "utf8");
  assert.match(drawer, /zIndex:\s*activeOverlayLayer === "copilot" \|\| \(guidedTargetActive && activeOverlayLayer !== "guide"\) \? 9130 : 4210/);
  assert.match(drawer, /const SCREEN_GUIDE_JOB_TYPES = new Set\(\["SCREEN_MENU_GUIDE", "BUTTON_ACTION_GUIDE", "ROLE_HELP_GUIDE"\]\)/u);
  assert.match(drawer, /entityType: isScreenGuide \? "screen" : \(selection\?\.entityType \|\| "screen"\)/u);
  assert.match(drawer, /entityId: Number\(isScreenGuide \? screenContext\.screen\.id : \(selection\?\.entityId \|\| screenContext\.screen\.id\)\)/u);
  assert.match(drawer, /guidedModalDrawerPlacement/);
  assert.match(drawer, /guidedModalOpen[\s\S]*guidedModalDrawerPlacement/);
  assert.match(drawer, /function openFormPrepAction\(action\)/u);
  assert.match(drawer, /OPEN_ROOM_QUOTE_FLOOR_FORM/u);
  assert.match(drawer, /OPEN_ROOM_COST_FORM/u);
  assert.match(drawer, /OPEN_COMPANY_DEMAND_FORM/u);
  assert.match(drawer, /OPEN_COMPANY_BUDGET_FORM/u);
  assert.match(drawer, /OPEN_COMPANY_AGREEMENT_FORM/u);
  assert.match(drawer, /stashAgreementPrefill/u);
  assert.match(drawer, /startDate:.*effectiveDate/u);
  assert.match(drawer, /psv1:roomCostFormPrep:v1/u);
  assert.match(drawer, /psv1:companyBudgetFormPrep:v1/u);
  assert.match(drawer, /psv1:planning-flow-open/u);
  assert.match(drawer, /parsePeopleImportFile/u);
  assert.match(drawer, /buildPeopleImportPreview/u);
  assert.match(drawer, /writePeopleImportHandoff/u);
  assert.match(drawer, /COPILOT_PERSONEL_IMPORT_DRAFT_KEY/u);
  assert.match(drawer, /const handoffKey = writePeopleImportHandoff/u);
  assert.match(drawer, /copilot-personel-import-preview/u);
  assert.match(drawer, /Vardiya formunda düzelt ve açık onayla/u);
  assert.match(drawer, /M19-COMPANY-DEMAND-FORM-PREP-01/u);
  assert.match(drawer, /personelImportPreview\.shiftId/gu);
  assert.match(drawer, /const demandScopeKey = copilotAuthScopeKey\(token, me\)/u);
  assert.doesNotMatch(drawer, /Önce Vardiyalar ekranında bir vardiya seç/u);
  assert.doesNotMatch(drawer, /importPeopleToBackendApi/u);
  assert.match(drawer, /listening:\s*false/u);
  assert.match(draftCard, /preparedRows:\s*"Hazırlanan personel"/u);
  assert.match(draftCard, /locationReadyRows:\s*"Konumu hazır personel"/u);

  const panel = readFileSync(new URL("../../panels/shared/CopilotPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /OPEN_COMPANY_AGREEMENT_FORM/u);
  assert.match(panel, /stashAgreementPrefill/u);
  assert.match(panel, /startDate:.*effectiveDate/u);
});
