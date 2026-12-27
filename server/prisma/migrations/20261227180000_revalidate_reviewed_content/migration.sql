CREATE FUNCTION roadcode_reset_resource_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(OLD."title", OLD."url", OLD."description", OLD."type", OLD."roadmapId", OLD."sectionId", OLD."topicId")
       IS DISTINCT FROM ROW(NEW."title", NEW."url", NEW."description", NEW."type", NEW."roadmapId", NEW."sectionId", NEW."topicId")
     OR (OLD."visibility" = 'PRIVATE' AND NEW."visibility" = 'PUBLIC') THEN
    NEW."verified" := false;
    IF OLD."moderationStatus" IN ('APPROVED', 'REJECTED', 'REPORTED', 'PENDING_REVIEW') THEN
      NEW."moderationStatus" := 'PENDING_REVIEW';
    END IF;
    NEW."moderatedAt" := NULL;
    NEW."moderatedById" := NULL;
    NEW."moderationReason" := '';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER resource_content_review BEFORE UPDATE ON "Resource"
FOR EACH ROW EXECUTE FUNCTION roadcode_reset_resource_review();

CREATE FUNCTION roadcode_reset_roadmap_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."moderationStatus" = 'APPROVED' AND (
    ROW(OLD."title", OLD."description", OLD."category", OLD."difficulty", OLD."graphData",
        OLD."targetDurationDays", OLD."targetCompletionDate", OLD."dailyStudyMinutes")
      IS DISTINCT FROM ROW(NEW."title", NEW."description", NEW."category", NEW."difficulty", NEW."graphData",
        NEW."targetDurationDays", NEW."targetCompletionDate", NEW."dailyStudyMinutes")
  ) THEN
    NEW."moderationStatus" := 'PENDING_REVIEW';
    NEW."moderatedAt" := NULL;
    NEW."moderatedById" := NULL;
    NEW."moderationReason" := '';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER roadmap_content_review BEFORE UPDATE ON "Roadmap"
FOR EACH ROW EXECUTE FUNCTION roadcode_reset_roadmap_review();

CREATE FUNCTION roadcode_subtopic_content(items jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(jsonb_agg(value - 'completed' ORDER BY position), '[]'::jsonb)
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(items) = 'array' THEN items ELSE '[]'::jsonb END)
       WITH ORDINALITY AS elements(value, position);
$$;

CREATE FUNCTION roadcode_review_roadmap_children() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'Section' THEN
      IF ROW(OLD."title", OLD."description", OLD."phaseLabel", OLD."orderIndex")
        IS NOT DISTINCT FROM ROW(NEW."title", NEW."description", NEW."phaseLabel", NEW."orderIndex") THEN
        RETURN NULL;
      END IF;
    ELSIF ROW(OLD."sectionId", OLD."title", OLD."description", OLD."learningObjectives",
              roadcode_subtopic_content(OLD."subtopics"), OLD."prerequisites", OLD."difficulty",
              OLD."priority", OLD."estimatedMinutes", OLD."orderIndex")
      IS NOT DISTINCT FROM ROW(NEW."sectionId", NEW."title", NEW."description", NEW."learningObjectives",
              roadcode_subtopic_content(NEW."subtopics"), NEW."prerequisites", NEW."difficulty",
              NEW."priority", NEW."estimatedMinutes", NEW."orderIndex") THEN
      RETURN NULL;
    END IF;
  END IF;

  UPDATE "Roadmap" SET "moderationStatus" = 'PENDING_REVIEW', "moderatedAt" = NULL,
                        "moderatedById" = NULL, "moderationReason" = ''
    WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."roadmapId" ELSE NEW."roadmapId" END
      AND "moderationStatus" = 'APPROVED';
  RETURN NULL;
END;
$$;

CREATE TRIGGER section_content_review AFTER INSERT OR UPDATE OR DELETE ON "Section"
FOR EACH ROW EXECUTE FUNCTION roadcode_review_roadmap_children();
CREATE TRIGGER topic_content_review AFTER INSERT OR UPDATE OR DELETE ON "Topic"
FOR EACH ROW EXECUTE FUNCTION roadcode_review_roadmap_children();
