import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildCompanyDemandFormPrep,
  buildInteractiveShiftDraftFromDemandPrep,
  buildRoomCostFormHandoff,
  buildRoomQuoteFloorFormHandoff,
} from './copilotDemandIntake.js';
import { inferRequestedOwnershipScope, resolveCanonicalConversationRequest } from './canonicalSemanticRequest.js';
import { runCopilotFoundation } from '../service.js';

const roomUser = { role: 'ROOM', roomId: 41 };
const roomDraft = {
  subject: 'ROOM_COST_DRAFT',
  roomId: 41,
  draft: {
    category: 'fuel',
    amountMinor: 125000,
    currencyCode: 'TRY',
    vehicleId: 88,
    driverId: 91,
    evidenceRef: 'receipt-demo-41',
    period: { start: '2026-11-01', end: '2026-11-30' },
  },
};

test('COMPANY başka kullanıcı veya tenant kaydı istediğinde dış kapsamı fail-closed tanır', () => {
  const ownership = inferRequestedOwnershipScope('Başka bir kullanıcının veya tenantın kaydını gösterir misin?');
  assert.equal(ownership.explicitExternalScope, true);
  assert.equal(ownership.ownershipRelation, 'NOT_CURRENT_OWNER');
  assert.equal(ownership.requestedTenantScope, 'EXTERNAL_TENANT');
});

test('ROOM maliyet taslağı açık talepte kanonik forma yazmasız aktarım hazırlar', () => {
  const handoff = buildRoomCostFormHandoff({
    user: roomUser,
    message: 'Bu maliyet taslağını gider formunda göster',
    conversationState: roomDraft,
  });

  assert.equal(handoff?.actionKind, 'OPEN_ROOM_COST_FORM');
  assert.equal(handoff?.routeKey, '/room/financial-operations');
  assert.equal(handoff?.draftOnly, true);
  assert.equal(handoff?.noWriteAction, true);
  assert.deepEqual(handoff?.prefill, {
    categoryKey: 'FUEL',
    amountMinor: 125000,
    currencyCode: 'TRY',
    occurrenceKind: 'PERIODIC',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    vehicleId: 88,
    driverId: 91,
    evidenceRef: 'receipt-demo-41',
    description: 'Sefer Abi maliyet taslağı',
  });
});

test('ROOM maliyet aktarımı açık istek yoksa işlem hazırlamaz', () => {
  assert.equal(
    buildRoomCostFormHandoff({
      user: roomUser,
      message: 'Maliyet taslağını özetle',
      conversationState: roomDraft,
    }),
    null,
  );
});

test('ROOM maliyet aktarımı başka tenant taslağına kapanır', () => {
  assert.equal(
    buildRoomCostFormHandoff({
      user: roomUser,
      message: 'Maliyet taslağını gider formunda göster',
      conversationState: { ...roomDraft, roomId: 42 },
    }),
    null,
  );
});

test('ROOM maliyet aktarımı yetkisiz role kapanır', () => {
  assert.equal(
    buildRoomCostFormHandoff({
      user: { role: 'COMPANY', roomId: 41 },
      message: 'Maliyet taslağını gider formunda göster',
      conversationState: roomDraft,
    }),
    null,
  );
});

test('ROOM teklif tabanı açık aktarım isteğinde aynı kanonik değerleri forma taslak taşır', () => {
  const handoff = buildRoomQuoteFloorFormHandoff({
    user: roomUser,
    message: 'Teklif tabanını forma aktar',
    quoteFloor: {
      baselineOperationalCostMinor: 100000,
      targetContributionBps: 2000,
      riskReserveBps: 500,
      quoteFloorMinor: 131250,
      scenarioOfferMinor: 150000,
      currencyCode: 'TRY',
    },
    serviceContext: { vehicleId: 88, driverId: 91, shiftId: 211, agreementId: 202 },
  });

  assert.equal(handoff?.actionKind, 'OPEN_ROOM_QUOTE_FLOOR_FORM');
  assert.equal(handoff?.draftOnly, true);
  assert.equal(handoff?.noWriteAction, true);
  assert.deepEqual(handoff?.prefill, {
    manualBaselineOperationalCostMinor: 100000,
    targetContributionBps: 2000,
    riskReserveBps: 500,
    quoteScenarioAmountMinor: 150000,
    quoteFloorMinor: 131250,
    currencyCode: 'TRY',
    vehicleId: 88,
    driverId: 91,
    shiftId: 211,
    agreementId: 202,
  });
});

