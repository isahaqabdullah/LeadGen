import { Panel, SectionHeading } from "@/components/ui-kit";

type AnalyticsOverviewProps = {
  totals: {
    totalLeadsImported: number;
    draftsGenerated: number;
    approvals: number;
    pushedToSmartlead: number;
    opens: number;
    replies: number;
    bounces: number;
    unsubscribes: number;
    skipped: number;
    sendBatches: number;
    suppressionCount: number;
  };
  byIcp: Array<{ id: string; name: string; leadCount: number }>;
  byCampaign: Array<{ id: string; name: string; pushedLeadCount: number }>;
  byAngle: Array<{ angle: string; count: number }>;
};

export function AnalyticsOverview({ totals, byIcp, byCampaign, byAngle }: AnalyticsOverviewProps) {
  return (
    <div className="space-y-6">
      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Performance"
          title="Outbound analytics"
          description="Track sourcing, drafting, approvals, pushes, and downstream Smartlead outcomes across the outbound funnel."
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            ["Leads imported", totals.totalLeadsImported],
            ["Drafts generated", totals.draftsGenerated],
            ["Approvals", totals.approvals],
            ["Pushed", totals.pushedToSmartlead],
            ["Opens", totals.opens],
            ["Replies", totals.replies],
            ["Bounces", totals.bounces],
            ["Unsubscribes", totals.unsubscribes],
            ["Skipped sends", totals.skipped],
            ["Send batches", totals.sendBatches],
            ["Suppressions", totals.suppressionCount]
          ].map(([label, value]) => (
            <div className="rounded-[24px] bg-ink px-5 py-4 text-white" key={label}>
              <p className="text-xs uppercase tracking-[0.18em] text-white/65">{label}</p>
              <p className="mt-3 font-display text-4xl">{value}</p>
            </div>
          ))}
        </div>
      </Panel>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="space-y-4">
          <h3 className="text-lg font-semibold">By ICP</h3>
          <div className="space-y-3">
            {byIcp.map((item) => (
              <div className="flex items-center justify-between rounded-2xl bg-sand/70 px-4 py-3" key={item.id}>
                <span>{item.name}</span>
                <span className="font-semibold">{item.leadCount}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="space-y-4">
          <h3 className="text-lg font-semibold">By campaign</h3>
          <div className="space-y-3">
            {byCampaign.map((item) => (
              <div className="flex items-center justify-between rounded-2xl bg-sand/70 px-4 py-3" key={item.id}>
                <span>{item.name}</span>
                <span className="font-semibold">{item.pushedLeadCount}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="space-y-4">
          <h3 className="text-lg font-semibold">By angle</h3>
          <div className="space-y-3">
            {byAngle.map((item) => (
              <div className="flex items-center justify-between rounded-2xl bg-sand/70 px-4 py-3" key={item.angle}>
                <span>{item.angle}</span>
                <span className="font-semibold">{item.count}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
