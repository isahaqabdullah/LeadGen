import { notFound } from "next/navigation";

import { IcpFitBadge, IcpFitScoreBar } from "@/components/icp-fit-score";
import { LeadDetailActions } from "@/components/lead-detail-actions";
import { Panel, SectionHeading, StatusPill } from "@/components/ui-kit";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

function toPrettyJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [lead, campaigns] = await Promise.all([
    prisma.lead.findUnique({
      where: { id },
      include: {
        company: true,
        contexts: {
          orderBy: { createdAt: "desc" }
        },
        icpFitScores: {
          orderBy: { createdAt: "desc" },
          take: 5
        },
        drafts: {
          include: { validation: true },
          orderBy: { createdAt: "desc" }
        },
        suppressions: {
          where: { active: true },
          orderBy: { createdAt: "desc" }
        },
        campaignLeads: {
          include: {
            campaign: true
          },
          orderBy: { createdAt: "desc" }
        },
        icp: true
      }
    }),
    prisma.campaign.findMany({
      orderBy: { name: "asc" }
    })
  ]);

  if (!lead) {
    notFound();
  }

  const activeDraft = lead.drafts.find((draft) => draft.decision === "ACTIVE");
  const previousDraft = lead.drafts.find((draft) => draft.decision === "SUPERSEDED");
  const latestContext = lead.contexts[0];
  const latestIcpScore = lead.icpFitScores[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-clay">{lead.icp?.name || "No ICP linked"}</p>
              <h1 className="font-display text-4xl">{lead.fullName}</h1>
              <p className="text-sm text-ink/70">
                {lead.title || "No title"} at {lead.companyName || "Unknown company"}
              </p>
            </div>
            <StatusPill label={lead.status.replaceAll("_", " ")} tone={lead.status === "NEEDS_REVIEW" ? "warning" : "info"} />
          </div>
          <div className="rounded-[24px] border border-border/70 bg-white/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/50">ICP fit</p>
                <p className="mt-2 text-sm text-ink/70">{latestIcpScore?.summary ?? "Run an ICP fit check to rank this lead against the selected ICP."}</p>
              </div>
              <IcpFitBadge score={latestIcpScore} />
            </div>
            <div className="mt-4">
              <IcpFitScoreBar score={latestIcpScore} />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              ["Email", lead.workEmail || "No work email"],
              ["LinkedIn", lead.linkedinUrl || "No LinkedIn URL"],
              ["Company domain", lead.companyDomain || "No domain"],
              ["Location", lead.location || "No location"]
            ].map(([label, value]) => (
              <div className="rounded-[24px] bg-sand/70 p-4" key={label}>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/50">{label}</p>
                <p className="mt-2 text-sm text-ink/80">{value}</p>
              </div>
            ))}
          </div>
        </Panel>
        <LeadDetailActions activeDraft={activeDraft} campaigns={campaigns} lead={lead} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Fit score" title="ICP ranking" description="OpenAI scores the lead against the active ICP using contact, company, Apollo, and prior research signals." />
          {latestIcpScore ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-ink px-5 py-4 text-white">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-white/60">Latest rank</p>
                  <p className="mt-2 font-display text-4xl">{latestIcpScore.score}</p>
                </div>
                <IcpFitBadge score={latestIcpScore} />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[24px] bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Why it fits</p>
                  <ul className="mt-3 space-y-2 text-sm text-ink/75">
                    {latestIcpScore.positives.length > 0 ? latestIcpScore.positives.map((item) => <li key={item}>{item}</li>) : <li>No positive evidence returned.</li>}
                  </ul>
                </div>
                <div className="rounded-[24px] bg-rose-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-800">Risks</p>
                  <ul className="mt-3 space-y-2 text-sm text-ink/75">
                    {latestIcpScore.risks.length > 0 ? latestIcpScore.risks.map((item) => <li key={item}>{item}</li>) : <li>No major risks returned.</li>}
                  </ul>
                </div>
              </div>
              <div className="rounded-[24px] bg-sand/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/50">Recommended actions</p>
                <ul className="mt-3 space-y-2 text-sm text-ink/75">
                  {latestIcpScore.recommendedActions.length > 0 ? latestIcpScore.recommendedActions.map((item) => <li key={item}>{item}</li>) : <li>No recommendation returned.</li>}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink/70">No ICP fit score yet.</p>
          )}
        </Panel>
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Facts" title="Source data" description="Apollo and company fields stay separate from inference." />
          <pre className="rounded-[24px] bg-ink px-5 py-4 text-xs text-white">{toPrettyJson(latestContext?.sourceFactsJson ?? lead.rawApolloData ?? {})}</pre>
        </Panel>
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Inference" title="AI reasoning" description="Pain hypotheses and angle candidates are explicit inferences, not facts." />
          <pre className="rounded-[24px] bg-white px-5 py-4 text-xs text-ink/80 ring-1 ring-border">{toPrettyJson(latestContext?.inferenceJson ?? {})}</pre>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Draft" title="Active draft" description="Current outbound candidate with validation signals and prompt lineage." />
          {activeDraft ? (
            <div className="space-y-4">
              <div className="rounded-[24px] bg-ink px-5 py-4 text-white">
                <p className="text-xs uppercase tracking-[0.18em] text-white/60">Subject</p>
                <p className="mt-2 text-lg font-semibold">{activeDraft.subject}</p>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-white/85">{activeDraft.fullText}</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[24px] bg-sand/70 p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-ink/50">Angle</p>
                  <p className="mt-2">{activeDraft.angle}</p>
                </div>
                <div className="rounded-[24px] bg-sand/70 p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-ink/50">Validation score</p>
                  <p className="mt-2">{activeDraft.validationScore}</p>
                </div>
              </div>
              <pre className="rounded-[24px] bg-white px-5 py-4 text-xs text-ink/80 ring-1 ring-border">{toPrettyJson(activeDraft.validation?.flagsJson ?? {})}</pre>
            </div>
          ) : (
            <p className="text-sm text-ink/70">No active draft yet.</p>
          )}
        </Panel>
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Comparison" title="Previous version" description="Regenerated drafts retain a prior version for before/after review." />
          {previousDraft ? (
            <div className="space-y-4">
              <div className="rounded-[24px] bg-white px-5 py-4 ring-1 ring-border">
                <p className="text-xs uppercase tracking-[0.18em] text-ink/50">Subject</p>
                <p className="mt-2 text-lg font-semibold">{previousDraft.subject}</p>
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-ink/80">{previousDraft.fullText}</p>
              </div>
              <pre className="rounded-[24px] bg-sand/70 px-5 py-4 text-xs text-ink/75">{toPrettyJson(previousDraft.pipelineArtifactsJson)}</pre>
            </div>
          ) : (
            <p className="text-sm text-ink/70">No previous draft version yet.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Suppression" title="Current suppressions" description="Suppressed leads never move into Smartlead push jobs." />
          {lead.suppressions.length > 0 ? (
            <div className="space-y-3">
              {lead.suppressions.map((suppression) => (
                <div className="rounded-[24px] bg-sand/70 p-4" key={suppression.id}>
                  <p className="font-semibold">{suppression.reason}</p>
                  <p className="text-sm text-ink/70">{suppression.notes || "No notes"}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink/70">No active suppressions.</p>
          )}
        </Panel>
        <Panel className="space-y-4">
          <SectionHeading eyebrow="Campaigns" title="Smartlead history" description="Campaign lead rows persist Smartlead IDs and latest local delivery state." />
          {lead.campaignLeads.length > 0 ? (
            <div className="space-y-3">
              {lead.campaignLeads.map((campaignLead) => (
                <div className="rounded-[24px] bg-sand/70 p-4" key={campaignLead.id}>
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-semibold">{campaignLead.campaign.name}</p>
                    <StatusPill label={campaignLead.status} tone="info" />
                  </div>
                  <p className="mt-2 text-sm text-ink/70">Smartlead lead ID {campaignLead.smartleadLeadId || "Not returned"}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink/70">Lead has not been pushed to Smartlead yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
