# COPILOT AI ACTION ROADMAP 01

Tarih: 2026-06-12
Repo: `servis-platform`

## Current canonical cross-milestone contract (M18+)

M18 is the accepted screen-grounded `ANLAT → GÖSTER → BİRLİKTE YAP` foundation. All later text, voice, proactive and controlled-action milestones reuse one canonical role/task/product backbone; they do not add a parallel assistant architecture. The backbone carries role, tenant/organization, active entity, selected record, current surface, active task, authorized action set, workflow state and business-write/approval boundary. Task state never grants authorization, and evidence, uncertainty, RBAC, tenant isolation and KVKK remain mandatory.

`#19` owns form/action preparation, `#20` dispatch/optimizer preparation, `#21` controlled approval/execution, `#22–#29` voice on the same task state, `#30–#33` proactive/agentic extensions, and `#39` exhaustive all-role integrated acceptance. M18 does not silently execute critical business writes and does not claim #39 coverage.

## User-approved M18–M21 product requirements addendum (2026-11-30)

This is an additive clarification of the existing owners, not a new milestone,
assistant architecture, calculation engine or acceptance owner.

- M18 preserves cross-role commercial/financial/operational consistency and
  keeps work start/end hours distinct from service movement, pickup, drop-off,
  driver-duty and conflict timing. Planned, estimated and realized values stay
  separate.
- M19 interprets Turkish work/service hours at the existing semantic and draft
  owners, reuses canonical route/ETA/timing/cost results, preserves the same
  conversation draft as inputs change, asks only targeted missing questions,
  and requires authorized form handoff/readback on both Sefer Abi surfaces.
- #20 remains the future owner for backward planning, garage/stop timing,
  passenger comfort, capacity/driver fit, conflict/disruption alternatives and
  measurable cost/service-quality comparisons.
- #21 remains the future owner for preview/effects, ownership and approval
  freshness, stale/replay/race protection, transactional integrity,
  cancellation/rollback, readback and audit.

The existing no-write, RBAC, tenant, KVKK, evidence and human-approval
boundaries remain unchanged. M18/M19/V2 closure must finish before #20 starts;
no #20/#21 implementation is pulled into this roadmap stage.

## docs/check milestone
- Bu doküman Sefer Abi / Copilot için gelecekteki AI action phase modelini kilitler.
- Bu milestone runtime AI action açmaz; tool execution, write-action dispatcher, otomatik işlem ve kritik write yolları kapalı kalır.
- Static source of truth gerektiğinde `backend/src/ai/chat/copilotAiActionRoadmap.js` ile taşınır; helper runtime executor değildir.
- Canonical check: `check:copilotairoadmap01`
- Komut: `node backend\scripts\copilot_ai_action_roadmap_01_check.js`

