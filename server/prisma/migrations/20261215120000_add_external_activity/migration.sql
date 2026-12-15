-- CreateEnum
CREATE TYPE "ExternalPlatform" AS ENUM ('GITHUB', 'LEETCODE');

-- CreateTable
CREATE TABLE "ExternalActivityProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "platform" "ExternalPlatform" NOT NULL,
    "username" VARCHAR(80) NOT NULL,
    "profileUrl" VARCHAR(300) NOT NULL,
    "totalContributions" INTEGER NOT NULL DEFAULT 0,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "activeDays" INTEGER NOT NULL DEFAULT 0,
    "stats" JSONB NOT NULL DEFAULT '{}',
    "heatmap" JSONB NOT NULL DEFAULT '[]',
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalActivityProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExternalActivityProfile_userId_idx" ON "ExternalActivityProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalActivityProfile_userId_platform_key" ON "ExternalActivityProfile"("userId", "platform");

-- AddForeignKey
ALTER TABLE "ExternalActivityProfile" ADD CONSTRAINT "ExternalActivityProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
