import { NextResponse } from "next/server";

import { analyticsOverviewQuerySchema } from "@/types/domain";
import { analyticsService } from "@/lib/services/analytics-service";
import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";

export async function GET(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = analyticsOverviewQuerySchema.parse({
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
      icpId: searchParams.get("icpId") ?? undefined,
      campaignId: searchParams.get("campaignId") ?? undefined
    });

    const overview = await analyticsService.overview({
      from: parsed.from ? new Date(parsed.from) : undefined,
      to: parsed.to ? new Date(parsed.to) : undefined,
      icpId: parsed.icpId,
      campaignId: parsed.campaignId
    });

    return NextResponse.json({ data: overview });
  } catch (error) {
    return handleRouteError(error);
  }
}
