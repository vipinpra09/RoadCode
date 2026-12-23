-- Create CompanyPack table for downloadable company-wise interview question PDFs
CREATE TABLE IF NOT EXISTS "CompanyPack" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "company" VARCHAR(80) NOT NULL,
    "companySlug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "role" VARCHAR(60) NOT NULL DEFAULT 'SDE',
    "timeframe" VARCHAR(40) NOT NULL DEFAULT 'All Time',
    "difficulty" "Difficulty" NOT NULL DEFAULT 'INTERMEDIATE',
    "questionCount" INTEGER,
    "fileName" VARCHAR(255) NOT NULL,
    "fileKey" VARCHAR(255) NOT NULL,
    "fileUrl" VARCHAR(1000) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL DEFAULT 'application/pdf',
    "sizeBytes" INTEGER NOT NULL,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyPack_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompanyPack_fileKey_key" ON "CompanyPack"("fileKey");
CREATE INDEX IF NOT EXISTS "CompanyPack_visibility_createdAt_idx" ON "CompanyPack"("visibility", "createdAt");
CREATE INDEX IF NOT EXISTS "CompanyPack_companySlug_createdAt_idx" ON "CompanyPack"("companySlug", "createdAt");
CREATE INDEX IF NOT EXISTS "CompanyPack_role_idx" ON "CompanyPack"("role");
CREATE INDEX IF NOT EXISTS "CompanyPack_userId_idx" ON "CompanyPack"("userId");

ALTER TABLE "CompanyPack"
  ADD CONSTRAINT "CompanyPack_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
