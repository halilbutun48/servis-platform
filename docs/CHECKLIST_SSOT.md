# CHECKLIST SSOT

## Current canonical mainline handoff (2026-11-27)

- Single living DEMO target: `seferpakt_clean_demo` under protected Compose project `seferpakt`.
- Normal services: PostgreSQL, Redis, API, Frontend, OSRM and Solver; Worker is optional only for proven need.
- M19 bounded ROOM/COMPANY form-preparation acceptance: `PASS`, commit `844cb9974da63f986dd881280a94460320aa`.
- The M19 isolated result does not close M18, authorize public/canonical cutover or authorize merge.
- #35/#36/#38 remain `BLOCKING_NOT_PROVEN`; `SAFE_TO_PROMOTE=false`.

### Approved security ownership reconciliation — 2026-12-01

M18 retains basic authentication, role/tenant/KVKK controls, current TOTP and
security mechanisms, Cloudflare Access, Passkey source and prior device,
recovery and security-regression evidence. No new Passkey, Windows Hello,
Android or recovery enrollment is requested by this checklist update.

| Owner | Mandatory transferred scope | Current state |
| --- | --- | --- |
| #35 `SECURITY-KVKK-FINAL-01` | Final Passkey integration, trusted-device lifecycle, SUPER_ADMIN offline recovery, second-device/account recovery, post-alternative TOTP-removal decision, positive/negative proof | `BLOCKING_NOT_PROVEN` |
| #36 `MOBILE-WEB-FINAL-01` | Windows Hello, Android Passkey, separate owner device and cross-platform acceptance | `BLOCKING_NOT_PROVEN` |
| #38 `PROD-HARDENING-01` | Production HTTPS, RP/origin/provider/secret-vault configuration and hardened deployment | `BLOCKING_NOT_PROVEN` |

`SAFE_TO_PROMOTE=false`. These conditions remain production gates, are not
reclassified by technical M18/M19/V2 evidence, and do not create a parallel
ledger or prevent bounded work in their approved scope.

Historical checklist entries remain unchanged below and are not silently reclassified.

### Binding decision check

Before milestone start and closure, read [`SeferPakt_Ana_Cizgi_Karar_Kaydi_2026-11-27.md`](SeferPakt_Ana_Cizgi_Karar_Kaydi_2026-11-27.md) and run the existing `npm run verify:docs` / `npm run verify:repo` chain. The record is a binding reference only; it does not replace this checklist or create a parallel acceptance owner. Binding decisions change only with explicit user approval.

> Not: Bu checklistte `[x]` yalnızca master pack, ayrı milestone pack/check veya repo içi doğrulama izi ile açıkça bağlanan işler içindir.
> Güncel doğrulanmış baz `tools\pack.ps1 -To 89` ve `MASTER PACK PASS OK (M0->M89)` çizgisidir.
> Tarihsel tam master anchor `tools\pack.ps1 -To 79` olarak korunur; bu anchor güncel üst hattı inkâr etmez.

### M18–M21 product requirements addendum (2026-11-30)

This checklist records the user's approved requirements against the existing
owners; it does not create a new milestone, ledger, checker or calculation
engine. The active frontier and existing acceptance ledger must classify each
claim as `PASS`, `PASS_WITH_SCOPE` or `NOT_PROVEN` using current source/runtime,
real browser role/tenant evidence and the affected regression.

- **M18 product integrity:** cross-role commercial/financial/operational
  consistency; work hours separate from service movement hours; morning pickup,
  evening drop-off, driver duty/stop/conflict context; planned, estimated and
  realized values remain separate.
- **M19 Sefer Abi:** Turkish work/service-hour separation; canonical route,
  ETA, timing and cost reuse; context-preserving recalculation; targeted
  missing-information questions; form handoff/readback; identical behavior in
  `FloatingCopilotDrawer` and `CopilotPanel`.
- **#20 locked future owner:** backward route timing, comfort/capacity/driver
  fit, conflict/disruption alternatives and measurable cost/service-quality
  comparison. Do not start before M18/M19/V2 closure.
