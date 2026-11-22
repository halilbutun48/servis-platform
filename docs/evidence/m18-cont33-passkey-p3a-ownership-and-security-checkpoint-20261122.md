# M18 CONT-33 — Passkey P3A Ownership and Security Checkpoint

Status: COMPLETE_FOR_P3A_BOUNDED_SCOPE

## Source identity

- Branch: `m18-totp-removal-passkey-corrective-20261122`
- Base HEAD before CONT-33 ownership reconciliation: `39fe7533519d9a6273125edad6d436fbc9916eef`
- CONT-32 pre-ownership source fingerprint: `ee952b4cf27a975cd8521ef7dc4e75b000bfc2c40bd8b6c7c639d7438be72ca3`
- Canonical ownership authority: `backend/scripts/lib/m18CopilotUiElementAnchorOwnershipManifest.json`
- Historical package ownership manifest is preserved and is not rewritten.

## Scope

This checkpoint records the seven CONT-32/P3A paths added to the active ownership authority and the twelve pre-existing active-authority records whose identity hashes must match the current working-tree bytes. It does not claim a completed P3A release or production enablement.

The seven paths are:

- `backend/scripts/m18_cont31_passkey_secure_enrollment_check.mjs` — P2 enrollment regression checker.
- `backend/src/auth/middleware.js` — guarded critical-write request integration.
- `backend/src/auth/passkey.js` — step-up proof issuance and one-use consumption.
- `backend/src/auth/securityPolicy.js` — opt-in/fail-closed policy decision.
- `backend/prisma/migrations/20261122180000_m18_passkey_step_up_p3a/migration.sql` — P3A proof persistence migration.
- `backend/scripts/m18_cont32_passkey_step_up_p3a_check.mjs` — P3A contract regression checker.
- `web/src/utils/passkeyStepUp.js` — browser retry and visible step-up flow.

## Security scope

`PASSKEY_STEP_UP_ENABLED` remains opt-in and is not enabled for production. TOTP and `requireStepUpWrite` remain in the source. No canonical database or commercial record was changed by this checkpoint.

## Ownership reconciliation

The seven CONT-32/P3A paths were registered under the existing active ownership authority. Twelve pre-existing exact-identity records were refreshed from current bytes only; the historical package ownership manifest was not rewritten. The middleware and P3A checker identities were refreshed again after the bounded replay fix:

- `backend/src/auth/middleware.js`: `E3DE2B1F1A4FAC1D0CCE1CE7FB8715C24CBDAD0809C8340B82D4EAFDEE342D26`
- `backend/scripts/m18_cont32_passkey_step_up_p3a_check.mjs`: `3B41DED9EF790502B385DCF6C03C27A2B45F5CA6F9EBAE18CB28809B67F030A0`
- `backend/prisma/schema/identity.prisma`: `2E0057EB3633EC313A8049BE7C4904BF807151CE4D77C175CA7D82E53E266056`

Generated audit output, browser output, disposable runtime data, secrets, and temporary credentials remain outside the release source set.

## Root cause and bounded product fix

The first real ROOM shift-approval attempt returned `PASSKEY_STEP_UP_PROOF_REPLAY` even though the step-up proof had been valid. The request was protected twice: the outer `/api/shifts` mount and the company/shifts router each invoked `requireStepUpWrite`. The first guard consumed the one-use proof; the second guard rejected the same request as a replay. The proof record showed one consumption, so this was a product middleware composition defect, not a fixture or checker failure.

The smallest fix is request-local idempotency for the same operation action: after the first guard consumes the proof, a second guard in the same request can continue; cross-request reuse remains one-use and fail-closed. No role, tenant, origin, expiry, user-verification, or proof-consumption rule was weakened.

## Disposable real-browser acceptance

The fixed candidate was run against a fresh isolated PostgreSQL/Redis runtime with the browser and API bound to that runtime. No canonical database or commercial data was used.

- Passkey enrollment: HTTP 200; one credential registered.
- Concurrent same-proof driver writes: statuses `200` and `409`; exactly one replay row was created.
- Replayed WebAuthn assertion: `401` rejected.
- Missing step-up proof: `403` rejected.
- Wrong-tenant proof use: `401` rejected.
- Official ROOM shift flow: shift create `200`, offer `200`, approval `200`, backend readback `200`; the readback retained the created shift's vehicle and driver association.
- Shift write without proof: `403` rejected.
- Sensitive values, credentials, and tokens were omitted from evidence.

The prior failed approval result is retained as root-cause evidence and is not counted as a post-fix PASS.

## Prisma parity correction

The disposable fresh-replay acceptance exposed one pre-existing naming drift for the long `PasskeyEnrollmentApproval` index: PostgreSQL had the historical 63-byte identifier, while Prisma's generated fallback name differed. The schema now declares the existing index name explicitly with `map`; no migration history or database was rewritten. The disposable `migrate diff` is empty, modularization acceptance is PASS, and migration checksums remain unchanged.

The already completed P1/P2 and CONT-32 results remain historical evidence. The bounded P3A replay and ROOM shift-write acceptance above are now proven for the isolated runtime and source identity described here. This does not enable Passkey step-up in production, remove TOTP, or close production-origin/recovery work.

## Lifecycle

The manifest entries are active product source, migration source, or validation harness according to the path. Generated audit output, browser output, disposable runtime data, secrets, and temporary credentials are excluded from the release source set.
