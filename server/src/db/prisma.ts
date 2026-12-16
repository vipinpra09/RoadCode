import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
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
      } catch {
        // Reset so a transient cold-start failure can retry on the next request
        schemaReadyPromise = null;
      }
    })();
  }
  return schemaReadyPromise;
}
