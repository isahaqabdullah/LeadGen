import { ReviewQueue } from "@/components/review-queue";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const [leads, campaigns, imports, icps, sendBatches] = await Promise.all([
    prisma.lead.findMany({
      where: {
        drafts: {
          some: {
            decision: "ACTIVE"
          }
        }
      },
      include: {
        icp: true,
        sourceImport: true,
        contexts: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        drafts: {
          where: { decision: "ACTIVE" },
          include: {
            validation: true
          },
          orderBy: { createdAt: "desc" },
          take: 1
        },
        suppressions: {
          where: { active: true }
        },
        campaignLeads: {
          include: {
            campaign: true
          },
          orderBy: { updatedAt: "desc" }
        }
      },
      orderBy: {
        updatedAt: "desc"
      },
      take: 200
    }),
    prisma.campaign.findMany({
      orderBy: { name: "asc" }
    }),
    prisma.leadSourceImport.findMany({
      orderBy: { createdAt: "desc" },
      take: 30
    }),
    prisma.iCP.findMany({
      orderBy: { updatedAt: "desc" }
    }),
    prisma.sendBatch.findMany({
      include: {
        campaign: true
      },
      orderBy: {
        createdAt: "desc"
      },
      take: 10
    })
  ]);

  return <ReviewQueue campaigns={campaigns} icps={icps} imports={imports} leads={leads} sendBatches={sendBatches} />;
}
