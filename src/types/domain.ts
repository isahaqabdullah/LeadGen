import { IcpFitRank, LeadStatus, PromptKind, SmartleadEventType, SuppressionReason } from "@prisma/client";
import { z } from "zod";

import { csvCleaningRuleValues } from "@/lib/utils/csv";

export const icpInputSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  industries: z.array(z.string().min(1)).default([]),
  personLocations: z.array(z.string().min(1)).default([]),
  companyLocations: z.array(z.string().min(1)).default([]),
  employeeCountRanges: z.array(z.string().min(1)).default([]),
  seniorities: z.array(z.string().min(1)).default([]),
  titles: z.array(z.string().min(1)).default([]),
  keywords: z.array(z.string().min(1)).default([]),
  exclusions: z.array(z.string().min(1)).default([])
});

export const apolloImportRequestSchema = z.object({
  icpId: z.string().min(1),
  perPage: z.number().int().min(1).max(100).default(25),
  pages: z.number().int().min(1).max(10).default(1),
  revealPhoneNumber: z.boolean().default(false),
  revealPersonalEmails: z.boolean().default(false),
  manualCompanyNotes: z.string().optional()
});

export const csvImportMetadataSchema = z.object({
  icpId: z.string().min(1),
  enrichWithApollo: z.boolean().default(false),
  manualCompanyNotes: z.string().optional(),
  cleanImport: z.boolean().default(false),
  cleaningRules: z.array(z.enum(csvCleaningRuleValues)).default([]),
  fileName: z.string().min(1),
  rowCount: z.number().int().min(1),
  headers: z.array(z.string()).min(1)
});

export const leadResearchRequestSchema = z.object({
  manualCompanyNotes: z.string().optional()
});

export const leadDraftRequestSchema = z.object({
  escalation: z.boolean().default(false),
  targetWordCount: z.number().int().min(40).max(200).default(90)
});

export const leadDraftEditSchema = z.object({
  draftId: z.string().min(1),
  angle: z.string().min(1).optional(),
  subject: z.string().min(1),
  firstLine: z.string().min(1),
  body: z.string().min(1),
  cta: z.string().min(1),
  reviewNotes: z.string().optional()
});

export const leadSuppressRequestSchema = z.object({
  reason: z.nativeEnum(SuppressionReason).default(SuppressionReason.MANUAL),
  notes: z.string().optional()
});

export const approveDraftSchema = z.object({
  draftId: z.string().min(1)
});

export const pushLeadsRequestSchema = z.object({
  leadIds: z.array(z.string().min(1)).max(400).default([]),
  sourceImportId: z.string().optional(),
  icpId: z.string().optional(),
  maxLeads: z.number().int().min(1).max(400).default(50),
  minValidationScore: z.number().int().min(0).max(100).default(70),
  onlyApproved: z.boolean().default(true),
  skipAlreadySent: z.boolean().default(true)
});

export const icpFitBatchRequestSchema = z.object({
  onlyUnscored: z.boolean().default(true),
  includeInactive: z.boolean().default(false),
  maxLeads: z.number().int().min(1).max(500).default(100)
});

export const analyticsOverviewQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  icpId: z.string().optional(),
  campaignId: z.string().optional()
});

export const leadContextFactsSchema = z.object({
  person: z.object({
    fullName: z.string(),
    title: z.string().optional(),
    email: z.string().nullable(),
    linkedinUrl: z.string().nullable(),
    location: z.string().nullable()
  }),
  company: z.object({
    name: z.string().nullable(),
    domain: z.string().nullable(),
    industry: z.string().nullable(),
    employeeCount: z.number().nullable(),
    location: z.string().nullable()
  }),
  apollo: z.record(z.string(), z.unknown()),
  manualNotes: z.string().nullable()
});

export const leadContextInferenceSchema = z.object({
  summary: z.string(),
  inferredPainHypotheses: z.array(z.string()),
  outreachAngleCandidates: z.array(
    z.object({
      label: z.string(),
      rationale: z.string(),
      evidence: z.array(z.string())
    })
  ),
  confidence: z.number().int().min(0).max(100)
});

export const researchSummarySchema = z.object({
  companySummary: z.string(),
  personSummary: z.string(),
  evidence: z.array(z.string())
});

export const painInferenceSchema = z.object({
  painPoints: z.array(
    z.object({
      label: z.string(),
      explanation: z.string(),
      confidence: z.number().int().min(0).max(100),
      evidence: z.array(z.string())
    })
  )
});

export const outreachAnglesSchema = z.object({
  angles: z.array(
    z.object({
      label: z.string(),
      whyThisPerson: z.string(),
      whyNow: z.string(),
      whyThisOffer: z.string(),
      supportingEvidence: z.array(z.string())
    })
  ).min(2).max(3)
});

export const angleSelectionSchema = z.object({
  selectedLabel: z.string(),
  rationale: z.string(),
  confidence: z.number().int().min(0).max(100)
});

export const draftOutputSchema = z.object({
  subject: z.string(),
  firstLine: z.string(),
  body: z.string(),
  cta: z.string(),
  fullText: z.string(),
  whyThisPerson: z.string(),
  whyNow: z.string(),
  whyThisOffer: z.string(),
  wordCount: z.number().int().min(1)
});

export const validatorOutputSchema = z.object({
  score: z.number().int().min(0).max(100),
  status: z.nativeEnum(LeadStatus),
  flags: z.array(z.string()),
  reasons: z.array(z.string()),
  bannedPhraseHits: z.array(z.string()),
  revisedSubject: z.string(),
  revisedFirstLine: z.string(),
  revisedBody: z.string(),
  revisedCta: z.string(),
  revisedFullText: z.string()
});

export const icpFitScoreOutputSchema = z.object({
  score: z.number().int().min(0).max(100),
  rank: z.nativeEnum(IcpFitRank),
  summary: z.string().min(1),
  positives: z.array(z.string()).max(8),
  risks: z.array(z.string()).max(8),
  recommendedActions: z.array(z.string()).max(5)
});

export const promptManifestSchema = z.record(
  z.nativeEnum(PromptKind),
  z.object({
    version: z.string(),
    description: z.string(),
    filePath: z.string()
  })
);

export const webhookPayloadSchema = z.object({
  event: z.string().optional(),
  event_type: z.string().optional(),
  timestamp: z.string().optional(),
  campaign_id: z.number().int().optional(),
  lead_id: z.number().int().optional(),
  lead_email: z.string().email().optional(),
  email_account_id: z.number().int().optional(),
  reply: z
    .object({
      subject: z.string().optional(),
      body: z.string().optional(),
      received_at: z.string().optional(),
      message_id: z.string().optional()
    })
    .optional(),
  lead: z
    .object({
      email: z.string().email().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      company_name: z.string().optional()
    })
    .optional()
});

export type NormalizedWebhook = {
  eventType: SmartleadEventType;
  rawEventType: string;
  smartleadCampaignId: number | null;
  smartleadLeadId: string | null;
  leadEmail: string | null;
  idempotencyKey: string;
};
