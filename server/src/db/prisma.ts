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
      } catch {
        // Reset so a transient cold-start failure can retry on the next request
        schemaReadyPromise = null;
      }
    })();
  }
  return schemaReadyPromise;
}
