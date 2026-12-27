ALTER TABLE "User" ADD COLUMN "ageAttestation" VARCHAR(8);

UPDATE "User" AS u SET "ageAttestation" = 'MINOR'
WHERE EXISTS (
  SELECT 1 FROM "ConsentRecord" AS c WHERE c."userId" = u."id" AND c."purpose" = 'CORE_ACCOUNT'
  AND c."mechanism" = 'verifiable_parental_consent_token'
);

UPDATE "User" AS u SET "ageAttestation" = 'ADULT'
WHERE u."ageAttestation" IS NULL AND EXISTS (
  SELECT 1 FROM "ConsentRecord" AS c WHERE c."userId" = u."id" AND c."purpose" = 'CORE_ACCOUNT'
  AND c."mechanism" = 'unchecked_checkbox_submit' AND c."granted"
);

CREATE TABLE "GuardianConsentGrant" (
  "tokenHash" VARCHAR(64) PRIMARY KEY,
  "guardianId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "minorUsername" VARCHAR(20) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3)
);
CREATE INDEX "GuardianConsentGrant_guardianId_idx" ON "GuardianConsentGrant" ("guardianId");
