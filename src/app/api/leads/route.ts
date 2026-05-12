import { NextResponse } from "next/server";
import { LeadStatus } from "@prisma/client";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { leadService } from "@/lib/services/lead-service";

export async function GET(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const search = searchParams.get("search");
    const status = statusParam && statusParam in LeadStatus ? (statusParam as LeadStatus) : null;

    const leads = await leadService.list({ search, status });
    return NextResponse.json({ data: leads });
  } catch (error) {
    return handleRouteError(error);
  }
}
