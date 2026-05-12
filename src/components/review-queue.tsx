"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCcw, Save, Send } from "lucide-react";
import type {
  Campaign,
  CampaignLead,
  Draft,
  DraftValidation,
  ICP,
  Lead,
  LeadContext,
  LeadSourceImport,
  Suppression
} from "@prisma/client";

import { Button, Panel, SectionHeading, StatusPill } from "@/components/ui-kit";

type ReviewLead = Lead & {
  icp: ICP | null;
  sourceImport: LeadSourceImport | null;
  contexts: LeadContext[];
  drafts: (Draft & { validation: DraftValidation | null })[];
  suppressions: Suppression[];
  campaignLeads: (CampaignLead & { campaign: Campaign })[];
};

type SendBatchRow = {
  id: string;
  status: string;
  maxLeads: number;
  qualityThreshold: number;
  pushedCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: Date;
  completedAt: Date | null;
  campaign: Campaign;
};

type DraftEdit = {
  angle: string;
  subject: string;
  firstLine: string;
  body: string;
  cta: string;
  reviewNotes: string;
};

const sentStatuses = new Set(["PUSHED", "OPENED", "REPLIED", "BOUNCED", "UNSUBSCRIBED"]);

function statusTone(status: string): "default" | "success" | "warning" | "danger" | "info" {
  if (["APPROVED", "DRAFTED", "REPLIED"].includes(status)) return "success";
  if (["NEEDS_REVIEW"].includes(status)) return "warning";
  if (["BOUNCED", "SUPPRESSED", "UNSUBSCRIBED"].includes(status)) return "danger";
  if (["PUSHED_TO_SMARTLEAD", "RESEARCHED"].includes(status)) return "info";
  return "default";
}

function activeDraftFor(lead: ReviewLead) {
  return lead.drafts[0] ?? null;
}

function alreadySent(lead: ReviewLead) {
  return lead.campaignLeads.some((campaignLead) => sentStatuses.has(campaignLead.status));
}

function initialEdit(draft: Draft): DraftEdit {
  return {
    angle: draft.angle,
    subject: draft.subject,
    firstLine: draft.firstLine,
    body: draft.body,
    cta: draft.cta,
    reviewNotes: draft.reviewNotes ?? ""
  };
}

