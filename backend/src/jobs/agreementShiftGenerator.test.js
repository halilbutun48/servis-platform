import test from "node:test";
import assert from "node:assert/strict";

import { agreementServiceDayBounds, findExistingAgreementOperationShift } from "./agreementShiftGenerator.js";

test("agreement operation day uses the Turkey-local service day", () => {
  const bounds = agreementServiceDayBounds(new Date("2026-10-22T03:00:00.000Z"));

  assert.equal(bounds.start.toISOString(), "2026-10-21T21:00:00.000Z");
  assert.equal(bounds.end.toISOString(), "2026-10-22T21:00:00.000Z");
});

test("existing completed operation on the same agreement day is reused", async () => {
  const calls = [];
  const existing = { id: 91, agreementId: 2, status: "DONE" };
  const db = {
    shift: {
      async findFirst(query) {
        calls.push(query);
        return query.where.startAt?.gte ? existing : null;
      },
    },
  };

  const result = await findExistingAgreementOperationShift(db, {
    agreementId: 2,
    startAt: new Date("2026-10-22T03:00:00.000Z"),
  });

  assert.equal(result, existing);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].where.status, { in: ["APPROVED", "ACTIVE", "DONE"] });
});
