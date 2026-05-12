import type { CsvCleaningRule } from "@/lib/utils/csv";

export const queueNames = {
  leadgen: "leadgen"
} as const;

export const jobNames = {
  apolloImport: "apollo-import",
  csvImport: "csv-import",
  leadResearch: "lead-research",
  leadDraft: "lead-draft",
  icpFitScore: "icp-fit-score",
  smartleadPush: "smartlead-push",
  smartleadWebhookProcess: "smartlead-webhook-process"
} as const;

export type ApolloImportJob = {
  importId: string;
  pages: number;
  perPage: number;
  manualCompanyNotes?: string;
  revealPhoneNumber: boolean;
  revealPersonalEmails: boolean;
};

export type CsvImportJob = {
  importId: string;
  enrichWithApollo: boolean;
  manualCompanyNotes?: string;
  cleanImport?: boolean;
  cleaningRules?: CsvCleaningRule[];
};

export type LeadResearchJob = {
  leadId: string;
  manualCompanyNotes?: string;
};

export type LeadDraftJob = {
  leadId: string;
  escalation: boolean;
  targetWordCount: number;
};

export type IcpFitScoreJob = {
  leadId: string;
  actorUserId?: string | null;
};

export type SmartleadPushJob = {
  campaignId: string;
  sendBatchId?: string;
  leadIds: string[];
  sourceImportId?: string;
  icpId?: string;
  maxLeads: number;
  minValidationScore: number;
  onlyApproved: boolean;
  skipAlreadySent: boolean;
};

export type SmartleadWebhookProcessJob = {
  webhookEventId: string;
};
