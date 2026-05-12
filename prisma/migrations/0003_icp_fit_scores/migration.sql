ALTER TYPE "PromptKind" ADD VALUE 'ICP_FIT_SCORE';

CREATE TYPE "IcpFitRank" AS ENUM ('EXCELLENT', 'STRONG', 'MODERATE', 'WEAK', 'POOR');

CREATE TABLE "IcpFitScore" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "icpId" TEXT,
  "score" INTEGER NOT NULL,
  "rank" "IcpFitRank" NOT NULL,
  "summary" TEXT NOT NULL,
  "positives" TEXT[],
  "risks" TEXT[],
  "recommendedActions" TEXT[],
  "aiModel" TEXT NOT NULL,
  "promptVersionId" TEXT,
  "rawResponseJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "IcpFitScore_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IcpFitScore_leadId_createdAt_idx" ON "IcpFitScore"("leadId", "createdAt");
CREATE INDEX "IcpFitScore_icpId_rank_idx" ON "IcpFitScore"("icpId", "rank");

ALTER TABLE "IcpFitScore" ADD CONSTRAINT "IcpFitScore_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IcpFitScore" ADD CONSTRAINT "IcpFitScore_icpId_fkey" FOREIGN KEY ("icpId") REFERENCES "ICP"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IcpFitScore" ADD CONSTRAINT "IcpFitScore_promptVersionId_fkey" FOREIGN KEY ("promptVersionId") REFERENCES "PromptVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
