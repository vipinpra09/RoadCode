CREATE TABLE "StorageCleanupJob" (
  "fileKey" VARCHAR(255) NOT NULL,
  "action" VARCHAR(16) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("fileKey", "action")
);
CREATE INDEX "StorageCleanupJob_nextAttemptAt_idx" ON "StorageCleanupJob" ("nextAttemptAt");

INSERT INTO "StorageCleanupJob" ("fileKey", "action")
SELECT "fileKey", 'PRIVATE' FROM "RoadmapAttachment" WHERE "fileKey" IS NOT NULL
UNION SELECT "fileKey", 'PRIVATE' FROM "Note"
UNION SELECT "fileKey", 'PRIVATE' FROM "CompanyPack";

CREATE FUNCTION roadcode_queue_storage_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."fileKey" IS NOT NULL THEN
    DELETE FROM "StorageCleanupJob" WHERE "fileKey" = OLD."fileKey" AND "action" = 'PRIVATE';
    INSERT INTO "StorageCleanupJob" ("fileKey", "action") VALUES (OLD."fileKey", 'DELETE')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER attachment_storage_cleanup AFTER DELETE ON "RoadmapAttachment"
FOR EACH ROW EXECUTE FUNCTION roadcode_queue_storage_delete();
CREATE TRIGGER note_storage_cleanup AFTER DELETE ON "Note"
FOR EACH ROW EXECUTE FUNCTION roadcode_queue_storage_delete();
CREATE TRIGGER company_pack_storage_cleanup AFTER DELETE ON "CompanyPack"
FOR EACH ROW EXECUTE FUNCTION roadcode_queue_storage_delete();
