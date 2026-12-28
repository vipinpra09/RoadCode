-- Non-destructive migration: add Clerk dual-authentication support
-- Preserves all existing User.id UUIDs, passwordHash values, roles, and relations.

ALTER TABLE "User"
  ALTER COLUMN "passwordHash" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "clerkUserId" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "authProvider" VARCHAR(24) NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN IF NOT EXISTS "clerkLinkedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_clerkUserId_key" ON "User"("clerkUserId");

ALTER TABLE "Session"
  ADD COLUMN IF NOT EXISTS "clerkUserId" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "clerkSessionId" VARCHAR(128),
  ADD COLUMN IF NOT EXISTS "authMethod" VARCHAR(24) NOT NULL DEFAULT 'LEGACY';

CREATE INDEX IF NOT EXISTS "Session_clerkSessionId_idx" ON "Session"("clerkSessionId");

CREATE TABLE IF NOT EXISTS "AuthChallenge" (
  "id" UUID NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "userId" UUID NOT NULL,
  "browserBindingHash" VARCHAR(64) NOT NULL,
  "purpose" VARCHAR(32) NOT NULL DEFAULT 'LEGACY_CLERK_VERIFY',
  "clerkUserId" VARCHAR(128),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  "ipAddress" VARCHAR(100),
  "userAgent" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthChallenge_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuthChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AuthChallenge_tokenHash_key" ON "AuthChallenge"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthChallenge_userId_idx" ON "AuthChallenge"("userId");
CREATE INDEX IF NOT EXISTS "AuthChallenge_expiresAt_idx" ON "AuthChallenge"("expiresAt");

CREATE TABLE IF NOT EXISTS "ClerkWebhookEvent" (
  "eventId" VARCHAR(128) NOT NULL,
  "eventType" VARCHAR(80) NOT NULL,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClerkWebhookEvent_pkey" PRIMARY KEY ("eventId")
);

CREATE TABLE IF NOT EXISTS "SecurityAuditEvent" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "eventType" VARCHAR(64) NOT NULL,
  "clerkUserId" VARCHAR(128),
  "ipAddress" VARCHAR(100),
  "userAgent" VARCHAR(500),
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SecurityAuditEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SecurityAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "SecurityAuditEvent_userId_createdAt_idx" ON "SecurityAuditEvent"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "SecurityAuditEvent_eventType_createdAt_idx" ON "SecurityAuditEvent"("eventType", "createdAt");
CREATE INDEX IF NOT EXISTS "SecurityAuditEvent_createdAt_idx" ON "SecurityAuditEvent"("createdAt");
