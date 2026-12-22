-- Non-destructive index for filtered public resource listings
CREATE INDEX IF NOT EXISTS "Resource_visibility_moderationStatus_createdAt_idx"
  ON "Resource"("visibility", "moderationStatus", "createdAt");
