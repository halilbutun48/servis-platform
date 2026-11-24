import http from "node:http";
import { URL } from "node:url";

process.env.NODE_ENV = "development";
process.env.SEFERPAKT_DATABASE_MODE = "isolated";
process.env.WEBAUTHN_ENABLED = "1";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGINS = "http://localhost:3099";
process.env.WEBAUTHN_CHALLENGE_TTL_SEC = "120";
process.env.WEBAUTHN_STEP_UP_TTL_SEC = "300";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://user:pass@localhost:5432/passkey_p1_not_used";

const {
  createRegistrationOptions,
  verifyRegistration,
  createStepUpOptions,
  verifyStepUp,
  issueEnrollmentApproval,
  PASSKEY_ENROLLMENT_ACTIONS,
} = await import("../src/auth/passkey.js");

const user = {
  id: 101,
  email: "room.p1@example.invalid",
  fullName: "ROOM P1 Demo",
  role: "ROOM",
  roomId: 17,
  companyId: null,
  sessionVersion: 4,
  passwordHash: "$2b$10$not-used-in-browser-server",
};
const admin = {
  id: 202,
  email: "admin.p1@example.invalid",
  fullName: "SUPER_ADMIN P1 Demo",
  role: "SUPER_ADMIN",
  roomId: null,
  companyId: null,
  sessionVersion: 2,
  passwordHash: "$2b$10$not-used-in-browser-server",
};
const reqBase = {
  user,
  auth: { userId: user.id, role: user.role, sv: user.sessionVersion, jti: "p1-browser-session" },
  headers: { origin: "http://localhost:3099", "user-agent": "CONT-29-passkey-browser" },
  socket: { remoteAddress: "127.0.0.1" },
};

function matches(value, where) {
  return Object.entries(where || {}).every(([key, expected]) => {
    const actual = value[key];
    if (expected === null) return actual === null || actual === undefined;
    if (expected && typeof expected === "object" && Object.prototype.hasOwnProperty.call(expected, "gt")) return actual > expected.gt;
    if (expected && typeof expected === "object" && Object.prototype.hasOwnProperty.call(expected, "in")) return expected.in.includes(actual);
    return actual === expected;
  });
}

function pick(data, select) {
  if (!select) return { ...data };
  return Object.fromEntries(Object.entries(select).filter(([, enabled]) => enabled).map(([key]) => [key, data[key]]));
}

class MemoryDb {
  nextChallengeId = 1;
  nextCredentialId = 1;
  nextProofId = 1;
  challenges = [];
  credentials = [];
  audits = [];
  proofs = [];
  approvals = [];

  user = {
    findUnique: async ({ where: { id }, select }) => {
      const found = [user, admin].find((item) => item.id === id) || null;
      return pick(found, select);
    },
  };

