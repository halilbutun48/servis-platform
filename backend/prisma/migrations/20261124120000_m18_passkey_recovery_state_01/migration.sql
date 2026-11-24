-- CONT-65: durable Passkey recovery request state.
-- This migration is for isolated corrective verification first; production
-- application remains blocked until public/real-device recovery acceptance.

CREATE TYPE "PasskeyRecoveryStatus" AS ENUM ('PENDING', 'APPROVED', 'CONSUMED', 'REVOKED', 'CANCELED', 'EXPIRED');

CREATE TABLE "PasskeyRecoveryRequest" (
    "id" SERIAL NOT NULL,
    "targetUserId" INTEGER NOT NULL,
    "approvedByUserId" INTEGER,
    "roomId" INTEGER,
    "companyId" INTEGER,
    "status" "PasskeyRecoveryStatus" NOT NULL DEFAULT 'PENDING',
    "tokenHash" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasskeyRecoveryRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasskeyRecoveryRequest_tokenHash_key" ON "PasskeyRecoveryRequest"("tokenHash");
CREATE UNIQUE INDEX "PasskeyRecoveryRequest_idempotencyKey_key" ON "PasskeyRecoveryRequest"("idempotencyKey");
CREATE INDEX "PasskeyRecoveryRequest_targetUserId_status_expiresAt_idx" ON "PasskeyRecoveryRequest"("targetUserId", "status", "expiresAt");
CREATE INDEX "PasskeyRecoveryRequest_roomId_companyId_status_expiresAt_idx" ON "PasskeyRecoveryRequest"("roomId", "companyId", "status", "expiresAt");
CREATE INDEX "PasskeyRecoveryRequest_approvedByUserId_createdAt_idx" ON "PasskeyRecoveryRequest"("approvedByUserId", "createdAt");

ALTER TABLE "PasskeyRecoveryRequest"
  ADD CONSTRAINT "PasskeyRecoveryRequest_targetUserId_fkey"
  FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasskeyRecoveryRequest"
  ADD CONSTRAINT "PasskeyRecoveryRequest_approvedByUserId_fkey"
  FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD COLUMN "recoveryRequestId" INTEGER;

CREATE UNIQUE INDEX "PasskeyEnrollmentApproval_recoveryRequestId_key" ON "PasskeyEnrollmentApproval"("recoveryRequestId");

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD CONSTRAINT "PasskeyEnrollmentApproval_recoveryRequestId_fkey"
  FOREIGN KEY ("recoveryRequestId") REFERENCES "PasskeyRecoveryRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
