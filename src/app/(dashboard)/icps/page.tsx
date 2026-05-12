import { prisma } from "@/lib/db/prisma";
import { IcpManager } from "@/components/icp-manager";

export const dynamic = "force-dynamic";

export default async function IcpsPage() {
  const icps = await prisma.iCP.findMany({
    orderBy: {
      updatedAt: "desc"
    }
  });

  return <IcpManager icps={icps} />;
}
