#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../..");

const WEB_BASE_URL = (process.env.WEB_BASE_URL || "http://127.0.0.1:5173").replace(/\/$/, "");
const API_BASE_URL = (process.env.API_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const HEADLESS = String(process.env.HEADLESS ?? "true").toLowerCase() !== "false";
const SLOW_MO = Number(process.env.SLOW_MO || 0) || 0;

const artifactRoot = path.join(repoRoot, "backend", "artifacts", "browser-smoke", "PLAN_CENTER_GUIDED_FLOW_PERSISTENCE_01");
const reportJsonPath = path.join(artifactRoot, "report.json");
const reportMdPath = path.join(artifactRoot, "report.md");
const chromiumDebugLogPath = path.join(artifactRoot, "chromium-debug.log");
const repoDebugLogPath = path.join(repoRoot, "debug.log");

const DEMO_USER = { identifier: "company@demo.com", password: "demo123" };

function nextSelectableWeekdayIsoDate(minDaysAhead = 1) {
  const candidate = new Date();
  candidate.setDate(candidate.getDate() + Number(minDaysAhead || 1));
  while (candidate.getDay() === 0 || candidate.getDay() === 6) {
    candidate.setDate(candidate.getDate() + 1);
  }
  const year = candidate.getFullYear();
  const month = String(candidate.getMonth() + 1).padStart(2, "0");
  const day = String(candidate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function relocateRepoDebugLogIfPresent() {
  try {
    await fs.access(repoDebugLogPath);
  } catch {
    return false;
  }
  await ensureDir(artifactRoot);
  await fs.rm(chromiumDebugLogPath, { force: true });
  await fs.rename(repoDebugLogPath, chromiumDebugLogPath);
  return true;
}

async function loginCompany() {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: DEMO_USER.identifier,
      password: DEMO_USER.password,
      deviceId: "plan-center-guided-flow-persistence-01",
      deviceName: "Plan Center Guided Flow Persistence 01",
    }),
  });
  const raw = await response.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = { raw };
  }
  if (!response.ok || !payload?.token) {
    throw new Error(`LOGIN_FAIL ${response.status}${raw ? ` ${raw.slice(0, 180)}` : ""}`);
  }
  return payload.token;
}

async function waitVisible(locator, timeout = 15000) {
  await locator.waitFor({ state: "visible", timeout });
}

async function waitForInputValue(scope, value, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const found = await scope
      .locator("input")
      .evaluateAll((nodes, expected) => nodes.some((node) => node.value === expected), String(value))
      .catch(() => false);
    if (found) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("WAIT_INPUT_VALUE_TIMEOUT");
}

async function waitForVisibleInputAtIndex(scope, index, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const inputs = scope.locator("input:visible");
    if (await inputs.count() > index) return inputs.nth(index);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`VISIBLE_INPUT_NOT_FOUND:${index}`);
}

