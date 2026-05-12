import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { auth } from "@/auth";

export async function requireApiAdmin() {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return session;
}

export function handleRouteError(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Invalid request",
        details: error.flatten()
      },
      { status: 400 }
    );
  }

  if (error instanceof Error && "status" in error) {
    const routeError = error as Error & { status?: number; details?: unknown };
    return NextResponse.json(
      {
        error: routeError.message,
        details: routeError.details
      },
      { status: routeError.status ?? 500 }
    );
  }

  return NextResponse.json(
    {
      error: error instanceof Error ? error.message : "Unexpected server error"
    },
    { status: 500 }
  );
}
