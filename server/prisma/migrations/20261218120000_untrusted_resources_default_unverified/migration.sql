-- User-submitted resources must not be trusted as verified by default.
ALTER TABLE "Resource"
  ALTER COLUMN "verified" SET DEFAULT false;

-- Only resources with an explicit moderation record should retain verified status.
UPDATE "Resource"
SET "verified" = false
WHERE "moderatedById" IS NULL AND "verified" = true;
