import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { icpService } from "@/lib/services/icp-service";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = await request.json();
    const icp = await icpService.update(id, body);

    return NextResponse.json({ data: icp });
  } catch (error) {
    return handleRouteError(error);
  }
}