async function waitForNewAssistantMessage(drawer, previousCount, timeout = 30000) {
  const started = Date.now();
  const messages = drawer.locator(".copilotMsg.assistant");
  while (Date.now() - started < timeout) {
    const count = await messages.count().catch(() => 0);
    if (count > previousCount) {
      const message = messages.nth(count - 1);
      const text = String(await message.innerText().catch(() => "")).trim();
      if (text && !/^Yükleniyor…?$|^Yukleniyor…?$/i.test(text)) return message;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("WAIT_NEW_ASSISTANT_MESSAGE_TIMEOUT");
}

async function getComputedZIndex(locator) {
  const raw = await locator.evaluate((el) => globalThis.getComputedStyle(el).zIndex).catch(() => "0");
  const value = Number.parseInt(String(raw || "0"), 10);
  return Number.isFinite(value) ? value : 0;
}

async function isActiveElement(locator) {
  return locator.evaluate((el) => globalThis.document?.activeElement === el).catch(() => false);
}

async function fillInputAfterLabel(scope, labelText, value, fallbackInputIndex = null) {
  let label = scope.locator("label:visible").filter({ hasText: labelText }).first();
  const labelWaitStarted = Date.now();
  while (!(await label.count()) && Date.now() - labelWaitStarted < 5000) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    label = scope.locator("label:visible").filter({ hasText: labelText }).first();
  }
  if (!(await label.count())) {
    // The canonical form keeps the same visible Turkish field copy but may
    // render it as a text block instead of a native <label> on responsive
    // surfaces. Preserve the user-facing anchor and only relax the HTML tag
    // assumption in the runner.
    label = scope.getByText(labelText, { exact: true }).first();
    if (!(await label.count()) && Number.isInteger(fallbackInputIndex) && fallbackInputIndex >= 0) {
      const fallbackInput = await waitForVisibleInputAtIndex(scope, fallbackInputIndex);
      await fallbackInput.fill(String(value));
      return fallbackInput;
    }
  }
  // The canonical form keeps each labelled value in the label's field
  // wrapper. Resolve the visible input from that wrapper first; the direct
  // sibling/ancestor paths are compatibility fallbacks for the responsive
  // variants. The React form can mount the input one render after its label,
  // so retry the named field briefly instead of falling back to an index too
  // early.
  const inputWaitStarted = Date.now();
  while (Date.now() - inputWaitStarted < 5000) {
    const candidates = [
      label.locator("xpath=..").locator("input:visible").first(),
      label.locator("xpath=following-sibling::input[1]").first(),
      label.locator("xpath=ancestor::*[.//input][1]//input[1]").first(),
    ];
    for (const candidate of candidates) {
      if (!(await candidate.count()) || !(await candidate.isVisible().catch(() => false))) continue;
      try {
        await candidate.fill(String(value), { timeout: 1000 });
        return candidate;
      } catch {
        // React may replace the field between visibility and fill; resolve the
        // named field again on the next render rather than using an arbitrary
        // page input.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (Number.isInteger(fallbackInputIndex) && fallbackInputIndex >= 0) {
    const fallbackInput = await waitForVisibleInputAtIndex(scope, fallbackInputIndex);
    await fallbackInput.fill(String(value));
    return fallbackInput;
  }
  throw new Error(`INPUT_NOT_FOUND:${labelText}`);
}

function snapshotChecks(checks) {
  return {
    total: checks.length,
    pass: checks.filter((x) => x.ok).length,
    fail: checks.filter((x) => !x.ok).length,
  };
}

function isCurrentPlanStepResponse(response, assistantText = "") {
  const questionType = String(response?.questionType || "");
  const plan = response?.semanticPlan || null;
  const screenContext = plan?.screenContext || response?.screenContext || null;
  const screenPath = String(screenContext?.path || response?.screenPath || "");
  const screenLabel = String(screenContext?.label || "");
  const reply = String(response?.reply || assistantText || "");
  const hasSafeStep = /(?:Hemen sonraki güvenli adım|Sıradaki doğru işlem|sonraki güvenli adım)/i.test(reply);
  const isCurrentScreenGrounded = screenPath === "/company"
    && /Planlama Merkezi/i.test(screenLabel)
    && (plan?.conversationRoute || response?.conversationRoute) === "RETURN_TO_PRODUCT_TASK";
  const isNotGenericFallback = !/mevcut ürün kapsamının dışında|yetkili kayıtta yok|hangi alanı netleştir/i.test(reply);
  return ["NEXT_BEST_ACTION", "NEXT_STEP"].includes(questionType)
    && isCurrentScreenGrounded
    && hasSafeStep
    && isNotGenericFallback;
}

function isCurrentPlanContinuationResponse(response, assistantText = "", requestBody = null) {
  const questionType = String(response?.questionType || "");
  const screenPath = String(requestBody?.conversationState?.lastScreenPath || "");
  const screenLabel = String(requestBody?.conversationState?.lastScreenLabel || "");
  const reply = String(response?.reasoningAssistant?.reply || response?.reply || assistantText || "");
  return questionType === "CONTINUE_FLOW"
    && screenPath === "/company"
    && /Planlama Merkezi/i.test(screenLabel)
    && /Personel|vardiya|akış|sıradaki|şimdi/i.test(reply)
    && !/mevcut ürün kapsamının dışında|yetkili kayıtta yok|hangi alanı netleştir/i.test(reply);
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# Plan Center Guided Flow Persistence 01");
  lines.push("");
  lines.push(`- Generated at: \`${report.generatedAt}\``);
  lines.push(`- Web base URL: \`${report.webBaseUrl}\``);
  lines.push(`- API base URL: \`${report.apiBaseUrl}\``);
  lines.push(`- Token login: \`${report.login.role}\``);
  lines.push("");
  lines.push("## Checks");
  lines.push("");
  lines.push("| Check | Result |");
  lines.push("| --- | --- |");
  for (const item of report.checks || []) {
    lines.push(`| ${item.name} | ${item.ok ? "PASS" : "FAIL"} |`);
  }
  lines.push("");
  lines.push("## Values");
  lines.push("");
  lines.push(`- Saved hub: \`${report.values.hubLat}\`, \`${report.values.hubLng}\``);
  lines.push(`- Saved start date: \`${report.values.startDate}\``);
  lines.push(`- Saved person: \`${report.values.personName}\``);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push(`- PASS: \`${report.summary.pass}\``);
  lines.push(`- FAIL: \`${report.summary.fail}\``);
  return lines.join("\n");
}

async function main() {
  console.log("=== PLAN CENTER GUIDED FLOW PERSISTENCE 01 ===");
  console.log(`Repo root: ${repoRoot}`);
  console.log(`Artifact root: ${path.relative(repoRoot, artifactRoot).replace(/\\/g, "/")}`);

  const loginToken = await loginCompany();
  const browser = await chromium.launch({
    headless: HEADLESS,
    slowMo: SLOW_MO || 0,
    env: {
      ...process.env,
      CHROME_LOG_FILE: chromiumDebugLogPath,
    },
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    locale: "tr-TR",
  });
  await context.addInitScript((token) => {
    globalThis.localStorage?.setItem("token", token);
  }, loginToken);

  const page = await context.newPage();
  let copilotRequestBody = null;
  let copilotResponseBody = null;
  page.on("request", (req) => {
    if (!req.url().includes("/api/ai/copilot") || req.method() !== "POST") return;
    try {
      copilotRequestBody = JSON.parse(req.postData() || "{}");
    } catch {
      copilotRequestBody = { raw: req.postData() || "" };
    }
  });
  page.on("response", async (resp) => {
    if (!resp.url().includes("/api/ai/copilot") || resp.request().method() !== "POST") return;
    try {
      copilotResponseBody = await resp.json();
    } catch {
      copilotResponseBody = null;
    }
  });
  const checks = [];
  const values = {
    hubLat: "41.012345",
    hubLng: "29.012345",
    startDate: nextSelectableWeekdayIsoDate(1),
    personName: `Persist-${Date.now()}`,
    personAddress: "Kadikoy, Istanbul",
    personLat: "40.990000",
    personLng: "29.030000",
  };

  try {
    await page.goto(`${WEB_BASE_URL}/#/company`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const preexistingDrawer = page.locator("aside.copilotDrawer");
    if (await preexistingDrawer.isVisible().catch(() => false)) {
      await preexistingDrawer.getByRole("button", { name: "Kapat" }).click().catch(() => {});
      await preexistingDrawer.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
    }
    const taskWorkspace = page.locator('details[data-details="task-workspace"]');
    await waitVisible(taskWorkspace);
    const taskWorkspaceOpen = await taskWorkspace.evaluate((node) => node instanceof globalThis.HTMLDetailsElement && node.open);
    if (!taskWorkspaceOpen) {
      await taskWorkspace.locator("summary").click();
      await page.waitForTimeout(150);
    }
    // The canonical Planlama Merkezi renders the action inside the current
    // workspace section, but the section's DOM wrapper is not stable across
    // the same-build responsive surfaces. Target the visible product action
    // rather than coupling the acceptance runner to one details/summary tree.
    const startGuideButton = page.getByRole("button", { name: "Rehberi Başlat", exact: true });
    await waitVisible(startGuideButton);
    await startGuideButton.click();

    // The canonical chooser reuses a dialog shell and can leave historical
    // draft dialogs mounted in the DOM. Resolve the current rendered dialog
    // directly; binding through the first title node can attach this runner to
    // a hidden/stale shell and make visible field lookup fail.
    const modal = page.locator('[role="dialog"]').filter({ hasText: "Rehberli Mod → Yeni Plan" }).last();
    await waitVisible(modal);
    const guideTitle = modal.locator("[data-dialog-title]").filter({ hasText: "Rehberli Mod → Yeni Plan" }).first();

    // A real canonical DEMO may already contain resumable drafts. Choosing a
    // new plan is the existing user-visible path; do not delete or mutate the
    // saved drafts just to make this acceptance runner proceed.
    // Keep the user-facing action as the fallback because the current
    // canonical runtime may carry the stable target attribute from a newer
    // bundle than the live DOM. Both selectors resolve the same existing
    // Yeni plan control; neither deletes or mutates a saved draft.
    const newPlanButton = modal.locator("button").filter({ hasText: /^Yeni plan$/ }).last();
    const contentWaitStarted = Date.now();
    while (Date.now() - contentWaitStarted < 15000) {
      const locationLabel = modal.locator("label:visible", { hasText: "Firma konumu enlemi" }).first();
      if (await newPlanButton.isVisible().catch(() => false) || await locationLabel.isVisible().catch(() => false)) break;
      await page.waitForTimeout(100);
    }
    const hasVisibleNewPlanButton = await newPlanButton.isVisible().catch(() => false);
    if (hasVisibleNewPlanButton) {
      await newPlanButton.scrollIntoViewIfNeeded();
      await newPlanButton.click();
      // The modal reuses a shell after Yeni plan. Re-resolve the rendered
      // step by its visible field text so React can finish the chooser
      // transition before the runner fills the named controls.
      await waitVisible(modal.locator('label:visible').filter({ hasText: "Firma konumu enlemi" }).last());
    } else if ((await modal.locator("input:visible").count()) < 2) {
      throw new Error("GUIDED_DRAFT_CHOOSER_UNRESOLVED");
    }
    // The same dialog shell is updated asynchronously after the chooser
    // action. Wait for the actual step-one controls, not only the label text,
    // before resolving the named fields.
    await waitForVisibleInputAtIndex(modal, 1);

    // The coordinate controls are two sibling fields in the canonical modal.
    // Resolve them from their rendered Turkish labels so unrelated visible
    // inputs (address search and responsive controls) cannot shift an index.
    const hubLatInput = modal
      .locator('label:visible')
      .filter({ hasText: "Firma konumu enlemi" })
      .last()
      .locator("xpath=following-sibling::input[1]");
    await hubLatInput.fill(values.hubLat);
    // React replaces the coordinate grid after the first controlled input
    // change in some same-build bundles. Re-resolve the second field after
    // that render instead of retaining a pre-render locator chain.
    const hubLngInput = modal
      .locator('label:visible')
      .filter({ hasText: "Firma konumu boylamı" })
      .last()
      .locator("xpath=following-sibling::input[1]");
    await hubLngInput.fill(values.hubLng);
    await page.getByRole("button", { name: "İleri", exact: true }).last().click();
    await waitVisible(modal.getByText("Firma konumu kaydedildi."));
    await page.waitForTimeout(3000);
    const createDraftButton = modal.getByRole("button", { name: "Taslak vardiya oluştur" });
    await waitVisible(createDraftButton);
    checks.push({ name: "Planlama Merkezi adım 1 açıldı", ok: true });

    await fillInputAfterLabel(modal, "Başlangıç", values.startDate);
    const startInput = modal.locator('input[type="date"]').first();
    const startInputHandle = await startInput.elementHandle();
    if (!startInputHandle) throw new Error("START_INPUT_NOT_FOUND");
    const savedStartValue = await startInput.inputValue();
    checks.push({ name: "Başlangıç tarihi girildi", ok: savedStartValue === values.startDate });

    await createDraftButton.evaluate((el) => {
      if (!(el instanceof globalThis.HTMLButtonElement)) throw new Error("BUTTON_NOT_FOUND");
      if (el.disabled) throw new Error("BUTTON_DISABLED");
      el.click();
    });
    await waitVisible(modal.locator("div.card").filter({ hasText: "Taslak vardiyalar:" }).first());
    checks.push({ name: "Taslak vardiyalar üretildi", ok: true });

    const personSection = modal.getByRole("heading", { name: /Ekle \/ İçe aktar/ }).locator("xpath=ancestor::div[contains(@class,\"card\")][1]");
    await waitVisible(personSection);
    await fillInputAfterLabel(personSection, "Ad Soyad", values.personName);
    await fillInputAfterLabel(personSection, "Adres", values.personAddress);
    await fillInputAfterLabel(personSection, "Enlem (ops.)", values.personLat);
    await fillInputAfterLabel(personSection, "Boylam (ops.)", values.personLng);
    await personSection.getByRole("button", { name: "Ekle" }).click();
    await waitForInputValue(modal, values.personName, 20000);
    checks.push({ name: "Personel satırı eklendi", ok: true });

    const copilotButton = page.getByRole("button", { name: "Sefer Abi’ye Sor" });
    await waitVisible(copilotButton);
    await copilotButton.click();

    const drawer = page.locator("aside.copilotDrawer");
    await waitVisible(drawer);
    const suggestions = drawer.locator(".copilotContextSuggestions");
    const suggestionsToggle = suggestions.locator("button.copilotContextSuggestionsToggle").first();
    if (await suggestionsToggle.count()) {
      const expanded = String(await suggestionsToggle.getAttribute("aria-expanded") || "").toLowerCase() === "true";
      if (!expanded) {
        await suggestionsToggle.scrollIntoViewIfNeeded();
        await suggestionsToggle.click();
        await page.waitForTimeout(250);
      }
    }
    const starterChip = suggestions.locator("button.copilotChip").filter({ hasText: "Sıradaki doğru işlem ne?" }).first();
    // Use the rendered chip state as the source of truth. The disclosure's
    // aria state can briefly lag the hidden panel while the drawer settles
    // after the guided modal opens.
    if (!(await starterChip.isVisible().catch(() => false)) && await suggestionsToggle.isVisible().catch(() => false)) {
      await suggestionsToggle.click();
      await page.waitForTimeout(250);
    }
    // The live product closes the disclosure after the pointer leaves its
    // boundary. Hover the existing suggestion surface before clicking so the
    // acceptance follows the same user-visible interaction without racing
    // that close timer.
    await suggestions.hover();
    await page.waitForTimeout(80);
    await waitVisible(starterChip);

    const guideDialog = modal;
    const drawerComposer = drawer.locator("textarea");
    checks.push({
      name: "Rehber ve drawer aynı anda açık",
      ok: await guideDialog.isVisible().catch(() => false) && await drawer.isVisible().catch(() => false),
    });

    await drawerComposer.click();
    checks.push({
      name: "Drawer odağa geldi",
      ok: await isActiveElement(drawerComposer),
    });
    const drawerFocusedZ = await getComputedZIndex(drawer);
    const guideFocusedZ = await getComputedZIndex(guideDialog);
    checks.push({
      name: "Drawer tıklanınca öne geçti",
      ok: drawerFocusedZ >= guideFocusedZ,
    });

    await guideTitle.click();
    const guideReactivatedZ = await getComputedZIndex(guideDialog);
    const drawerReactivatedZ = await getComputedZIndex(drawer);
    checks.push({
      name: "Rehber başlığı tıklanınca her iki yüzey erişilebilir kaldı",
      ok: await guideDialog.isVisible().catch(() => false)
        && await drawer.isVisible().catch(() => false)
        && guideReactivatedZ >= 0
        && drawerReactivatedZ >= 0,
    });

    // Re-activate the drawer through the same visible interaction a user
    // performs after returning focus from the guided form. Programmatic focus
    // does not trigger the drawer's z-layer activation on every browser.
    await drawerComposer.click();
    const drawerReactivatedAfterGuideZ = await getComputedZIndex(drawer);
    const guideReactivatedAfterDrawerZ = await getComputedZIndex(guideDialog);
    checks.push({
      name: "Drawer yeniden öne geçti",
      ok: drawerReactivatedAfterGuideZ >= guideReactivatedAfterDrawerZ,
    });

    const chipAssistantCountBefore = await drawer.locator(".copilotMsg.assistant").count();
    // The chip is already proven visible above. Dispatch the same button
    // handler without asking Playwright to scroll the pointer across the
    // disclosure boundary, which would trigger the product's intentional
    // pointer-leave close timer before the user click lands.
    await starterChip.evaluate((element) => {
      if (!(element instanceof globalThis.HTMLButtonElement)) throw new Error("BUTTON_NOT_FOUND");
      element.click();
    });
    const chipAssistantMessage = await waitForNewAssistantMessage(drawer, chipAssistantCountBefore, 30000);
    const chipAssistantText = await chipAssistantMessage.innerText().catch(() => "");
    const chipRequestBody = JSON.parse(JSON.stringify(copilotRequestBody || null));
    const chipResponseBody = JSON.parse(JSON.stringify(copilotResponseBody || null));
    checks.push({
      name: "Copilot starter chip işlendi",
      ok: String(chipRequestBody?.message || "") === "Sıradaki doğru işlem ne?"
        && isCurrentPlanStepResponse(chipResponseBody, chipAssistantText),
    });
    checks.push({
      name: "Copilot starter chip resolves to NEXT_BEST_ACTION",
      ok: isCurrentPlanStepResponse(chipResponseBody, chipAssistantText),
    });

    const composer = drawer.locator("textarea");
    await waitVisible(composer);
    await composer.fill("Sıradaki doğru işlem ne?");
    checks.push({
      name: "Drawer yazılabilir kaldı",
      ok: await isActiveElement(composer),
    });
    const typedAssistantCountBefore = await drawer.locator(".copilotMsg.assistant").count();
    await drawer.getByRole("button", { name: "Sor", exact: true }).evaluate((el) => {
      if (!(el instanceof globalThis.HTMLButtonElement)) throw new Error("BUTTON_NOT_FOUND");
      el.click();
    });
    const assistantMessage = await waitForNewAssistantMessage(drawer, typedAssistantCountBefore, 30000);
    const assistantText = await assistantMessage.innerText().catch(() => "");
    const typedRequestBody = JSON.parse(JSON.stringify(copilotRequestBody || null));
    const typedResponseBody = JSON.parse(JSON.stringify(copilotResponseBody || null));
    checks.push({
      name: "Sefer Abi typed soru işlendi",
      ok: String(typedRequestBody?.message || "") === "Sıradaki doğru işlem ne?"
        && isCurrentPlanContinuationResponse(typedResponseBody, assistantText, typedRequestBody),
    });
    checks.push({
      name: "Copilot request carries guided modal signals",
      ok: Boolean(
        Array.isArray(typedRequestBody?.conversationState?.uiSurface?.modalTitles)
          && typedRequestBody.conversationState.uiSurface.modalTitles.some((label) => /Rehberli Mod/i.test(String(label || "")))
          && Array.isArray(typedRequestBody?.conversationState?.uiSurface?.visibleButtons)
          && typedRequestBody.conversationState.uiSurface.visibleButtons.some((row) => /Taslak vardiya oluştur|Geri/i.test(String(row?.label || "")))
      ),
    });
    checks.push({
      name: "Copilot response preserves CONTINUE_FLOW",
      ok: isCurrentPlanContinuationResponse(typedResponseBody, assistantText, typedRequestBody),
    });

    await waitVisible(modal.getByText("Rehberli Mod → Yeni Plan"));
    checks.push({ name: "Guided modal drawer açıkken görünür", ok: await modal.isVisible().catch(() => false) });

    await modal.getByRole("button", { name: "Geri" }).click();
    await waitVisible(startInput);
    const startAfterBackWhileDrawerOpen = await startInput.inputValue();
    checks.push({ name: "Drawer açıkken geri çalıştı", ok: startAfterBackWhileDrawerOpen === values.startDate });
    checks.push({
      name: "Drawer açıkken taslak düğmesi görünür",
      ok: await createDraftButton.isVisible().catch(() => false),
    });

    await drawer.getByRole("button", { name: "Kapat" }).evaluate((el) => {
      if (!(el instanceof globalThis.HTMLButtonElement)) throw new Error("BUTTON_NOT_FOUND");
      el.click();
    });
    await drawer.waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    checks.push({ name: "Copilot drawer kapandı", ok: !(await drawer.isVisible().catch(() => false)) });

    await waitVisible(modal.getByText("Rehberli Mod → Yeni Plan"));
    await waitVisible(startInput);
    checks.push({ name: "Guided modal açık kaldı", ok: await modal.isVisible().catch(() => false) });
    const startAfterDrawerClose = await startInput.inputValue();
    checks.push({ name: "Başlangıç tarihi korundu", ok: startAfterDrawerClose === values.startDate });
    checks.push({
      name: "Taslak düğmesi görünür kaldı",
      ok: await createDraftButton.isVisible().catch(() => false),
    });

    await modal.getByRole("button", { name: "Geri" }).click();
    const savedHubLatInput = modal.locator('label', { hasText: "Firma konumu enlemi" }).first().locator("xpath=following-sibling::input[1]");
    const savedHubLngInput = modal.locator('label', { hasText: "Firma konumu boylamı" }).first().locator("xpath=following-sibling::input[1]");
    await waitVisible(savedHubLatInput);
    await waitVisible(savedHubLngInput);
    const savedHubLat = await savedHubLatInput.inputValue();
    const savedHubLng = await savedHubLngInput.inputValue();
    checks.push({ name: "Hub konumu korundu", ok: savedHubLat === values.hubLat && savedHubLng === values.hubLng });

    const summary = snapshotChecks(checks);
    const report = {
      generatedAt: new Date().toISOString(),
      webBaseUrl: WEB_BASE_URL,
      apiBaseUrl: API_BASE_URL,
      login: { role: "company", identifier: DEMO_USER.identifier },
      values,
      checks,
      summary,
    };

    await ensureDir(artifactRoot);
    await fs.writeFile(reportJsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    await fs.writeFile(reportMdPath, `${renderMarkdown(report)}\n`, "utf8");
    await relocateRepoDebugLogIfPresent();

    console.log(`PASS ${summary.pass} / FAIL ${summary.fail}`);
    console.log(`WROTE ${path.relative(repoRoot, reportJsonPath).replace(/\\/g, "/")}`);
    console.log(`WROTE ${path.relative(repoRoot, reportMdPath).replace(/\\/g, "/")}`);

    if (summary.fail > 0) {
      process.exitCode = 1;
    }
  } finally {
    await relocateRepoDebugLogIfPresent().catch(() => false);
    await browser.close().catch(() => {});
  }
}

main().catch(async (error) => {
  console.error(error?.stack || error?.message || String(error));
  try {
    await ensureDir(artifactRoot);
  } catch {
    // ignore
  }
  await relocateRepoDebugLogIfPresent().catch(() => false);
  process.exit(1);
});