- **#21 locked future owner:** preview/effects, ownership and approval freshness,
  stale/replay/race guards, transaction integrity, cancellation/rollback,
  readback and audit. Do not pull controlled action execution into M18/M19.
- **V2 gates:** single calculation owner and living canonical DEMO, change
  impact, durable regression, source/runtime identity, real browser acceptance,
  Docker/backup safety, 15,000 TL monthly ceiling and 50 GB normal development
  disk target.

Existing closed checks are not reopened without concrete dependency or
regression evidence. Applicable verification remains `verify:docs`,
`verify:repo`, affected source tests and the existing real-browser acceptance
chain.

### V2 independent assurance checklist

For every critical calculation in an affected acceptance, attach all of the
following to the existing evidence record:

- an independent expected result derived from fixed source inputs, separate from
  the implementation under test;
- the real user purpose and the source-record → calculation → API → UI → related
  role/Sefer Abi readback chain;
- applicable cross-checks for finance, hakediş, invoice, collection, cost,
  profitability, route, ETA, capacity, personnel, vehicle and driver results;
- boundary evidence for missing/zero values, rounding, period differences,
  duplicates, wrong relationships, duty conflicts and changed inputs;
- proof that dependent results update consistently after a source change, plus a
  durable regression at the existing canonical harness/checker/invariant owner.

Missing mathematical, semantic or functional evidence keeps the scope
`NOT_PROVEN` or `PASS_WITH_SCOPE`; checker/API success alone is insufficient.
This checklist extends the existing acceptance chain and creates no parallel
test infrastructure or evidence owner.

## Aktif hat
- #3 `HAKEDIS-INVOICE-RECONCILIATION-PREVIEW-01` aktif ürün hattıdır; canonical contract: `docs/HAKEDIS_INVOICE_RECONCILIATION_PREVIEW_01.md`.
- #3 saf kontrolü: `npm run check:hakedisinvoicereconciliationpreview01`; gerçek API/DB kabulü: `npm run accept:hakedisinvoicereconciliationpreview01`.
- #4 `COST-SCENARIO-FORECAST-AND-SAVINGS-01` current ürün hattıdır; canonical contract: `docs/COST_SCENARIO_FORECAST_AND_SAVINGS_01.md`.
- #4 saf kontrolü: `npm run check:costscenarioforecastandsavings01`; gerçek API/DB kabulü: `npm run accept:costscenarioforecastandsavings01`; browser kabulü: `npm run smoke:costscenarioforecastandsavings01`.
- #4 senaryo çıktısı ephemeral preview'dır; DB/audit/live shift/route/vehicle assignment/bütçe/hakediş/fatura/ödeme/muhasebe yazmaz.
- Güncel doğrulanmış baz: `M89`
- Tarihsel tam master anchor: `M79`
- Yaşayan repo hattı: `M80`, `M80.1`, `M80.2`, `M80.3`, `M81`, `M82.1`, `M82.8`, `M82.9`, `M82.10`, `M82.11`, `M83`, `M84`, `M85`, `M86`, `M87`, `M88`, `M89`
- Sonraki kontrollü iş: `M90`
- Tam güven için `tools\verify_living_static.ps1` ve `tools\verify_living_runtime.ps1 -To 89` birlikte okunmalıdır.

## M18 production pre-launch blockers — 2026-11-27

- `#35 BLOCKING_NOT_PROVEN`: final MFA/step-up policy, TOTP removal decision,
  provider matrix and production security acceptance.
- `#36 BLOCKING_NOT_PROVEN`: separate physical owner-device proof for offline
  SUPER_ADMIN recovery; same-PC/USB DEMO preparation is not production proof.
- `#38 BLOCKING_NOT_PROVEN`: production hardening and public HTTPS/current-build
  release proof.