export function ReviewQueue({
  leads,
  campaigns,
  imports,
  icps,
  sendBatches
}: {
  leads: ReviewLead[];
  campaigns: Campaign[];
  imports: LeadSourceImport[];
  icps: ICP[];
  sendBatches: SendBatchRow[];
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [importFilter, setImportFilter] = useState("ALL");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, DraftEdit>>({});
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? "");
  const [batchImportId, setBatchImportId] = useState("ALL");
  const [batchIcpId, setBatchIcpId] = useState("ALL");
  const [maxLeads, setMaxLeads] = useState(25);
  const [minScore, setMinScore] = useState(75);
  const [skipAlreadySent, setSkipAlreadySent] = useState(true);
  const [sendSelectedOnly, setSendSelectedOnly] = useState(true);

  const filtered = useMemo(() => {
    return leads.filter((lead) => {
      const draft = activeDraftFor(lead);
      const matchesImport = importFilter === "ALL" || lead.sourceImportId === importFilter;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "READY" && ["DRAFTED", "NEEDS_REVIEW"].includes(lead.status) && !!draft) ||
        (statusFilter === "APPROVED_READY" && lead.status === "APPROVED" && !!draft && !alreadySent(lead)) ||
        (statusFilter === "SENT" && alreadySent(lead)) ||
        lead.status === statusFilter;

      return matchesImport && matchesStatus && !!draft;
    });
  }, [importFilter, leads, statusFilter]);

  const totals = useMemo(
    () => ({
      drafts: leads.filter((lead) => !!activeDraftFor(lead)).length,
      needsReview: leads.filter((lead) => lead.status === "NEEDS_REVIEW").length,
      approvedReady: leads.filter((lead) => lead.status === "APPROVED" && !alreadySent(lead)).length,
      alreadySent: leads.filter((lead) => alreadySent(lead)).length
    }),
    [leads]
  );

  function editFor(draft: Draft) {
    return edits[draft.id] ?? initialEdit(draft);
  }

  function setDraftEdit(draft: Draft, patch: Partial<DraftEdit>) {
    setEdits((current) => ({
      ...current,
      [draft.id]: {
        ...editFor(draft),
        ...patch
      }
    }));
  }

  async function saveDraft(lead: ReviewLead, draft: Draft) {
    const edit = editFor(draft);
    setPendingAction(`save-${draft.id}`);
    await fetch(`/api/leads/${lead.id}/draft`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draftId: draft.id,
        ...edit
      })
    });
    setPendingAction(null);
    router.refresh();
  }

  async function approveDraft(lead: ReviewLead, draft: Draft) {
    setPendingAction(`approve-${draft.id}`);
    await fetch(`/api/leads/${lead.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draftId: draft.id })
    });
    setPendingAction(null);
    router.refresh();
  }

  async function regenerateDraft(lead: ReviewLead) {
    setPendingAction(`regenerate-${lead.id}`);
    await fetch(`/api/leads/${lead.id}/regenerate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalation: true, targetWordCount: 90 })
    });
    setPendingAction(null);
    router.refresh();
  }

  async function sendBatch() {
    if (!campaignId) return;
    const selectedLeadIds = Array.from(selected);
    setPendingAction("send-batch");
    await fetch(`/api/campaigns/${campaignId}/push-leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadIds: sendSelectedOnly ? selectedLeadIds : [],
        sourceImportId: !sendSelectedOnly && batchImportId !== "ALL" ? batchImportId : undefined,
        icpId: !sendSelectedOnly && batchIcpId !== "ALL" ? batchIcpId : undefined,
        maxLeads,
        minValidationScore: minScore,
        onlyApproved: true,
        skipAlreadySent
      })
    });
    setPendingAction(null);
    setSelected(new Set());
    router.refresh();
  }

  function toggleLead(leadId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(leadId)) {
        next.delete(leadId);
      } else {
        next.add(leadId);
      }
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Quality control"
          title="Email review queue"
          description="Approve only the messages that are specific, well-scored, and ready to enter a campaign."
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            ["Drafts", totals.drafts],
            ["Needs review", totals.needsReview],
            ["Approved ready", totals.approvedReady],
            ["Already sent", totals.alreadySent]
          ].map(([label, value]) => (
            <div className="rounded-[24px] bg-ink px-5 py-4 text-white" key={label}>
              <p className="text-xs uppercase tracking-[0.18em] text-white/65">{label}</p>
              <p className="mt-2 font-display text-3xl">{value}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="space-y-5">
        <SectionHeading eyebrow="Batch send" title="Controlled Smartlead push" description="Use approval, score, import, ICP, and sent-state filters before a push job is queued." />
        <div className="grid gap-3 xl:grid-cols-[1fr_1fr_120px_120px_auto]">
          <select className="h-11 rounded-2xl border border-border bg-white px-4" value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name}
              </option>
            ))}
          </select>
          <select className="h-11 rounded-2xl border border-border bg-white px-4" value={batchImportId} onChange={(event) => setBatchImportId(event.target.value)}>
            <option value="ALL">All imports</option>
            {imports.map((item) => (
              <option key={item.id} value={item.id}>
                {item.createdAt.toLocaleString()}
              </option>
            ))}
          </select>
          <input className="h-11 rounded-2xl border border-border bg-white px-4" min={1} max={400} type="number" value={maxLeads} onChange={(event) => setMaxLeads(Number(event.target.value))} />
          <input className="h-11 rounded-2xl border border-border bg-white px-4" min={0} max={100} type="number" value={minScore} onChange={(event) => setMinScore(Number(event.target.value))} />
          <Button disabled={!campaignId || pendingAction === "send-batch" || (sendSelectedOnly && selected.size === 0)} onClick={sendBatch}>
            <span className="inline-flex items-center gap-2">
              <Send className="h-4 w-4" />
              {pendingAction === "send-batch" ? "Queueing..." : "Push batch"}
            </span>
          </Button>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-ink/75">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={sendSelectedOnly} onChange={(event) => setSendSelectedOnly(event.target.checked)} />
            Send selected only
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={skipAlreadySent} onChange={(event) => setSkipAlreadySent(event.target.checked)} />
            Skip already sent
          </label>
          <select className="h-9 rounded-2xl border border-border bg-white px-3" value={batchIcpId} onChange={(event) => setBatchIcpId(event.target.value)}>
            <option value="ALL">All ICPs</option>
            {icps.map((icp) => (
              <option key={icp.id} value={icp.id}>
                {icp.name}
              </option>
            ))}
          </select>
          <span>{selected.size} selected</span>
        </div>
      </Panel>

      {sendBatches.length > 0 ? (
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Recent sends" title="Batch tracking" />
          <div className="grid gap-3 xl:grid-cols-3">
            {sendBatches.slice(0, 6).map((batch) => (
              <div className="rounded-[24px] border border-border/70 bg-sand/60 p-4" key={batch.id}>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{batch.campaign.name}</p>
                  <StatusPill label={batch.status} tone={batch.status === "COMPLETED" ? "success" : batch.status === "FAILED" ? "danger" : "info"} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm text-ink/70">
                  <p>Pushed {batch.pushedCount}</p>
                  <p>Skipped {batch.skippedCount}</p>
                  <p>Failed {batch.failedCount}</p>
                </div>
                <p className="mt-2 text-xs text-ink/50">{batch.createdAt.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <Panel className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading eyebrow="Review" title="Drafts ready for decision" />
          <div className="flex flex-col gap-3 md:flex-row">
            <select className="h-11 rounded-2xl border border-border bg-white px-4" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="ALL">All draft statuses</option>
              <option value="READY">Drafted or review</option>
              <option value="APPROVED_READY">Approved not sent</option>
              <option value="NEEDS_REVIEW">Needs review</option>
              <option value="APPROVED">Approved</option>
              <option value="SENT">Already sent</option>
            </select>
            <select className="h-11 rounded-2xl border border-border bg-white px-4" value={importFilter} onChange={(event) => setImportFilter(event.target.value)}>
              <option value="ALL">All imports</option>
              {imports.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.createdAt.toLocaleString()}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-4">
          {filtered.map((lead) => {
            const draft = activeDraftFor(lead);
            if (!draft) return null;
            const edit = editFor(draft);
            const sent = alreadySent(lead);

            return (
              <div className="rounded-[24px] border border-border/70 bg-white/70 p-4" key={lead.id}>
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="flex items-start gap-3">
                    <input className="mt-1 h-4 w-4" type="checkbox" checked={selected.has(lead.id)} onChange={() => toggleLead(lead.id)} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-lg font-semibold">{lead.fullName}</p>
                        <StatusPill label={lead.status.replaceAll("_", " ")} tone={statusTone(lead.status)} />
                        {sent ? <StatusPill label="already sent" tone="info" /> : null}
                      </div>
                      <p className="text-sm text-ink/65">
                        {lead.title || "No title"} at {lead.companyName || "Unknown company"} · {lead.workEmail || "No email"}
                      </p>
                      <p className="text-xs text-ink/50">
                        {lead.icp?.name ?? "No ICP"} · score {draft.validationScore} · {lead.sourceImport ? "imported" : "no import"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" disabled={pendingAction === `regenerate-${lead.id}`} onClick={() => regenerateDraft(lead)}>
                      <span className="inline-flex items-center gap-2">
                        <RefreshCcw className="h-4 w-4" />
                        Regenerate
                      </span>
                    </Button>
                    <Button variant="secondary" disabled={pendingAction === `save-${draft.id}`} onClick={() => saveDraft(lead, draft)}>
                      <span className="inline-flex items-center gap-2">
                        <Save className="h-4 w-4" />
                        Save
                      </span>
                    </Button>
                    <Button disabled={pendingAction === `approve-${draft.id}`} onClick={() => approveDraft(lead, draft)}>
                      <span className="inline-flex items-center gap-2">
                        <Check className="h-4 w-4" />
                        Approve
                      </span>
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 xl:grid-cols-[0.8fr_1fr_1fr]">
                  <label className="space-y-2 text-sm font-medium">
                    <span>Angle</span>
                    <input className="h-11 w-full rounded-2xl border border-border bg-white px-4" value={edit.angle} onChange={(event) => setDraftEdit(draft, { angle: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm font-medium">
                    <span>Subject</span>
                    <input className="h-11 w-full rounded-2xl border border-border bg-white px-4" value={edit.subject} onChange={(event) => setDraftEdit(draft, { subject: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm font-medium">
                    <span>CTA</span>
                    <input className="h-11 w-full rounded-2xl border border-border bg-white px-4" value={edit.cta} onChange={(event) => setDraftEdit(draft, { cta: event.target.value })} />
                  </label>
                </div>
                <div className="mt-3 grid gap-3 xl:grid-cols-2">
                  <label className="space-y-2 text-sm font-medium">
                    <span>First line</span>
                    <textarea className="min-h-24 w-full rounded-3xl border border-border bg-white px-4 py-3" value={edit.firstLine} onChange={(event) => setDraftEdit(draft, { firstLine: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm font-medium">
                    <span>Body</span>
                    <textarea className="min-h-24 w-full rounded-3xl border border-border bg-white px-4 py-3" value={edit.body} onChange={(event) => setDraftEdit(draft, { body: event.target.value })} />
                  </label>
                </div>
                <label className="mt-3 block space-y-2 text-sm font-medium">
                  <span>Review notes</span>
                  <input className="h-11 w-full rounded-2xl border border-border bg-white px-4" value={edit.reviewNotes} onChange={(event) => setDraftEdit(draft, { reviewNotes: event.target.value })} />
                </label>
                {draft.validation ? (
                  <div className="mt-3 rounded-2xl bg-sand/70 px-4 py-3 text-sm text-ink/70">
                    <p className="font-semibold text-ink">Validation</p>
                    <p>{draft.validation.reasons.join(" ") || "No validation reasons recorded."}</p>
                  </div>
                ) : null}
              </div>
            );
          })}
          {filtered.length === 0 ? <p className="py-8 text-center text-sm text-ink/60">No draft rows match the current filters.</p> : null}
        </div>
      </Panel>
    </div>
  );
}
