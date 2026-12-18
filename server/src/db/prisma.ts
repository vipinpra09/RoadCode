import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const isWorkersRuntime = () =>
  typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== 'undefined';

function createPrismaClient(): PrismaClient {
  const log: ('warn' | 'error')[] =
    env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'];

  const useNeonAdapter =
    isWorkersRuntime() || (Boolean(env.databaseUrl) && env.databaseUrl.includes('neon.tech'));

  if (useNeonAdapter && env.databaseUrl) {
    const adapter = new PrismaNeon({ connectionString: env.databaseUrl });
    return new PrismaClient({ adapter, log });
  }

  return new PrismaClient({ log });
}

const defaultPrisma = globalForPrisma.prisma ?? createPrismaClient();
const requestPrismaStorage = new AsyncLocalStorage<PrismaClient>();

export function getActivePrisma(): PrismaClient {
  return requestPrismaStorage.getStore() ?? defaultPrisma;
}

export function runWithRequestPrisma(
  fn: () => void,
  onDone?: (cleanup: () => void) => void,
): void {
  if (!isWorkersRuntime()) {
    fn();
    return;
  }

  const client = createPrismaClient();
  let disconnected = false;
  const cleanup = () => {
    if (disconnected) return;
    disconnected = true;
    void client.$disconnect().catch(() => undefined);
  };
  onDone?.(cleanup);
  requestPrismaStorage.run(client, fn);
}

export const prisma = new Proxy(defaultPrisma, {
  get(target, prop) {
    const active = requestPrismaStorage.getStore() ?? target;
    const value = Reflect.get(active, prop, active);
    return typeof value === 'function' ? value.bind(active) : value;
  },
});

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = defaultPrisma;
}

let schemaReadyPromise: Promise<void> | null = null;

/**
 * Ensures backward-compatible columns/indexes from the latest remediation
 * migration exist in environments where `prisma migrate deploy` cannot run
 * during the build step (e.g. Vercel serverless builds).
 */