- `PRISMA_PROVENANCE`: active source ownership and Prisma identity are reconciled
  from real file hashes; `security_kvkk_final_01_check.js` is `261/261 PASS`.
  Package ownership is `1616/1616 PASS` with `unowned=0` and `unexplained=0`;
  the focused #12 backup-retention acceptance is `24/24 PASS` with current
  producer provenance and isolated restore evidence; inherited WIP ownership
  is not a blocker. Same-build/public and #35/#36/#38 production gates remain
  separately blocking and are not reopened here.
- Docker lifecycle scheduler: `\SeferPakt\M18-DockerLifecyclePeriodic` is
  verified by `tools\register_docker_lifecycle_periodic_task.ps1`; it runs the
  exact-owner container-only sweep every six hours and preserves images,
  volumes, networks, DBs, M19 and rollback resources.
- `M18_FULL_D_LEVEL_CLOSED=false` and `SAFE_TO_PROMOTE=false`; no migration,
  seed, restore, TOTP removal, USB action, public cutover or merge is implied.

## PRE-#18 current foundation state

### Immutable closure stage (2026-09-25)

- Combined PRE-#18 acceptance and No-Surprise Repository Exit: GREEN (`487/487` classified, `0` unexplained).
- Final terminology / Sefer Abi residual and bounded public-runtime current-source recheck: PASS.
- PRE-#18 baseline records `#18_STARTED = NO`; the active branch now starts #18 only after that immutable tag. Proven-closed work reopens only for concrete newer regression evidence.
- Current HEAD: `e3bec6177f32263325bd14e876502faacac7a5b0` on `m90d1_web_lint_inventory`.
- `verify:repo` `PASS 32/32`; `verify:final` `PASS`; KVKK `262/262`; role/data isolation `216/216`.
- Presentation provenance has one authority; active/product unowned is `0`; the package ownership delta is `0/0`.
- M79 D1 `199/199` and AI semantic quality `122/122` are current accepted evidence. Copilot Context 14/21 is `PROVEN_SUPERSEDED_BY_CURRENT_ACCEPTANCE`.
- `PREMIUM_UI = 72_OF_72_PROVEN`; Foundation Exit is `GREEN PRESERVED`, ROOM/OTHER423 is `PROVEN_CLOSED`, and No-Surprise Repository Exit is the immutable PRE-#18 baseline. #18 is active in its bounded screen-grounding package; #19+ and closure commit/tag/push remain `NO`.

## #18 current bounded implementation

- #18 starts only after the immutable PRE-#18 tag `v2026.09.25-pre18-immutable-closure` and consumes the already-proven role/screen/tenant interaction grounding.
- Current owner: `backend/src/ai/chat/copilotUiElementAnchor.js` + `web/src/components/copilot/GuidedTargetOverlay.jsx`; focused checks: `npm run check:copilotuielementanchor01` and `npm run smoke:copilotuielementanchor01`.
- Boundary: semantic target resolution, bounded highlight/scroll/focus and safe navigation guidance only. No business write, approval, dispatch, authorization mutation, force-click or #19+ capability.

## #18 final acceptance / pre-commit closure preparation (2026-09-26)

- Accepted evidence: 8/8 roles, 109/109 current menu/route targets, representative local and same-build public guidance, desktop/tablet/mobile coverage, desktop resize, mobile compact drawer, suggestions, modal stacking, current-screen help, continuation/recovery/back, offer navigation and nonexistent-target rejection.
- Safety result: fake navigation `0`, business write execution `0`, unauthorized/nonexistent guidance `0`, product defects remaining `0`.
- Governance result: package ownership/current-head, M90C.6, onboarding audit, smart-chips audit, `verify:repo 32/32`, `verify:final PASS`, and `git diff --check PASS`.
- This is final pre-staging evidence, not a commit/tag/push. M18 broad guided/menu acceptance remains distinct from the exhaustive integrated #39 E2E owner. #19 is not started.

### M18 final frontend / brand / premium UX closure gate (additive)

This gate is part of the existing #18 final acceptance and does not create a new
milestone. It does not restart or split B-04 or the subsequent role-based tests;
their current owner and order remain unchanged. Existing M18 functional, Finans
11 and closed B/C evidence remains preserved.

