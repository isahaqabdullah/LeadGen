"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Campaign, Draft, Lead } from "@prisma/client";

import { Button, Panel } from "@/components/ui-kit";

export function LeadDetailActions({
  lead,
  activeDraft,
  campaigns
}: {
  lead: Lead;
  activeDraft?: Draft;
  campaigns: Campaign[];
}) {
  const router = useRouter();
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function readErrorMessage(response: Response) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (response.status === 429) {
      return payload?.error || "OpenAI returned 429. Check project credits, billing, and rate limits, then try again.";
    }
    return payload?.error || "Action failed. Refresh and try again.";
  }

  async function runAction(action: string, request: () => Promise<Response>) {
    setActionError(null);
    setPendingAction(action);
    try {
      const response = await request();
      if (!response.ok) {
        setActionError(await readErrorMessage(response));
        return;
      }
      router.refresh();
    } finally {
      setPendingAction(null);
    }
  }

  async function deleteLead() {
    const confirmed = window.confirm(
      `Delete ${lead.fullName}? This removes the local lead, drafts, research context, ICP scores, and campaign history from this app. It does not remove anything already sent in Smartlead.`
    );
    if (!confirmed) return;

    setActionError(null);
    setPendingAction("delete");
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "DELETE"
      });
      if (!response.ok) {
        setActionError(await readErrorMessage(response));
        return;
      }
      router.push("/leads");
      router.refresh();
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <Panel className="space-y-4">
      <h2 className="font-display text-2xl">Lead actions</h2>
      <textarea
        className="min-h-24 w-full rounded-3xl border border-border bg-white px-4 py-3 outline-none focus:border-ink"
        placeholder="Manual company notes for research runs"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
      />
      {actionError ? <p className="rounded-2xl bg-rose-100 px-4 py-3 text-sm text-rose-700">{actionError}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Button
          variant="secondary"
          disabled={pendingAction !== null}
          onClick={() =>
            runAction("icp-score", () =>
              fetch(`/api/leads/${lead.id}/icp-score`, {
                method: "POST"
              })
            )
          }
        >
          {pendingAction === "icp-score" ? "Scoring ICP fit..." : "Check ICP fit"}
        </Button>
        <Button
          variant="secondary"
          disabled={pendingAction !== null}
          onClick={() =>
            runAction("research", () =>
              fetch(`/api/leads/${lead.id}/research`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ manualCompanyNotes: notes || undefined })
              })
            )
          }
        >
          {pendingAction === "research" ? "Queueing research..." : "Research"}
        </Button>
        <Button
          disabled={pendingAction !== null}
          onClick={() =>
            runAction("draft", () =>
              fetch(`/api/leads/${lead.id}/draft`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({})
              })
            )
          }
        >
          {pendingAction === "draft" ? "Queueing draft..." : "Generate draft"}
        </Button>
        <Button
          variant="ghost"
          disabled={pendingAction !== null}
          onClick={() =>
            runAction("regenerate", () =>
              fetch(`/api/leads/${lead.id}/regenerate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ escalation: true })
              })
            )
          }
        >
          {pendingAction === "regenerate" ? "Queueing regenerate..." : "Regenerate"}
        </Button>
        <Button
          variant="secondary"
          disabled={!activeDraft || pendingAction !== null}
          onClick={() =>
            runAction("approve", () =>
              fetch(`/api/leads/${lead.id}/approve`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ draftId: activeDraft?.id })
              })
            )
          }
        >
          {pendingAction === "approve" ? "Approving..." : "Approve"}
        </Button>
        <Button
          variant="danger"
          disabled={pendingAction !== null}
          onClick={() =>
            runAction("suppress", () =>
              fetch(`/api/leads/${lead.id}/suppress`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ notes })
              })
            )
          }
        >
          {pendingAction === "suppress" ? "Suppressing..." : "Suppress"}
        </Button>
        <Button variant="danger" disabled={pendingAction !== null} onClick={() => void deleteLead()}>
          {pendingAction === "delete" ? "Deleting..." : "Delete lead"}
        </Button>
        <div className="flex gap-2">
          <select
            className="h-11 flex-1 rounded-2xl border border-border bg-white px-4"
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
          >
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name}
              </option>
            ))}
          </select>
          <Button
            disabled={!campaignId || pendingAction !== null}
            onClick={() =>
              runAction("push", () =>
                fetch(`/api/campaigns/${campaignId}/push-leads`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ leadIds: [lead.id] })
                })
              )
            }
          >
            {pendingAction === "push" ? "Queueing push..." : "Push"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
