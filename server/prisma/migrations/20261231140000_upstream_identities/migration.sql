ALTER TABLE "Roadmap" ADD COLUMN "upstreamIdentityInitialized" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Section" ADD COLUMN "upstreamSectionId" UUID;
ALTER TABLE "Topic" ADD COLUMN "upstreamTopicId" UUID;
CREATE UNIQUE INDEX "Section_roadmapId_upstreamSectionId_key" ON "Section"("roadmapId", "upstreamSectionId");
CREATE UNIQUE INDEX "Topic_roadmapId_upstreamTopicId_key" ON "Topic"("roadmapId", "upstreamTopicId");
