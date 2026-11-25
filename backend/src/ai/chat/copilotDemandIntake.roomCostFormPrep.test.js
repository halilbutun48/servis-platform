import assert from 'node:assert/strict';
import test from 'node:test';

import { buildRoomCostFormHandoff } from './copilotDemandIntake.js';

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
