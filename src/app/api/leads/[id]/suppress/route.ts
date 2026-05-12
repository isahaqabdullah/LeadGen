import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { leadService } from "@/lib/services/lead-service";
import { leadSuppressRequestSchema } from "@/types/domain";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = leadSuppressRequestSchema.parse(await request.json());
    const lead = await leadService.suppressLead(id, {
      reason: body.reason,
      notes: body.notes,
      createdByUserId: session.user.id
    });
    return NextResponse.json({ data: lead });
  } catch (error) {
    return handleRouteError(error);
  }
}
