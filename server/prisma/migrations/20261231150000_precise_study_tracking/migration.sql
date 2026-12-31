ALTER TABLE "StudySession" ADD COLUMN "durationSeconds" INTEGER, ADD COLUMN "idempotencyKey" UUID;
CREATE UNIQUE INDEX "StudySession_userId_idempotencyKey_key" ON "StudySession"("userId", "idempotencyKey");
ALTER TABLE "Topic" ADD COLUMN "actualSecondsRemainder" INTEGER NOT NULL DEFAULT 0;