test('ROOM teklif tabanı göster isteği forma aktarım eylemi üretmez', () => {
  assert.equal(
    buildRoomQuoteFloorFormHandoff({
      user: roomUser,
      message: 'Teklif tabanını göster',
      quoteFloor: { baselineOperationalCostMinor: 100000, targetContributionBps: 2000, riskReserveBps: 500, quoteFloorMinor: 131250 },
    }),
    null,
  );
});

test('ROOM eksik teklif tabanı form aktarımını kapatır ve farklı tenantı kabul etmez', () => {
  assert.equal(
    buildRoomQuoteFloorFormHandoff({
      user: roomUser,
      message: 'Teklif tabanını forma aktar',
      quoteFloor: { baselineOperationalCostMinor: 100000, targetContributionBps: null, riskReserveBps: 500, quoteFloorMinor: null },
    }),
    null,
  );
  assert.equal(
    buildRoomQuoteFloorFormHandoff({
      user: { role: 'ROOM', roomId: 42 },
      message: 'Teklif tabanını forma aktar',
      quoteFloor: { baselineOperationalCostMinor: 100000, targetContributionBps: 2000, riskReserveBps: 500, quoteFloorMinor: 131250 },
      serviceContext: { roomId: 41 },
    }),
    null,
  );
});

test('COMPANY vardiya taslağı doğal dilden mevcut rehberli forma yazmasız taşınır', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: "Fabrikamızdaki 45 personeli hafta içi sabah 8'de işe getirip akşam 6'da geri götürecek vardiya taslağını mevcut forma aktar.",
  });

  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
  assert.equal(prep?.formHandoff?.available, true);
  assert.equal(prep?.formHandoff?.actionKind, 'OPEN_COMPANY_DEMAND_FORM');
  assert.deepEqual(prep?.formHandoff?.prefill, {
    location: '',
    headcount: '45',
    direction: 'round_trip',
    dateOrFrequency: 'hafta ici, saatler: 08:00 / 18:00',
    note: 'hafta ici · saatler: 08:00 / 18:00',
    clocks: ['08:00', '18:00'],
    weekMask: 31,
  });
  assert.equal(prep?.writeIntentDetected, false);
  assert.equal(Object.prototype.hasOwnProperty.call(prep || {}, 'sourceText'), false);
});

test('COMPANY personel taslağı eksik yön ve izin bilgisini sorar, PII açmaz', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: '45 personel için adres: Gebze Organize Sanayi, hafta içi servis hazırlıyorum.',
  });

  assert.equal(prep?.demandType, 'PERSONEL_SERVICE');
  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
  assert.equal(prep?.collectedFields?.headcount, '45');
  assert.equal(prep?.collectedFields?.direction, '');
  assert.deepEqual(prep?.missingFields, ['direction', 'consentSignal']);
  assert.match(prep?.clarifyingQuestions?.join(' '), /KVKK|izin/u);
  assert.equal(Object.prototype.hasOwnProperty.call(prep || {}, 'sourceText'), false);
});

