import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { enqueueLeadDraftJob } from "@/lib/queue";
import { draftService } from "@/lib/services/draft-service";
import { leadDraftEditSchema, leadDraftRequestSchema } from "@/types/domain";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = leadDraftRequestSchema.parse(await request.json());
    const job = await enqueueLeadDraftJob({
      leadId: id,
      escalation: body.escalation,
      targetWordCount: body.targetWordCount
    });

    return NextResponse.json({ data: { jobId: job.id } }, { status: 202 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = leadDraftEditSchema.parse(await request.json());
    const draft = await draftService.updateActiveDraft(id, body, session.user.id);

    return NextResponse.json({ data: draft });
  } catch (error) {
    return handleRouteError(error);
  }
}
