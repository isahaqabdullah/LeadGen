import { AuditActorType, PromptKind, type IcpFitRank, type Prisma } from "@prisma/client";

import { openaiDraftService } from "@/lib/integrations/openai-draft-service";
import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/lib/services/audit-service";
import { rankFromIcpFitScore } from "@/lib/utils/icp-fit";
import { HttpError } from "@/lib/utils/http";
import { icpFitScoreOutputSchema } from "@/types/domain";

function clampScore(score: number) {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export class IcpFitService {
  async scoreLead(leadId: string, actorUserId?: string | null) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        company: true,
        icp: true,
        contexts: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        suppressions: {
          where: { active: true },
          orderBy: { createdAt: "desc" }
        },
        campaignLeads: {
          include: {
            campaign: true
          },
          orderBy: { createdAt: "desc" },
          take: 5
        }
      }
    });

    if (!lead) throw new HttpError(404, "Lead not found");
    if (!lead.icp) throw new HttpError(400, "Lead must be linked to an ICP before it can be scored");

    const latestContext = lead.contexts[0];
    const payload = {
      lead: {
        fullName: lead.fullName,
        title: lead.title,
        workEmail: lead.workEmail,
        linkedinUrl: lead.linkedinUrl,
        location: lead.location,
        status: lead.status,
        rawApolloData: lead.rawApolloData
      },
      company: {
        name: lead.companyName ?? lead.company?.name ?? null,
        domain: lead.companyDomain ?? lead.company?.domain ?? null,
        location: lead.company?.location ?? null,
        industry: lead.company?.industry ?? null,
        employeeCount: lead.company?.employeeCount ?? null,
        rawApolloData: lead.company?.rawApolloData ?? null
      },
      icp: {
        name: lead.icp.name,
        description: lead.icp.description,
        industries: lead.icp.industries,
        personLocations: lead.icp.personLocations,
        companyLocations: lead.icp.companyLocations,
        employeeCountRanges: lead.icp.employeeCountRanges,
        seniorities: lead.icp.seniorities,
        titles: lead.icp.titles,
        keywords: lead.icp.keywords,
        exclusions: lead.icp.exclusions
      },
      priorResearch: latestContext
        ? {
            facts: latestContext.sourceFactsJson,
            inference: latestContext.inferenceJson,
            contextQualityScore: latestContext.contextQualityScore
          }
        : null,
      outboundHistory: {
        activeSuppressions: lead.suppressions.map((suppression) => ({
          reason: suppression.reason,
          notes: suppression.notes
        })),
        campaigns: lead.campaignLeads.map((campaignLead) => ({
          campaignName: campaignLead.campaign.name,
          status: campaignLead.status
        }))
      }
    };

    const result = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.ICP_FIT_SCORE,
      schemaName: "icp_fit_score",
      schema: icpFitScoreOutputSchema,
      model: "gpt-5.4-mini",
      payload,
      additionalInstructions:
        "Use a 0-100 score. 85-100 is EXCELLENT, 70-84 STRONG, 50-69 MODERATE, 30-49 WEAK, below 30 POOR. The numeric score is the source of truth."
    });

    const score = clampScore(result.parsed.score);
    const rank = rankFromIcpFitScore(score) as IcpFitRank;

    const icpScore = await prisma.icpFitScore.create({
      data: {
        leadId,
        icpId: lead.icpId,
        score,
        rank,
        summary: result.parsed.summary,
        positives: result.parsed.positives,
        risks: result.parsed.risks,
        recommendedActions: result.parsed.recommendedActions,
        aiModel: result.model,
        promptVersionId: result.promptVersionId,
        rawResponseJson: {
          parsed: result.parsed,
          payload
        } as Prisma.InputJsonValue
      }
    });

    await auditService.log({
      actorType: actorUserId ? AuditActorType.USER : AuditActorType.SYSTEM,
      actorUserId: actorUserId ?? null,
      action: "lead.icp_fit_scored",
      entityType: "Lead",
      entityId: leadId,
      metadataJson: {
        score,
        rank,
        icpId: lead.icpId,
        icpFitScoreId: icpScore.id
      }
    });

    return icpScore;
  }
}

export const icpFitService = new IcpFitService();
