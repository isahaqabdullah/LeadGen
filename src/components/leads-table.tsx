"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Lead, ICP, Company, Draft, LeadContext, Suppression, CampaignLead, Campaign, IcpFitScore } from "@prisma/client";

import { IcpFitBadge } from "@/components/icp-fit-score";
import { Button, Panel, SectionHeading, StatusPill } from "@/components/ui-kit";
import {
  csvCleaningRuleLabels,
  defaultCsvCleaningRules,
  evaluateCsvLeadHygiene,
  mapCsvRowToLead,
  parseCsv,
  type CsvCleaningRule
} from "@/lib/utils/csv";

type LeadRow = Lead & {
  company: Company | null;
  drafts: Draft[];
  contexts: LeadContext[];
  suppressions: Suppression[];
  campaignLeads: (CampaignLead & { campaign: Campaign })[];
  icp: ICP | null;
  icpFitScores: IcpFitScore[];
};

type CsvPreviewRow = ReturnType<typeof mapCsvRowToLead> & {
  rowNumber: number;
  flags: string[];
  skipReasons: string[];
  willImport: boolean;
};

const cleaningRuleOptions: CsvCleaningRule[] = [
  "missingWorkEmail",
  "unverifiedEmail",
  "lowEmailConfidence",
  "emailBounced",
  "alreadyReplied",
  "alreadyContacted",
  "doNotCall",
  "duplicateInFile",
  "catchAllEmail"
];

const toneByStatus: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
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

