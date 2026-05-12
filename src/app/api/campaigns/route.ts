import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { campaignService } from "@/lib/services/campaign-service";

export async function GET() {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const campaigns = await campaignService.syncCampaigns();
    return NextResponse.json({ data: campaigns });
  } catch (error) {
    return handleRouteError(error);
  }
}
