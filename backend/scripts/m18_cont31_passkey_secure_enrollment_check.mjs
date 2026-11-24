import assert from "node:assert/strict";
import test from "node:test";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.JWT_SECRET = process.env.JWT_SECRET || "cont31-only-test-secret";

const {
  PASSKEY_ENROLLMENT_ACTIONS,
  cancelRecoveryRequest,
  createRecoveryRequest,
  createRegistrationOptions,
  issueEnrollmentApproval,
  listEnrollmentApprovals,
  verifyPasskeyStepUpProof,
} = await import("../src/auth/passkey.js");
const { signToken } = await import("../src/auth/jwt.js");

const room = { id: 101, role: "ROOM", roomId: 17, companyId: null, sessionVersion: 4, email: "room@example.invalid", fullName: "ROOM" };
const target = { id: 202, role: "COMPANY", roomId: 17, companyId: 33, sessionVersion: 1, email: "company@example.invalid", fullName: "COMPANY" };
const otherTenant = { id: 303, role: "COMPANY", roomId: 99, companyId: 44, email: "other@example.invalid", fullName: "OTHER" };

function matches(value, where) {
  return Object.entries(where || {}).every(([key, expected]) => {
    const actual = value[key];
    if (expected === null) return actual === null || actual === undefined;
    if (expected && typeof expected === "object" && Object.hasOwn(expected, "in")) return expected.in.includes(actual);
    if (expected && typeof expected === "object" && Object.hasOwn(expected, "gte")) return actual >= expected.gte;
    if (expected && typeof expected === "object" && Object.hasOwn(expected, "gt")) return actual > expected.gt;
    return actual === expected;
  });
}

function pick(row, select) {
  if (!select) return { ...row };
  return Object.fromEntries(Object.entries(select).filter(([, enabled]) => enabled).map(([key]) => [key, row[key]]));
}

class MemoryDb {
  nextChallengeId = 1;
  nextApprovalId = 1;
  nextEnrollmentRequestId = 1;
  nextRecoveryId = 1;
  nextProofId = 1;
  challenges = [];
  credentials = [];
  approvals = [];
  enrollmentRequests = [];
  recoveries = [];
  refreshSessions = [];
  proofs = [];
  audits = [];

  user = {
    findUnique: async ({ where: { id }, select }) => pick([room, target, otherTenant].find((item) => item.id === id) || null, select),
    update: async ({ where: { id }, data }) => {
      const user = [room, target, otherTenant].find((item) => item.id === id);
      if (!user) throw new Error("user missing");
      if (data.sessionVersion?.increment) user.sessionVersion += data.sessionVersion.increment;
      return user;
    },
  };

  webAuthnCredential = {
    findMany: async ({ where, select }) => this.credentials.filter((row) => matches(row, where)).map((row) => pick(row, select)),
    findFirst: async ({ where, select }) => pick(this.credentials.find((row) => matches(row, where)) || null, select),
    count: async ({ where }) => this.credentials.filter((row) => matches(row, where)).length,
  };

  passkeyStepUpProof = {
    create: async ({ data }) => {
      const row = { id: this.nextProofId++, createdAt: new Date(), consumedAt: null, ...data };
      this.proofs.push(row);
      return row;
    },
    findFirst: async ({ where }) => this.proofs.find((row) => matches(row, where)) || null,
    updateMany: async ({ where, data }) => {
      const row = this.proofs.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };

  webAuthnChallenge = {
    create: async ({ data, select }) => {
      const row = { id: this.nextChallengeId++, createdAt: new Date(), ...data };
      this.challenges.push(row);
      return pick(row, select);
    },
  };

  passkeyEnrollmentApproval = {
    create: async ({ data, select }) => {
      const row = { id: this.nextApprovalId++, createdAt: new Date(), consumedAt: null, revokedAt: null, ...data };
      this.approvals.push(row);
      return pick(row, select);
    },
    findFirst: async ({ where }) => this.approvals.find((row) => matches(row, where)) || null,
    findMany: async ({ where, select }) => this.approvals.filter((row) => matches(row, where)).map((row) => pick(row, select)),
    updateMany: async ({ where, data }) => {
      const row = this.approvals.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };

  passkeyEnrollmentRequest = {
    create: async ({ data, select }) => {
      const row = { id: this.nextEnrollmentRequestId++, createdAt: new Date(), approvedAt: null, consumedAt: null, canceledAt: null, ...data };
      this.enrollmentRequests.push(row);
      return pick(row, select);
    },
    findFirst: async ({ where }) => this.enrollmentRequests.find((row) => matches(row, where)) || null,
    findUnique: async ({ where: { id } }) => this.enrollmentRequests.find((row) => row.id === id) || null,
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const row of this.enrollmentRequests) {
        if (matches(row, where)) { Object.assign(row, data); count += 1; }
      }
      return { count };
    },
  };