| Final gate area | Required acceptance evidence | Status |
|---|---|---|
| Brand source and visibility | Approved logo/emblem/favicon/app-icon provenance and current-build visibility in Login, AppShell, NavDock and mobile menu; internal #18 descriptions kept separate | PASS_WITH_SCOPE |
| Eight-role UX | ROOM, COMPANY, SCHOOL, ORGANIZATION, DRIVER, PERSONEL, PARENT and SUPER_ADMIN task clarity and density | PASS_WITH_SCOPE |
| Shared surfaces | Forms, tables, charts, maps, modals, drawers, notifications, keyboard and safe-area behavior | PASS_WITH_SCOPE |
| Role-specific flows | ROOM finance/operations; `D-FIN-01` authorized request/offer selection in both `Araç Karşılaştır` and `Teklif ve Kârlılık`, cross-tab selection/vehicle synchronization, stale-context isolation, missing-data correction and Sefer Abi context; COMPANY/SCHOOL/ORGANIZATION budget/offer/service; DRIVER/PERSONEL/PARENT mobile | NOT_PROVEN |
| Sefer Abi | Accepted character, placement, readability, states, suggestions and screen interaction | PASS_WITH_SCOPE |
| Measured usability | Success, steps/clicks, manual entry, duration, errors/recovery and five-second comprehension | NOT_PROVEN |
| Same-build safety | 1440/1024/390/320 Chromium, source/runtime parity, tenant/RBAC/KVKK and no unexpected business writes | NOT_PROVEN |

### Current candidate reconciliation (2026-11-20)

The scoped statuses above are current-candidate evidence, not full milestone
closure. They are tied to the `m18-final-ux-brand-gate-20261120` candidate at
`86486b32ce62cd6049e78086d589fc5c47e3f7b6`, descended from `ef6ceed29f9a9128fa588c8471d6f9d9e54a35af`, the
local web runtime at
`http://127.0.0.1:5276`, and the rebuilt isolated API image used for the
current browser proof. `verify:repo` is 35/35 PASS; the prior 43/43 targeted
Sefer Abi regression set remains preserved, the screen-context continuation
regression is 3/3 PASS, the finance-context regression set is 35/35 PASS, and
the new PERSONEL current-service regression is 16/16 PASS.

- **Brand source and visibility — PASS_WITH_SCOPE:** current local Chromium
  shows the approved SeferPakt mark and entry hierarchy at desktop and 390px;
  the canonical brand/static checks pass. Current public parity is tracked by
  the separate Same-build safety row.
- **Eight-role UX — PASS_WITH_SCOPE:** the preserved role-surface evidence and
  current candidate's local responsive checks cover all eight role surfaces;
  this does not claim measured human usability or public parity.
- **Shared surfaces — PASS_WITH_SCOPE:** local responsive and copilot-layer
  checks pass for the current candidate, including the visible assistant panel
  and safe read-only interaction boundary; public same-build evidence remains
  separate.
- **Role-specific flows — NOT_PROVEN:** current public ROOM Chromium proves
  authorized offer #24 (DemoOkul) and #18 (DemoCompany), selection replacement,
  the `Servis Maliyeti` ↔ `Teklif Değerlendir` tab path, vehicle scenario
  selection, selected-offer persistence across both tabs, stale customer/shift/
  vehicle context replacement, Sefer Abi offer context, and the one-click
  missing-cost route to the authorized `Giderlerim` record. The remaining
  current-candidate evidence gap is the complete public tenant/RBAC-negative
  and audit-readback slice; no new financial write was made.
- **Sefer Abi — PASS_WITH_SCOPE:** current local Chromium proves the
  PERSONEL “Bugünkü servisim” answer and its selected-request follow-up; the
  authenticated public candidate tunnel also shows the ROOM selected-offer
  answer, the screen-context follow-up, and the PERSONEL visible answer. The
  ROOM selected-card path has `Errors: 0` in a fresh public Chromium session;
  the former maximum-update-depth output belonged to an older quick-tunnel/
  runtime attempt and did not reproduce on the current tunnel.
