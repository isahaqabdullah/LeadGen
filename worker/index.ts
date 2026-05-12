import { Worker } from "bullmq";

import { redis } from "@/lib/db/redis";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/utils/logger";
import { jobNames, queueNames, type ApolloImportJob, type CsvImportJob, type IcpFitScoreJob, type LeadDraftJob, type LeadResearchJob, type SmartleadPushJob, type SmartleadWebhookProcessJob } from "@/lib/queue/jobs";
import { campaignService } from "@/lib/services/campaign-service";
import { draftService } from "@/lib/services/draft-service";
import { icpFitService } from "@/lib/services/icp-fit-service";
import { leadService } from "@/lib/services/lead-service";
import { researchService } from "@/lib/services/research-service";
import { webhookService } from "@/lib/services/webhook-service";

const worker = new Worker(
  queueNames.leadgen,
  async (job) => {
    switch (job.name) {
      case jobNames.apolloImport:
        return leadService.processApolloImport(job.data as ApolloImportJob);
      case jobNames.csvImport:
        return leadService.processCsvImport(job.data as CsvImportJob);
      case jobNames.leadResearch: {
        const data = job.data as LeadResearchJob;
        return researchService.buildContext(data.leadId, data.manualCompanyNotes);
      }
      case jobNames.leadDraft: {
        const data = job.data as LeadDraftJob;
        return draftService.generateDraft(data.leadId, {
          escalation: data.escalation,
          targetWordCount: data.targetWordCount
        });
      }
      case jobNames.icpFitScore: {
        const data = job.data as IcpFitScoreJob;
        return icpFitService.scoreLead(data.leadId, data.actorUserId);
      }
      case jobNames.smartleadPush: {
        const data = job.data as SmartleadPushJob;
        return campaignService.processPush(data.campaignId, data);
      }
      case jobNames.smartleadWebhookProcess: {
        const data = job.data as SmartleadWebhookProcessJob;
        return webhookService.processWebhookEvent(data.webhookEventId);
      }
      default:
        throw new Error(`Unknown job name ${job.name}`);
    }
  },
  {
    connection: redis,
    concurrency: 4
  }
);

worker.on("completed", (job) => {
  logger.info({ jobId: job.id, name: job.name }, "job completed");
});

worker.on("failed", async (job, error) => {
  if (job?.name === jobNames.smartleadPush) {
    const data = job.data as Partial<SmartleadPushJob>;
    if (data.sendBatchId) {
      await prisma.sendBatch.update({
        where: { id: data.sendBatchId },
        data: {
          status: "FAILED",
          failedCount: Array.isArray(data.leadIds) && data.leadIds.length > 0 ? data.leadIds.length : 1,
          completedAt: new Date()
        }
      });
    }
  }
  logger.error({ jobId: job?.id, name: job?.name, error }, "job failed");
});

logger.info("Leadgen worker started");