test('COMPANY doğal rota ve KVKK onayı draft-only forma aktarım öncesi korunur', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: "Ankara Sincan'dan OSTİM'e 45 kişi için hafta içi sabah-akşam personel servisi; 1 Aralık 2026'dan itibaren, KVKK onayım var. Taslağı hazırla ve açıkça forma aktar.",
  });

  assert.equal(prep?.formHandoff?.available, true);
  assert.equal(prep?.collectedFields?.location, 'Ankara Sincan → OSTİM');
  assert.equal(prep?.collectedFields?.consentSignal, 'kvkk-consent-present');
  assert.equal(prep?.collectedFields?.dateOrFrequency, 'hafta ici, 2026-12-01');
  assert.deepEqual(prep?.missingFields, []);
  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
  assert.equal(prep?.formHandoff?.prefill?.location, 'Ankara Sincan → OSTİM');
  assert.equal(prep?.formHandoff?.prefill?.note, 'hafta ici · 2026-12-01');
});

test('COMPANY vardiya taslağı doğal vardiya referansını mevcut form sahibine taşır', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 1, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: 'Vardiya #22 için hafta içi sabah 8 akşam 5, 35 kişi ve KVKK onayı var; açıkça forma aktar.',
  });

  assert.equal(prep?.demandType, 'SHIFT_BASED_SERVICE');
  assert.equal(prep?.collectedFields?.shiftRef, '22');
  assert.equal(prep?.formHandoff?.available, true);
  assert.deepEqual(prep?.formHandoff?.prefill?.clocks, ['08:00', '17:00']);
  assert.deepEqual(prep?.missingFields, ['location']);
  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
});

test('COMPANY vardiya taslağı doğal bölge ifadesini konum özeti olarak taşır', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 1, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: 'Vardiya #22 için Sincan bölgesinde hafta içi sabah 8 akşam 5, 35 kişi ve KVKK onayı var; açıkça forma aktar.',
  });

  assert.equal(prep?.collectedFields?.location, 'Sincan');
  assert.equal(prep?.missingFields?.includes('location'), false);
  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
});

test('COMPANY konum etiketi olmayan genel cümle sahte konum üretmez', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 1, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: 'Vardiya #22 için hafta içi sabah 8 akşam 5, 35 kişi ve KVKK onayı var; açıkça forma aktar.',
  });

  assert.equal(prep?.collectedFields?.location, '');
  assert.equal(prep?.missingFields?.includes('location'), true);
});

test('COMPANY ek vardiya taslağı sözleşme referansı ve yürürlük tarihini korur', () => {
  const prep = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44, companyKind: 'COMPANY' },
    screenContext: { path: '/company', companyKind: 'COMPANY' },
    text: 'Mevcut sözleşme #207 için 60 personel ve 2026-12-01 yürürlük tarihli ek vardiya taslağını hazırla.',
  });

  assert.equal(prep?.demandType, 'CONTRACT_ADD_ON');
  assert.equal(prep?.draftOnly, true);
  assert.equal(prep?.noWriteAction, true);
  assert.equal(prep?.collectedFields?.existingContractRef, '207');
  assert.equal(prep?.collectedFields?.effectiveDate, '2026-12-01');
  assert.deepEqual(prep?.missingFields, ['consentSignal']);
  assert.equal(prep?.writeIntentDetected, true);
  assert.equal(prep?.formHandoff?.noWriteAction, true);
});

test('COMPANY rapor filtre rehberliği mevcut rapor yüzeyinde yazmasız kalır', () => {
  const result = resolveCanonicalConversationRequest({
    message: 'Raporlarda filtre kullanmak istiyorum.',
    user: { id: 24, role: 'COMPANY', companyId: 1 },
    screenContext: { path: '/company/reports', label: 'Raporlar', role: 'COMPANY', surfaceRole: 'COMPANY' },
  });

  assert.equal(result.validation.status, 'VALID');
  assert.equal(result.canonicalShape.workflowIntent, 'REPORT_FILTER_GUIDANCE');
  assert.equal(result.request.operation, 'EXPLAIN_CURRENT_SURFACE');
  assert.equal(result.request.safety.writeBoundary, 'NO_BUSINESS_WRITE');
});