- **Measured usability — NOT_PROVEN:** no human-observed five-second
  comprehension and measured task/step/duration/error dataset was produced.
- **Same-build safety — NOT_PROVEN:** the current candidate is served through
  `https://tub-fever-claimed-healthcare.trycloudflare.com`, which forwards the
  same local web runtime; authenticated ROOM Socket.IO polling returned HTTP
  200 and the ROOM page had no console errors in a fresh session. ROOM finance
  responsive checks at 1440/1024/390/320 had no horizontal overflow; the
  PERSONEL ETA endpoint remains an expected unavailable-data 404 and the UI
  does not fabricate telemetry. A current public eight-role security-negative
  matrix is still not complete, so global same-build PASS is not claimed.

Until every mandatory row has current real-browser evidence and regression
reconciliation, the closure flags remain explicitly:

```text
M18_FRONTEND_BRAND_UX_FINAL_GATE = NOT_PROVEN
FULL_D_LEVEL_CLOSED = FALSE
SAFE_TO_PROMOTE = FALSE
```

No visual test is promoted to PASS by this documentation entry. This gate is a
final closure dependency, not a reason to pause B-04, reopen closed acceptance,
or start #19.

### M18_AI_ASSISTED_UX_ACCEPTANCE — product-owner scope decision (2026-11-21)

The product owner has changed the **internal M18 usability acceptance method**:
mandatory live participant observation is replaced by ChatGPT-assisted review of
real Chromium evidence. This is a dated scope reconciliation, not a new
milestone, acceptance owner, semantic engine or external LLM/API integration.

The historical `M18-HUMAN-UX-OBSERVATION-PACK-01` record is retained unchanged
as future real-user research. Its former `NOT_PROVEN` result is not silently
converted to PASS. The new method must separately record, for all eight roles,
visible task result, duration, clicks/steps, manual entry, errors/recovery,
responsive/mobile behavior, navigation, selected-record context and Sefer Abi
context. Codex/browser execution results and ChatGPT visual/semantic review are
separate evidence fields; evidence not actually reviewed by ChatGPT must not be
labelled as ChatGPT-approved.

This decision does not relax `docs/AGENTS.md`'s permanent product-truth
boundary. Real Chromium, current source/runtime provenance, visible semantic
result, role/tenant/KVKK negatives, public same-build requirements where
applicable, no-write boundaries and durable regressions remain mandatory. It
also does not change D-FIN-01, canonical dispatch, public security, repository
exit, or #19 scope.

Current disposition: `M18_AI_ASSISTED_UX_ACCEPTANCE = NOT_PROVEN`. CONT-09
provides prior real-Chromium representative evidence for 8/8 role surfaces and
7/7 scoped security negatives, with separate DRIVER evidence and visual
artifacts. The current package does not contain trustworthy per-role
duration/click-step/manual-entry/recovery/five-second measurements, complete
mobile evidence for all eight roles, or an independent reviewer separate from
the executing Codex session. The seven-gate aggregate and
`FULL_D_LEVEL_CLOSED` therefore remain open.

### CONT-06 D-FIN-01 current-surface reconciliation (2026-11-21)

The historical labels `Araç Karşılaştır` and `Teklif ve Kârlılık` are retained
as provenance only. They are not current independent product tabs and must not
be restored. The current ROOM Finans surface has exactly these four tabs:

| Historical acceptance meaning | Current product surface | Verified boundary |
|---|---|---|
| Offer/vehicle comparison and vehicle carry-over | `Servis Maliyeti` | Authorized offer vehicle scenarios and `Bu aracı seç`; selection is retained in the URL and Sefer Abi context. |
| Offer and profitability explanation | `Teklif Değerlendir` | Offer price, planning estimate, realized expense and proven profit remain separate; incomplete evidence remains uncertain. |
| Finance overview and selected-record continuity | `Genel Durum` | The selected offer/shift/vehicle context survives the tab path without silently converting the independent ledger into a quote filter. |
| Expense correction and missing-cost route | `Giderlerim` | Missing-cost guidance targets the authorized expense record while preserving the offer/shift/vehicle correction context. |

