import { NextResponse } from "next/server";

import { requireApiAdmin, handleRouteError } from "@/lib/auth/api";
import { icpService } from "@/lib/services/icp-service";

export async function GET() {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const icps = await icpService.list();
    return NextResponse.json({ data: icps });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body = await request.json();
    const icp = await icpService.create(body);
    return NextResponse.json({ data: icp }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
