import Link from "next/link";
import { notFound } from "next/navigation";

import { Panel, SectionHeading, StatusPill } from "@/components/ui-kit";
import { prisma } from "@/lib/db/prisma";
import { csvCleaningRuleLabels, type CsvCleaningRule } from "@/lib/utils/csv";

export const dynamic = "force-dynamic";

const toneByLeadStatus: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  IMPORTED: "default",
  RESEARCHED: "info",
  DRAFTED: "success",
  NEEDS_REVIEW: "warning",
  APPROVED: "success",
  PUSHED_TO_SMARTLEAD: "info",
  REPLIED: "success",
  BOUNCED: "danger",
  SUPPRESSED: "danger",
  UNSUBSCRIBED: "danger"
};

const toneByImportStatus = {
  PENDING: "warning",
  RUNNING: "info",
  COMPLETED: "success",
  FAILED: "danger"
} as const;

export default async function ImportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const importRecord = await prisma.leadSourceImport.findUnique({
    where: { id },
    include: {
      icp: true,
      leads: {
        include: {
          company: true,
          drafts: {
            where: { decision: "ACTIVE" },
            orderBy: { createdAt: "desc" },
            take: 1
          },
          suppressions: {
            where: { active: true }
          },
          campaignLeads: {
            include: {
              campaign: true
            }
          }
        },
        orderBy: {
          updatedAt: "desc"
        }
      }
    }
  });

  if (!importRecord) {
    notFound();
  }

  const requestPayload = importRecord.requestPayload as Record<string, unknown>;
  const rowCount = typeof requestPayload.rowCount === "number" ? requestPayload.rowCount : importRecord.leads.length;
  const cleaningSummary =
    requestPayload.cleaningSummary && typeof requestPayload.cleaningSummary === "object" && !Array.isArray(requestPayload.cleaningSummary)
      ? (requestPayload.cleaningSummary as Record<string, unknown>)
      : null;
  const skippedCount = typeof cleaningSummary?.skippedCount === "number" ? cleaningSummary.skippedCount : 0;
  const skippedReasonCounts =
    cleaningSummary?.reasonCounts && typeof cleaningSummary.reasonCounts === "object" && !Array.isArray(cleaningSummary.reasonCounts)
      ? (cleaningSummary.reasonCounts as Record<string, unknown>)
      : {};

  return (
    <div className="space-y-6">
      <Panel className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <SectionHeading
            eyebrow="Import result"
            title={typeof requestPayload.fileName === "string" ? requestPayload.fileName : "Apollo import"}
            description={`ICP: ${importRecord.icp?.name ?? "No ICP linked"}`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill label={importRecord.status} tone={toneByImportStatus[importRecord.status]} />
            <Link className="rounded-full bg-ink/5 px-4 py-2 text-sm font-semibold text-ink hover:bg-ink/10" href="/imports">
              All imports
            </Link>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          {[
            ["Rows", rowCount],
            ["Imported", importRecord.importedCount],
            ["Deduped", importRecord.dedupedCount],
            ["Skipped", skippedCount],
            ["Failed", importRecord.failedCount],
            ["Visible leads", importRecord.leads.length]
          ].map(([label, value]) => (
            <div className="rounded-[24px] bg-ink px-5 py-4 text-white" key={label}>
              <p className="text-xs uppercase tracking-[0.18em] text-white/65">{label}</p>
              <p className="mt-2 font-display text-3xl">{value}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-ink/65">
          Processing is asynchronous. If this page shows pending or running, refresh after the worker finishes to see the attached leads.
        </p>
        {skippedCount > 0 ? (
          <div className="flex flex-wrap gap-2">
            {Object.entries(skippedReasonCounts).map(([rule, count]) =>
              typeof count === "number" ? (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800" key={rule}>
                  {count} {csvCleaningRuleLabels[rule as CsvCleaningRule] ?? rule}
                </span>
              ) : null
            )}
          </div>
        ) : null}
      </Panel>

      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Leads"
          title="Imported lead review"
          description="Check contact quality, draft readiness, suppression, and campaign state before moving leads into the review queue."
        />
        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <table className="min-w-full divide-y divide-border/70 text-sm">
            <thead className="bg-ink/4 text-left">
              <tr>
                {["Lead", "Company", "Status", "Draft", "Send state", "Open"].map((column) => (
                  <th className="px-4 py-3 font-semibold text-ink/70" key={column}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-white/70">
              {importRecord.leads.map((lead) => (
                <tr key={lead.id}>
                  <td className="px-4 py-4">
                    <p className="font-semibold text-ink">{lead.fullName}</p>
                    <p className="text-ink/60">{lead.title || "No title"}</p>
                    <p className="text-xs text-ink/50">{lead.workEmail || "No work email"}</p>
                  </td>
                  <td className="px-4 py-4 text-ink/70">
                    <p>{lead.companyName || lead.company?.name || "Unknown company"}</p>
                    <p className="text-xs">{lead.companyDomain || lead.company?.domain || "No domain"}</p>
                  </td>
                  <td className="px-4 py-4">
                    <StatusPill label={lead.status.replaceAll("_", " ")} tone={toneByLeadStatus[lead.status]} />
                  </td>
                  <td className="px-4 py-4 text-ink/70">
                    {lead.drafts[0] ? (
                      <div>
                        <p className="font-medium text-ink">{lead.drafts[0].subject}</p>
                        <p className="text-xs">Score {lead.drafts[0].validationScore}</p>
                      </div>
                    ) : (
                      "No draft"
                    )}
                  </td>
                  <td className="px-4 py-4 text-ink/70">
                    {lead.campaignLeads[0] ? (
                      <div>
                        <p>{lead.campaignLeads[0].campaign.name}</p>
                        <p className="text-xs">{lead.campaignLeads[0].status}</p>
                      </div>
                    ) : lead.suppressions.length > 0 ? (
                      "Suppressed"
                    ) : (
                      "Not sent"
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <Link className="font-semibold text-pine hover:text-pine/80" href={`/leads/${lead.id}`}>
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
              {importRecord.leads.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-ink/60" colSpan={6}>
                    No leads attached to this import yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
