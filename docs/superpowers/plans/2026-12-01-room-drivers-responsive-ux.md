# ROOM Drivers Responsive UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Correct the existing ROOM driver-management layout without changing driver-management behavior.

**Architecture:** Keep `DriversPanel.jsx` as the single owner. Add one semantic wrapper class and use existing global CSS to make the grid shrinkable, collapse it to one column at 900px, and contain table/action sizing locally.

**Tech Stack:** React JSX, existing `web/src/index.css`, Node `node:test`, Vite build, real Chromium.

**Spec:** `docs/superpowers/specs/2026-12-01-room-drivers-responsive-design.md`

## Global Constraints

- Preserve the dirty worktree and unrelated WIP.
- Do not change driver create, PIN, device-reset, authorization, API, DB, or security logic.
- Do not create a new panel, responsive system, harness, deployment, backup, migration, or seed cycle.
- Keep page-level horizontal overflow absent; localize unavoidable table scrolling.
- Verify at 1440, 1024, 900, 390, and 320px in real Chromium.

## Review Focus

- Narrow two-column collapse: regression must pin one-column behavior at 900px and below.
- Grid minimum-content pressure: regression must require `minmax(0, ...)` and shrinkable children.
- Table/action containment: regression must pin the management table wrapper and wrapped actions.
- Driver behavior preservation: source regression must prove existing create/PIN/device-reset handlers remain referenced.
- Page overflow: real Chromium must confirm `document.documentElement.scrollWidth <= innerWidth` at all target widths.

### Task 1: Add failing responsive regression

**Files:**
- Create: `web/src/panels/room/driversManagementResponsive.test.js`
- Read-only reference: `web/src/panels/room/DriversPanel.jsx`, `web/src/index.css`

- [ ] Write assertions for the management wrapper class, shrinkable two-column grid, 900px one-column media rule, local table containment, wrapped actions, and unchanged create/PIN/device-reset handler references.
- [ ] Run the test and confirm it fails because the class/rules do not yet exist.

### Task 2: Implement the minimal layout fix

**Files:**
- Modify: `web/src/panels/room/DriversPanel.jsx` at the Yönetim detayları grid.
- Modify: `web/src/index.css` in the ROOM responsive layout section.

- [ ] Add the semantic management-grid/table/action classes without changing handlers or data flow.
- [ ] Implement shrinkable tracks, child `min-width:0`, one-column collapse at 900px, local table overflow, and action wrapping.

### Task 3: Verify and commit

- [ ] Run the new regression and the existing affected web tests.
- [ ] Run `npm run build` in `web` and `npm run lint` in `web`.
- [ ] Run real Chromium at 1440, 1024, 900, 390, and 320px; record visibility, overlap, body overflow, and action usability.
- [ ] Run `git diff --check` and inspect only task-owned diff.
- [ ] Commit only the design/plan, `DriversPanel.jsx`, `index.css`, and regression test; preserve all other WIP.
