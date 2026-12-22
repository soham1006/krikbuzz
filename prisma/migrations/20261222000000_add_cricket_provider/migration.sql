-- Additive migration: CricAPI international fixture support & daily quota persistence
-- Preserves all existing Match, Ball, Commentary, Prediction, ChatMessage, and User rows.

ALTER TYPE "MatchStatus" ADD VALUE IF NOT EXISTS 'upcoming';

ALTER TABLE "Match"
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'simulator',
  ADD COLUMN IF NOT EXISTS "providerMatchId" TEXT,
  ADD COLUMN IF NOT EXISTS "matchType" TEXT,
  ADD COLUMN IF NOT EXISTS "isInternational" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "startTimeUtc" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "providerStatusText" TEXT,
  ADD COLUMN IF NOT EXISTS "providerScoreJson" JSONB,
  ADD COLUMN IF NOT EXISTS "providerTeamInfoJson" JSONB,
  ADD COLUMN IF NOT EXISTS "matchStarted" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "matchEnded" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "hasBallByBall" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP(3);

UPDATE "Match"
SET "source" = 'simulator', "hasBallByBall" = true
WHERE "id" = 'demo';

CREATE UNIQUE INDEX IF NOT EXISTS "Match_providerMatchId_key" ON "Match"("providerMatchId");
CREATE INDEX IF NOT EXISTS "Match_source_isInternational_idx" ON "Match"("source", "isInternational");

CREATE TABLE IF NOT EXISTS "ProviderQuota" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "requestsUsed" INTEGER NOT NULL DEFAULT 0,
  "dailyLimit" INTEGER NOT NULL DEFAULT 80,
  "providerHitsToday" INTEGER,
  "lastRequestAt" TIMESTAMP(3),
  "lastSuccessAt" TIMESTAMP(3),
  "lastStatusCode" INTEGER,
  "lastError" TEXT,
  "blockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ProviderQuota_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProviderQuota_provider_dateKey_idx" ON "ProviderQuota"("provider", "dateKey");