export function LeadsTable({ leads, icps }: { leads: LeadRow[]; icps: ICP[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("ALL");
  const [icpId, setIcpId] = useState<string>("ALL");
  const [csvImportPending, setCsvImportPending] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const [icpBatchPending, setIcpBatchPending] = useState(false);
  const [deletingLeadId, setDeletingLeadId] = useState<string | null>(null);
  const [selectedIcpId, setSelectedIcpId] = useState<string>(icps[0]?.id ?? "");
  const [batchOnlyUnscored, setBatchOnlyUnscored] = useState(true);
  const [batchIncludeInactive, setBatchIncludeInactive] = useState(false);
  const [batchMaxLeads, setBatchMaxLeads] = useState(100);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [enrichWithApollo, setEnrichWithApollo] = useState(false);
  const [cleanImport, setCleanImport] = useState(true);
  const [cleaningRules, setCleaningRules] = useState<CsvCleaningRule[]>(defaultCsvCleaningRules);
  const [manualCompanyNotes, setManualCompanyNotes] = useState("");
  const [pages, setPages] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [csvPreview, setCsvPreview] = useState<{
    headers: string[];
    rows: CsvPreviewRow[];
    duplicateCount: number;
    missingEmailCount: number;
    importableCount: number;
    skippedCount: number;
    reasonCounts: Partial<Record<CsvCleaningRule, number>>;
  } | null>(null);
  const [csvParseError, setCsvParseError] = useState<string | null>(null);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return leads.filter((lead) => {
      const matchesSearch =
        !search ||
        [lead.fullName, lead.companyName, lead.workEmail, lead.title]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase());
      const matchesStatus = status === "ALL" || lead.status === status;
      const matchesIcp = icpId === "ALL" || lead.icpId === icpId;
      return matchesSearch && matchesStatus && matchesIcp;
    });
  }, [icpId, leads, search, status]);

  async function handleCsvFile(file: File | null, nextCleanImport = cleanImport, nextCleaningRules = cleaningRules) {
    setCsvFile(file);
    setCsvPreview(null);
    setCsvParseError(null);

    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      const seen = new Set<string>();
      const activeRules = nextCleanImport ? nextCleaningRules : [];
      const reasonCounts: Partial<Record<CsvCleaningRule, number>> = {};
      const signalCounts: Partial<Record<CsvCleaningRule, number>> = {};
      let skippedCount = 0;
      const rows = parsed.records.map((record, index) => {
        const mapped = mapCsvRowToLead(record);
        const hygiene = evaluateCsvLeadHygiene(mapped, {
          activeRules,
          seenKeys: seen
        });
        const flags = hygiene.flags.map((flag) => (flag.value ? `${flag.label}: ${flag.value}` : flag.label));

        for (const flag of hygiene.flags) {
          signalCounts[flag.code] = (signalCounts[flag.code] ?? 0) + 1;
        }
        if (!mapped.companyDomain && !mapped.companyName) {
          flags.push("missing company");
        }
        if (!mapped.title) {
          flags.push("missing title");
        }
        if (hygiene.shouldSkip) {
          skippedCount += 1;
          for (const reason of hygiene.skipReasons) {
            reasonCounts[reason.code] = (reasonCounts[reason.code] ?? 0) + 1;
          }
        } else if (hygiene.importKey) {
          seen.add(hygiene.importKey);
        }

        return {
          ...mapped,
          rowNumber: index + 2,
          flags,
          skipReasons: hygiene.skipReasons.map((reason) => reason.label),
          willImport: !hygiene.shouldSkip
        };
      });

      setCsvPreview({
        headers: parsed.headers,
        rows,
        duplicateCount: signalCounts.duplicateInFile ?? 0,
        missingEmailCount: signalCounts.missingWorkEmail ?? 0,
        importableCount: rows.length - skippedCount,
        skippedCount,
        reasonCounts
      });
    } catch (error) {
      setCsvParseError(error instanceof Error ? error.message : "Could not parse CSV file.");
    }
  }

  function updateCleaningRule(rule: CsvCleaningRule, enabled: boolean) {
    const nextRules = enabled
      ? Array.from(new Set([...cleaningRules, rule]))
      : cleaningRules.filter((activeRule) => activeRule !== rule);

    setCleaningRules(nextRules);
    if (csvFile) {
      void handleCsvFile(csvFile, cleanImport, nextRules);
    }
  }

  async function deleteLead(lead: LeadRow) {
    const confirmed = window.confirm(
      `Delete ${lead.fullName}? This removes the local lead, drafts, context, ICP scores, and campaign history from this app. It does not remove anything already sent in Smartlead.`
    );
    if (!confirmed) return;

    try {
      setDeletingLeadId(lead.id);
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "DELETE"
      });
      if (!response.ok) {
        setCsvParseError("Could not delete lead. Refresh and try again.");
        return;
      }
      router.refresh();
    } finally {
      setDeletingLeadId(null);
    }
  }

  async function queueIcpBatch() {
    const confirmed = window.confirm(
      `Queue ICP checks for up to ${batchMaxLeads} leads? This sends each lead's contact, company, Apollo, and ICP data to OpenAI through the worker.`
    );
    if (!confirmed) return;

    try {
      setBatchMessage(null);
      setIcpBatchPending(true);
      const response = await fetch("/api/leads/icp-score", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          onlyUnscored: batchOnlyUnscored,
          includeInactive: batchIncludeInactive,
          maxLeads: batchMaxLeads
        })
      });
      const payload = (await response.json().catch(() => null)) as { data?: { queuedCount?: number }; error?: string } | null;
      if (!response.ok) {
        setBatchMessage(payload?.error || "Could not queue ICP checks.");
        return;
      }
      setBatchMessage(`${payload?.data?.queuedCount ?? 0} ICP score jobs queued. Keep npm run worker running to process them.`);
      router.refresh();
    } finally {
      setIcpBatchPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Sourcing"
          title="CSV import"
          description="Upload your lead list directly. CSV is the primary import path; Apollo enrichment is optional after upload."
        />
        <div className="grid gap-3 xl:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            <select
              className="h-11 w-full rounded-2xl border border-border bg-white px-4"
              value={selectedIcpId}
              onChange={(event) => setSelectedIcpId(event.target.value)}
            >
              {icps.map((icp) => (
                <option key={icp.id} value={icp.id}>
                  {icp.name}
                </option>
              ))}
            </select>
            <input
              className="block w-full rounded-2xl border border-border bg-white px-4 py-3 text-sm"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                void handleCsvFile(event.target.files?.[0] ?? null);
              }}
            />
            <textarea
              className="min-h-24 w-full rounded-3xl border border-border bg-white px-4 py-3 outline-none focus:border-ink"
              placeholder="Optional company notes applied to later research runs"
              value={manualCompanyNotes}
              onChange={(event) => setManualCompanyNotes(event.target.value)}
            />
          </div>
          <div className="space-y-4 rounded-[24px] border border-border/70 bg-sand/60 p-4">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink">Expected headers</p>
              <p className="text-sm text-ink/70">
                Supported aliases include <span className="font-medium text-ink">name</span>, <span className="font-medium text-ink">first_name</span>, <span className="font-medium text-ink">last_name</span>, <span className="font-medium text-ink">email</span>, <span className="font-medium text-ink">title</span>, <span className="font-medium text-ink">linkedin_url</span>, <span className="font-medium text-ink">company_name</span>, <span className="font-medium text-ink">company_domain</span>, <span className="font-medium text-ink">website</span>, and <span className="font-medium text-ink">location</span>.
              </p>
            </div>
            <label className="flex items-start gap-3 text-sm text-ink/75">
              <input
                className="mt-1 h-4 w-4 rounded border-border"
                type="checkbox"
                checked={enrichWithApollo}
                onChange={(event) => setEnrichWithApollo(event.target.checked)}
              />
              <span>Enrich uploaded rows with Apollo when there is enough identity data.</span>
            </label>
            <label className="flex items-start gap-3 text-sm text-ink/75">
              <input
                className="mt-1 h-4 w-4 rounded border-border"
                type="checkbox"
                checked={cleanImport}
                onChange={(event) => {
                  const nextCleanImport = event.target.checked;
                  setCleanImport(nextCleanImport);
                  if (csvFile) {
                    void handleCsvFile(csvFile, nextCleanImport, cleaningRules);
                  }
                }}
              />
              <span>
                <span className="font-medium text-ink">Clean before import</span>
                <span className="block text-xs text-ink/60">Skip rows that are not safe or useful for outbound.</span>
              </span>
            </label>
            {cleanImport ? (
              <div className="grid gap-2 rounded-2xl border border-border/70 bg-white/70 p-3 sm:grid-cols-2">
                {cleaningRuleOptions.map((rule) => (
                  <label className="flex items-center gap-2 text-xs font-medium text-ink/70" key={rule}>
                    <input
                      className="h-3.5 w-3.5 rounded border-border"
                      type="checkbox"
                      checked={cleaningRules.includes(rule)}
                      onChange={(event) => updateCleaningRule(rule, event.target.checked)}
                    />
                    <span>{csvCleaningRuleLabels[rule]}</span>
                  </label>
                ))}
              </div>
            ) : null}
            <Button
              disabled={!selectedIcpId || !csvFile || csvImportPending}
              onClick={async () => {
                const formData = new FormData();
                formData.set("icpId", selectedIcpId);
                formData.set("enrichWithApollo", String(enrichWithApollo));
                formData.set("cleanImport", String(cleanImport));
                formData.set("cleaningRules", JSON.stringify(cleaningRules));
                if (manualCompanyNotes.trim()) {
                  formData.set("manualCompanyNotes", manualCompanyNotes.trim());
                }
                if (csvFile) {
                  formData.set("file", csvFile);
                }

                try {
                  setCsvImportPending(true);
                  const response = await fetch("/api/import/csv", {
                    method: "POST",
                    body: formData
                  });
                  const payload = (await response.json().catch(() => null)) as { data?: { importId?: string } } | null;
                  if (response.ok && payload?.data?.importId) {
                    router.push(`/imports/${payload.data.importId}`);
                    return;
                  }
                  setCsvParseError("Upload failed. Check the file and try again.");
                } finally {
                  setCsvImportPending(false);
                  setCsvFile(null);
                }
              }}
            >
              {csvImportPending ? "Uploading..." : cleanImport ? "Upload clean CSV" : "Upload CSV"}
            </Button>
          </div>
        </div>
        {csvParseError ? <p className="rounded-2xl bg-rose-100 px-4 py-3 text-sm text-rose-700">{csvParseError}</p> : null}
        {csvPreview ? (
          <div className="space-y-4 rounded-[24px] border border-border/70 bg-white/70 p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="font-semibold">Preview before import</p>
                <p className="text-sm text-ink/65">
                  {csvPreview.rows.length} rows parsed from {csvPreview.headers.length} headers.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill label={`${csvPreview.importableCount} importable`} tone={csvPreview.importableCount ? "success" : "warning"} />
                <StatusPill label={`${csvPreview.skippedCount} skipped`} tone={csvPreview.skippedCount ? "warning" : "success"} />
                <StatusPill label={`${csvPreview.missingEmailCount} missing email`} tone={csvPreview.missingEmailCount ? "warning" : "success"} />
                <StatusPill label={`${csvPreview.duplicateCount} duplicates`} tone={csvPreview.duplicateCount ? "warning" : "success"} />
              </div>
            </div>
            {csvPreview.skippedCount > 0 ? (
              <div className="flex flex-wrap gap-2">
                {Object.entries(csvPreview.reasonCounts).map(([rule, count]) => (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800" key={rule}>
                    {count} {csvCleaningRuleLabels[rule as CsvCleaningRule]}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="overflow-hidden rounded-2xl border border-border/70">
              <table className="min-w-full divide-y divide-border/70 text-sm">
                <thead className="bg-ink/4 text-left">
                  <tr>
                    {["Row", "Decision", "Lead", "Company", "Email", "Apollo signals"].map((column) => (
                      <th className="px-4 py-3 font-semibold text-ink/70" key={column}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {csvPreview.rows.slice(0, 12).map((row) => (
                    <tr key={`${row.rowNumber}-${row.fullName}`}>
                      <td className="px-4 py-3 text-ink/60">{row.rowNumber}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={row.willImport ? "Import" : "Skip"} tone={row.willImport ? "success" : "warning"} />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.fullName}</p>
                        <p className="text-xs text-ink/60">{row.title || "No title"}</p>
                      </td>
                      <td className="px-4 py-3 text-ink/70">
                        <p>{row.companyName || "Unknown"}</p>
                        <p className="text-xs">{row.companyDomain || "No domain"}</p>
                      </td>
                      <td className="px-4 py-3 text-ink/70">{row.workEmail || "Missing"}</td>
                      <td className="px-4 py-3">
                        {row.flags.length > 0 ? (
                          <span className={row.willImport ? "text-xs font-semibold text-ink/60" : "text-xs font-semibold text-amber-700"}>
                            {row.flags.join(", ")}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {csvPreview.rows.length > 12 ? <p className="text-xs text-ink/60">Showing first 12 rows. Full results appear on the import page after upload.</p> : null}
          </div>
        ) : null}
      </Panel>
      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Secondary source"
          title="Apollo search import"
          description="Use Apollo search when you want the app to source new leads for you instead of uploading a list."
        />
        <div className="grid gap-3 md:grid-cols-[1fr_120px_120px_auto]">
          <select
            className="h-11 rounded-2xl border border-border bg-white px-4"
            value={selectedIcpId}
            onChange={(event) => setSelectedIcpId(event.target.value)}
          >
            {icps.map((icp) => (
              <option key={icp.id} value={icp.id}>
                {icp.name}
              </option>
            ))}
          </select>
          <input
            className="h-11 rounded-2xl border border-border bg-white px-4"
            type="number"
            min={1}
            max={10}
            value={pages}
            onChange={(event) => setPages(Number(event.target.value))}
          />
          <input
            className="h-11 rounded-2xl border border-border bg-white px-4"
            type="number"
            min={1}
            max={100}
            value={perPage}
            onChange={(event) => setPerPage(Number(event.target.value))}
          />
          <Button
            disabled={!selectedIcpId || importPending}
            onClick={async () => {
              setImportPending(true);
              await fetch("/api/import/apollo", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({
                  icpId: selectedIcpId,
                  pages,
                  perPage
                })
              });
              setImportPending(false);
            }}
          >
            {importPending ? "Queueing..." : "Run import"}
          </Button>
        </div>
      </Panel>
      <Panel className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="AI scoring"
            title="Batch ICP fit check"
            description="Queue OpenAI ICP fit scoring across the lead list. The worker processes each lead and stores a colour-coded score."
          />
          <Button disabled={icpBatchPending} onClick={() => void queueIcpBatch()}>
            {icpBatchPending ? "Queueing..." : "Queue ICP checks"}
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_160px]">
          <label className="flex items-start gap-3 rounded-2xl border border-border/70 bg-white/70 p-4 text-sm text-ink/75">
            <input
              className="mt-1 h-4 w-4 rounded border-border"
              type="checkbox"
              checked={batchOnlyUnscored}
              onChange={(event) => setBatchOnlyUnscored(event.target.checked)}
            />
            <span>
              <span className="font-medium text-ink">Only unscored leads</span>
              <span className="block text-xs text-ink/60">Skip leads that already have an ICP fit score.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-2xl border border-border/70 bg-white/70 p-4 text-sm text-ink/75">
            <input
              className="mt-1 h-4 w-4 rounded border-border"
              type="checkbox"
              checked={batchIncludeInactive}
              onChange={(event) => setBatchIncludeInactive(event.target.checked)}
            />
            <span>
              <span className="font-medium text-ink">Include inactive leads</span>
              <span className="block text-xs text-ink/60">Also score suppressed, bounced, and unsubscribed leads.</span>
            </span>
          </label>
          <label className="space-y-2 text-sm font-medium text-ink/70">
            Max leads
            <input
              className="h-11 w-full rounded-2xl border border-border bg-white px-4"
              type="number"
              min={1}
              max={500}
              value={batchMaxLeads}
              onChange={(event) => setBatchMaxLeads(Math.max(1, Math.min(500, Number(event.target.value) || 1)))}
            />
          </label>
        </div>
        {batchMessage ? <p className="rounded-2xl bg-sky-100 px-4 py-3 text-sm text-sky-800">{batchMessage}</p> : null}
      </Panel>
      <Panel className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="Review"
            title="Lead queue"
            description="Filter quickly, then inspect one lead in detail for fact-vs-inference, draft quality, and Smartlead readiness."
          />
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              className="h-11 min-w-64 rounded-2xl border border-border bg-white px-4"
              placeholder="Search name, company, title, email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select className="h-11 rounded-2xl border border-border bg-white px-4" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="ALL">All statuses</option>
              {Array.from(new Set(leads.map((lead) => lead.status))).map((leadStatus) => (
                <option key={leadStatus} value={leadStatus}>
                  {leadStatus}
                </option>
              ))}
            </select>
            <select className="h-11 rounded-2xl border border-border bg-white px-4" value={icpId} onChange={(event) => setIcpId(event.target.value)}>
              <option value="ALL">All ICPs</option>
              {icps.map((icp) => (
                <option key={icp.id} value={icp.id}>
                  {icp.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <table className="min-w-full divide-y divide-border/70 text-sm">
            <thead className="bg-ink/4 text-left">
              <tr>
                {["Lead", "Company", "ICP fit", "Status", "ICP", "Latest draft", "Actions"].map((column) => (
                  <th className="px-4 py-3 font-semibold text-ink/70" key={column}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-white/70">
              {filtered.map((lead) => (
                <tr key={lead.id}>
                  <td className="px-4 py-4">
                    <div className="space-y-1">
                      <p className="font-semibold text-ink">{lead.fullName}</p>
                      <p className="text-ink/60">{lead.title || "No title"}</p>
                      <p className="text-xs text-ink/50">{lead.workEmail || "No work email"}</p>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-ink/70">
                    <p>{lead.companyName || "Unknown company"}</p>
                    <p className="text-xs">{lead.companyDomain || "No domain"}</p>
                  </td>
                  <td className="px-4 py-4">
                    <IcpFitBadge score={lead.icpFitScores[0]} />
                  </td>
                  <td className="px-4 py-4">
                    <StatusPill label={lead.status.replaceAll("_", " ")} tone={toneByStatus[lead.status]} />
                  </td>
                  <td className="px-4 py-4 text-ink/70">{lead.icp?.name || "n/a"}</td>
                  <td className="px-4 py-4 text-ink/70">
                    {lead.drafts[0] ? (
                      <div className="space-y-1">
                        <p className="font-medium text-ink">{lead.drafts[0].subject}</p>
                        <p className="line-clamp-2 text-xs">{lead.drafts[0].body}</p>
                      </div>
                    ) : (
                      "No draft"
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <Link className="text-sm font-semibold text-pine hover:text-pine/80" href={`/leads/${lead.id}`}>
                        Open detail
                      </Link>
                      <button
                        className="text-sm font-semibold text-rose-700 hover:text-rose-800 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={deletingLeadId === lead.id}
                        onClick={() => void deleteLead(lead)}
                        type="button"
                      >
                        {deletingLeadId === lead.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