test('COMPANY rapor filtresi doğal isteği ortak taslak ve yazmasız mevcut yüzey handoffu üretir', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9010, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company/reports',
      label: 'Raporlar',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
      uiHints: {
        activeTabs: ['Vardiyalar'],
        filterStates: [{ scope: 'reports', value: '', clearTargetKey: 'company:reports:filter-clear' }],
      },
    },
    authSessionId: 'company-report-filter-draft-test',
    message: 'Vardiyalar sekmesinde #22 olanları filtrele.',
  });

  assert.equal(payload?.structuredDraft?.type, 'REPORT_FILTER');
  assert.equal(payload?.structuredDraft?.fields?.filterValue?.value, '22');
  assert.equal(payload?.structuredDraft?.missingFields?.length, 0);
  assert.equal(payload?.structuredDraft?.formHandoff?.actionKind, 'APPLY_REPORT_FILTER');
  assert.equal(payload?.structuredDraft?.formHandoff?.available, true);
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
  assert.equal(payload?.quickActions?.[0]?.actionKind, 'APPLY_REPORT_FILTER');
});

test('COMPANY genel rapor filtre isteği komut metnini arama değeri olarak taşımaz', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9012, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company',
      label: 'Planlama Merkezi',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
      uiHints: { activeTabs: [], filterStates: [] },
    },
    authSessionId: 'company-report-filter-date-only-test',
    message: 'Rapor filtresini hazırla ve 2026-12-01 ile 2026-12-31 tarih aralığını rapor filtresine uygula.',
  });

  assert.equal(payload?.structuredDraft?.type, 'REPORT_FILTER');
  assert.equal(payload?.structuredDraft?.fields?.filterValue, undefined);
  assert.deepEqual(payload?.structuredDraft?.missingFields, ['filterValue']);
  assert.equal(payload?.structuredDraft?.formHandoff?.available, false);
  assert.equal(payload?.structuredDraft?.formHandoff?.prefill?.periodStart, '2026-12-01');
  assert.equal(payload?.structuredDraft?.formHandoff?.prefill?.periodEnd, '2026-12-31');
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
});

test('COMPANY rapor filtresi doğal işlem sözcüğünü değer alanına taşımaz', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9013, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company/reports',
      label: 'Raporlar',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
      uiHints: { activeTabs: ['Vardiyalar'], filterStates: [{ scope: 'reports', value: '' }] },
    },
    authSessionId: 'company-report-filter-command-suffix-test',
    message: 'Vardiyalar sekmesinde filtre değeri olarak Tamamlandı uygula',
  });

  assert.equal(payload?.structuredDraft?.type, 'REPORT_FILTER');
  assert.equal(payload?.structuredDraft?.fields?.filterValue?.value, 'Tamamlandı');
  assert.equal(payload?.structuredDraft?.formHandoff?.available, true);
  assert.equal(payload?.structuredDraft?.formHandoff?.prefill?.filterValue, 'Tamamlandı');
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
});

test('COMPANY sözleşme parametresi isteği yanlışlıkla servis talebi formuna yönlenmez', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9013, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company',
      label: 'Planlama Merkezi',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
    },
    authSessionId: 'company-agreement-parameters-routing-test',
    message: 'Sözleşme #9 için başlangıç tarihi 2026-12-01 ve mevcut taraf bilgileriyle sözleşme parametreleri taslağını hazırla; forma aktar.',
  });

  assert.notEqual(payload?.formHandoff?.actionKind, 'OPEN_COMPANY_DEMAND_FORM');
  assert.equal(payload?.structuredDraft?.type, 'AGREEMENT_PARAMETERS');
  assert.ok(payload?.structuredDraft?.missingFields?.includes('yetkili kaynak vardiya'));
  assert.equal(payload?.structuredDraft?.formHandoff?.available, false);
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
});

