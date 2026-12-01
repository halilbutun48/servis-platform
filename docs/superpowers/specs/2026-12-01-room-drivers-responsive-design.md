# ROOM Drivers Responsive Layout Design

## Intent

Fix the ROOM `Sürücüler → Yönetim detayları` layout so the new-driver form, issued login-information card, driver list, and row actions remain readable and non-overlapping at desktop, tablet, and compact mobile widths.

## Root cause

`web/src/panels/room/DriversPanel.jsx` currently uses an inline `1.45fr 1fr` grid for the management area. Its grid tracks do not use `minmax(0, ...)`, and the table/actions contribute a large minimum-content width. The two-column layout therefore remains active at narrow widths and squeezes the form and list cards. The list also uses nowrap content and inline action flex styles without a management-surface boundary.

## Chosen approach

Add one semantic class to the existing management grid and control it in `web/src/index.css`: use shrinkable grid tracks, allow the management children to shrink, switch to one column at `max-width: 900px`, constrain the table to its own horizontal boundary only when its content requires it, and allow action buttons to wrap with usable hit areas. This keeps the existing DOM, API calls, create/PIN/device-reset handlers, and authorization behavior unchanged.

## Goals

- Keep the form and login-information card in separate, visible flow areas.
- Use one column at 900px and below.
- Prevent page-level horizontal overflow; contain any unavoidable table width locally.
- Keep list actions readable and touchable at 390px and 320px.
- Preserve driver create, PIN generation, device reset, edit, delete, tenant, and authorization behavior.

## Non-goals

- No new panel, component system, API, state flow, or driver-management behavior.
- No database, fixture, migration, deployment, backup, or security-policy change.
- No replacement of the list with a second mobile data model.

## Acceptance

The existing driver-management surface passes targeted static regression and real Chromium inspection at 1440, 1024, 900, 390, and 320px. The page has no unintended body-level horizontal overflow; at narrow widths the form, credentials card, list, and actions remain visible in one column.
