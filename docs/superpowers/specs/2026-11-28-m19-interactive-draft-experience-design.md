# M19 Interactive Draft Experience — Design

## Intent

Make Sefer Abi's existing M19 draft-only preparation visible and actionable in
the conversation. A user must be able to inspect the real structured draft,
complete missing information, edit values, transfer the draft to the existing
authorized form, or cancel preparation without Sefer Abi performing a business
write.

## Goals

- Use one shared interactive draft-card presentation in `FloatingCopilotDrawer`
  and `CopilotPanel` through the existing chat/shared-state path.
- Reuse each domain's existing form owner, validation, personel import engine,
  Planning Center Step 3 handoff and explicit approval boundary.
- Show real draft values, their origin (user input, extracted value or default),
  missing/invalid/uncertain fields, authorization context and a truthful status.
- Keep natural-Turkish follow-ups attached to the current authorized draft so
  corrections update it instead of creating a second draft.
- Preserve tenant/RBAC/KVKK boundaries, draft-only behavior and responsive
  usability at 1440/1024/390/320.

## Non-goals and locked boundaries

- No new draft engine, general persistent draft store, planner, Excel parser,
  Sefer Abi entry point or parallel form system.
- No migration, seed, restore, cutover, public/Cloudflare change, Docker or
  physical cleanup.
- No direct SQL business write and no automatic business write from Sefer Abi.
- M20 route/vehicle optimization and M21 general action execution remain out of
  scope.
- Existing PASS evidence remains immutable and is reopened only by concrete
  regression evidence.

## Chosen approach

Extend the existing `FloatingCopilotDrawer` and `ChatThread`/
`ChatMessageBubble` flow with a normalized interactive draft payload and a
shared card renderer. `CopilotPanel` consumes the same payload and callbacks
through the existing `copilotSharedState`/handoff path. The card is a UI
projection, not a new owner: form validation and the final write remain in the
current COMPANY/ROOM/personel form owners.

The draft payload is scoped by the existing tenant, role, surface, selected
record and task context. It may live in the existing session/shared conversation
state for the active preparation, but it must not introduce a general durable
draft table or persist raw addresses. Cancel, logout, tenant/role change and
stale-context detection clear or invalidate the active preparation as required
by the existing contracts.

## Card contract

The renderer consumes a normalized draft view containing:

- title and draft type;
- Turkish status: preparing, missing information, ready for transfer,
  transferred, saved or cancelled;
- authorized tenant/role and selected-record context;
- user-entered, extracted and default values with default explanations;
- required missing fields, validation errors and uncertainty warnings;
- personel totals and invalid/missing-location summaries where applicable;
- existing-versus-proposed values when the form owner supplies both.

Controls are wired to existing owners:

- `Bilgileri tamamla` focuses the current missing field or existing import/form
  surface;
- `Düzenle` edits the draft through the existing form-preparation state;
- `Forma aktar` performs only the existing draft-to-form handoff and leaves the
  final business approval to the authorized form;
- `Taslağı iptal et` clears only the active preparation and never deletes a
  business record.

Natural-language corrections such as “35 değil 40 kişi olsun” resolve against
the active draft reference and update the same scoped draft. A changed value
invalidates any prior confirmation according to the existing version/approval
contract.

## Personel and file preparation

The card exposes the existing three paths: canonical Excel/CSV import, selecting
authorized existing personel and manual personel entry. File handling remains
`file selection → canonical parser → column mapping → preview/warnings → user
correction → existing form handoff → explicit form approval → readback`.
Raw addresses are transient and remain excluded from chat history, localStorage,
session handoff, logs and durable draft data. Missing or uncertain locations are
shown as missing/uncertain; coordinates are never fabricated.

## Verification

- Add focused unit/source regressions for the normalized card contract,
  lifecycle/status truthfulness, same-draft natural-language updates,
  authorization/stale-context invalidation and raw-address non-persistence.
- Reuse existing M19 import, form-transfer, Sefer Abi semantic, tenant/RBAC and
  no-business-write tests; do not create a new checker or runner.