export function ensureRemediationSchema(): Promise<void> {
  if (env.nodeEnv === 'test') {
    return Promise.resolve();
  }
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "ConsentRecord" (
            "id" UUID NOT NULL,
            "userId" UUID NOT NULL,
            "noticeVersion" VARCHAR(32) NOT NULL,
            "purpose" VARCHAR(60) NOT NULL,
            "granted" BOOLEAN NOT NULL,
            "mechanism" VARCHAR(80) NOT NULL,
            "ipAddress" VARCHAR(100),
            "userAgent" VARCHAR(500),
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id"),
            CONSTRAINT "ConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
          );
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "ConsentRecord_userId_purpose_createdAt_idx" ON "ConsentRecord"("userId", "purpose", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "DataNominee" (
            "id" UUID NOT NULL,
            "userId" UUID NOT NULL,
            "nomineeName" VARCHAR(120) NOT NULL,
            "relationship" VARCHAR(60) NOT NULL,
            "contactInfo" VARCHAR(200) NOT NULL,
            "notes" TEXT NOT NULL DEFAULT '',
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "DataNominee_pkey" PRIMARY KEY ("id"),
            CONSTRAINT "DataNominee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
          );
        `);
        await prisma.$executeRawUnsafe(`
          CREATE UNIQUE INDEX IF NOT EXISTS "DataNominee_userId_key" ON "DataNominee"("userId");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "GrievanceTicket" (
            "id" UUID NOT NULL,
            "userId" UUID NOT NULL,
            "referenceCode" VARCHAR(40) NOT NULL,
            "category" VARCHAR(60) NOT NULL,
            "subject" VARCHAR(160) NOT NULL,
            "description" TEXT NOT NULL,
            "status" VARCHAR(32) NOT NULL DEFAULT 'ACKNOWLEDGED',
            "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "resolutionDueAt" TIMESTAMP(3) NOT NULL,
            "resolvedAt" TIMESTAMP(3),
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "GrievanceTicket_pkey" PRIMARY KEY ("id"),
            CONSTRAINT "GrievanceTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
          );
        `);
        await prisma.$executeRawUnsafe(`
          CREATE UNIQUE INDEX IF NOT EXISTS "GrievanceTicket_referenceCode_key" ON "GrievanceTicket"("referenceCode");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "GrievanceTicket_userId_createdAt_idx" ON "GrievanceTicket"("userId", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "StudySession"
            ADD COLUMN IF NOT EXISTS "pausedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "pausedSeconds" INTEGER NOT NULL DEFAULT 0;
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "Topic"
            ADD COLUMN IF NOT EXISTS "isBookmarked" BOOLEAN NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "revisionCount" INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "lastReviewedAt" TIMESTAMP(3);
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "StudySession_userId_completed_idx" ON "StudySession"("userId", "completed");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "Topic_userId_completedAt_idx" ON "Topic"("userId", "completedAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "StudyPlanItem_topicId_idx" ON "StudyPlanItem"("topicId");
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "Resource"
            ADD COLUMN IF NOT EXISTS "visibility" "Visibility" NOT NULL DEFAULT 'PRIVATE';
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "Resource_visibility_createdAt_idx" ON "Resource"("visibility", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "User"
            ADD COLUMN IF NOT EXISTS "name" VARCHAR(80) NOT NULL DEFAULT '';
        `);
        await prisma.$executeRawUnsafe(`
          DO $$ BEGIN CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN'); EXCEPTION WHEN duplicate_object THEN null; END $$;
        `);
        await prisma.$executeRawUnsafe(`
          DO $$ BEGIN CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
        `);
        await prisma.$executeRawUnsafe(`
          DO $$ BEGIN CREATE TYPE "ModerationStatus" AS ENUM ('NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REPORTED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "User"
            ADD COLUMN IF NOT EXISTS "role" "UserRole" NOT NULL DEFAULT 'USER',
            ADD COLUMN IF NOT EXISTS "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
            ADD COLUMN IF NOT EXISTS "lastActiveAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "suspendedReason" TEXT NOT NULL DEFAULT '';
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "User_role_status_idx" ON "User"("role", "status");
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "Roadmap"
            ADD COLUMN IF NOT EXISTS "isFeatured" BOOLEAN NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
            ADD COLUMN IF NOT EXISTS "moderationReason" TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "moderatedById" UUID,
            ADD COLUMN IF NOT EXISTS "clonedFromId" UUID;
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "Roadmap_moderationStatus_idx" ON "Roadmap"("moderationStatus");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "Roadmap_clonedFromId_idx" ON "Roadmap"("clonedFromId");
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "Resource"
            ADD COLUMN IF NOT EXISTS "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'NONE',
            ADD COLUMN IF NOT EXISTS "moderationReason" TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3),
            ADD COLUMN IF NOT EXISTS "moderatedById" UUID;
        `);
        await prisma.$executeRawUnsafe(`
          ALTER TABLE "GrievanceTicket"
            ADD COLUMN IF NOT EXISTS "assignedAdminId" UUID,
            ADD COLUMN IF NOT EXISTS "resolutionNotes" TEXT NOT NULL DEFAULT '';
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "GrievanceTicket_status_createdAt_idx" ON "GrievanceTicket"("status", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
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
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AdminAuditLog_action_createdAt_idx" ON "AdminAuditLog"("action", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");
        `);
        await prisma.$executeRawUnsafe(`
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
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AIUsageLog_createdAt_idx" ON "AIUsageLog"("createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AIUsageLog_feature_createdAt_idx" ON "AIUsageLog"("feature", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AIUsageLog_success_createdAt_idx" ON "AIUsageLog"("success", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "AIUsageLog_userId_createdAt_idx" ON "AIUsageLog"("userId", "createdAt");
        `);
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "PlatformSetting" (
            "key" VARCHAR(80) NOT NULL,
            "value" JSONB NOT NULL,
            "updatedById" UUID,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
          );
        `);
      } catch {
        // Reset so a transient cold-start failure can retry on the next request
        schemaReadyPromise = null;
      }
    })();
  }
  return schemaReadyPromise;
}
