import { AuditActorType, LeadStatus, PromptKind, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { openaiDraftService } from "@/lib/integrations/openai-draft-service";
import { auditService } from "@/lib/services/audit-service";
import { leadScoringService } from "@/lib/services/lead-scoring-service";
import { outreachAnglesSchema, painInferenceSchema, researchSummarySchema } from "@/types/domain";
import { HttpError } from "@/lib/utils/http";

function objectValue(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export class ResearchService {
  async buildContext(leadId: string, manualCompanyNotes?: string) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        company: true
      }
    });

    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }

    const apollo = objectValue(lead.rawApolloData);
    const apolloCsvSignals = objectValue(apollo.apolloCsvSignals);
    const apolloContact = objectValue(apolloCsvSignals.contact);
    const apolloCompany = objectValue(apolloCsvSignals.company);
    const apolloEngagement = objectValue(apolloCsvSignals.engagement);

    const facts = {
      person: {
        fullName: lead.fullName,
        title: lead.title,
        email: lead.workEmail,
        linkedinUrl: lead.linkedinUrl,
        location: lead.location,
        seniority: apolloContact.seniority ?? null,
        departments: apolloContact.departments ?? [],
        subDepartments: apolloContact.subDepartments ?? [],
        emailStatus: apolloContact.emailStatus ?? null,
        emailConfidence: apolloContact.emailConfidence ?? null,
        emailLastVerifiedAt: apolloContact.emailLastVerifiedAt ?? null
      },
      company: {
        name: lead.company?.name ?? lead.companyName,
        domain: lead.company?.domain ?? lead.companyDomain,
        industry: lead.company?.industry ?? null,
        employeeCount: lead.company?.employeeCount ?? null,
        location: lead.company?.location ?? null,
        keywords: apolloCompany.keywords ?? [],
        technologies: apolloCompany.technologies ?? [],
        annualRevenue: apolloCompany.annualRevenue ?? null,
        totalFunding: apolloCompany.totalFunding ?? null,
        latestFunding: apolloCompany.latestFunding ?? null,
        latestFundingAmount: apolloCompany.latestFundingAmount ?? null,
        lastRaisedAt: apolloCompany.lastRaisedAt ?? null,
        subsidiaryOf: apolloCompany.subsidiaryOf ?? null
      },
      engagement: {
        stage: apolloContact.stage ?? null,
        lists: apolloContact.lists ?? null,
        lastContacted: apolloContact.lastContacted ?? null,
        emailSent: apolloEngagement.emailSent ?? null,
        emailOpen: apolloEngagement.emailOpen ?? null,
        emailBounced: apolloEngagement.emailBounced ?? null,
        replied: apolloEngagement.replied ?? null,
        demoed: apolloEngagement.demoed ?? null,
        doNotCall: apolloEngagement.doNotCall ?? null
      },
      apollo,
      manualNotes: manualCompanyNotes ?? null
    };

    const qualityScore = leadScoringService.scoreContextQuality({
      person: facts.person,
      company: facts.company,
      manualNotes: facts.manualNotes
    });

    const researchResult = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.RESEARCH,
      schemaName: "lead_research_summary",
      schema: researchSummarySchema,
      payload: facts
    });

    const painResult = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.PAIN_INFERENCE,
      schemaName: "lead_pain_inference",
      schema: painInferenceSchema,
      payload: {
        facts,
        summary: researchResult.parsed
      }
    });

    const angleResult = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.ANGLE_GENERATION,
      schemaName: "lead_outreach_angles",
      schema: outreachAnglesSchema,
      payload: {
        facts,
        summary: researchResult.parsed,
        painPoints: painResult.parsed
      }
    });

    const leadContext = await prisma.leadContext.create({
      data: {
        leadId,
        sourceFactsJson: facts as Prisma.InputJsonValue,
        inferenceJson: {
          summary: researchResult.parsed,
          inferredPainHypotheses: painResult.parsed.painPoints,
          outreachAngleCandidates: angleResult.parsed.angles,
          confidence: qualityScore
        } as Prisma.InputJsonValue,
        sourceFingerprint: JSON.stringify({
          apolloPersonId: lead.apolloPersonId,
          updatedAt: lead.updatedAt.toISOString(),
          manualCompanyNotes
        }),
        manualCompanyNotes,
        researchPromptVersionId: researchResult.promptVersionId,
        contextQualityScore: qualityScore
      }
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: {
        status: LeadStatus.RESEARCHED
      }
    });

    await auditService.log({
      actorType: AuditActorType.SYSTEM,
      action: "lead.researched",
      entityType: "Lead",
      entityId: leadId,
      metadataJson: {
        leadContextId: leadContext.id
      }
    });

    return prisma.leadContext.findUnique({
      where: { id: leadContext.id }
    });
  }

  async getOrBuildLatestContext(leadId: string, manualCompanyNotes?: string) {
    const latestContext = await prisma.leadContext.findFirst({
      where: { leadId },
      orderBy: { createdAt: "desc" }
    });

    if (latestContext && !manualCompanyNotes) {
      return latestContext;
    }

    return this.buildContext(leadId, manualCompanyNotes);
  }
}

export const researchService = new ResearchService();
