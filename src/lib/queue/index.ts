import { Queue } from "bullmq";

import { redis } from "@/lib/db/redis";
import { jobNames, queueNames, type ApolloImportJob, type CsvImportJob, type IcpFitScoreJob, type LeadDraftJob, type LeadResearchJob, type SmartleadPushJob, type SmartleadWebhookProcessJob } from "@/lib/queue/jobs";

let leadgenQueue: Queue | null = null;

function getLeadgenQueue() {
  if (!leadgenQueue) {
    leadgenQueue = new Queue(queueNames.leadgen, {
      connection: redis,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100
      }
    });
  }

  return leadgenQueue;
}

export function enqueueApolloImportJob(data: ApolloImportJob) {
  return getLeadgenQueue().add(jobNames.apolloImport, data, {
    attempts: 4,
    backoff: {
      type: "exponential",
      delay: 2000
    }
  });
}

export function enqueueCsvImportJob(data: CsvImportJob) {
  return getLeadgenQueue().add(jobNames.csvImport, data, {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 1500
    }
  });
}

export function enqueueLeadResearchJob(data: LeadResearchJob) {
  return getLeadgenQueue().add(jobNames.leadResearch, data, {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 1500
    }
  });
}

export function enqueueLeadDraftJob(data: LeadDraftJob) {
  return getLeadgenQueue().add(jobNames.leadDraft, data, {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 2000
    }
  });
}

export function enqueueIcpFitScoreJob(data: IcpFitScoreJob) {
  return getLeadgenQueue().add(jobNames.icpFitScore, data, {
    attempts: 4,
    backoff: {
      type: "exponential",
      delay: 5000
    }
  });
}

export function enqueueSmartleadPushJob(data: SmartleadPushJob) {
  return getLeadgenQueue().add(jobNames.smartleadPush, data, {
    attempts: 4,
    backoff: {
      type: "exponential",
      delay: 2000
    }
  });
}

export function enqueueSmartleadWebhookProcessJob(data: SmartleadWebhookProcessJob) {
  return getLeadgenQueue().add(jobNames.smartleadWebhookProcess, data, {
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 1000
    }
  });
}