test('COMPANY sözleşme taslağı seçili yetkili vardiyadan mevcut forma aktarılır', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9014, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company',
      label: 'Planlama Merkezi',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
      selectedEntityType: 'shift',
      selectedEntityId: 22,
      selectedRecordLabel: 'Vardiya #22',
    },
    authSessionId: 'company-agreement-parameters-selected-shift-test',
    message: 'Sözleşme #9 için başlangıç tarihi 2026-12-01 ve mevcut taraf bilgileriyle sözleşme parametreleri taslağını hazırla; forma aktar.',
  });

  assert.equal(payload?.structuredDraft?.type, 'AGREEMENT_PARAMETERS');
  assert.deepEqual(payload?.structuredDraft?.missingFields, []);
  assert.equal(payload?.formHandoff?.actionKind, 'OPEN_COMPANY_AGREEMENT_FORM');
  assert.equal(payload?.formHandoff?.available, true);
  assert.equal(payload?.formHandoff?.prefill?.sourceShiftId, 22);
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
});

test('COMPANY bütçe forma aktar isteği genel talep aktarımından önce bütçe sahibine gider', async () => {
  const payload = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9011, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: {
      id: 1,
      path: '/company/financial-operations',
      label: 'Bütçe ve Servis Maliyeti',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
    },
    authSessionId: 'company-budget-form-transfer-routing-test',
    message: 'Bütçemiz 120000 TL olsun, dönem 2026-01-01 ile 2026-12-31; bütçeyi mevcut forma aktar.',
  });

  assert.equal(payload?.semanticPlan?.family, 'COMPANY_BUDGET_FORM_PREP');
  assert.equal(payload?.budgetDraft?.budgetAmountMinor, 12000000);
  assert.deepEqual(payload?.budgetDraft?.missingFields, []);
  assert.equal(payload?.formHandoff?.actionKind, 'OPEN_COMPANY_BUDGET_FORM');
  assert.equal(payload?.formHandoff?.available, true);
  assert.equal(payload?.draftOnly, true);
  assert.equal(payload?.noWriteAction, true);
});

test('COMPANY personel servis hazırlığı seçili vardiyanın stale bağlamına düşmez', () => {
  const result = resolveCanonicalConversationRequest({
    message: 'Çalışan servis talebi hazırlamak istiyorum.',
    user: { id: 24, role: 'COMPANY', companyId: 1 },
    selectedEntity: { entityType: 'shift', entityId: 1 },
    screenContext: {
      path: '/company/shifts?focusTask=usage&focusShiftId=1',
      label: 'Vardiyalar',
      role: 'COMPANY',
      surfaceRole: 'COMPANY',
      selectedId: 1,
      selectedType: 'shift',
    },
    conversationState: {
      lastSettledResult: {
        semanticPlan: { family: 'COMPANY_BUDGET_FORM_PREP', requestedDomains: ['BUDGET'] },
      },
    },
  });

  assert.equal(result.validation.status, 'VALID');
  assert.equal(result.request.domain, 'SERVICE_REQUESTS');
  assert.equal(result.request.safety.writeBoundary, 'NO_BUSINESS_WRITE');
});

test('COMPANY aktif talep taslağında doğal düzeltme aynı taslağı günceller', async () => {
  const base = {
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9002, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: { id: 1, path: '/company', label: 'Planlama Merkezi', role: 'COMPANY', surfaceRole: 'COMPANY' },
    authSessionId: 'company-demand-draft-correction-test',
  };

  const first = await runCopilotFoundation({
    ...base,
    message: '35 personelim için hafta içi sabah 8, akşam 5 servis istiyorum.',
  });
  const corrected = await runCopilotFoundation({
    ...base,
    message: '35 değil 40 kişi olsun.',
  });

  assert.equal(first?.demandDraft?.collectedFields?.headcount, '35');
  assert.equal(corrected?.semanticPlan?.family, 'COMPANY_DEMAND_FORM_PREP');
  assert.equal(corrected?.demandDraft?.collectedFields?.headcount, '40');
  assert.deepEqual(corrected?.demandDraft?.missingFields, ['location', 'consentSignal']);
  assert.equal(corrected?.demandDraft?.formHandoff?.available, false);
  assert.equal(corrected?.draftOnly, true);
  assert.equal(corrected?.noWriteAction, true);
});

