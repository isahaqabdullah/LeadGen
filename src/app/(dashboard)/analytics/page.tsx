import { analyticsService } from "@/lib/services/analytics-service";
import { AnalyticsOverview } from "@/components/analytics-overview";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const overview = await analyticsService.overview({});

  return <AnalyticsOverview {...overview} />;
}
