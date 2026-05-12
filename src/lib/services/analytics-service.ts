import { LeadStatus } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";

type OverviewFilters = {
  from?: Date;
  to?: Date;
  icpId?: string;
  campaignId?: string;
};

export class AnalyticsService {
  async overview(filters: OverviewFilters) {
    const leadCreatedAt =
      filters.from || filters.to
        ? {
            gte: filters.from,
            lte: filters.to
          }
        : undefined;

    const leadWhere = {
      createdAt: leadCreatedAt,
      icpId: filters.icpId
    };

    const campaignLeadCreatedAt =
      filters.from || filters.to
        ? {
            gte: filters.from,
            lte: filters.to
          }
        : undefined;

    const campaignLeadWhere = {
      createdAt: campaignLeadCreatedAt,
      campaignId: filters.campaignId
    };

    const [
      totalLeadsImported,
      draftsGenerated,
      approvals,
      pushedToSmartlead,
      opens,
      replies,
      bounces,
      unsubscribes,
      skipped,
      sendBatches,
      suppressionCount,
      byIcpRaw,
      byCampaignRaw,
      byAngle
    ] =
      await Promise.all([
        prisma.lead.count({ where: leadWhere }),
        prisma.draft.count({
          where: {
            createdAt: leadCreatedAt
          }
        }),
        prisma.lead.count({
          where: {
            ...leadWhere,
            status: LeadStatus.APPROVED
          }
        }),
        prisma.campaignLead.count({
          where: {
            ...campaignLeadWhere,
            status: "PUSHED" as never
          }
        }),
        prisma.campaignLead.count({
          where: {
            ...campaignLeadWhere,
            status: "OPENED" as never
          }
        }),
        prisma.lead.count({
          where: {
            ...leadWhere,
            status: LeadStatus.REPLIED
          }
        }),
        prisma.lead.count({
          where: {
            ...leadWhere,
            status: LeadStatus.BOUNCED
          }
        }),
        prisma.lead.count({
          where: {
            ...leadWhere,
            status: LeadStatus.UNSUBSCRIBED
          }
        }),
        prisma.campaignLead.count({
          where: {
            ...campaignLeadWhere,
            status: "SKIPPED" as never
          }
        }),
        prisma.sendBatch.count({
          where: {
            createdAt: leadCreatedAt,
            campaignId: filters.campaignId
          }
        }),
        prisma.suppression.count({
          where: {
            createdAt: leadCreatedAt,
            active: true
          }
        }),
        prisma.lead.groupBy({
          by: ["icpId"],
          where: {
            ...leadWhere,
            icpId: {
              not: null
            }
          },
          _count: {
            icpId: true
          }
        }),
        prisma.campaignLead.groupBy({
          by: ["campaignId"],
          where: campaignLeadWhere,
          _count: {
            campaignId: true
          }
        }),
        prisma.draft.groupBy({
          by: ["angle"],
          where: {
            createdAt: leadCreatedAt
          },
          _count: {
            angle: true
          },
          orderBy: {
            _count: {
              angle: "desc"
            }
          }
        })
      ]);

    const [icps, campaigns] = await Promise.all([
      prisma.iCP.findMany({
        where: {
          id: {
            in: byIcpRaw.map((item) => item.icpId).filter((value): value is string => Boolean(value))
          }
        }
      }),
      prisma.campaign.findMany({
        where: {
          id: {
            in: byCampaignRaw.map((item) => item.campaignId).filter((value): value is string => Boolean(value))
          }
        }
      })
    ]);

    const icpNameMap = new Map(icps.map((icp) => [icp.id, icp.name]));
    const campaignNameMap = new Map(campaigns.map((campaign) => [campaign.id, campaign.name]));

    return {
      totals: {
        totalLeadsImported,
        draftsGenerated,
        approvals,
        pushedToSmartlead,
        opens,
        replies,
        bounces,
        unsubscribes,
        skipped,
        sendBatches,
        suppressionCount
      },
      byIcp: byIcpRaw.map((item) => ({
        id: item.icpId as string,
        name: icpNameMap.get(item.icpId as string) ?? "Unknown ICP",
        leadCount: item._count.icpId
      })),
      byCampaign: byCampaignRaw.map((item) => ({
        id: item.campaignId,
        name: campaignNameMap.get(item.campaignId) ?? "Unknown Campaign",
        pushedLeadCount: item._count.campaignId
      })),
      byAngle: byAngle.map((angle) => ({
        angle: angle.angle,
        count: angle._count.angle
      }))
    };
  }
}

export const analyticsService = new AnalyticsService();
