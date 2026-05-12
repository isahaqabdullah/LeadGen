-- Add operational review, import visibility, and send batch tracking fields.

ALTER TABLE "Lead" ADD COLUMN "sourceImportId" TEXT;

ALTER TABLE "Draft" ADD COLUMN "editedByUserId" TEXT;
ALTER TABLE "Draft" ADD COLUMN "editedAt" TIMESTAMP(3);
ALTER TABLE "Draft" ADD COLUMN "reviewNotes" TEXT;

CREATE TABLE "SendBatch" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "maxLeads" INTEGER NOT NULL DEFAULT 50,
    "qualityThreshold" INTEGER NOT NULL DEFAULT 0,
    "filtersJson" JSONB NOT NULL,
    "selectedLeadIdsJson" JSONB NOT NULL,
    "queuedCount" INTEGER NOT NULL DEFAULT 0,
    "pushedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SendBatch_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CampaignLead" ADD COLUMN "sendBatchId" TEXT;

CREATE INDEX "Lead_sourceImportId_idx" ON "Lead"("sourceImportId");
CREATE INDEX "CampaignLead_sendBatchId_idx" ON "CampaignLead"("sendBatchId");
CREATE INDEX "SendBatch_campaignId_createdAt_idx" ON "SendBatch"("campaignId", "createdAt");
CREATE INDEX "SendBatch_status_idx" ON "SendBatch"("status");

ALTER TABLE "Lead" ADD CONSTRAINT "Lead_sourceImportId_fkey" FOREIGN KEY ("sourceImportId") REFERENCES "LeadSourceImport"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Draft" ADD CONSTRAINT "Draft_editedByUserId_fkey" FOREIGN KEY ("editedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SendBatch" ADD CONSTRAINT "SendBatch_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SendBatch" ADD CONSTRAINT "SendBatch_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CampaignLead" ADD CONSTRAINT "CampaignLead_sendBatchId_fkey" FOREIGN KEY ("sendBatchId") REFERENCES "SendBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