CONT-06 evidence provides `PASS_WITH_SCOPE` for the D-FIN-01 software
criterion in the disposable isolated DEMO runtime: two authorized ROOM offers
(`#10` / `#9`), two vehicles (`C06B-356961` / `C06A-356947`), all four current
tabs, selection replacement, stale-context isolation, Sefer Abi selected-offer
context, responsive 1440/390/320 checks, COMPANY tenant denial, audit readback,
and a public preview with the same frontend asset SHA. The POST
`cost-scenarios/preview` route was verified as read-only by its source contract,
response safety flags, and unchanged pre/post row counts. No canonical finance
data was written. Evidence: `docs/evidence/m18-hcal-01-harness-architecture-checkpoint.json`
(`cont06`), `output/playwright/m18-cont06-dfin/m18-cont06-dfin-vehicle-browser.json`,
`output/playwright/m18-cont06-dfin/m18-cont06-dfin-public-browser.json`.

This scoped D-FIN-01 result does not close the aggregate Role-specific flows,
Measured usability, or Same-build safety rows above; those remain governed by
their own evidence and human/public acceptance requirements. The existing
Finans 11 engine and canonical ledger remain unchanged.

## Kanonik komut hiyerarşisi (Tur 1)
- Resmi günlük giriş: `npm run verify:repo`
- Resmi kapanış girişi: `npm run verify:final`
- Compatibility / geniş prova hattı: `tools\pack_living.ps1 -To 89 -RepoRoot D:\servis-platform -NoBuild`
- `pack_living`, resmi ilk giriş değildir; living/historical geniş kapsama hattıdır.
- Wrapper/alias politikası ve hedef klasör düzeni referansı: `docs/HEDEF_KLASORLEME_VE_TEST_SIRASI_V1.md`

## Tarihsel resmi green kutular
- [x] `M44 — Telematics`
- [x] `M45 — Retention + Backup`
- [x] `M46 — AI Copilot Foundation`
- [x] `M47 — KVKK Notice / Consent Framework`
- [x] `M47.2 — Capacity & Load Baseline`
- [x] `M47.3 — Production Resilience + Edge Security`
- [x] `M47.4 — Mobile Readiness Web Pass`
- [x] `M48 — Driver Mobile App Foundation`
- [x] `M48.5 — Room / Company Tablet Readiness`
- [x] `M49 — Mobile Beta Hardening`
- [x] `M49.1 — Driver Voice Guidance + Stop ETA`
- [x] `M50 — Mobile Release Readiness`
- [x] `M51–M53 — Backfill Verification`
- [x] `M54.3 — Dispatch Approve + Repack`
- [x] `M54.4 — Driver Route Delivery`
- [x] `M55 — Reports + No-show`
- [x] `M56 — KVKK Matrix + ETA / Navigation Quality`
- [x] `M57 — Mobile Hardening`
- [ ] `M58 — Final Pilot Readiness` (tarihsel pilot kapısı)
- [ ] `M59 — Gözlemleme + Saha Teşhis` (`pack_m59_observability_field_diagnostics.ps1`)
- [x] `M60 — Saha Acceptance Merkezi`
- [x] `M61 — SSOT + Milestone Hizası`
- [x] `M62 — Ticari Omurga Güçlendirme`
- [x] `M63 — Güven + Kalite + Hizmet Değerlendirme`
- [x] `M64 — Doğal Copilot Katmanı`
- [x] `M65 — Pilot Launch Gate`
- [ ] `M66 — Operasyonel Reassignment` (tarihsel compatibility marker)
- [x] `M67 — Kurumsal Ölçek Hazırlık`
- [x] `M68 — Fetch Hardening`
- [x] `M69 — Fetch Hardening Phase 2`
- [x] `M70 — Checker Sync + Hot Path`
- [x] `M71 — Summary Hot Path`
- [x] `M72 — Hot Endpoint Reduction`
- [x] `M73 — Hot Path Phase 2`
- [x] `M74 — Hot Path Phase 3`
- [x] `M75 — Hot Path Phase 4`
- [x] `M76A-1 — Minimum Normalization`
- [x] `M76B — Living Matrix + Tools Consolidation`
- [x] `M76A-2 — Final Normalization + Archiving`
- [x] `M77 — KVKK + Uyum Katmanı`
- [x] `M78 — Checklist + Operasyon Doğrulama`
- [x] `M79 — Copilot Acceptance`