- Run real Chromium against the same-build canonical runtime for representative
  service request, 35-person preparation, 35→40 correction, missing-date,
  file-select, existing-personel, manual-personel, missing-location, transfer,
  cancel, stale/replay and tenant-negative journeys at 1440/1024/390/320.
- Keep `verify:repo` and `verify:final` results separate from product acceptance;
  `#35/#36/#38` remain `BLOCKING_NOT_PROVEN` and `SAFE_TO_PROMOTE=false`.

## Expected deliverables

One shared card/rendering path, targeted regressions, current same-build browser
evidence, updated canonical ownership/provenance records for changed source,
and a local commit. Existing WIP, generated evidence, DB, rollback resources and
historical acceptance records remain intact.

## Builder-check decisions

- Scope covers the M19 draft types named by the product decision: service
  request, shift, COMPANY budget, ROOM cost, ROOM quote floor, authorized
  personel fields, contract parameters, filter/report preparation and
  Excel/personel preparation. Each adapter remains bounded by its existing
  domain form owner.
- The authoritative producer stays the existing client-side form-preparation
  and domain state, with existing API responses adapted only where they already
  expose structured values. No new general AI or draft API contract is added.
- `preparing` and `missing information` remain draft-only; `ready for transfer`
  means the current form validation permits handoff; `transferred` means only
  that the existing form was populated; `saved` is shown only after the form's
  existing explicit approval/readback; `cancelled` clears the active preparation.
  A transferred draft remains editable and any changed value invalidates prior
  confirmation through the existing version contract.
- Existing scoped shared state and form handoff are the ephemeral transport.
  Raw addresses never enter chat history, localStorage, session handoff, logs or
  durable data. A reload or navigation may recover only the existing sanitized
  form context; otherwise the card asks the user to reopen the authorized form.
- Destination conflicts are not silently overwritten. The existing form owner
  decides whether a blank can be filled, a value matches, or an explicit
  comparison/correction is required. Duplicate personel matching reuses the
  canonical import identity/upsert rules.
- Stale state is invalidated by tenant, role, surface/tab, selected record,
  task context, version/confirmation mismatch, logout or explicit cancellation;
  the user sees a short recovery instruction and no write is attempted.
- Natural-language edits are limited to fields already supported by the active
  form owner. Ambiguous, unauthorized, stale or post-transfer changes require
  clarification and fresh form confirmation.
- The implementation is web-only for this package: desktop/tablet/phone
  Chromium responsive acceptance is required; native Android/iOS source changes
  are not started.
- The 35-person journey uses an existing verified canonical DEMO shift/personel
  relationship when available and exercises file, existing-personel and manual
  entry through the current form. No new seed or business data is created in
  this package; a missing relationship remains `NOT_PROVEN`.

## Complementary approved decisions

- The shared card applies to every applicable canonical M19 draft type listed
  above, not only service requests. A redirect to an existing screen alone is
  not a structured-draft acceptance.
- If an existing form owner lacks a structured preparation capability required
  by M19, that owner is completed in place. The card must expose and operate on
  real owner state; it is not a visual-only presentation layer.
- Valid draft context survives authorized navigation, form handoff and movement
  between `FloatingCopilotDrawer` and `CopilotPanel`. Tenant, role, surface,
  selected-record, version and authorization mismatches invalidate it safely.
- `RAW_ADDRESS_PERSISTENCE=0` and `RAW_ADDRESS_EXTERNAL_QUERY=0` remain explicit
  locked rules. Backend authorization and business-rule validation remain the
  final authority for every handoff and write.
- If the verified V2 living DEMO lacks enough records for the 35-person journey,
  synthetic records may be created only through authorized real UI/domain
  operations in that DEMO scope. No seed, direct SQL business write or
  unauthorized mutation is allowed.
- Previous PASS evidence remains closed. Only a real dependency change,
  concrete regression, evidence invalidation or a required targeted acceptance
  reopens the affected scope.
- Existing checker, runner, harness and change-impact mechanisms are reused;
  no parallel mechanism is introduced. The current same-build canonical DEMO
  is the required Chromium acceptance target.