  passkeyEnrollmentApproval = {
    create: async ({ data, select }) => {
      const row = { id: 1, createdAt: new Date(), consumedAt: null, revokedAt: null, ...data };
      this.approvals = [row];
      return pick(row, select);
    },
    findFirst: async ({ where, select }) => pick(this.approvals.find((row) => matches(row, where)) || null, select),
    updateMany: async ({ where, data }) => {
      const row = this.approvals.find((candidate) => matches(candidate, where));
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
    findFirst: async ({ where }) => this.challenges.find((row) => matches(row, where)) || null,
    updateMany: async ({ where, data }) => {
      const row = this.challenges.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      for (const [key, value] of Object.entries(data || {})) {
        row[key] = value?.increment != null ? Number(row[key] || 0) + Number(value.increment) : value;
      }
      return { count: 1 };
    },
  };

  webAuthnCredential = {
    findMany: async ({ where, select }) => this.credentials.filter((row) => matches(row, where)).map((row) => pick(row, select)),
    findFirst: async ({ where }) => this.credentials.find((row) => matches(row, where)) || null,
    count: async ({ where }) => this.credentials.filter((row) => matches(row, where)).length,
    create: async ({ data, select }) => {
      if (this.credentials.some((row) => row.credentialId === data.credentialId)) throw Object.assign(new Error("duplicate"), { code: "P2002" });
      const row = { id: this.nextCredentialId++, createdAt: new Date(), lastUsedAt: null, revokedAt: null, ...data };
      this.credentials.push(row);
      return pick(row, select);
    },
    updateMany: async ({ where, data }) => {
      const row = this.credentials.find((candidate) => matches(candidate, where));
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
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

  auditLog = { create: async ({ data }) => { this.audits.push(data); return data; } };
  $transaction = async (callback) => callback(this);
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function body(req) {
  let text = "";
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : {};
}

function requestFor(userOverride = user) {
  return { ...reqBase, user: userOverride, auth: { ...reqBase.auth, userId: userOverride.id, role: userOverride.role, sv: userOverride.sessionVersion } };
}

const db = new MemoryDb();
const enrollmentApproval = await issueEnrollmentApproval({
  req: { ...requestFor(admin), auth: { ...requestFor(admin).auth, stepUpUntil: Date.now() + 60_000 } },
  targetUserId: user.id,
  action: PASSKEY_ENROLLMENT_ACTIONS.INITIAL_ENROLLMENT,
  db,
});

const page = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>CONT-29 Passkey P1</title><body><main><h1>CONT-29 disposable Passkey test</h1><p>Bu sayfa yalnız localhost test sunucusudur.</p></main><script>
const decode = (value) => Uint8Array.from(atob(String(value).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - String(value).length % 4) % 4)), (c) => c.charCodeAt(0));
const encode = (value) => { let s=''; for (const b of new Uint8Array(value)) s += String.fromCharCode(b); return btoa(s).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''); };
const registrationJSON = (options) => ({ ...options, challenge: decode(options.challenge), user: { ...options.user, id: decode(options.user.id) }, excludeCredentials: (options.excludeCredentials || []).map((x) => ({ ...x, id: decode(x.id) })) });
const authenticationJSON = (options) => ({ ...options, challenge: decode(options.challenge), allowCredentials: (options.allowCredentials || []).map((x) => ({ ...x, id: decode(x.id) })) });
const serialize = (credential) => { const r = credential.response; const response = { clientDataJSON: encode(r.clientDataJSON) }; if (r.attestationObject) response.attestationObject = encode(r.attestationObject); if (r.authenticatorData) response.authenticatorData = encode(r.authenticatorData); if (r.signature) response.signature = encode(r.signature); if (r.userHandle) response.userHandle = encode(r.userHandle); if (typeof r.getTransports === 'function') response.transports = r.getTransports(); return { id: credential.id, rawId: encode(credential.rawId), type: credential.type, response }; };
const postJSON = (url, payload) => fetch(url, { method: 'POST', headers: { 'content-type':'application/json' }, body: JSON.stringify(payload) }).then(async (response) => ({ status: response.status, body: await response.json() }));
window.registerPasskey = async () => { const packet = await postJSON('/test/registration/options', { enrollmentApprovalId: __APPROVAL_ID__, enrollmentAction: 'INITIAL_ENROLLMENT' }); const { challengeId, expiresAt, ...options } = packet.body; const credential = await navigator.credentials.create({ publicKey: registrationJSON(options) }); return postJSON('/test/registration/verify', { challengeId, response: serialize(credential), label:'CONT-29 virtual local device' }); };
window.getStepUpPacket = async () => { const optionsPacket = await postJSON('/test/step-up/options', {}); const { challengeId, expiresAt, action, ...options } = optionsPacket.body; const credential = await navigator.credentials.get({ publicKey: authenticationJSON(options) }); return { challengeId, response: serialize(credential) }; };
window.postStepUpPacket = async (packet, endpoint = '/test/step-up/verify') => postJSON(endpoint, packet);
window.assertPasskey = async () => window.postStepUpPacket(await window.getStepUpPacket());
window.expiredStepUp = async () => { const packet = await window.getStepUpPacket(); await postJSON('/test/expire-last-challenge', {}); return window.postStepUpPacket(packet); };
window.invalidOriginStepUp = async () => { const packet = await window.getStepUpPacket(); const clientData = JSON.parse(new TextDecoder().decode(decode(packet.response.response.clientDataJSON))); clientData.origin = 'http://evil.local'; packet.response.response.clientDataJSON = encode(new TextEncoder().encode(JSON.stringify(clientData))); return window.postStepUpPacket(packet); };
window.invalidRpIdStepUp = async () => { const packet = await window.getStepUpPacket(); const authenticatorData = decode(packet.response.response.authenticatorData); authenticatorData[0] ^= 255; packet.response.response.authenticatorData = encode(authenticatorData); return window.postStepUpPacket(packet); };
window.concurrentReplay = async () => { const packet = await window.getStepUpPacket(); return Promise.all([window.postStepUpPacket(packet), window.postStepUpPacket(packet)]); };
window.wrongUserStepUp = async () => window.postStepUpPacket(await window.getStepUpPacket(), '/test/step-up/verify-other-user');
window.wrongTenantStepUp = async () => window.postStepUpPacket(await window.getStepUpPacket(), '/test/step-up/verify-other-tenant');
</script>`;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost:3099");
    if (req.method === "GET" && url.pathname === "/") return res.end(page.replace('__APPROVAL_ID__', String(enrollmentApproval.approvalId)));
    if (req.method === "POST" && url.pathname === "/test/registration/options") {
      const input = await body(req);
      return json(res, 200, await createRegistrationOptions({ req: requestFor(), enrollmentApprovalId: input.enrollmentApprovalId, enrollmentAction: input.enrollmentAction, db }));
    }
    if (req.method === "POST" && url.pathname === "/test/registration/verify") {
      const input = await body(req);
      return json(res, 200, await verifyRegistration({ req: requestFor(), db, ...input }));
    }
    if (req.method === "POST" && url.pathname === "/test/step-up/options") return json(res, 200, await createStepUpOptions({ req: requestFor(), action: "DRIVER_CREATE", db }));
    if (req.method === "POST" && url.pathname === "/test/step-up/verify") {
      const input = await body(req);
      return json(res, 200, await verifyStepUp({ req: requestFor(), db, ...input }));
    }
    if (req.method === "POST" && url.pathname === "/test/step-up/verify-other-user") {
      const input = await body(req);
      const otherUser = { ...user, id: 202, roomId: 999 };
      return json(res, 200, await verifyStepUp({ req: requestFor(otherUser), db, ...input }));
    }
    if (req.method === "POST" && url.pathname === "/test/step-up/verify-other-tenant") {
      const input = await body(req);
      const otherTenant = { ...user, roomId: 999 };
      return json(res, 200, await verifyStepUp({ req: requestFor(otherTenant), db, ...input }));
    }
    if (req.method === "GET" && url.pathname === "/test/state") return json(res, 200, { credentials: db.credentials.map(({ publicKeyBase64Url, ...safe }) => safe), challenges: db.challenges.map(({ challenge, ...safe }) => safe), audits: db.audits });
    if (req.method === "POST" && url.pathname === "/test/expire-last-challenge") {
      const row = db.challenges.at(-1);
      if (row) row.expiresAt = new Date(Date.now() - 1);
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/test/revoke-first-credential") {
      const row = db.credentials[0];
      if (row) row.revokedAt = new Date();
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { ok: false, error: "NOT_FOUND" });
  } catch (error) {
    if (res.headersSent) return res.end();
    return json(res, Number(error?.status || 500), { ok: false, error: error?.code || error?.message || "ERROR" });
  }
});

server.listen(3099, "127.0.0.1", () => console.log("CONT29_PASSKEY_SERVER_READY http://localhost:3099"));
process.on("SIGINT", () => server.close(() => process.exit(0)));
