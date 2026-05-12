import { LeadStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { prisma } from "@/lib/db/prisma";
import { enqueueIcpFitScoreJob } from "@/lib/queue";
import { icpFitBatchRequestSchema } from "@/types/domain";

const inactiveStatuses: LeadStatus[] = [LeadStatus.SUPPRESSED, LeadStatus.UNSUBSCRIBED, LeadStatus.BOUNCED];

export async function POST(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body = icpFitBatchRequestSchema.parse(await request.json().catch(() => ({})));
    const leads = await prisma.lead.findMany({
      where: {
        icpId: {
          not: null
        },
        status: body.includeInactive
          ? undefined
          : {
              notIn: inactiveStatuses
            },
        icpFitScores: body.onlyUnscored
          ? {
              none: {}
            }
          : undefined
      },
      select: {
        id: true
      },
      orderBy: {
        updatedAt: "desc"
      },
      take: body.maxLeads
    });

    const jobs = await Promise.all(
      leads.map((lead) =>
        enqueueIcpFitScoreJob({
          leadId: lead.id,
          actorUserId: session.user.id
        })
      )
    );

    return NextResponse.json(
      {
        data: {
          queuedCount: jobs.length,
          jobIds: jobs.map((job) => job.id),
          onlyUnscored: body.onlyUnscored,
          includeInactive: body.includeInactive,
          maxLeads: body.maxLeads
        }
      },
      { status: 202 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
