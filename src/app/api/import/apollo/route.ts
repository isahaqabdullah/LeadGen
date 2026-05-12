import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { prisma } from "@/lib/db/prisma";
import { enqueueApolloImportJob } from "@/lib/queue";
import { leadService } from "@/lib/services/lead-service";
import { apolloImportRequestSchema } from "@/types/domain";

export async function POST(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body = apolloImportRequestSchema.parse(await request.json());
    const icp = await prisma.iCP.findUnique({
      where: { id: body.icpId }
    });

    if (!icp) {
      return NextResponse.json({ error: "ICP not found" }, { status: 404 });
    }

    const importRecord = await leadService.createApolloImport(icp, body);
    const job = await enqueueApolloImportJob({
      importId: importRecord.id,
      pages: body.pages,
      perPage: body.perPage,
      manualCompanyNotes: body.manualCompanyNotes,
      revealPhoneNumber: body.revealPhoneNumber,
      revealPersonalEmails: body.revealPersonalEmails
    });

    return NextResponse.json(
      {
        data: {
          importId: importRecord.id,
          jobId: job.id
        }
      },
      { status: 202 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