## Amaç
- `COPILOT-ROLE-TASK-MATRIX-01` sonrasında Sefer Abi için gelecekteki AI action yol haritasını statik olarak tanımlar.
- Kullanıcıya önce okuma, açıklama, öneri ve hazırlık sağlar; kritik işler için insan onayını korur.
- Public promise overclaim yapmaz.
- Bu roadmap demand-to-agreement hazırlık hattına zemin hazırlar; sonraki future-only halka `COPILOT-DEMAND-TO-AGREEMENT-ROADMAP-01`'dir.
- İnsan onayı / confirmation modeli ayrı docs/check katmanı `COPILOT-HUMAN-APPROVAL-01` ile kilitlenir.
- Bu roadmap Excel demand import readiness hattına da zemin hazırlar; sonraki future-only halkalar `COPILOT-DEMAND-TO-AGREEMENT-ROADMAP-01`, `COPILOT-HUMAN-APPROVAL-01` ve `COPILOT-EXCEL-DEMAND-IMPORT-01`'dir.
- Bu roadmap stop-route draft readiness hattına da zemin hazırlar; sonraki future-only halka `COPILOT-STOP-ROUTE-DRAFT-01`'dir.
- Bu roadmap future-only OSRM route draft readiness hattına da zemin hazırlar; sonraki future-only halka `OSRM-ROUTE-DRAFT-FROM-EXCEL-01`'dir.
- Bu roadmap future-only route review human approval hattına da zemin hazırlar; sonraki future-only halka `COPILOT-ROUTE-REVIEW-HUMAN-APPROVAL-01`'dir.
- Bu roadmap route review sonrası static red-team Excel-to-route hattına da zemin hazırlar; sonraki future-only halka `EXCEL-TO-ROUTE-READINESS-REDTEAM-01`'dir; bu katman runtime AI action açmaz.
- Bu roadmap future-only E-BLOCK runtime-answer integration hattına da zemin hazırlar; sonraki future-only halka `COPILOT-E-BLOCK-RUNTIME-ANSWER-INTEGRATION-01`'dir; Excel/import, adres/geocode, OSRM ve route-review sorularını answer-only sınırında tutar, runtime AI action açmaz.
- Bu roadmap semantic intent family katmanına da zemin hazırlar; sonraki future-safe halka `COPILOT-GUIDED-TASK-ENGINE-01`'dir; exact phrase matching'e bağlı kalmadan Türkçe gündelik dil, typo ve synonym varyasyonlarını okur ama runtime AI action açmaz.
- Bu roadmap final reply composer katmanına da zemin hazırlar; sonraki future-safe halka `COPILOT-REASONING-ANSWER-COMPOSER-01`'dir; reasoning assistant çıkışını robotik lead marker ve tekrar benzerliğinden temizler ama runtime AI action açmaz.
- Bu roadmap reasoning assistant katmanına da zemin hazırlar; sonraki future-safe halka `SEFER-ABI-REASONING-ASSISTANT-01`'dir; role + screen + selected record + conversation state ile context-aware reasoning üretir ama runtime AI action, tool execution, write-action dispatcher, DB write, route apply ve fake success açmaz.
- Bu roadmap all-roles reasoning assistant katmanına da zemin hazırlar; sonraki future-safe halka `SEFER-ABI-ALL-ROLES-REASONING-ASSISTANT-01`'dir; role + screen + selected record + conversation state + interactionIntentFamily ile context-aware reasoning üretir ama runtime AI action, tool execution, write-action dispatcher, DB write, route apply ve fake success açmaz.
- Bu doküman docs/check kilididir; runtime davranış, backend route, service, schema veya Prisma açmaz.

## PHASE modeli

### PHASE 0 — READ / EXPLAIN
- Copilot sadece okur, özetler ve açıklar.
- Bugünkü güvenli baseline budur.

### PHASE 1 — RECOMMEND
- Copilot seçenekleri kıyaslar ve öneri sunar.
- Karar kullanıcıdadır.

### PHASE 2 — PREPARE
- Copilot aksiyon taslağı, checklist, karar notu veya payload önizlemesi hazırlar.
- Runtime execution yoktur.

### PHASE 3 — HUMAN_APPROVAL_REQUIRED
- Kullanıcı açıkça onay vermeden hiçbir kritik işlem ilerlemez.
- Onay metni, risk özeti ve geri alma / etki notu gösterilir.

### PHASE 4 — GUARDED_EXECUTION, future only
- Bu milestone’da açılmaz.
- Gelecekte ayrı milestone ile guard, RBAC, idempotency, audit log ve rollback/undo notu gerekir.

### PHASE 5 — AUDIT_AND_MONITOR, future only
- Bu milestone’da açılmaz.
- Gelecekte her AI destekli kritik işlem audit log, actor, scope, before/after ve reason ile izlenmelidir.

## Action kategorileri

### Low-risk assistive actions
- Metin taslağı
- Kontrol checklist’i
- Risk özeti
- Ekran yönlendirmesi
- Kullanıcıya önerilen sonraki adım

### Medium-risk preparation actions
- Teklif karşılaştırma özeti
- Vardiya hazırlık notu
- Sözleşme hazırlık kontrol listesi
- GPS eşleştirme kontrol listesi
- Dispatch hazırlık payload preview
- Kalite / risk inceleme notu

### High-risk guarded actions, future only
- Offer accept / reject
- Agreement / contract execute
- Route apply
- Dispatch apply
- Driver / vehicle assignment
- Supplier verification decision

