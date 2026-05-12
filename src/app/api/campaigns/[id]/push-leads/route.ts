import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { prisma } from "@/lib/db/prisma";
import { enqueueSmartleadPushJob } from "@/lib/queue";
import { pushLeadsRequestSchema } from "@/types/domain";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = pushLeadsRequestSchema.parse(await request.json());
    const sendBatch = await prisma.sendBatch.create({
      data: {
        campaignId: id,
        createdByUserId: session.user.id,
        maxLeads: body.maxLeads,
        qualityThreshold: body.minValidationScore,
        filtersJson: {
          sourceImportId: body.sourceImportId,
          icpId: body.icpId,
          maxLeads: body.maxLeads,
          minValidationScore: body.minValidationScore,
          onlyApproved: body.onlyApproved,
          skipAlreadySent: body.skipAlreadySent
        },
        selectedLeadIdsJson: body.leadIds,
        queuedCount: body.leadIds.length
      }
    });
    const job = await enqueueSmartleadPushJob({
      campaignId: id,
      sendBatchId: sendBatch.id,
      leadIds: body.leadIds,
      sourceImportId: body.sourceImportId,
      icpId: body.icpId,
      maxLeads: body.maxLeads,
      minValidationScore: body.minValidationScore,
      onlyApproved: body.onlyApproved,
      skipAlreadySent: body.skipAlreadySent
    });

    return NextResponse.json({ data: { jobId: job.id, sendBatchId: sendBatch.id } }, { status: 202 });
  } catch (error) {
    return handleRouteError(error);
  }
}
