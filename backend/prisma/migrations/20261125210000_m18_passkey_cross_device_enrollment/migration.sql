-- CONT-76: cross-device trusted-device enrollment bound to the target session.
ALTER TYPE "PasskeyEnrollmentAction" ADD VALUE 'CROSS_DEVICE_ENROLLMENT';

ALTER TABLE "PasskeyEnrollmentRequest"
  ADD COLUMN "action" "PasskeyEnrollmentAction" NOT NULL DEFAULT 'INITIAL_ENROLLMENT',
  ADD COLUMN "sessionBindingHash" TEXT;

CREATE INDEX "PasskeyEnrollmentRequest_targetUserId_action_status_expiresAt_idx"
  ON "PasskeyEnrollmentRequest"("targetUserId", "action", "status", "expiresAt");
CREATE INDEX "PasskeyEnrollmentRequest_sessionBindingHash_status_expiresAt_idx"
  ON "PasskeyEnrollmentRequest"("sessionBindingHash", "status", "expiresAt");
