import { prisma } from "@/lib/db/prisma";
import { CampaignsPanel } from "@/components/campaigns-panel";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const campaigns = await prisma.campaign.findMany({
    orderBy: {
      name: "asc"
    }
  });

  return <CampaignsPanel campaigns={campaigns} />;
}
