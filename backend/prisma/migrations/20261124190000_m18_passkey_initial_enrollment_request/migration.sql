-- CONT-73: durable first trusted-device enrollment request and approval link.
CREATE TYPE "PasskeyEnrollmentRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'CONSUMED', 'CANCELED', 'EXPIRED');

CREATE TABLE "PasskeyEnrollmentRequest" (
    "id" SERIAL NOT NULL,
    "targetUserId" INTEGER NOT NULL,
    "approvedByUserId" INTEGER,
    "roomId" INTEGER,
    "companyId" INTEGER,
    "status" "PasskeyEnrollmentRequestStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasskeyEnrollmentRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasskeyEnrollmentRequest_idempotencyKey_key" ON "PasskeyEnrollmentRequest"("idempotencyKey");
CREATE INDEX "PasskeyEnrollmentRequest_targetUserId_status_expiresAt_idx" ON "PasskeyEnrollmentRequest"("targetUserId", "status", "expiresAt");
CREATE INDEX "PasskeyEnrollmentRequest_roomId_status_expiresAt_idx" ON "PasskeyEnrollmentRequest"("roomId", "status", "expiresAt");
CREATE INDEX "PasskeyEnrollmentRequest_approvedByUserId_createdAt_idx" ON "PasskeyEnrollmentRequest"("approvedByUserId", "createdAt");

ALTER TABLE "PasskeyEnrollmentRequest"
  ADD CONSTRAINT "PasskeyEnrollmentRequest_targetUserId_fkey"
  FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasskeyEnrollmentRequest"
  ADD CONSTRAINT "PasskeyEnrollmentRequest_approvedByUserId_fkey"
  FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PasskeyEnrollmentApproval" ADD COLUMN "enrollmentRequestId" INTEGER;
CREATE UNIQUE INDEX "PasskeyEnrollmentApproval_enrollmentRequestId_key" ON "PasskeyEnrollmentApproval"("enrollmentRequestId");

ALTER TABLE "PasskeyEnrollmentApproval"
  ADD CONSTRAINT "PasskeyEnrollmentApproval_enrollmentRequestId_fkey"
  FOREIGN KEY ("enrollmentRequestId") REFERENCES "PasskeyEnrollmentRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
