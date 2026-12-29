-- Composite and partial indexes matching hot filter, sort, and aggregation queries.

-- Public roadmap listing filter + sort order (listRoadmaps scope='public')
CREATE INDEX IF NOT EXISTS "Roadmap_vis_mod_status_feat_act_idx"
  ON "Roadmap" ("visibility", "moderationStatus", "status", "isFeatured", "lastActivityAt");

-- Admin roadmap listing sort (ORDER BY updatedAt DESC)
CREATE INDEX IF NOT EXISTS "Roadmap_updatedAt_idx"
  ON "Roadmap" ("updatedAt");

-- Completed topics partial indexes (leaderboard, admin dashboard, analytics)
CREATE INDEX IF NOT EXISTS "Topic_completed_userId_idx"
  ON "Topic" ("userId")
  WHERE "status" = 'COMPLETED';

CREATE INDEX IF NOT EXISTS "Topic_completed_completedAt_idx"
  ON "Topic" ("completedAt")
  WHERE "status" = 'COMPLETED';

-- Study session lookup & sort for user analytics / active session / completed history
CREATE INDEX IF NOT EXISTS "StudySession_userId_completed_startedAt_idx"
  ON "StudySession" ("userId", "completed", "startedAt");

-- Partial covering index for leaderboard study-minute aggregation
CREATE INDEX IF NOT EXISTS "StudySession_completed_userId_creditedMinutes_idx"
  ON "StudySession" ("userId")
  INCLUDE ("creditedMinutes")
  WHERE "completed" = true;

-- QuizAttempt DISTINCT ON ("userId", "quizId") ORDER BY "userId", "quizId", "completedAt", "id"
CREATE INDEX IF NOT EXISTS "QuizAttempt_userId_quizId_completedAt_id_idx"
  ON "QuizAttempt" ("userId", "quizId", "completedAt", "id");

-- RoadmapFeedback difficulty aggregation in community summaries
CREATE INDEX IF NOT EXISTS "RoadmapFeedback_roadmapId_perceivedDifficulty_idx"
  ON "RoadmapFeedback" ("roadmapId", "perceivedDifficulty");
