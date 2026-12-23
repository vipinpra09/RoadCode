-- Add upstream sync and share progress card fields to Roadmap
ALTER TABLE "Roadmap"
  ADD COLUMN IF NOT EXISTS "upstreamSyncedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "shareSlug" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "shareProgressEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "Roadmap_shareSlug_key" ON "Roadmap"("shareSlug");

-- Move RoadmapAttachment binary storage off PostgreSQL (keep nullable data for legacy rows)
ALTER TABLE "RoadmapAttachment"
  ADD COLUMN IF NOT EXISTS "fileKey" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "fileUrl" VARCHAR(1000),
  ALTER COLUMN "data" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "RoadmapAttachment_fileKey_key" ON "RoadmapAttachment"("fileKey");

-- Create RoadmapReaction table (likes & bookmarks)
CREATE TABLE IF NOT EXISTS "RoadmapReaction" (
    "id" UUID NOT NULL,
    "roadmapId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "liked" BOOLEAN NOT NULL DEFAULT false,
    "bookmarked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadmapReaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RoadmapReaction_roadmapId_userId_key" ON "RoadmapReaction"("roadmapId", "userId");
CREATE INDEX IF NOT EXISTS "RoadmapReaction_roadmapId_liked_idx" ON "RoadmapReaction"("roadmapId", "liked");
CREATE INDEX IF NOT EXISTS "RoadmapReaction_roadmapId_bookmarked_idx" ON "RoadmapReaction"("roadmapId", "bookmarked");
CREATE INDEX IF NOT EXISTS "RoadmapReaction_userId_idx" ON "RoadmapReaction"("userId");

ALTER TABLE "RoadmapReaction"
  ADD CONSTRAINT "RoadmapReaction_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoadmapReaction"
  ADD CONSTRAINT "RoadmapReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create RoadmapFeedback table (perceived difficulty, time spent, comments)
CREATE TABLE IF NOT EXISTS "RoadmapFeedback" (
    "id" UUID NOT NULL,
    "roadmapId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "perceivedDifficulty" "Difficulty",
    "hoursSpent" INTEGER,
    "comment" VARCHAR(600) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadmapFeedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RoadmapFeedback_roadmapId_userId_key" ON "RoadmapFeedback"("roadmapId", "userId");
CREATE INDEX IF NOT EXISTS "RoadmapFeedback_roadmapId_createdAt_idx" ON "RoadmapFeedback"("roadmapId", "createdAt");
CREATE INDEX IF NOT EXISTS "RoadmapFeedback_userId_idx" ON "RoadmapFeedback"("userId");

ALTER TABLE "RoadmapFeedback"
  ADD CONSTRAINT "RoadmapFeedback_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoadmapFeedback"
  ADD CONSTRAINT "RoadmapFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
