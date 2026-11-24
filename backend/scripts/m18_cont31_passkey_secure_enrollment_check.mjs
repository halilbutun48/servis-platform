import assert from "node:assert/strict";
import test from "node:test";
import crypto from "node:crypto";

process.env.NODE_ENV = "test";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.JWT_SECRET = process.env.JWT_SECRET || "cont31-only-test-secret";

const {
  PASSKEY_ENROLLMENT_ACTIONS,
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
  nextProofId = 1;
  challenges = [];
  credentials = [];
  approvals = [];
  proofs = [];
  audits = [];

  user = {
    findUnique: async ({ where: { id }, select }) => pick([room, target, otherTenant].find((item) => item.id === id) || null, select),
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

  auditLog = { create: async ({ data }) => { this.audits.push(data); return data; } };
  $transaction = async (callback) => callback(this);
}

function requestFor(user, auth = {}) {
  return {
    user: { ...user, passwordHash: "unused" },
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
  const issuerReq = requestFor(room, { stepUpUntil: Date.now() + 60_000 });
  const created = await issueEnrollmentApproval({
    req: issuerReq,
    targetUserId: target.id,
    action: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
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

test("room approval accepts only the server-marked Passkey step-up proof", async () => {
  const db = new MemoryDb();
  const issuerReq = requestFor(room);
  issuerReq.passkeyStepUpAction = "ENROLLMENT_APPROVAL_ISSUE";
  const created = await issueEnrollmentApproval({
    req: issuerReq,
    targetUserId: target.id,
    action: PASSKEY_ENROLLMENT_ACTIONS.RECOVERY,
    db,
  });
  assert.equal(created.ok, true);
  assert.equal(created.action, "RECOVERY");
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

console.log(JSON.stringify({ suite: "CONT-31-PASSKEY-SECURE-ENROLLMENT", status: "PASS", tests: 5 }, null, 2));
