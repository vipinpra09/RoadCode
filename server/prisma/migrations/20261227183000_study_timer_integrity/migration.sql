ALTER TABLE "StudySession" ADD COLUMN "source" VARCHAR(8) NOT NULL DEFAULT 'LEGACY';
ALTER TABLE "StudySession" ADD COLUMN "creditedMinutes" INTEGER NOT NULL DEFAULT 0;

WITH active_sessions AS (
  SELECT "id", row_number() OVER (PARTITION BY "userId" ORDER BY "startedAt" DESC, "id" DESC) AS position
  FROM "StudySession" WHERE NOT "completed"
)
UPDATE "StudySession" AS session
SET "completed" = true, "endedAt" = session."startedAt", "pausedAt" = NULL, "durationMinutes" = 0
FROM active_sessions
WHERE session."id" = active_sessions."id" AND active_sessions.position > 1;

CREATE UNIQUE INDEX "StudySession_one_active_per_user" ON "StudySession" ("userId") WHERE NOT "completed";
