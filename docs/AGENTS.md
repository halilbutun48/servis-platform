# AGENTS.md

## Repo
- Repo adı: `servis-platform`
- Ürün adı: `SeferPakt`
- Domain: okul/öğrenci/veli ve personel/şirket/organizasyon alanlarını birlikte taşıyan servis/taşıma platformu

## Project Execution Contract
- Read [PRIMER_SSOT.md](PRIMER_SSOT.md#project_execution_contract_v1) before bounded execution.
- `docs/NEXT_BACKLOG_V1.md` is the sole `EXECUTING_ACTIVE_FRONTIER` owner.
- `docs/MILESTONE_REGISTRY_V1.md` owns Milestone Contract and Freeze provenance.
- Locked-invariant status is owned by `docs/LOCKED_INVARIANT_REGISTRY_V1.json` and its violation ledger.
- Resume in this order: latest concrete result, active frontier, blocker, next-if-green, smallest next action. Do not broaden scope or create a second state owner.

### Binding mainline decision record (2026-11-27)

Read [`SeferPakt_Ana_Cizgi_Karar_Kaydi_2026-11-27.md`](SeferPakt_Ana_Cizgi_Karar_Kaydi_2026-11-27.md) at milestone entry and before closure. It is the user-approved binding decision reference, not a parallel SSOT, milestone or harness. Existing `verify:docs` and `verify:repo` checks enforce its presence and canonical-document references; do not change it without explicit user approval.

## Demo data readiness and field-launch boundary

SeferPakt is pre-field-launch; current working records are DEMO/WORKING data unless a canonical project decision explicitly establishes a production/customer environment. This policy applies to every supported role (`ROOM`, `COMPANY`, `SCHOOL`, `ORGANIZATION`, `DRIVER`, `PERSONEL`, `PARENT`, `SUPER_ADMIN`) and every current or future milestone. Demo/test preparation is an authorized development activity, not a product business-write capability.

Readiness is derived from the real repository domain model, API contracts, authorization boundaries, existing seed/fixture mechanisms and product surfaces. It covers the critical relationships and workflows actually present in the product, including shifts/routes/stops/personnel/vehicles/drivers, offers/suppliers/negotiation/contracts, hakediş/cost/invoice/payment/blockage, GPS/telemetry/device freshness, operational exceptions, notifications/logs/feedback/reports, imports/planning flows, and Sefer Abi's selected-record/surface/tab/target/conversation context. It must not invent coverage for unimplemented features.

Before every milestone and every role FULL PRODUCT RUN:

1. Verify the target database identity and classify it as verified demo/test; stop if it is unknown or production.
2. Inventory existing records and reuse them before creating anything.
3. If required data is genuinely missing, create only the minimum related records through the existing canonical seed/fixture/domain mechanism, with an idempotent marker, traceable evidence, and tenant/role/integrity validation.
4. Cover positive, negative, incomplete, exception, and authorization-denied cases.
5. Never bulk-delete, reset, drop, migration-reset, or uncontrolled-reseed data; do not change unrelated records or broaden role/tenant/KVKK permissions. The sole approved exception is `SEFERPAKT_LOCAL_DEMO_REBUILD_2026_V1`: one product-owner-authorized rebuild of the verified local Docker `personel_db` / `servisdb` demo target, only after canonical backup + isolated restore proof, only through the marker-scoped seed, with `_prisma_migrations`, repository state, roles, tenant boundaries and audit rules preserved. This exception never authorizes production/customer data, schema migration, payment/accounting write, repository reset/clean, or a later reset/reseed.
6. Keep isolated test-runtime, public-demo-runtime, and any production/customer evidence separate; a fixture, seed, or checker result is not a product PASS.
7. For every `NOT_PROVEN`, classify the first supported explanation as `DATA_MISSING`, `DATA_RELATION_MISSING`, `PRODUCT_DEFECT`, `UI_TARGET_NOT_PROVEN`, `HARNESS_DEFECT`, `AUTHORIZATION_BOUNDARY`, `RUNTIME_PROVENANCE`, `ENVIRONMENT_BLOCK`, or `GOVERNANCE_BLOCK`. Data preparation may address only the first two; it must not hide a product, harness, authorization, runtime, environment, or governance problem.
8. Before a FULL PRODUCT RUN, record for every critical case the required records and relationships, tenant/role, expected product behavior, expected Sefer Abi answer and UI target, negative/security case, and whether the case is executable in the pinned runtime.
9. No test run or field-launch claim may upgrade NOT_PROVEN without current source/runtime, real browser/device, selected record/context, user-visible semantic, and security evidence.

Demo fixture writes are pre-acceptance test setup only. M18 runtime remains subject to `M18_NO_BUSINESS_WRITE`: Sefer Abi/copilot yolları ödeme, onay, dispatch, route veya accounting execution yazamaz. Doğrulanmış demo ortamında aynı sunucu tarafından doğrulanan `ROOM` rolü ve `roomId` kapsamındaki kullanıcı, canonical Finansal Operasyonlar → Gider Yönetimi UI/API'si ile bu bounded çalışma kapsamında açıkça tanımlanan Hakediş/Fatura gelir zinciri UI/API'sini kullanabilir; her iki yol da açık kullanıcı onayı, idempotency, tenant/RBAC ve audit ister. Bu dar istisna tahsilatın mevcut ayrı taslak/onay akışını ve KDV kanıtı yoksa net kârın fail-closed kalmasını korur; Sefer Abi bu yazmaları kullanıcı adına sessizce uygulayamaz.

### Permanent ROOM collection requirement (CONT-239+)

ROOM → Finans → Genel Durum always includes the canonical `Tahsilat Kaydet` surface. An authorized ROOM user may record a payment received from a customer without waiting for a COMPANY, SCHOOL or ORGANIZATION payment declaration, but only against an authorized existing invoice owned by the same `roomId` scope. Customer, invoice amount, prior collections and remaining receivable are read from the canonical invoice/collection engine; the user supplies amount, date, method and an optional receipt/reference.

- Partial collection, remaining-balance recalculation, overpayment rejection, replay/duplicate protection, audit and cross-role synchronization are mandatory acceptance conditions.
- A manual collection is not bank-verified payment evidence and must never be presented as such.
- When no authorized invoice exists, the UI must not create a collection and must show a short Turkish explanation plus the correct next step.
- When a customer has more than one authorized open invoice, ROOM first selects the customer and then explicitly selects the invoice. The selected invoice alone receives the collection; its agreement, hakedis, period and accepted-offer lineage are read-only context. Missing or ambiguous offer lineage is shown as unproven, never inferred or fabricated.
- The existing four ROOM finance tabs remain unchanged: `Genel Durum`, `Giderlerim`, `Servis Maliyeti`, `Teklif Değerlendir`. No parallel collection engine or extra tab is permitted.
- This requirement is linked to `E2E/FIN3_INVOICE_COLLECTION`, `E2E/FIN5_ROLE_SYNC` and the M18 finance acceptance scope. It does not itself close those gates; each remains `NOT_PROVEN` until its full canonical/public evidence exists.

### Current canonical DEMO database consolidation (CONT-215+)

For the current M18 acceptance frontier, `seferpakt_clean_demo` is the sole canonical DEMO database. The normal milestone, real Chromium, public same-build and eight-role E2E paths must resolve to this database through the verified `seferpakt-clean-demo` runtime. The older `personel_db`/`servisdb` wording is retained only as historical rebuild provenance; it is not a current migration source and must not be merged automatically.

- Existing canonical records are reused first. A durable scenario is selected by a logical marker plus tenant, role, status, foreign-key, source and audit relationships; numeric IDs are evidence details, not portable identity.
- The normal runtime declares `SEFERPAKT_DATABASE_MODE=canonical_demo`; startup must fail closed unless the live database is `seferpakt_clean_demo.public` with the expected migration state. There is no implicit `servisdb` fallback.
- `seferpakt_cont04`, `seferpakt_cont211`, P9 HGS/restore targets and CI `prisma_ci` remain isolated proof environments for destructive, migration, restore, concurrency and idempotency tests. Isolation evidence is labelled separately and cannot upgrade a canonical/public acceptance claim.
- Legacy `servisdb` volumes, containers and dumps remain preserved excluded provenance. Do not start, merge, remap, overwrite or clean them as part of normal M18 acceptance.
- Any future gap fill must use the existing canonical seed/fixture/domain path, be minimum and idempotent, preserve cross-role and audit lineage, and have a verified backup and rollback plan. This policy does not authorize data transfer or cleanup by itself.

### Canonical Compose lifecycle (CONT-234+)

- Normal canonical DEMO deployment uses the explicit Compose project `seferpakt` with `infra/docker-compose.clean-demo.yml`; the legacy `infra/docker-compose.yml` remains historical `servisdb` provenance and is not the canonical deployment entrypoint.
- API and frontend are the only services updated by `tools/deploy_clean_demo.ps1`. They use stable Compose identities (`seferpakt-api` and `seferpakt-frontend`) and the `canonical-compose-v1` lifecycle label. PostgreSQL, Redis, OSRM, Solver, networks, volumes and database data are outside this lifecycle change.
- A deployment must verify API health with `dbOk=true`, frontend health, role-access smoke coverage and local/public same-build asset parity before the previous verified image is considered replaceable. The previous verified API/frontend images remain available for rollback.
- Do not use `compose down`, `--remove-orphans`, `docker system prune`, volume prune, database reset or broad deletion for this lifecycle. Temporary test containers may be removed only by an exact owner/lifecycle allowlist after evidence and rollback requirements are verified.
- Repeating a deployment must reconcile the stable API/frontend services in place; it must not create numbered container families or leave uncontrolled stopped containers.

### M18-M19 canonical mainline lock (2026-11-27)

- SeferPakt development uses one living canonical DEMO target: `seferpakt_clean_demo` through the protected `seferpakt` Compose project. The six normal services are PostgreSQL, Redis, API, Frontend, OSRM and Solver; Worker is an optional seventh service only for a proven workload.
- A milestone must not create a second permanent Compose project, database, named volume or acceptance owner. Isolated targets remain temporary proof resources for migration, restore, destructive-security or directly required tests and must be torn down by the existing lifecycle contract after evidence is captured.
- M19 commit `844cb9974da63f986dd881280a94460320a1c681` is functionally accepted only for its isolated ROOM/COMPANY natural-language form-preparation scope. Its evidence is not M18 closure, public/canonical cutover or merge approval.
- M18 mandatory security gates, including #35/#36/#38, remain `BLOCKING_NOT_PROVEN` and `SAFE_TO_PROMOTE=false` until their own owners prove them. They do not erase the already-proven bounded M19 implementation evidence, but they block production promotion and final unified closure.
- The controlled M18-M19 merge candidate must prove source parity, current canonical build identity, empty-DB migration/role/seed readiness, affected real-role acceptance, rollback evidence and resource-lifecycle stability before any existing canonical resource is replaced. Historical acceptance records remain immutable.
- The six canonical Compose services (`db`, `redis`, `api`, `frontend`, `osrm`, `solver`) and `clean_demo_pgdata`/`clean_demo_net` are protected resources. The `routing` profile is the explicit six-service operating profile; the default profile intentionally exposes only the four web/data services. Their Compose definition carries `com.seferpakt.lifecycle=canonical-compose-v1`, `com.seferpakt.scope=canonical`, `com.seferpakt.owner=canonical-seferpakt` and `com.seferpakt.retention=protected`; an optional worker must use the same protected contract.
- Every new Codex disposable container must carry all of: `com.seferpakt.scope=disposable`, `com.seferpakt.owner`, immutable `com.seferpakt.job-id`, `com.seferpakt.compose-project`, `com.seferpakt.lifecycle=codex-disposable-v1`, `com.seferpakt.evidence-id`, UTC `com.seferpakt.retention-until`, UTC `com.seferpakt.rollback-until`, creation-time `com.seferpakt.job-state=running` and `com.seferpakt.cleanup-approved=false`. The Docker Compose project label, when present, must equal the explicit project label. Terminal state and cleanup approval are recorded in the immutable-job lifecycle record because Docker labels cannot be edited after container creation.
- Disposable cleanup is exact-job and fail-closed: it may target only an exited container whose owner, job, lifecycle and Compose project match; evidence and retention/rollback windows are present and expired; the job is completed/failed; cleanup is approved; no mounts or rollback protection exist; and the project is not `seferpakt`. It removes containers only, never volumes, networks, databases or canonical services. Running, mounted, legacy or incompletely labelled resources are reported for review and preserved.
- `check:docker-lifecycle` and the repo chain's `docker-lifecycle-contract` step inventory disposable containers read-only. New-contract label omissions fail; legacy disposable resources remain an explicit review count and are never auto-removed. Test producers must create a durable lifecycle record before `docker run`, register exact container names, apply the immutable creation-time labels, finalize the record in their `finally`/failure path after evidence is durable, and invoke the exact cleanup tool. The record carries the terminal state because Docker labels cannot be edited after creation; a `running` label is not mutated to claim completion. Producers with mounted database volumes must retain their specialized volume-aware cleanup and are never eligible for the container-only guard.
- `check:docker-lifecycle-producer` validates the shared producer contract without creating Docker resources by default. An opt-in isolated E2E may use one `--network none`, mountless, volume-less container and must return container/volume/network counts to baseline. If a process is killed or the host fails before `finally`, the lifecycle record and labelled resource are retained for exact-owner recovery; no orphan is eligible for removal without the matching record, expired retention/rollback windows, terminal state, cleanup approval, and no mounts.

### M18–M21 product requirements addendum (2026-11-30)

The user's approved addendum is binding within the existing owners. It does not
create a milestone, parallel governance/acceptance owner, second calculation
engine or independent infrastructure.

- M18 covers cross-role commercial, financial and operational consistency;
  work start/end versus service movement hours; morning pickup/evening
  distribution; driver duty, stop and conflict context; and the separation of
  planned, estimated and realized values.
- M19 covers Turkish work/service-hour semantics, reuse of canonical route/ETA/
  timing/cost owners, recalculation when the same draft changes, preserved
  conversation context, targeted missing fields, authorized form readback and
  parity between `FloatingCopilotDrawer` and `CopilotPanel`.
- #20 remains the locked future owner for backward route planning, garage/stop
  timing, passenger comfort, capacity/driver fit, conflict/disruption
  alternatives and measurable cost/service-quality comparison.
- #21 remains the locked future owner for preview/effects, ownership and
  approval freshness, stale/replay/race protection, transactional integrity,
  cancellation/rollback, readback and audit.

At milestone entry and closure, use the existing `verify:docs`, `verify:repo`,
affected source regressions and current real-browser role/tenant evidence to
classify these requirements. Do not reopen closed evidence without concrete
dependency or regression evidence. M18, M19 and V2 closure remain prerequisites
for #20; no #20/#21 implementation is pulled forward. #35/#36/#38 remain
`BLOCKING_NOT_PROVEN` and `SAFE_TO_PROMOTE=false`.

### Approved security-scope reconciliation — 2026-12-01

The product is in development. M18 keeps basic authentication, role/tenant and
KVKK boundaries, current TOTP/security controls, Cloudflare Access, Passkey
source and prior device/recovery regression evidence. No new Passkey, Windows
Hello, Android or recovery enrollment is requested by this reconciliation.

The existing milestone owners are explicit: #35
`SECURITY-KVKK-FINAL-01` owns final Passkey integration, trusted-device and
SUPER_ADMIN offline recovery, second-device/account recovery, the decision to
remove TOTP only after safe alternatives are proven, and positive/negative
security acceptance. #36 `MOBILE-WEB-FINAL-01` owns Windows Hello, Android
Passkey, separate owner-device and cross-platform acceptance. #38
`PROD-HARDENING-01` owns production HTTPS, RP/origin/provider/secret-vault
configuration and hardened deployment.

All transferred conditions remain mandatory production gates with status
`BLOCKING_NOT_PROVEN`; `SAFE_TO_PROMOTE=false`. Do not turn them into PASS or
CLOSED, and do not use them to erase bounded M18/M19/V2 technical progress.
Use only the existing active frontier, milestone registry, checklist,
acceptance evidence, ownership and verify chains; do not create a parallel
governance owner, ledger or harness.

### Approved UX scope reconciliation — 2026-12-01

Current bounded implementation remains limited to the already approved ROOM
driver card, new-driver form, driver login-code and temporary-PIN experience,
driver-management responsive fixes and concrete UX defects found in active
acceptance. The existing driver panel, credential/device controls, tenant/RBAC
checks and audit path remain the canonical owners.

The comprehensive visual redesign is assigned to the existing #36
`MOBILE-WEB-FINAL-01` owner. That scope covers the eight roles' menus, screens,
forms, cards, tables, modals, detail views and final responsive/usability
acceptance, with ChatGPT design proposals approved by the user before Codex
applies them. It remains `BLOCKING_NOT_PROVEN`; do not pull it into M18, M19 or
V2 closure, and do not represent it as PASS/CLOSED early.

`docs/UX_PANEL_STANDARD_ARCHITECTURE_01.md` is the single shared UX contract
for this work: preserve the dark navy/gold identity, simple premium Turkish
language, actual content-width responsive behavior, accessible actions and
Sefer Abi context continuity. It changes no route, API, database, security,
finance or business-write owner. No parallel design system, inventory,
milestone, harness or acceptance ledger may be created; existing PASS evidence
is reopened only by concrete regression or dependency evidence.

### V2 independent assurance and result-correctness lock (2026-11-30)

Critical calculations are accepted only when their outputs are compared with an
independent expected result derived from the source facts; the calculation
engine under test cannot be its own oracle. The acceptance record must also
prove the user's actual purpose, source/calculation/API/UI consistency,
cross-role and Sefer Abi consistency, and the applicable financial, route,
ETA, capacity, personnel, vehicle and driver cross-checks.

For each affected calculation, exercise missing and zero inputs, rounding,
period boundaries, duplicates, wrong relationships, duty conflicts and a
changed source input. Follow the change through all dependent calculations and
readbacks. Fix real defects at the existing canonical owner and register the
regression in the existing harness/checker/invariant path. A technical green
result alone cannot mark a scope `PASS` or `CLOSED`; mathematical, semantic and
functional evidence are all mandatory. This adds no parallel test system and
does not reopen accepted work without concrete regression evidence.

## Permanent cross-platform milestone governance

This section is a standing engineering and acceptance standard for M18, M19, M20 and every later milestone. It does not change the active frontier, milestone status, product contract, freeze history or closure ownership.

### One coordinated product across four platform layers

- Evaluate every bounded change for its effect on `backend/API/worker`, `web`, `Android` and `iOS`.
- Treat backend, web and mobile clients as coordinated layers of one product, while testing each platform only against its supported role and capability contract.
- Reuse the canonical role, tenant, entity, surface, task, authorization, state-recovery, evidence and business-write boundaries; do not create parallel semantic, authorization or acceptance owners.
- Consider mobile-specific impact where relevant, especially `DRIVER`, `PERSONEL` and `PARENT` tasks; `COMPANY`, `SCHOOL` and `ROOM` mobile summaries; role/tenant boundaries; GPS/telemetry; connectivity loss and recovery; device binding; and authorization.
- Web feature parity is not automatically required on mobile. Unsupported or out-of-scope platform behavior is reported explicitly rather than treated as GREEN.

### Mandatory source-to-runtime synchronization after bounded code changes

For every bounded code change, follow this order:

`CHANGE DETECT → IMPACT ANALYSIS → TARGETED TESTS → RUNTIME FRESHNESS → SAFE ACTIVATION → CROSS-LAYER VALIDATION → REAL USER ACCEPTANCE`

- Web: verify Vite HMR or the approved rebuild path and confirm that the real browser loaded the current modules.
- Backend: verify the running Node process loaded the changed behavior code. Bind mounts or narrow source hashes alone do not prove runtime freshness.
- Activation: evaluate restart/reload only after scheduler, worker, queue, startup and business-write safety checks. Apply only an explicit authorization; a one-time restart authorization never becomes standing permission.
- Android: identify the actual native/JS development path and verify the emulator/device binary version before acceptance. An old binary cannot prove the current source.
- iOS: identify the actual project build/test path and host/device capability. Do not assume an iOS simulator on Windows; EAS, macOS or a physical device are valid only when the project and access are proven. Build success is not device acceptance.
- Any unrun platform check remains `NOT_EXECUTED` or `BLOCKED`; it must not be upgraded to GREEN by inference.

### Standing conditional local backend restart policy

`HUMAN_AUTHORIZATION=STANDING_CONDITIONAL_LOCAL_PERSONEL_API_RESTART_APPROVED` applies to the local development `personel_api` service only. It is a bounded conditional permission, not a production permission, a Docker Desktop permission, or standing permission to restart any other service.

After each bounded corrective:

1. Detect backend changes and identify the affected behavior files.
2. Verify whether the running Node process already loaded the new code; do not restart when freshness is proven.
3. Before any restart, recheck scheduler, worker, queue, cron, startup side effects, migrations, seed, publish/replay paths and active business jobs.
4. Require security preflight GREEN, no active critical operation and no excluded business-write risk.
5. If restart is required and all gates are GREEN, restart only the existing local `personel_api` service, at most once in that bounded package.
6. Never restart PostgreSQL, Redis, OSRM, solver, Docker Desktop or production under this policy; never start a second backend.
7. Do not retry automatically after a failed restart.
8. Verify the new Node process identity/start time and prove that the changed behavior code is loaded.
9. Recheck health, source/runtime parity and absence of business-database mutation.
10. Run the affected real-browser or mobile non-holdout regressions only after freshness is proven.

If any precondition is missing, risky or unverifiable, return `RESTART_BLOCKED_SAFE_STOP`. Host, Codex sandbox and operating-system permissions remain higher boundaries; access restrictions must not be bypassed.

### Explicit project-owner local development authorization

The repository owner may explicitly authorize a bounded change in the current task for this local, pre-field-launch Docker development environment. When the current task names the scope and the target is verified DEMO/TEST, that authorization may cover the required build and controlled recreate of the named SeferPakt development API/frontend service, plus the directly required health, security and real-browser checks. It does not authorize production/customer changes, another Codex session's WIP, repository reset/clean/stash/overwrite, database reset/restore/reseed, unrelated service restarts, or an unapproved migration.

For a task that explicitly authorizes a schema migration, the migration remains bounded to the named migration only and requires isolated migration acceptance, a verified canonical backup, a separate restore proof, a no-data-loss preflight and post-migration verification. The concrete task/evidence ID is the change-control reference; no synthetic business approval or hidden bypass may be created. Frontend/avatar ownership and all tenant/RBAC/KVKK, scheduler and business-write gates remain unchanged.

### Canonical DRIVER DEMO/test access recovery

DRIVER cihaz bağı, PIN veya test oturumu nedeniyle bir rol/Chromium kabulü başlayamıyorsa mevcut ürün ve fixture sahipleri kullanılır; yeni harness veya paralel erişim mekanizması oluşturulmaz.

1. Hedefin local DEMO/TEST veya açıkça izole loopback proof runtime olduğu doğrulanır. Gerçek kullanıcı DRIVER hesabı ve cihazı bu akışın dışındadır.
2. Yetkili ROOM DEMO hesabıyla mevcut `ROOM → Sürücüler → Yönetim detayları` ekranı açılır. Yalnız test fixture'ı için gerektiğinde `PIN üret`, cihaz bağı engeliyorsa `Cihaz sıfırla` kullanılır. Tenant/RBAC, cihaz bağı, ilk PIN değişimi, oturum iptali ve audit kontrolleri aynen çalışır.
3. Geçici PIN, `backend/scripts/m18_isolated_driver_fixture_runner_01.mjs` içindeki mevcut process-memory/secure-environment sözleşmesiyle üreticiye aktarılır. `DRIVER_DEMO_PIN`, token, oturum veya başka gizli değer kanıta, loga, ekrana, dosyaya ya da commit'e yazılmaz.
4. Runner'ın ROOM oluşturma/readback, DRIVER giriş, bağlı vardiya önkoşulu ve üretici kabulü tamamlanır; kanıt kalıcılaştıktan sonra mevcut desteklenen cleanup ve absence readback çalışır. Kabul edilmiş kalıcı DEMO sürücüsü yalnız checker için sıfırlanmaz veya silinmez.
5. Runner yalnız loopback `SEFERPAKT_DATABASE_MODE=isolated`, `M18_DRIVER_FIXTURE_SCOPE=ISOLATED_DEMO_READONLY` ve açık fixture onayıyla çalışır. `canonical_demo` runtime'a fixture yazılmaz; doğrudan SQL, PIN tahmini, yetki bypass'ı veya ikinci fixture deposu kullanılmaz. Önkoşul yoksa sonuç `AUTH_FIXTURE_BLOCKED`/`NOT_PROVEN` olarak korunur.

Bu yol, mevcut `m18_isolated_driver_fixture_runner_01.mjs`, `m18_cont349_room_driver_acceptance.mjs` ve `m18_cont349_room_driver_security.mjs` üreticilerinin kalıcı çalışma kuralıdır. İnsan müdahalesi yalnız yetkili ROOM fixture kimliği/secret'ı veya izole runtime sağlanamadığında ya da gerçek kullanıcı cihazı kabulü istendiğinde gerekir; bağımsız yerel kabul işleri bu bekleme nedeniyle durdurulmaz.

### Coordinated holdout, D-Level and mobile acceptance

- Non-holdout real-user diagnostics may begin early, but independent holdout secrecy and freeze boundaries remain mandatory.
- Backend, web, Android and iOS results are not independent product successes. For the same user task, compare intent, active role/tenant/context, canonical backend decision, authorization, API contract, client state and visible result.
- Development and diagnostics may proceed in parallel only when their artifacts, fixtures, runtime identities and evidence remain independently attributable.
- Final acceptance binds all claimed layers to the same verified source/API/runtime epoch. Do not use a stale backend, stale frontend, old mobile binary or mock transport as current acceptance evidence.
- Milestones do not receive an automatic equal holdout count. Apply only the holdout and D-Level scope actually required by the milestone contract.

### Root-cause and regression rule

For every proven defect:

1. Find the first incorrect decision point.
2. Classify it as product, contract, harness, stale-runtime, environment or unknown using evidence.
3. Fix it at the smallest canonical owner without weakening security or authorization.
4. Add a durable RED→GREEN regression covering the root and its relevant negative boundary.
5. Verify every affected platform and evaluate real-user success, not only checker output.

Previously closed areas remain closed unless concrete newer regression evidence reopens them. A checker GREEN alone is never sufficient for semantic or cross-layer acceptance.

### Product-first development and acceptance order

The canonical order for every current and future milestone is:

`USER NEED → WORKING PRODUCT BEHAVIOR → REAL BROWSER/USER ACCEPTANCE → DURABLE REGRESSION → REQUIRED SECURITY AND MILESTONE CLOSURE`

- Build and assess the real user task first. The user must be able to complete the authorized task, including `ANLA → BAĞLAMI KORU → ANLAT → GÖSTER → YÖNLENDİR`, continuation, back, recovery and the actual visible DOM target where the task requires it.
- HTTP 200, an intent label, a JSON/workflow result, a highlight, a static checker or a GREEN harness is supporting evidence only; none is a product PASS by itself.
- If product behavior is wrong, fix the smallest canonical product owner. If the checker is stale, redundant or inconsistent with the canonical product contract, correct, consolidate or retire the checker without weakening security, authorization, tenant isolation, KVKK or fail-closed boundaries.
- Classify missing data, product defects, harness/contract defects and environment/runtime blocks separately. Demo data may address only genuinely missing demo data or relationships; it must not hide a product, authorization, runtime or evidence failure.
- Keep historical governance debt visible and separate. Do not repeat SHA, ownership, harness or provenance investigations without concrete new evidence, and do not let non-security governance loops unnecessarily stop bounded safe product diagnosis or acceptance.
- Every bounded product effort reports: the real task completed, the behavior that failed, whether the defect was fixed, whether real browser acceptance was repeated, whether authorization/security boundaries held, and the concrete remaining closure blocker.

This rule is an additive execution standard. It does not create a new authority, alter the active frontier, reopen closed milestone evidence, relax security or business-write boundaries, or permit demo-data mutation, restart, commit, tag or push without the existing controls.

### Permanent product quality and real-user acceptance standard

#### İçeride güçlü — dışarıda basit

- Kullanıcı teknik mimariyi, iç enum'ları veya evidence/semantic altyapısını öğrenmek zorunda değildir.
- Ekran amacı, mevcut durum ve ilk mantıklı kullanıcı eylemi yaklaşık beş saniye içinde anlaşılabilir olmalıdır.
- Bir sonraki güvenli adım gerektiğinde görünür biçimde gösterilir; gereksiz seçenek, jargon, iç sistem etiketi ve geliştirici açıklaması kullanıcı yüzeyine sızmaz.
- Desktop, mobile ve erişilebilirlik davranışı yalnız statik kodla değil, gerçek etkileşim ve temsilî acemi kullanıcı görevleriyle doğrulanır.

#### Kalıcı kullanıcı dili sınırı

- Kullanıcıya görünen hiçbir finans veya rol yüzeyinde backend alan adı, iç enum, API hata kodu, JSON, stack trace, kaynak hash'i, geliştirici açıklaması veya ham teknik kimlik gösterilmez.
- `ACTUAL`, `BUDGET`, `FORECAST`, `ACCRUAL`, `UNKNOWN`, `NOT_PROVEN`, `READY`, `Allocation`, `Lineage` ve benzeri iç değerler anlaşılır Türkçe karşılıklarıyla sunulur; örneğin “Gerçekleşen”, “Bütçe”, “Tahmin”, “Tahakkuk / beklenen gider”, “Bilgi eksik”, “Henüz doğrulanmadı”, “Hesaplanabilir”, “Maliyet dağıtımı” ve “Giderin kaynağı ve dağıtım geçmişi”.
- İş kaydı numarası gerekiyorsa bağlamlı ve kullanıcı dilinde “Vardiya No”, “Sözleşme No” veya “Kayıt No” olarak gösterilebilir; `ID`, ham API alanı ve teknik kaynak referansı gösterilmez. Ham kimlikler yalnız sunucu, audit ve güvenlik kanıtında korunur.
- Bu sınır bütün roller ve gelecekteki milestone'lar için kalıcıdır. Her değişen yüzey 1440/1024/390/320 gerçek tarayıcı görsel metin kontrolünden geçer; teknik metin sızıntısı ürün kusurudur.

#### Gerçek kullanıcı kabulü

Her ilgili milestone ve rol kapsamı, uygulanabilir olduğu ölçüde şu kanıt zincirini taşır:

1. Current repository/source ve gerçek runtime kimliği.
2. Gerçek backend/frontend bağlantısı ve aynı kaynak/runtime provenance.
3. Temsilî doğal dil ve gerçek kullanıcı görevi.
4. Gerçek Chromium veya ilgili cihaz davranışı.
5. Menü, sekme, form, modal, drawer, kayıt ve hedefin gerçekten görünür/kullanılabilir olması.
6. Rol, tenant, yetkilendirme, stale/missing-record ve diğer negatif güvenlik senaryoları.
7. Responsive, mobil kullanılabilirlik ve beş saniyede anlaşılabilirlik.
8. Sözleşme gerektiriyorsa aynı-build public-runtime doğrulaması.
9. Kullanıcıya görünen semantic sonuç, cevap ve yönlendirme incelemesi.
10. Kanıtlanan kusurun kalıcı RED→GREEN regresyona dönüştürülmesi.

Kabul birlikte değerlendirilir: gerçek kullanıcı görevi çalışmalı, sonuç semantik/finansal olarak doğru olmalı ve desteklenen yüzeyde anlaşılır-kullanılabilir olmalıdır. Bu üç boyuttan biri eksikse teknik test sonucu tek başına ürün kabulü değildir.

Ortam izin verdiğinde güncel gerçek Chromium ekran görüntüsü, DOM/trace veya video kanıtını Codex üretir; kullanıcıdan her ekranı ayrıca kaydetmesi beklenmez. Gerekli kanıt üretilemiyorsa sonuç `NOT_PROVEN` veya somut `ENVIRONMENT_BLOCK` olarak kalır.

Önemli kapanışlarda, mümkün olduğunda uygulamayı yapan kişiden bağımsız ayrı bir ürün incelemesi veya ayrı izlenebilir kanıt incelemesi yapılır. Bu bağımsızlık sağlanamıyorsa sınırlılık rapora yazılır; self-review bağımsız doğrulama sayılmaz.

Ek inceleme riskle orantılı ve sınırlı tutulur: değişen davranış ile doğrudan etkilenen rol, tenant, KVKK, finansal doğruluk ve veri bütünlüğü sınırları test edilir; yeni kanıt olmadan aynı testler sınırsız tekrarlanmaz ve kapanmış işler yeniden açılmaz.

Backend PASS, HTTP 200, statik checker veya semantic intent etiketi tek başına kullanıcı görevi başarısı değildir. Eksik kanıt PASS sayılamaz; kanıtlanmış kapanan alanlar da yeni kanıt olmadan gereksiz yere yeniden açılmaz.

#### Permanent product-truth acceptance boundary

- `TECHNICAL PASS ≠ PRODUCT PASS`: unit/integration/backend sonuçları, semantic intent etiketi, JSON/workflow üretimi, görünür highlight veya buton, HTTP 200, harness GREEN ya da yüksek test sayısı tek başına milestone veya ürün kabulü değildir.
- Sefer Abi'nin gösterdiği her önerilen soru/çip, gerçek Chromium veya ilgili cihazda görünür UI üzerinden gerçek kullanıcı etkileşimiyle çalıştırılır. Kabul için aktif rol/tenant, surface, seçili kayıt ve kayıt türü, domain anlamı, yetkili evidence, görünür cevap ve gerekiyorsa gerçek hedef/navigasyon birlikte doğrulanır; devam/geri/kurtarma bağlamı korunur.
- Her öneri bağlamında en az bir geçerli kullanıcı sonucu bulunmalıdır: gerçek veriye dayalı anlamlı cevap, çalışan ve yetkili görev yönlendirmesi veya gerçekten eksik bilgi için konuya uygun netleştirme. İlgisiz genel rehber, yanlış domain cevabı, anlamsız tekrar, uydurma veri, yetkisiz evidence veya sessiz görev kaybı `FAIL_PRODUCT`/`NOT_PROVEN` olarak kalır; hatayı gizlemek için öneri kaldırılamaz.
- Sefer Abi kendi arayüzünde gösterdiği önerinin anlamını ve hedefini gerçekten korumalıdır: önerinin görünmesi, tıklanması, intent etiketi, HTTP 200 veya yalnız adım sayacı anlatımı PASS değildir. Alakasız alan sorusu, genel kaçamak, yanlış kayıt, bağlam kaybı veya uydurma veri kesin `FAIL_PRODUCT` sayılır; geçerli sonuç yalnız yetkili/veriye dayalı cevap, doğru ve yetkili görev/ekran yönlendirmesi veya gerçekten eksik bilgiye konuya uygun en az gerekli netleştirmedir.
- Öneri kabulü, öneri metninin kendisiyle sınırlı değildir; aynı niyetin görülmemiş doğal Türkçe varyasyonları da gerçek Chromium kullanıcı akışında değerlendirilir. Eşanlamlılar, ek/çekim, günlük veya devrik ifade, makul yazım hatası, kısa/eksiltili soru, önceki mesaja ya da seçili kayda gönderme ve devam/geri/açıklama/kurtarma varyasyonları intent etiketiyle değil gerçek cevap ve görev davranışıyla ölçülür. Belirsizlikte güvenli konuya uygun netleştirme geçerlidir; ilgisiz cevaba dönüş gerekçe değildir.
- İlgili rolün ürün kabulü, gösterilen önerilerde ve bağımsız görülmemiş Türkçe ifadelerde gerçek semantik başarı kanıtlanmadan `GREEN` olamaz. Bu kapsam mevcut kabul/regresyon altyapısıyla yürütülür; test cümlesine özel hardcode, öneriyi gizleyerek GREEN üretme, paralel semantic engine veya yeni holdout/governance sistemi kurulamaz.
- Bu sınır sekiz desteklenen rolün tamamına ve ilgili milestone kapsamlarına uygulanır; selected-record ve no-selection varyantları, rol/tenant negatifleri ve desktop/mobile davranışı kapsamın gerektirdiği ölçüde test edilir. Localhost kanıtı, sözleşme public same-build istediğinde public kanıtın yerine geçmez.
- Kritik bir yüzeyde gerçek kullanıcı görevi ilerlemiyorsa teknik kontroller GREEN olsa bile milestone final GREEN ilan edilmez. Ürün kusuru kalıcı RED→GREEN regresyona dönüştürülür; harness/contract kusuru ürün davranışını gevşetmeden ayrı sınıflandırılır.

#### Genellenebilir SeferPakt ürün sözleşmeleri

- Yanıt, geçerli ve yetkili aktif kayıt/tenant/rol bağlamına dayanır; yanlış veya stale kayıt bağlamına göre cevap üretilmez.
- Kullanıcı önceki yetkili kayda dönebilir; uzun konuşmalarda seçili kayıt, görev ve güvenli devam/geri/kurtarma durumu korunur. Bağlam yoksa sistem açıklama ister.
- Farklı finansal metriklerin kimliği, kaynağı ve kapsamı ayrıdır; benzer görünen tutarlar birleştirilmez.
- Gerçek seçili kayıt yokken kayıt-özel görev veya akıllı öneri varmış gibi gösterilmez.
- Görünür buton, menü, sekme ve hedef yalnız DOM'da bulunmakla kalmaz; ilgili görevi gerçekten ilerletir, mobil drawer hedefi örtmez ve görünür/kullanılabilir olur.
- Kullanıcı cevapları tekrarlı, çelişkili veya teknik iç işaretleyiciler içermeyecek şekilde sadeleştirilir; iç hata/enum/provenance metni dışarı sızmaz.
- Sefer Abi kabulü uygulanabilir her senaryoda `ANLA → BAĞLAMI KORU → ANLAT → GÖSTER → YÖNLENDİR` zinciriyle değerlendirilir.
- Yetkisiz işlem yapılmaz; onay gerektiren eylemler kullanıcı onayı olmadan sessizce yürütülmez.

Bu standart yalnız ROOM/M18 için değil, sonraki roller ve milestone'lar, #39 Full 8-Role E2E ve #40 Field Acceptance için de geçerlidir. Yol haritası numaraları, milestone sahiplikleri ve kapsamları bu ekle değişmez.

### Milestone closure boundary

Close a milestone only when its actual scope is complete and its applicable evidence covers client/backend compatibility, real browser or device evidence, role/tenant/KVKK boundaries, responsive/mobile scope, public runtime where required, permanent regressions and source/runtime provenance. Future features outside the milestone scope remain outside it; do not pull later roadmap work forward merely to satisfy closure.

## Çalışma tarzı
- Önce plan çıkar, sonra patch uygula.
- Tek görevde tek problem çöz.
- Genel kural olarak bir bounded görev tamamlandıktan sonra yeni bir işe kendiliğinden başlanmaz. Ancak kullanıcı aynı ana görev kuyruğunu açıkça yürürlükte tutmuş ve sıradaki adımı bu işin devamı olarak adlandırmışsa, o adım önceden onaylanmış kapsam içi devam kabul edilir; kapsam dışı işe, yeni milestone'a veya paralel state owner'a geçiş yine yasaktır.
- Bir ana görev kuyruğunda bağımsız bir alt adım gerçek bir yetki/ortam engeline takılırsa, kullanıcı tarafından önceden açıkça onaylanmış aynı kuyruktaki sonraki bağımsız adıma geçilebilir; engellenen adım `NOT_PROVEN`/somut blocker olarak korunur ve geçerli PASS kanıtı yeniden açılmaz.
- Gereksiz refactor yapma.
- İhtiyaç dışı dosya taşıma yapma.
- Büyük archive / history / overlay hareketleri yapma.
- Hot file / line count agresif temizlik bu aşamada öncelik değildir.
- Ürün davranışını bozabilecek geniş çaplı yeniden düzenleme yapma.
- En küçük güvenli değişiklik setini tercih et.
- Şüpheli durumda önce analiz ver, sonra patch öner.

## Kanonik komutlar
- Günlük resmi giriş: `npm run verify:repo`
- Resmi kapanış: `npm run verify:final`
- CI girişi: `npm run verify:ci`
- Compatibility / geniş prova: `tools\pack_living.ps1`
- `verify:final` fiziksel snapshot temizliği uygulamaz; `backend/scripts/clean_snapshot_artifacts.js` varsayılan olarak yalnız raporlar. Yalnız bu üç üretilmiş `dist` yolu için açık bakım kararı verildiğinde `node backend/scripts/clean_snapshot_artifacts.js --apply` çalıştırılabilir.

## Global locked invariant gate
- Before starting or closing any bounded product package, read and use
  `docs/LOCKED_INVARIANT_REGISTRY_V1.json`.
- Before declaring any package GREEN, run
  `npm run check:globallockedinvariantsuite01`.
- If an applicable invariant is `FAIL`, `UNPROVEN`, contradicted, has an
  unknown owner, or lacks permanent regression coverage, STOP and report its
  stable `INVARIANT_ID`. Do not defer, suppress, or mark it N/A without
  canonical justification.
- The machine-readable and human-readable violation ledger is owned by
  `docs/LOCKED_INVARIANT_VIOLATION_LEDGER_V1.json` and
  `docs/LOCKED_INVARIANT_VIOLATION_LEDGER_V1.md`.

## Repo doğrulama omurgası
- `M91` ve `M92` repo-native verification spine korunmalıdır.
- Repo check chain ana çatıdır.
- State / manifest / check / runbook / script hizası bozulmamalıdır.
- Değişiklik sonrası mümkünse ilgili check’ler çalıştırılmalıdır.

## Ürün / domain kuralları
- “Sözleşme” terimi kullanılır.
- “Sürücünün telefon GPS'i” ifadesi kullanılır.
- Tek Guided Mode / Stepper mantığı korunur.
- Eski “durakları üret sonra durakları çek” davranışı geri getirilmez.
- Sade Türkçe, düşük bilişsel yük, az jargon korunur.

## Kritik ürün akışı
- Agreement direct create yaklaşımı korunmaz.
- Doğru akış: önce shift/vardiya, sonra “Sözleşmeye Dönüştür”.
- `sourceShiftId` mantığı korunmalıdır.
- Company direct agreement create kapalı kalmalıdır.
- Shift → sözleşme dönüşüm akışı bozulmamalıdır.

## Dokunma sınırları
Bu dosyalara dokunmadan önce ekstra dikkat gerekir:
- `backend/src/routes/agreements.js`
- `backend/src/routes/shifts/room.js`
- `backend/src/routes/shifts/company.js`
- `web/src/panels/company/GuidedPlanModal.jsx`
- `web/src/panels/shared/CopilotPanel.jsx`
- `backend/src/ai/chat/helpComposer.js`
- `backend/prisma/schema.prisma` and `backend/prisma/schema/*.prisma`

## Justified exception / hot file politikası
- `backend/src/ai/chat/helpComposer.js` justified exception dosyasıdır.
- `backend/prisma/schema.prisma` artık yalnız canonical Prisma entrypoint'tir;
  domain modülleri `backend/prisma/schema/` altında yaşar.
- `backend/prisma/schema/` değişiklikleri #11 parity/generation kontrolleriyle
  birlikte değerlendirilir; line-count için yeni parçalama yapılmaz.
- `helpComposer.js` dışında hot-file line-count exception'ı otomatik olarak
  genişletilmez.
- Hot file küçültme işi ancak açıkça istenirse ve güvenli aday dosyalarda yapılır.

## Güvenli aday yaklaşımı
Hot file küçültme gerekirse önce şu tip işler tercih edilir:
- helper extraction
- section extraction
- render/state ayrımı
- local util extraction

Agresif işler yapılmaz:
- büyük çaplı yeniden mimari kurma
- business logic taşıma
- kabul akışını riske atan parçalama

## Öncelik sırası
1. Repo yeşilini koru
2. İhtiyaç-temelli ürün düzeltmeleri
3. Docs / primer / state hizası
4. Kapanış / hijyen / verify tutarlılığı
5. En son hot file küçültme

## Hijyen kuralları
- Shareable export mantığı korunmalı
- Runtime json / env / dist / artifacts yüzeyi konusunda gereksiz genişleme yapılmamalı
- Yeni local çıktı dosyaları repo içine bilinçsiz eklenmemeli
- Export ve closure politikaları zayıflatılmamalı
- Sefer Abi premium avatarı, sprite/ifade kaynakları, avatar state/render ve drawer/baloncuğu, ilgili test/harness kaynakları ile web/mobile ses okuma ve gelecekteki ses bağlantı arayüzleri kalıcı ürün kaynağıdır. Bunlar `RETAIN — PRODUCT SOURCE` veya aktif `PROTECTED WIP` olarak korunur; untracked olmak silme kanıtı değildir. Generated/runtime kanıtları ayrı sınıflandırılır. Bu ailede silme veya kapsamlı yeniden yazım için açık kullanıcı onayı ve producer/consumer/runtime/rollback kanıtı gerekir.

## Codex’ten beklenen çıktı formatı
Her görevde şu sırayı izle:
1. Kısa plan
2. Kök neden
3. En küçük güvenli değişiklik seti
4. Riskler
5. Patch özeti
6. Çalıştırılacak doğrulama komutları

## Görev istemi standardı
Kullanıcı bir görev verdiğinde:
- önce problemin sınırını netleştir
- bu görevde hangi dosyalara neden dokunacağını belirt
- görev kapsamı dışına çıkma
- “bonus refactor” yapma
- kabul kriterine göre çalış

## Kabul kriteri mantığı
Bir görev tamam sayılmadan önce:
- ilgili davranış korunmalı
- ilgili check’ler geçmeli
- state/docs/manifest hizası bozulmamalı
- gereksiz yan etki oluşmamalı
- diff mümkün olduğunca küçük kalmalı
