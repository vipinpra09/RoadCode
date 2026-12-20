-- CreateTable
CREATE TABLE IF NOT EXISTS "RoadmapAttachment" (
    "id" UUID NOT NULL,
    "roadmapId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "fileType" VARCHAR(16) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoadmapAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RoadmapAttachment_roadmapId_createdAt_idx" ON "RoadmapAttachment"("roadmapId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RoadmapAttachment_userId_idx" ON "RoadmapAttachment"("userId");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RoadmapAttachment_roadmapId_fkey'
    ) THEN
        ALTER TABLE "RoadmapAttachment"
        ADD CONSTRAINT "RoadmapAttachment_roadmapId_fkey"
        FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RoadmapAttachment_userId_fkey'
    ) THEN
        ALTER TABLE "RoadmapAttachment"
        ADD CONSTRAINT "RoadmapAttachment_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
