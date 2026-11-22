-- CONT-31: secure first enrollment and administrator-assisted recovery.
-- This migration is applied only by the corrective branch's disposable
-- database verification until the provider is accepted for production.

CREATE TYPE "PasskeyEnrollmentAction" AS ENUM ('INITIAL_ENROLLMENT', 'RECOVERY');

ALTER TABLE "WebAuthnChallenge"
  ADD COLUMN "enrollmentApprovalId" INTEGER;

CREATE TABLE "PasskeyEnrollmentApproval" (
    "id" SERIAL NOT NULL,
    "targetUserId" INTEGER NOT NULL,
    "issuerUserId" INTEGER NOT NULL,
    "action" "PasskeyEnrollmentAction" NOT NULL,
    "roomId" INTEGER,
    "companyId" INTEGER,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasskeyEnrollmentApproval_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PasskeyEnrollmentApproval_targetUserId_action_consumedAt_revokedAt_expiresAt_idx"
  ON "PasskeyEnrollmentApproval"("targetUserId", "action", "consumedAt", "revokedAt", "expiresAt");
CREATE INDEX "PasskeyEnrollmentApproval_issuerUserId_createdAt_idx"
  ON "PasskeyEnrollmentApproval"("issuerUserId", "createdAt");

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD CONSTRAINT "PasskeyEnrollmentApproval_targetUserId_fkey"
  FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD CONSTRAINT "PasskeyEnrollmentApproval_issuerUserId_fkey"
  FOREIGN KEY ("issuerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