## Historical status
- STATUS: SUPERSEDED
- CANONICAL_REPLACEMENT: docs/PRIMER_SSOT.md
- DO_NOT_TREAT_AS_CURRENT_SPEC: YES
- Historical evidence is retained for traceability and active consumer compatibility.
- Provider activation
- Payment / hakediş approval
- SMS / email / push send
- User / account / admin changes

### Never-autonomous actions
- Ödeme / hakediş kesinleştirme
- Sözleşme yürürlüğe alma
- Kullanıcı / rol / admin yetkisi değiştirme
- Provider credential / secret yönetimi
- KVKK / privacy policy değiştirme
- Tedarikçiyi otomatik eleme
- Sürücüye ceza / yaptırım oluşturma
- Başka kullanıcının gizli verisini açma

## Role roadmap

### SUPER_ADMIN
- Hazırlayabilir: onboarding review note, supplier verification checklist, provider review checklist, audit risk summary.
- Future guarded: supplier verification decision, provider catalog status change.
- Blocked now: user/account write, provider ACTIVE execute, payment/contract/security policy changes.

### ROOM
- Hazırlayabilir: dispatch checklist, vehicle/driver suitability note, GPS mapping checklist, offer response draft.
- Future guarded: dispatch apply, driver/vehicle assignment, GPS mapping save.
- Blocked now: route apply, stop complete / reached / skipped, provider credential changes, offer auto-submit.

### COMPANY
- Hazırlayabilir: demand summary, offer comparison summary, agreement prep checklist.
- Future guarded: offer accept, agreement preparation request.
- Blocked now: supplier auto-selection, contract execute, payment / hakediş.

### DRIVER
- Hazırlayabilir: route/task explanation, safe-drive reminder text, check-in evidence reminder.
- Future guarded: very limited; no autonomous driver action.
- Blocked now: reached / skipped / complete, route change, assignment changes.

### PERSONEL / PARENT
- Hazırlayabilir: support message draft, ride status explanation.
- Future guarded: very limited request updates only.
- Blocked now: assignment / route / payment / contract / provider / admin actions.

### SCHOOL / ORGANIZATION
- Hazırlayabilir: plan readiness summary, missing data checklist, risk review note.
- Future guarded: plan request submission, if role exists and scoped.
- Blocked now: cross-organization data access, route apply, payment / contract, provider credentials.

## Guard requirements
- Explicit human approval
- Role / RBAC scope check
- Entity ownership / IDOR guard
- Idempotency key
- Dry-run / preview payload
- Risk summary
- Irreversible-effect warning
- Rate limit
- Audit log
- Before/after snapshot
- Rollback / undo note, mümkünse
- Failure fallback
- No silent execution
- No hidden background action
- No secret / token exposure
- KVKK / privacy minimization

## Public promise / güven stratejisi
- Kullanıcıya "AI her şeyi yapar" denmez.
- Public promise sadece testle kanıtlanmış kabiliyeti söyler.
- Underpromise, overdeliver stratejisi korunur.
- Sefer Abi içeride daha güçlü analiz / öneri hazırlığı yapabilir ama kanıtlanmamış execution vaat edilmez.
- Nihai karar kullanıcıdadır.
- Kritik işlerde insan onayı gerekir.

## Static helper
- `backend/src/ai/chat/copilotAiActionRoadmap.js` sadece static config/export taşır.
- Runtime execution yoktur.
- Tool execution yoktur.
- Write-action handler yoktur.
- Mutation yoktur.

## Kapsam dışı
- Runtime AI action açılmaz.
- Tool execution açılmaz.
- Write-action dispatcher açılmaz.
- Payment / billing / hakediş execute açılmaz.
- Contract / agreement execute açılmaz.
- Offer auto-accept açılmaz.
- Supplier auto-selection açılmaz.
- Route apply açılmaz.
- Driver / vehicle assignment execute açılmaz.
- Provider credential management açılmaz.
- User / account / admin write-action açılmaz.
- Prisma / schema / migration açılmaz.
- Backend route / service değişikliği bu milestone’un konusu değildir.
