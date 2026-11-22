-- CONT-32 P3A: one-time server-side Passkey proof for bounded critical writes.
-- The existing TOTP columns and guards remain unchanged.

CREATE TABLE "PasskeyStepUpProof" (
    "id" SERIAL NOT NULL,
    "jti" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "credentialId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "roomId" INTEGER,
    "companyId" INTEGER,
    "sessionBindingHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasskeyStepUpProof_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasskeyStepUpProof_jti_key" ON "PasskeyStepUpProof"("jti");
CREATE INDEX "PasskeyStepUpProof_userId_action_consumedAt_expiresAt_idx"
  ON "PasskeyStepUpProof"("userId", "action", "consumedAt", "expiresAt");
CREATE INDEX "PasskeyStepUpProof_credentialId_expiresAt_idx"
  ON "PasskeyStepUpProof"("credentialId", "expiresAt");

ALTER TABLE "PasskeyStepUpProof"
  ADD CONSTRAINT "PasskeyStepUpProof_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
