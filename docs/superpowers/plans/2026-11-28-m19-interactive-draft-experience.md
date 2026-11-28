# M19 Interactive Draft Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the existing M19 structured preparation state visible and actionable as one truthful interactive Sefer Abi draft card on both chat surfaces, without introducing a new draft owner or business-write path.

**Architecture:** A small pure model normalizes existing `demandDraft`, `budgetDraft`, ROOM cost state, form handoff and personel-preview payloads into a shared presentation contract. `InteractiveDraftCard` renders that contract and delegates every action to the existing conversation/form owners. `ChatMessageBubble`/`ChatThread`, `FloatingCopilotDrawer`, and `CopilotPanel` share the renderer; backend payloads and existing session handoff remain authoritative.

**Tech Stack:** React, existing Sefer Abi chat state, existing form-handoff actions, Node test runner, current canonical Chromium runtime.

**Spec:** `docs/superpowers/specs/2026-11-28-m19-interactive-draft-experience-design.md`

## Global Constraints

- Preserve existing PASS evidence and user WIP; reopen only changed or invalidated scope.
- No new draft engine, durable draft store, parser, planner, API or parallel form system.
- `RAW_ADDRESS_PERSISTENCE=0` and `RAW_ADDRESS_EXTERNAL_QUERY=0` remain enforced.
- Backend authorization/business validation remains authoritative; Sefer Abi stays draft-only before explicit form approval.
- Preserve tenant/RBAC/KVKK, stale-context invalidation, versioned confirmation and no-write boundaries.
- No migration, seed, restore, cutover, Cloudflare, Docker or physical cleanup.
- Same-build Chromium evidence is required at 1440/1024/390/320; checker/unit PASS alone is insufficient.

## Review Focus

- Existing draft values must show their origin and never claim saved/complete before explicit form readback.
- A natural-language correction must update the same active draft rather than create a second one.
- Tenant/role/surface/version/logout changes must invalidate the card without a write.
- Raw addresses must not enter card state, chat history, localStorage, session handoff or logs.
- Forma aktar must only invoke the existing authorized form handoff; cancel must not delete a business record.

---

### Task 1: Normalize the existing draft payloads

**Files:**
- Create: `web/src/components/copilot/interactiveDraftCardModel.js`
- Create: `web/src/components/copilot/interactiveDraftCardModel.test.js`
- Modify: `web/src/components/copilot/FloatingCopilotDrawer.jsx` (assistant message projection)
- Modify: `web/src/panels/shared/CopilotPanel.jsx` (assistant message projection)

**Interfaces:**
- Produces `buildInteractiveDraftCardModel(messageOrPreview, context?) -> null | { id, type, title, status, statusLabel, scope, fields, missing, warnings, summary, handoff, lifecycle, rawAddressPresent }`.
- Produces `draftCardActionPrompt(action) -> string` for existing chat continuation actions.

- [ ] Write model tests for demand, budget, ROOM cost, quote-floor handoff and personel preview; assert source labels, missing fields, `ready` vs `missing`, `draftOnly`, and `rawAddressPresent === false`.
- [ ] Run the focused model test and observe the expected missing-module failure.
- [ ] Implement the model as a projection only: sanitize display values, strip address/coordinate keys, use existing `formHandoff`, and never persist or calculate domain values.
- [ ] Add only the existing payload fields to both message projections; keep conversation/shared state and handoff payload unchanged.
- [ ] Run the focused model test and existing M19 prep tests.
- [ ] Commit the pure model/projection checkpoint.

### Task 2: Render one interactive card through both chat surfaces

**Files:**
- Create: `web/src/components/copilot/InteractiveDraftCard.jsx`
- Modify: `web/src/components/copilot/ChatMessageBubble.jsx`
- Modify: `web/src/components/copilot/ChatThread.jsx`
- Modify: `web/src/components/copilot/FloatingCopilotDrawer.jsx`
- Modify: `web/src/panels/shared/CopilotPanel.jsx`

**Interfaces:**
- `InteractiveDraftCard({ model, onAction })` renders truthful status, scope, field origins, missing/invalid/uncertain summaries and the four controls.
- `onAction({ kind, model })` delegates to existing `onAsk`/guide/handoff callbacks; it must not call a business-write API.

- [ ] Add component tests for the four controls, disabled transfer when required fields are missing, and truthful `transferred`/`saved` labels.
- [ ] Run component tests and verify the new component fails before implementation.
- [ ] Implement the card with accessible Turkish labels and a compact responsive layout; use the same renderer from `ChatMessageBubble` and the drawer's existing assistant-message loop.
- [ ] Wire `Bilgileri tamamla`, `Düzenle` and `İptal et` to existing chat continuation/cancel paths; wire `Forma aktar` only to the existing `formHandoff` guide action.
- [ ] Run component tests plus affected copilot/form tests.
- [ ] Commit the shared-card checkpoint.

### Task 3: Keep structured preparation and context safe

**Files:**
- Modify: `web/src/components/copilot/FloatingCopilotDrawer.jsx`
- Modify: `web/src/panels/shared/CopilotPanel.jsx`
- Modify: `web/src/components/copilot/ChatMessageBubble.jsx`
- Modify: existing affected shared-state/form-prep owner only if a targeted test proves a gap
- Test: existing `web/src/utils/copilotSharedState*`, M19 form-prep tests and new model/component tests

- [ ] Add targeted regression assertions that same-draft corrections preserve the active scoped handoff, while tenant/role/path/selected-record/logout changes clear or invalidate it.
- [ ] Add a no-write assertion for cancel and for transfer before explicit form approval/readback.
- [ ] Preserve the existing three personel paths: canonical Excel/CSV parser preview, authorized saved-personel selection and manual entry; do not create a second import owner.
- [ ] Run the targeted regressions and inspect storage/network assertions for the raw-address locks.
- [ ] Commit only the context/personel safety corrections proven necessary.

### Task 4: Same-build product acceptance and provenance

**Files:**
- Modify only affected source ownership/provenance records and canonical handoff/ledger entries.
- Evidence: `output/playwright/m19-interactive-draft-*` and existing M19 evidence paths.

- [ ] Run affected source/unit/checker tests and one `verify:repo` after source changes; preserve prior PASS counts.
- [ ] Build/deploy only the API/frontend images through the existing canonical deployment owner into `seferpakt-unified-252080ac`; do not recreate DB, migrate or seed.
- [ ] Run same-build Chromium for representative service request, 35-person/file preview, correction, cancel, transfer/readback and stale/tenant-negative journeys at 1440/1024/390/320; capture screenshots/DOM/storage/network evidence without raw addresses or secrets.
- [ ] Run `verify:final` once after the same-build evidence; retain any official DRIVER fixture or public-access blocker as `NOT_PROVEN`.
- [ ] Commit the final scoped changes and update the existing handoff with final HEAD/runtime, evidence, PASS_WITH_SCOPE and NOT_PROVEN boundaries.

## Completion Gate

Do not claim full M19 product acceptance from model/unit/checker results. The final report must separate shared-card implementation, structured form owners, personel methods, Excel/readback/no-write evidence, responsive Chromium evidence, preserved PASS records, `verify:repo`, `verify:final`, runtime identity and remaining blockers.