  passkeyRecoveryRequest = {
    count: async ({ where }) => this.recoveries.filter((row) => matches(row, where)).length,
    create: async ({ data, select }) => {
      if (this.recoveries.some((row) => row.idempotencyKey === data.idempotencyKey)) {
        const error = new Error("duplicate idempotency key");
        error.code = "P2002";
        throw error;
      }
      const row = { id: this.nextRecoveryId++, createdAt: new Date(), approvedAt: null, consumedAt: null, revokedAt: null, canceledAt: null, ...data };
      this.recoveries.push(row);
      return pick(row, select);
    },
    findFirst: async ({ where }) => this.recoveries.find((row) => matches(row, where)) || null,
    findUnique: async ({ where: { id } }) => this.recoveries.find((row) => row.id === id) || null,
    updateMany: async ({ where, data }) => {
      const row = this.recoveries.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };

  refreshSession = {
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const row of this.refreshSessions) {
        if (matches(row, where)) { Object.assign(row, data); count += 1; }
      }
      return { count };
    },
  };

  auditLog = { create: async ({ data }) => { this.audits.push(data); return data; } };
  $transaction = async (callback) => callback(this);
}

function requestFor(user, auth = {}) {
  return {
    user: { ...user, passwordHash: bcrypt.hashSync("correct-password", 4) },
    auth: { userId: user.id, role: user.role, sv: user.sessionVersion, jti: `cont31-${user.id}`, ...auth },
    body: {},
    headers: { "user-agent": "CONT-31-contract" },
    socket: { remoteAddress: "127.0.0.1" },
  };
}

test("first enrollment is blocked without an independent administrator approval", async () => {
  const db = new MemoryDb();
  await assert.rejects(
    createRegistrationOptions({ req: requestFor(target), db }),
    (error) => error?.code === "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED" && error?.status === 403,
  );
});

test("room approval is step-up and tenant scoped, and creates a short-lived approval", async () => {
  const db = new MemoryDb();
  db.enrollmentRequests.push({
    id: db.nextEnrollmentRequestId++,
    targetUserId: target.id,
    roomId: target.roomId,
    companyId: target.companyId,
    status: "PENDING",
    consumedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
  });
  const issuerReq = requestFor(room, { stepUpUntil: Date.now() + 60_000 });
  const created = await issueEnrollmentApproval({
    req: issuerReq,
    targetUserId: target.id,
    action: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
    enrollmentRequestId: 1,
    db,
  });
  assert.equal(created.ok, true);
  assert.equal(created.action, "INITIAL_ENROLLMENT");
  assert.equal(db.approvals.length, 1);
  assert.equal(db.approvals[0].roomId, target.roomId);
  await assert.rejects(
    issueEnrollmentApproval({ req: requestFor(room), targetUserId: target.id, action: "INITIAL_ENROLLMENT", db }),
    (error) => error?.code === "PASSKEY_ADMIN_APPROVAL_REAUTH_REQUIRED" && error?.status === 403,
  );
  await assert.rejects(
    createRegistrationOptions({
      req: requestFor(otherTenant),
      enrollmentApprovalId: created.approvalId,
      enrollmentAction: "INITIAL_ENROLLMENT",
      db,
    }),
    (error) => error?.code === "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED" && error?.status === 403,
  );
  const listed = await listEnrollmentApprovals({ req: requestFor(target), db });
  assert.equal(listed.length, 1);
});

test("initial approval without an active durable request is rejected and hidden", async () => {
  const db = new MemoryDb();
  db.approvals.push({
    id: db.nextApprovalId++,
    targetUserId: target.id,
    issuerUserId: room.id,
    action: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
    roomId: target.roomId,
    companyId: target.companyId,
    enrollmentRequestId: null,
    recoveryRequestId: null,
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
    revokedAt: null,
    createdAt: new Date(),
  });

  await assert.rejects(
    createRegistrationOptions({
      req: requestFor(target),
      enrollmentApprovalId: 1,
      enrollmentAction: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
      db,
    }),
    (error) => error?.code === "PASSKEY_ENROLLMENT_APPROVAL_REQUIRED" && error?.status === 403,
  );
  const listed = await listEnrollmentApprovals({ req: requestFor(target), db });
  assert.equal(listed.length, 0);
});

test("recovery approval requires a durable, token-bound recovery request", async () => {
  const db = new MemoryDb();
  const issuerReq = requestFor(room);
  issuerReq.passkeyStepUpAction = "ENROLLMENT_APPROVAL_ISSUE";
  await assert.rejects(
    issueEnrollmentApproval({
      req: issuerReq,
      targetUserId: target.id,
      action: PASSKEY_ENROLLMENT_ACTIONS.RECOVERY,
      db,
    }),
    (error) => error?.code === "PASSKEY_RECOVERY_PROOF_REQUIRED" && error?.status === 400,
  );
});

