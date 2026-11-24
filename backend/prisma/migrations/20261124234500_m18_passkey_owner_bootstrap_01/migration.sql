-- CONT-75: isolated-only offline owner grant for first-admin bootstrap and
-- last-admin recovery. Production activation remains separately gated.
CREATE TYPE "PasskeyEnrollmentApprovalIssuerType" AS ENUM ('USER_ADMIN', 'OWNER_BOOTSTRAP');

CREATE TABLE "PasskeyOwnerBootstrapGrant" (
    "id" SERIAL NOT NULL,
    "grantId" TEXT NOT NULL,
    "targetUserId" INTEGER NOT NULL,
    "action" "PasskeyEnrollmentAction" NOT NULL,
    "roomId" INTEGER,
    "companyId" INTEGER,
    "requestId" INTEGER NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3) NOT NULL,
    "signatureFingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasskeyOwnerBootstrapGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasskeyOwnerBootstrapGrant_grantId_key" ON "PasskeyOwnerBootstrapGrant"("grantId");
CREATE INDEX "PasskeyOwnerBootstrapGrant_targetUserId_action_expiresAt_idx" ON "PasskeyOwnerBootstrapGrant"("targetUserId", "action", "expiresAt");
CREATE INDEX "PasskeyOwnerBootstrapGrant_requestId_action_idx" ON "PasskeyOwnerBootstrapGrant"("requestId", "action");

ALTER TABLE "PasskeyEnrollmentApproval" ALTER COLUMN "issuerUserId" DROP NOT NULL;
ALTER TABLE "PasskeyEnrollmentApproval" ADD COLUMN "issuerType" "PasskeyEnrollmentApprovalIssuerType" NOT NULL DEFAULT 'USER_ADMIN';
ALTER TABLE "PasskeyEnrollmentApproval" ADD COLUMN "ownerGrantId" INTEGER;
CREATE UNIQUE INDEX "PasskeyEnrollmentApproval_ownerGrantId_key" ON "PasskeyEnrollmentApproval"("ownerGrantId");

ALTER TABLE "PasskeyOwnerBootstrapGrant"
  ADD CONSTRAINT "PasskeyOwnerBootstrapGrant_targetUserId_fkey"
  FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD CONSTRAINT "PasskeyEnrollmentApproval_ownerGrantId_fkey"
  FOREIGN KEY ("ownerGrantId") REFERENCES "PasskeyOwnerBootstrapGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
