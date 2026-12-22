-- CreateTable
CREATE TABLE IF NOT EXISTS "Note" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roadmapId" UUID,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" VARCHAR(60) NOT NULL DEFAULT 'General',
    "fileName" VARCHAR(255) NOT NULL,
    "fileKey" VARCHAR(255) NOT NULL,
    "fileUrl" VARCHAR(1000) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Note_fileKey_key" ON "Note"("fileKey");
CREATE INDEX IF NOT EXISTS "Note_visibility_createdAt_idx" ON "Note"("visibility", "createdAt");
CREATE INDEX IF NOT EXISTS "Note_category_createdAt_idx" ON "Note"("category", "createdAt");
CREATE INDEX IF NOT EXISTS "Note_roadmapId_idx" ON "Note"("roadmapId");
CREATE INDEX IF NOT EXISTS "Note_userId_idx" ON "Note"("userId");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Note_userId_fkey'
    ) THEN
        ALTER TABLE "Note"
        ADD CONSTRAINT "Note_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Note_roadmapId_fkey'
    ) THEN
        ALTER TABLE "Note"
        ADD CONSTRAINT "Note_roadmapId_fkey"
        FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Migrate any UploadThing PDFs previously saved inside "Resource" into "Note"
INSERT INTO "Note" (
    "id",
    "userId",
    "roadmapId",
    "title",
    "description",
    "category",
    "fileName",
    "fileKey",
    "fileUrl",
    "mimeType",
    "sizeBytes",
    "downloadCount",
    "visibility",
    "createdAt",
    "updatedAt"
)
SELECT
    r."id",
    r."userId",
    r."roadmapId",
    r."title",
    r."description",
    'General',
    LEFT(CASE WHEN LOWER(r."title") LIKE '%.pdf' THEN r."title" ELSE r."title" || '.pdf' END, 255),
    SPLIT_PART(SPLIT_PART(r."url", '/f/', 2), '?', 1),
    r."url",
    'application/pdf',
    0,
    0,
    r."visibility",
    r."createdAt",
    r."updatedAt"
FROM "Resource" r
WHERE r."url" IS NOT NULL
  AND (r."url" LIKE 'https://%.ufs.sh/f/%' OR r."url" LIKE 'https://utfs.io/f/%')
  AND SPLIT_PART(SPLIT_PART(r."url", '/f/', 2), '?', 1) <> ''
ON CONFLICT ("fileKey") DO NOTHING;

DELETE FROM "Resource" r
WHERE r."url" IS NOT NULL
  AND (r."url" LIKE 'https://%.ufs.sh/f/%' OR r."url" LIKE 'https://utfs.io/f/%')
  AND EXISTS (
      SELECT 1 FROM "Note" n
      WHERE n."fileKey" = SPLIT_PART(SPLIT_PART(r."url", '/f/', 2), '?', 1)
  );
