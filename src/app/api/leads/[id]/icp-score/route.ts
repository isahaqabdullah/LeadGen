import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { icpFitService } from "@/lib/services/icp-fit-service";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const score = await icpFitService.scoreLead(id, session.user.id);
    return NextResponse.json({ data: score });
  } catch (error) {
    return handleRouteError(error);
  }
}
