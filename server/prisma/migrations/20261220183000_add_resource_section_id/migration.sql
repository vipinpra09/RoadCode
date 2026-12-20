-- AlterTable
ALTER TABLE "Resource" ADD COLUMN IF NOT EXISTS "sectionId" UUID;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Resource_sectionId_idx" ON "Resource"("sectionId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Resource_sectionId_fkey'
  ) THEN
    ALTER TABLE "Resource"
      ADD CONSTRAINT "Resource_sectionId_fkey"
      FOREIGN KEY ("sectionId") REFERENCES "Section"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
