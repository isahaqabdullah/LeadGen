"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Campaign } from "@prisma/client";

import { Button, Panel, SectionHeading, StatusPill } from "@/components/ui-kit";

export function CampaignsPanel({ campaigns }: { campaigns: Campaign[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="space-y-6">
      <Panel className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <SectionHeading
          eyebrow="Smartlead"
          title="Campaign sync"
          description="Campaigns are read from Smartlead and stored locally with a separate internal daily cap."
        />
        <Button
          disabled={pending}
          onClick={async () => {
            setPending(true);
            await fetch("/api/campaigns");
            setPending(false);
            router.refresh();
          }}
        >
          {pending ? "Syncing..." : "Sync campaigns"}
        </Button>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        {campaigns.map((campaign) => (
          <Panel className="space-y-3" key={campaign.id}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-semibold">{campaign.name}</h3>
                <p className="text-sm text-ink/65">Smartlead ID {campaign.smartleadCampaignId}</p>
              </div>
              <StatusPill label={campaign.status} tone="info" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm text-ink/70">
              <div className="rounded-2xl bg-sand/70 p-3">
                <p className="font-semibold text-ink">Local daily cap</p>
                <p>{campaign.dailyCap}</p>
              </div>
              <div className="rounded-2xl bg-sand/70 p-3">
                <p className="font-semibold text-ink">Last synced</p>
                <p>{campaign.lastSyncedAt ? new Date(campaign.lastSyncedAt).toLocaleString() : "Never"}</p>
              </div>
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
