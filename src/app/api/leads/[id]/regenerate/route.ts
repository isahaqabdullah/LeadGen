import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { enqueueLeadDraftJob } from "@/lib/queue";
import { leadDraftRequestSchema } from "@/types/domain";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = leadDraftRequestSchema.partial().parse(await request.json());
    const job = await enqueueLeadDraftJob({
      leadId: id,
      escalation: body.escalation ?? true,
      targetWordCount: body.targetWordCount ?? 90
    });

    return NextResponse.json({ data: { jobId: job.id } }, { status: 202 });
  } catch (error) {
    return handleRouteError(error);
  }
}
