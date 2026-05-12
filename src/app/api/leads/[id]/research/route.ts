import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { enqueueLeadResearchJob } from "@/lib/queue";
import { leadResearchRequestSchema } from "@/types/domain";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = leadResearchRequestSchema.parse(await request.json());
    const job = await enqueueLeadResearchJob({
      leadId: id,
      manualCompanyNotes: body.manualCompanyNotes
    });

    return NextResponse.json(
      {
        data: {
          jobId: job.id
        }
      },
      { status: 202 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
