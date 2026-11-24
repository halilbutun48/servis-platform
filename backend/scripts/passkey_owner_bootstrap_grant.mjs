import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createOwnerBootstrapGrant, ownerGrantFingerprint } from "../src/auth/passkeyOwnerGrant.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");

function usage(message = null) {
  if (message) console.error(message);
  console.error("Usage: node passkey_owner_bootstrap_grant.mjs --private-key-file <outside-repo> --output-file <outside-repo> --target-user-id <id> --request-id <id> --action INITIAL_ENROLLMENT|RECOVERY [--room-id <id>] [--company-id <id>] [--ttl-sec <60-900>]");
  process.exit(2);
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--") || index + 1 >= argv.length) usage(`Invalid argument: ${arg}`);
    values[arg.slice(2)] = argv[index + 1];
    index += 1;
  }
  return values;
}

function requiredPositiveInteger(values, name) {
  const value = Number(values[name]);
  if (!Number.isInteger(value) || value <= 0) usage(`Invalid ${name}`);
  return value;
}

function optionalPositiveInteger(values, name) {
  if (values[name] == null) return null;
  return requiredPositiveInteger(values, name);
}

function outsideRepo(candidate) {
  const absolute = path.resolve(candidate);
  const root = path.resolve(repoRoot) + path.sep;
  return absolute !== path.resolve(repoRoot) && !absolute.toLowerCase().startsWith(root.toLowerCase());
}

const values = parseArgs(process.argv.slice(2));
const privateKeyFile = path.resolve(String(values["private-key-file"] || ""));
const outputFile = path.resolve(String(values["output-file"] || ""));
if (!values["private-key-file"] || !values["output-file"] || !outsideRepo(privateKeyFile) || !outsideRepo(outputFile)) {
  usage("Private key and grant output must both be outside the repository.");
}

const action = String(values.action || "").trim().toUpperCase();
if (!new Set(["INITIAL_ENROLLMENT", "RECOVERY"]).has(action)) usage("Invalid action");

let privateKey;
try {
  privateKey = fs.readFileSync(privateKeyFile, "utf8");
} catch {
  usage("Private key file could not be read.");
}

let grant;
try {
  grant = createOwnerBootstrapGrant({
    privateKey,
    targetUserId: requiredPositiveInteger(values, "target-user-id"),
    requestId: requiredPositiveInteger(values, "request-id"),
    action,
    roomId: optionalPositiveInteger(values, "room-id"),
    companyId: optionalPositiveInteger(values, "company-id"),
    ttlSec: Number(values["ttl-sec"] || 600),
  });
} catch (error) {
  usage(error?.message || "Owner grant could not be created.");
}

try {
  fs.writeFileSync(outputFile, grant, { encoding: "utf8", flag: "wx", mode: 0o600 });
} catch (error) {
  usage(error?.code === "EEXIST" ? "Output file already exists; refusing to overwrite." : "Grant output could not be written.");
}

const payload = JSON.parse(Buffer.from(grant.split(".")[1], "base64url").toString("utf8"));
console.log(JSON.stringify({
  grantId: payload.grantId,
  action: payload.action,
  targetUserId: payload.targetUserId,
  requestId: payload.requestId,
  expiresAt: new Date(payload.expiresAt).toISOString(),
  fingerprint: ownerGrantFingerprint(grant),
  outputFile,
}, null, 2));
