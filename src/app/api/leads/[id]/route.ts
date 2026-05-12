import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { leadService } from "@/lib/services/lead-service";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const lead = await leadService.getById(id);
    return NextResponse.json({ data: lead });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const deletedLead = await leadService.deleteLead(id, session.user.id);
    return NextResponse.json({ data: deletedLead });
  } catch (error) {
    return handleRouteError(error);
  }
}