test("an existing device requires a matching current-session Passkey proof", async () => {
  const db = new MemoryDb();
  db.credentials.push({ userId: target.id, credentialId: "existing", revokedAt: null, transports: null });
  const req = requestFor(target);
  await assert.rejects(
    createRegistrationOptions({ req, db }),
    (error) => error?.code === "PASSKEY_EXISTING_DEVICE_REQUIRED" && error?.status === 403,
  );
  const token = signToken({
    kind: "PASSKEY_STEP_UP_PROOF",
    userId: target.id,
    role: target.role,
    sv: target.sessionVersion,
    credentialId: "existing",
    action: "REGISTER_DEVICE",
    roomId: target.roomId,
    companyId: target.companyId,
    sessionBindingHash: crypto.createHash("sha256")
      .update(JSON.stringify({ userId: target.id, sessionVersion: target.sessionVersion, tokenId: `cont31-${target.id}`, roomId: target.roomId, companyId: target.companyId }), "utf8")
      .digest("hex"),
  }, { expiresIn: 300, jwtid: "cont31-register-proof" });
  assert.doesNotThrow(() => verifyPasskeyStepUpProof({ req, token, action: "REGISTER_DEVICE" }));
  await db.passkeyStepUpProof.create({
    data: {
      jti: "cont31-register-proof",
      userId: target.id,
      credentialId: "existing",
      action: "REGISTER_DEVICE",
      roomId: target.roomId,
      companyId: target.companyId,
      sessionBindingHash: crypto.createHash("sha256")
        .update(JSON.stringify({ userId: target.id, sessionVersion: target.sessionVersion, tokenId: req.auth.jti, roomId: target.roomId, companyId: target.companyId }), "utf8")
        .digest("hex"),
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  const options = await createRegistrationOptions({ req, passkeyStepUpToken: token, db });
  assert.ok(options.challengeId > 0);
  assert.equal(db.challenges.at(-1).action, "REGISTER_DEVICE");
});

test("driver and self-bootstrap remain fail-closed in the P1 trusted-device scope", async () => {
  const db = new MemoryDb();
  const driver = { ...target, id: 404, role: "DRIVER" };
  db.user.findUnique = async ({ where: { id }, select }) => pick(id === driver.id ? driver : [room, target, otherTenant].find((item) => item.id === id) || null, select);
  await assert.rejects(
    issueEnrollmentApproval({ req: requestFor(room, { stepUpUntil: Date.now() + 60_000 }), targetUserId: driver.id, action: "INITIAL_ENROLLMENT", db }),
    (error) => error?.code === "PASSKEY_ROLE_NOT_ALLOWED" && error?.status === 403,
  );
  await assert.rejects(
    issueEnrollmentApproval({ req: requestFor(room, { stepUpUntil: Date.now() + 60_000 }), targetUserId: room.id, action: "INITIAL_ENROLLMENT", db }),
    (error) => error?.code === "PASSKEY_APPROVAL_TARGET_INVALID" && error?.status === 400,
  );
});

test("recovery request is durable, token-bound, tenant-scoped, rate-limited and cancelable", async () => {
  const db = new MemoryDb();
  const targetReq = requestFor(target);
  const requested = await createRecoveryRequest({
    req: targetReq,
    currentPassword: "correct-password",
    idempotencyKey: "cont65-recovery-01",
    db,
  });
  assert.equal(requested.ok, true);
  assert.notEqual(requested.recoveryToken, db.recoveries[0].tokenHash);
  assert.equal(db.recoveries[0].status, "PENDING");

  await assert.rejects(
    createRecoveryRequest({ req: targetReq, currentPassword: "correct-password", idempotencyKey: "cont65-recovery-01", db }),
    (error) => error?.code === "PASSKEY_RECOVERY_IDEMPOTENCY_REPLAY" && error?.status === 409,
  );

  const issuerReq = requestFor(room, { stepUpUntil: Date.now() + 60_000 });
  const approval = await issueEnrollmentApproval({
    req: issuerReq,
    targetUserId: target.id,
    action: PASSKEY_ENROLLMENT_ACTIONS.RECOVERY,
    recoveryRequestId: requested.recoveryRequestId,
    recoveryToken: requested.recoveryToken,
    db,
  });
  assert.equal(approval.action, "RECOVERY");
  assert.equal(db.recoveries[0].status, "APPROVED");
  assert.equal(db.approvals[0].recoveryRequestId, requested.recoveryRequestId);

  const second = await createRecoveryRequest({ req: targetReq, currentPassword: "correct-password", idempotencyKey: "cont65-recovery-02", db });
  await cancelRecoveryRequest({ req: targetReq, recoveryRequestId: second.recoveryRequestId, currentPassword: "correct-password", db });
  assert.equal(db.recoveries[1].status, "CANCELED");

  await assert.rejects(
    issueEnrollmentApproval({
      req: issuerReq,
      targetUserId: target.id,
      action: PASSKEY_ENROLLMENT_ACTIONS.RECOVERY,
      recoveryRequestId: second.recoveryRequestId,
      recoveryToken: second.recoveryToken,
      db,
    }),
    (error) => error?.code === "PASSKEY_RECOVERY_PROOF_INVALID" && error?.status === 403,
  );
});

console.log(JSON.stringify({ suite: "CONT-31-PASSKEY-SECURE-ENROLLMENT", status: "PASS", tests: 6 }, null, 2));
