import { prisma } from "@/lib/db/prisma";
import { LeadsTable } from "@/components/leads-table";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const [leads, icps] = await Promise.all([
    prisma.lead.findMany({
      include: {
        company: true,
        drafts: {
          orderBy: { createdAt: "desc" },
          take: 2
        },
        contexts: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        icpFitScores: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        suppressions: {
          where: { active: true }
        },
        campaignLeads: {
          include: {
            campaign: true
          }
        },
        icp: true
      },
      orderBy: {
        updatedAt: "desc"
      }
    }),
    prisma.iCP.findMany({
      orderBy: { updatedAt: "desc" }
    })
  ]);

  return <LeadsTable leads={leads} icps={icps} />;
}
