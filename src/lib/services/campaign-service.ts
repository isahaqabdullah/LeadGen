import { AuditActorType, CampaignLeadStatus, LeadStatus, type Prisma } from "@prisma/client";
import { startOfDay } from "date-fns";

import { prisma } from "@/lib/db/prisma";
import { smartleadService } from "@/lib/integrations/smartlead-service";
import { auditService } from "@/lib/services/audit-service";
import { HttpError } from "@/lib/utils/http";

type PushInput = {
  sendBatchId?: string;
  leadIds: string[];
  sourceImportId?: string;
  icpId?: string;
  maxLeads: number;
  minValidationScore: number;
  onlyApproved: boolean;
  skipAlreadySent: boolean;
};

const alreadySentStatuses = new Set<CampaignLeadStatus>([
  CampaignLeadStatus.PUSHED,
  CampaignLeadStatus.OPENED,
  CampaignLeadStatus.REPLIED,
  CampaignLeadStatus.BOUNCED,
  CampaignLeadStatus.UNSUBSCRIBED
]);

export class CampaignService {
  async syncCampaigns() {
    const remoteCampaigns = await smartleadService.getCampaigns();
    const existing = await prisma.campaign.findMany();
    const existingBySmartleadId = new Map(existing.map((campaign) => [campaign.smartleadCampaignId, campaign]));

    for (const remote of remoteCampaigns) {
      if (typeof remote.id !== "number" || typeof remote.name !== "string" || typeof remote.status !== "string") {
        continue;
      }

      const matched = existingBySmartleadId.get(remote.id);
      await prisma.campaign.upsert({
        where: {
          smartleadCampaignId: remote.id
        },
        update: {
          name: remote.name,
          status: remote.status,
          dailyCap:
            matched?.dailyCap ??
            (typeof remote.max_leads_per_day === "number" ? Math.max(1, remote.max_leads_per_day) : 50),
          metadataJson: remote as Prisma.InputJsonValue,
          lastSyncedAt: new Date()
        },
        create: {
          smartleadCampaignId: remote.id,
          name: remote.name,
          status: remote.status,
          dailyCap: typeof remote.max_leads_per_day === "number" ? Math.max(1, remote.max_leads_per_day) : 50,
          metadataJson: remote as Prisma.InputJsonValue,
          lastSyncedAt: new Date()
        }
      });
    }

    return prisma.campaign.findMany({
      orderBy: {
        name: "asc"
      }
    });
  }

