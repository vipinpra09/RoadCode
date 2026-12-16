-- AlterTable
ALTER TABLE "Resource" ADD COLUMN IF NOT EXISTS "visibility" "Visibility" NOT NULL DEFAULT 'PRIVATE';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Resource_visibility_createdAt_idx" ON "Resource"("visibility", "createdAt");
