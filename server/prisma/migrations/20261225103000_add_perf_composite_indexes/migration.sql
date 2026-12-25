-- Composite indexes matching hot ORDER BY queries to reduce sort overhead at scale.
CREATE INDEX IF NOT EXISTS "Roadmap_userId_lastActivityAt_idx"
  ON "Roadmap" ("userId", "lastActivityAt");

CREATE INDEX IF NOT EXISTS "Note_visibility_downloadCount_createdAt_idx"
  ON "Note" ("visibility", "downloadCount", "createdAt");

CREATE INDEX IF NOT EXISTS "CompanyPack_visibility_downloadCount_createdAt_idx"
  ON "CompanyPack" ("visibility", "downloadCount", "createdAt");