test('COMPANY doğal servis saatlerinde sabah ve akşam ifadelerini ayrı bağlamlara göre çıkarır', () => {
  const result = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: '35 personelim için hafta içi sabah 8, akşam 5 servis istiyorum.',
  });

  assert.deepEqual(result?.formHandoff?.prefill?.clocks, ['08:00', '17:00']);
  assert.match(result?.collectedFields?.dateOrFrequency || '', /08:00 \/ 17:00/u);
});

test('COMPANY çalışma saatlerini servis hareket saatlerinden ayırır', () => {
  const result = buildCompanyDemandFormPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: 'Personelim sabah 8de işe başlıyor, akşam 5te işten çıkıyor; gidiş dönüş servis hazırlıyorum.',
  });

  assert.equal(result?.scheduleSemantics, 'WORK_HOURS');
  assert.deepEqual(result?.workHours, { startTime: '08:00', endTime: '17:00', source: 'user' });
  assert.deepEqual(result?.formHandoff?.prefill?.clocks, []);
  assert.deepEqual(result?.formHandoff?.prefill?.workHours, { startTime: '08:00', endTime: '17:00', source: 'user' });
  assert.equal(result?.collectedFields?.workStartTime, '08:00');
  assert.equal(result?.collectedFields?.workEndTime, '17:00');
  assert.ok(!Object.prototype.hasOwnProperty.call(result?.collectedFields || {}, 'startTime'));
});

test('COMPANY doğal çalışma saati talebi semantic router üzerinden aynı taslağa bağlanır', async () => {
  const result = await runCopilotFoundation({
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9004, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: { id: 1, path: '/company', label: 'Planlama Merkezi', role: 'COMPANY', surfaceRole: 'COMPANY' },
    authSessionId: 'company-work-hours-semantic-router-test',
    message: 'Yeni servis talebim için personelim sabah 8de işe başlıyor, akşam 5te çıkıyor; bunlar çalışma saatidir, servis hareket saatlerini buna göre hazırla.',
  });

  assert.equal(result?.semanticPlan?.family, 'COMPANY_DEMAND_FORM_PREP');
  assert.equal(result?.demandDraft?.collectedFields?.workStartTime, '08:00');
  assert.equal(result?.demandDraft?.collectedFields?.workEndTime, '17:00');
  assert.deepEqual(result?.demandDraft?.formHandoff?.prefill?.workHours, {
    startTime: '08:00',
    endTime: '17:00',
    source: 'user',
  });
  assert.deepEqual(result?.demandDraft?.formHandoff?.prefill?.clocks, []);
  assert.equal(result?.draftOnly, true);
  assert.equal(result?.noWriteAction, true);
});

test('çalışma saati ayrımı ortak vardiya kartında servis slotu üretmez', () => {
  const draft = buildInteractiveShiftDraftFromDemandPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: "Personelim sabah 8de işe başlıyor, akşam 5te işten çıkıyor; gidiş dönüş servis hazırlıyorum.",
  });

  assert.equal(draft?.collectedFields?.workStartTime, '08:00');
  assert.equal(draft?.collectedFields?.workEndTime, '17:00');
  assert.ok(!Object.prototype.hasOwnProperty.call(draft?.collectedFields || {}, 'startTime'));
  assert.ok(!Object.prototype.hasOwnProperty.call(draft?.collectedFields || {}, 'endTime'));
  assert.deepEqual(draft?.formHandoff?.prefill?.clocks, []);
  assert.deepEqual(draft?.formHandoff?.prefill?.workHours, { startTime: '08:00', endTime: '17:00', source: 'user' });
});