  async processPush(campaignId: string, input: PushInput) {
    if (input.sendBatchId) {
      await prisma.sendBatch.update({
        where: { id: input.sendBatchId },
        data: { status: "RUNNING" }
      });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId }
    });

    if (!campaign) {
      throw new HttpError(404, "Campaign not found");
    }

    const leadWhere: Prisma.LeadWhereInput =
      input.leadIds.length > 0
        ? {
            id: { in: input.leadIds }
          }
        : {
            status: input.onlyApproved ? LeadStatus.APPROVED : undefined,
            icpId: input.icpId,
            sourceImportId: input.sourceImportId
          };

    const leads = await prisma.lead.findMany({
      where: leadWhere,
      include: {
        drafts: {
          where: {
            decision: "ACTIVE" as never,
            validationScore: {
              gte: input.minValidationScore
            }
          },
          orderBy: { createdAt: "desc" },
          take: 1
        },
        suppressions: {
          where: { active: true }
        },
        campaignLeads: {
          where: { campaignId }
        }
      },
      take: input.leadIds.length > 0 ? undefined : Math.min(1000, Math.max(input.maxLeads * 4, input.maxLeads)),
      orderBy: {
        updatedAt: "desc"
      }
    });

    const pushedToday = await prisma.campaignLead.count({
      where: {
        campaignId,
        status: CampaignLeadStatus.PUSHED,
        pushedAt: {
          gte: startOfDay(new Date())
        }
      }
    });

    const remaining = Math.max(0, campaign.dailyCap - pushedToday);
    const eligibility = leads.map((lead) => {
      const previouslySent = lead.campaignLeads.some((campaignLead) => alreadySentStatuses.has(campaignLead.status));
      const reason =
        input.onlyApproved && lead.status !== LeadStatus.APPROVED
          ? "lead_not_approved"
          : lead.suppressions.length > 0
            ? "lead_suppressed"
            : !lead.workEmail
              ? "missing_work_email"
              : lead.drafts.length === 0
                ? "missing_active_draft_or_score_below_threshold"
                : input.skipAlreadySent && previouslySent
                  ? "already_sent_to_campaign"
                  : null;

      return {
        lead,
        reason
      };
    });

    const eligible = eligibility.filter((item) => !item.reason).map((item) => item.lead).slice(0, input.maxLeads);
    const overBatchLimit = eligibility.filter((item) => !item.reason).map((item) => item.lead).slice(input.maxLeads);
    const toPush = eligible.slice(0, remaining);
    const overCap = eligible.slice(remaining);
    const ineligible = [
      ...eligibility.filter((item) => item.reason),
      ...overBatchLimit.map((lead) => ({ lead, reason: "batch_max_leads_reached" })),
      ...overCap.map((lead) => ({ lead, reason: "campaign_daily_cap_reached" }))
    ];

    for (const { lead, reason } of ineligible) {
      await prisma.campaignLead.upsert({
        where: {
          campaignId_leadId: {
            campaignId,
            leadId: lead.id
          }
        },
        update: {
          status: CampaignLeadStatus.SKIPPED,
          sendBatchId: input.sendBatchId,
          responseJson: {
            reason
          } as Prisma.InputJsonValue
        },
        create: {
          campaignId,
          leadId: lead.id,
          status: CampaignLeadStatus.SKIPPED,
          sendBatchId: input.sendBatchId,
          responseJson: {
            reason
          } as Prisma.InputJsonValue
        }
      });
    }

    if (toPush.length === 0) {
      if (input.sendBatchId) {
        await prisma.sendBatch.update({
          where: { id: input.sendBatchId },
          data: {
            status: "COMPLETED",
            pushedCount: 0,
            skippedCount: leads.length,
            completedAt: new Date()
          }
        });
      }
      return {
        pushed: 0,
        skipped: leads.length
      };
    }

    const payload = toPush.map((lead) => ({
      email: lead.workEmail as string,
      first_name: lead.firstName ?? undefined,
      last_name: lead.lastName ?? undefined,
      company_name: lead.companyName ?? undefined,
      location: lead.location ?? undefined,
      linkedin_profile: lead.linkedinUrl ?? undefined,
      company_url: lead.companyDomain ? `https://${lead.companyDomain}` : undefined,
      custom_fields: {
        job_title: lead.title ?? "",
        company_domain: lead.companyDomain ?? "",
        angle: lead.drafts[0]?.angle ?? "",
        subject: lead.drafts[0]?.subject ?? ""
      }
    }));

    const response = await smartleadService.addLeadsToCampaign(campaign.smartleadCampaignId, payload);

    for (const [index, lead] of toPush.entries()) {
      const smartleadLeadId = response.lead_ids?.[index];

      await prisma.campaignLead.upsert({
        where: {
          campaignId_leadId: {
            campaignId,
            leadId: lead.id
          }
        },
        update: {
          status: CampaignLeadStatus.PUSHED,
          smartleadLeadId: smartleadLeadId ? String(smartleadLeadId) : null,
          responseJson: response as Prisma.InputJsonValue,
          sendBatchId: input.sendBatchId,
          pushedAt: new Date()
        },
        create: {
          campaignId,
          leadId: lead.id,
          status: CampaignLeadStatus.PUSHED,
          smartleadLeadId: smartleadLeadId ? String(smartleadLeadId) : null,
          sendBatchId: input.sendBatchId,
          responseJson: response as Prisma.InputJsonValue,
          pushedAt: new Date()
        }
      });

      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.PUSHED_TO_SMARTLEAD
        }
      });
    }

    await auditService.log({
      actorType: AuditActorType.SYSTEM,
      action: "campaign.push.completed",
      entityType: "Campaign",
      entityId: campaignId,
      metadataJson: {
        pushedLeadIds: toPush.map((lead) => lead.id),
        skippedLeadIds: ineligible.map((item) => item.lead.id),
        sendBatchId: input.sendBatchId
      }
    });

    if (input.sendBatchId) {
      await prisma.sendBatch.update({
        where: { id: input.sendBatchId },
        data: {
          status: "COMPLETED",
          pushedCount: toPush.length,
          skippedCount: leads.length - toPush.length,
          completedAt: new Date()
        }
      });
    }

    return {
      pushed: toPush.length,
      skipped: leads.length - toPush.length
    };
  }
}

export const campaignService = new CampaignService();