## Güncel upper-route green kutular
- [x] `M80 — Final sert kabul ve yük güveni`
- [x] `M80.1 — Hot panel daraltma`
- [x] `M80.2 — Agreements + shifts giriş yükü`
- [x] `M80.3 — GeoReview + shifts son giriş yükü`
- [x] `M81 — Mobil saha sertleştirme`
- [x] `M82.1 — Backend correctness kilidi`
- [x] `M82.8 — Verification 2.0`
- [x] `M82.9 — Dormant payment backbone`
- [x] `M82.10 — Super Admin ticari ayarlar`
- [x] `M82.11 — Payment readonly ticari yüzey`
- [x] `M83 — Saha hazırlık paketi`
- [x] `M84 — Saha geri bildirim döngüsü`
- [x] `M85 — Opsiyonel ödeme pilotu`
- [x] `M86 — Zorunlu ödeme rollout`
- [x] `M87 — Ödeme hesabı hazırlığı`
- [x] `M88 — Settlement operasyon masası`
- [x] `M89 — Settlement mutabakat masası`

## M82 alt notu
- `M82.2`, `M82.3`, `M82.4`, `M82.5`, `M82.6`, `M82.7` M82 programı içindeki alt sertleştirme işleri olarak yaşar.
- Resmi pack hattında kapatılan görünür kapılar `M82.1` ve `M82.8` olarak korunur.

## Repo contract compatibility markers
- REPO_CONTRACT_CHECKLIST_COMPAT_V2
- master pack marker
- repo audit marker

## Markerlar
- tarihsel master pack marker: `tools\pack.ps1 -To 79`
- yaşayan master pack marker: `tools\pack.ps1 -To 89`
- yaşayan living master marker: `tools\pack_living.ps1 -To 89`
- living static marker: `tools\verify_living_static.ps1`
- living runtime marker: `tools\verify_living_runtime.ps1 -To 89`
- repo audit marker: `tools\check_repo_audit_master.ps1`

## Tools canonical cleanup
- `TOOLS_CANONICAL_CLEANUP_M105_V1`
- `M105 Tools Canonical Cleanup`
- Kanonik tools düzeni korunur; tools root altında yalnızca aktif kanonik dosyalar tutulur.
- legacy overlay/apply/readme kalıntıları `tools\_archive` altına taşınır; tools root temiz kalır.
- Repo hijyen hattı denetim hattıdır; kendi başına yeni oluşturduğun resmi dosyaları silmez.

## REPO_CONTRACT_MARKERS_V1
- CHECKLIST_M57_M58_COMPAT_V1
- CHECKLIST_ROUTE_M59_V1
- CHECKLIST_ROUTE_M63_V1
- CHECKLIST_ROUTE_M64_V1
- CHECKLIST_ROUTE_M65_V1
- LIVING_ROUTE_M82_TO_M89_MARKER_V1

## CHECKLIST_WARN_CLEANUP_M90D_V1
- CHECKLIST_ROUTE_M45_RETENTION_BACKUP_V1
- CHECKLIST_ROUTE_DATABASE_BACKUP_RETENTION_AND_INTEGRITY_01_V1
- CHECKLIST_ROUTE_M47_4_MOBILE_READINESS_V1
- CHECKLIST_ROUTE_M60_FIELD_ACCEPTANCE_V1
- CHECKLIST_ROUTE_M62_COMMERCIAL_CORE_V1