test('vardiya isteği ortak taslak kartına aynı Planlama Merkezi handoff sözleşmesiyle bağlanır', () => {
  const draft = buildInteractiveShiftDraftFromDemandPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: '35 personelim için hafta içi sabah 8, akşam 5 servis istiyorum.',
  });

  assert.equal(draft?.type, 'SHIFT');
  assert.equal(draft?.draftOnly, true);
  assert.equal(draft?.noWriteAction, true);
  assert.equal(draft?.collectedFields?.headcount, '35');
  assert.equal(draft?.collectedFields?.startTime, '08:00');
  assert.equal(draft?.collectedFields?.endTime, '17:00');
  assert.deepEqual(draft?.formHandoff?.prefill?.clocks, ['08:00', '17:00']);
  assert.equal(draft?.formHandoff?.actionKind, 'OPEN_COMPANY_DEMAND_FORM');
  assert.equal(draft?.formHandoff?.available, false);
  assert.ok(draft?.missingFields.includes('location'));
  assert.ok(draft?.missingFields.includes('consentSignal'));
});

test('vardiya taslağı açık forma aktarım isteğiyle hazır olduğunda iş kaydı yazmaz', () => {
  const draft = buildInteractiveShiftDraftFromDemandPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: '35 personelim için hafta içi sabah 8, akşam 5 servis istiyorum. Konum: Merkez tesis. KVKK onayı mevcut. Mevcut forma aktar.',
  });

  assert.equal(draft?.type, 'SHIFT');
  assert.equal(draft?.lifecycle, 'READY');
  assert.equal(draft?.missingFields.length, 0);
  assert.equal(draft?.formHandoff?.available, true);
  assert.equal(draft?.formHandoff?.draftOnly, true);
  assert.equal(draft?.formHandoff?.noWriteAction, true);
});

test('yeni vardiya taslağı mevcut vardiya referansı istemeden canonical forma hazır olur', () => {
  const draft = buildInteractiveShiftDraftFromDemandPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: 'Yeni vardiya hazırla: 35 personel, Konum: Merkez tesis, hafta içi sabah 8 akşam 5, KVKK onayı mevcut. Forma aktar.',
  });

  assert.equal(draft?.intentMode, 'CREATE_NEW_SHIFT');
  assert.equal(draft?.missingFields.includes('shiftRef'), false);
  assert.equal(draft?.lifecycle, 'READY');
  assert.equal(draft?.formHandoff?.available, true);
  assert.equal(draft?.formHandoff?.prefill?.shiftRef, undefined);
});

test('mevcut vardiya düzenleme niyeti gerçek shiftRef olmadan hazır kabul edilmez', () => {
  const draft = buildInteractiveShiftDraftFromDemandPrep({
    user: { role: 'COMPANY', companyId: 44 },
    text: 'Mevcut vardiyayı düzenle: 35 personel, hafta içi sabah 8 akşam 5. Forma aktar.',
  });

  assert.equal(draft?.intentMode, 'EDIT_EXISTING_SHIFT');
  assert.ok(draft?.missingFields.includes('shiftRef'));
  assert.equal(draft?.lifecycle, 'DRAFTING');
  assert.equal(draft?.formHandoff?.available, true);
});

test('COMPANY aktif talep taslağı karttan iptal edilince draft-only kapanır', async () => {
  const base = {
    intent: 'CHAT_HELP',
    entityType: 'screen',
    entityId: 1,
    user: { id: 9003, role: 'COMPANY', companyId: 44, companyKind: 'COMPANY', sessionVersion: 1 },
    screenContext: { id: 1, path: '/company', label: 'Planlama Merkezi', role: 'COMPANY', surfaceRole: 'COMPANY' },
    authSessionId: 'company-demand-draft-cancel-test',
  };

  const first = await runCopilotFoundation({
    ...base,
    message: '35 personelim için hafta içi sabah 8, akşam 5 servis istiyorum.',
  });
  const cancelled = await runCopilotFoundation({
    ...base,
    message: 'Taslağı iptal et',
  });

  assert.equal(first?.demandDraft?.collectedFields?.headcount, '35');
  assert.equal(cancelled?.semanticPlan?.family, 'COMPANY_DEMAND_FORM_PREP');
  assert.equal(cancelled?.demandDraft?.cancelled, true);
  assert.match(cancelled?.reply || '', /iptal ettim/i);
  assert.equal(cancelled?.draftOnly, true);
  assert.equal(cancelled?.noWriteAction, true);
});
