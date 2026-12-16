-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "ModerationStatus" AS ENUM ('NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REPORTED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable User
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "role" "UserRole" NOT NULL DEFAULT 'USER',
  ADD COLUMN IF NOT EXISTS "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "lastActiveAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "suspendedReason" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "User_role_status_idx" ON "User"("role", "status");

-- AlterTable Roadmap
ALTER TABLE "Roadmap"
  ADD COLUMN IF NOT EXISTS "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "moderatedById" UUID,
  ADD COLUMN IF NOT EXISTS "clonedFromId" UUID;

CREATE INDEX IF NOT EXISTS "Roadmap_moderationStatus_idx" ON "Roadmap"("moderationStatus");
CREATE INDEX IF NOT EXISTS "Roadmap_clonedFromId_idx" ON "Roadmap"("clonedFromId");

-- AlterTable Resource
ALTER TABLE "Resource"
  ADD COLUMN IF NOT EXISTS "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "moderationReason" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "moderatedById" UUID;

-- AlterTable GrievanceTicket
ALTER TABLE "GrievanceTicket"
  ADD COLUMN IF NOT EXISTS "assignedAdminId" UUID,
  ADD COLUMN IF NOT EXISTS "resolutionNotes" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "GrievanceTicket_status_createdAt_idx" ON "GrievanceTicket"("status", "createdAt");

-- CreateTable AdminAuditLog
CREATE TABLE IF NOT EXISTS "AdminAuditLog" (
  "id" UUID NOT NULL,
  "actorId" UUID,
  "action" VARCHAR(80) NOT NULL,
  "targetType" VARCHAR(60) NOT NULL,
  "targetId" VARCHAR(80),
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "ipAddress" VARCHAR(100),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AdminAuditLog_action_createdAt_idx" ON "AdminAuditLog"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- CreateTable AIUsageLog
CREATE TABLE IF NOT EXISTS "AIUsageLog" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "feature" VARCHAR(60) NOT NULL,
  "provider" VARCHAR(40) NOT NULL DEFAULT 'google-gemini',
  "model" VARCHAR(80) NOT NULL,
  "success" BOOLEAN NOT NULL,
  "latencyMs" INTEGER NOT NULL DEFAULT 0,
  "promptTokens" INTEGER,
  "completionTokens" INTEGER,
  "totalTokens" INTEGER,
  "errorCode" VARCHAR(80),
  "errorMessage" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AIUsageLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AIUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AIUsageLog_createdAt_idx" ON "AIUsageLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AIUsageLog_feature_createdAt_idx" ON "AIUsageLog"("feature", "createdAt");
CREATE INDEX IF NOT EXISTS "AIUsageLog_success_createdAt_idx" ON "AIUsageLog"("success", "createdAt");
CREATE INDEX IF NOT EXISTS "AIUsageLog_userId_createdAt_idx" ON "AIUsageLog"("userId", "createdAt");

-- CreateTable PlatformSetting
CREATE TABLE IF NOT EXISTS "PlatformSetting" (
  "key" VARCHAR(80) NOT NULL,
  "value" JSONB NOT NULL,
  "updatedById" UUID,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);
