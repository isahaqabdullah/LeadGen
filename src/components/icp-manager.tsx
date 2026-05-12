"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button, Panel, SectionHeading, StatusPill } from "@/components/ui-kit";
import type { ICP } from "@prisma/client";

const emptyForm = {
  name: "",
  description: "",
  industries: "",
  personLocations: "",
  companyLocations: "",
  employeeCountRanges: "",
  seniorities: "",
  titles: "",
  keywords: "",
  exclusions: ""
};

function commaList(value: string) {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function rangeList(value: string) {
  return value
    .split(/\n|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formFromIcp(icp: ICP) {
  return {
    name: icp.name,
    description: icp.description ?? "",
    industries: icp.industries.join(", "),
    personLocations: icp.personLocations.join(", "),
    companyLocations: icp.companyLocations.join(", "),
    employeeCountRanges: icp.employeeCountRanges.join("\n"),
    seniorities: icp.seniorities.join(", "),
    titles: icp.titles.join(", "),
    keywords: icp.keywords.join(", "),
    exclusions: icp.exclusions.join(", ")
  };
}

function formPayload(form: typeof emptyForm) {
  return {
    name: form.name,
    description: form.description,
    industries: commaList(form.industries),
    personLocations: commaList(form.personLocations),
    companyLocations: commaList(form.companyLocations),
    employeeCountRanges: rangeList(form.employeeCountRanges),
    seniorities: commaList(form.seniorities),
    titles: commaList(form.titles),
    keywords: commaList(form.keywords),
    exclusions: commaList(form.exclusions)
  };
}

export function IcpManager({ icps }: { icps: ICP[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const preview = useMemo(
    () => ({
      industries: commaList(form.industries),
      personLocations: commaList(form.personLocations),
      companyLocations: commaList(form.companyLocations)
    }),
    [form]
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel className="space-y-6">
        <SectionHeading
          eyebrow="Targeting"
          title={editingId ? "Edit ICP" : "Define ICPs"}
          description="Keep person geography and company geography separate so Apollo search mapping stays explicit."
        />
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);

            await fetch(editingId ? `/api/icps/${editingId}` : "/api/icps", {
              method: editingId ? "PATCH" : "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify(formPayload(form))
            });

            setPending(false);
            setEditingId(null);
            setForm(emptyForm);
            router.refresh();
          }}
        >
          {[
            ["name", "Name"],
            ["description", "Description"],
            ["industries", "Industries"],
            ["personLocations", "Person locations"],
            ["companyLocations", "Company HQ locations"],
            ["employeeCountRanges", "Employee count ranges"],
            ["seniorities", "Seniority"],
            ["titles", "Titles"],
            ["keywords", "Keywords"],
            ["exclusions", "Exclusions"]
          ].map(([key, label]) => (
            <label className="space-y-2 text-sm font-medium" key={key}>
              <span>{label}</span>
              {key === "description" || key === "employeeCountRanges" ? (
                <textarea
                  className="min-h-28 w-full rounded-3xl border border-border bg-white px-4 py-3 outline-none focus:border-ink"
                  value={form[key as keyof typeof form]}
                  onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                />
              ) : (
                <input
                  className="h-11 w-full rounded-2xl border border-border bg-white px-4 outline-none focus:border-ink"
                  value={form[key as keyof typeof form]}
                  onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                />
              )}
            </label>
          ))}
          <div className="flex flex-wrap gap-3 md:col-span-2">
            <Button disabled={pending} type="submit">
              {pending ? "Saving..." : editingId ? "Update ICP" : "Save ICP"}
            </Button>
            {editingId ? (
              <Button
                disabled={pending}
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
              >
                Cancel edit
              </Button>
            ) : null}
          </div>
        </form>
      </Panel>
      <Panel className="space-y-6">
        <SectionHeading
          eyebrow="Coverage"
          title="Current ICPs"
          description="Each ICP stays reusable for repeated Apollo searches and analytics cuts."
        />
        <div className="space-y-4">
          {icps.map((icp) => (
            <div className="rounded-[24px] border border-border/70 bg-sand/60 p-4" key={icp.id}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold">{icp.name}</h3>
                  <p className="text-sm text-ink/70">{icp.description || "No description provided."}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusPill label={`${icp.titles.length} titles`} tone="info" />
                  <Button
                    className="h-9 px-4"
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setEditingId(icp.id);
                      setForm(formFromIcp(icp));
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid gap-3 text-sm text-ink/70">
                <p>
                  <span className="font-semibold text-ink">Industries:</span> {icp.industries.join(", ") || "None"}
                </p>
                <p>
                  <span className="font-semibold text-ink">Person locations:</span> {icp.personLocations.join(", ") || "None"}
                </p>
                <p>
                  <span className="font-semibold text-ink">Company locations:</span> {icp.companyLocations.join(", ") || "None"}
                </p>
              </div>
            </div>
          ))}
          {icps.length === 0 ? <p className="text-sm text-ink/65">No ICPs yet.</p> : null}
        </div>
        <div className="rounded-[24px] border border-dashed border-border p-4 text-sm text-ink/70">
          <p className="font-semibold text-ink">Current draft preview</p>
          <p>Industries: {preview.industries.join(", ") || "n/a"}</p>
          <p>Person locations: {preview.personLocations.join(", ") || "n/a"}</p>
          <p>Company locations: {preview.companyLocations.join(", ") || "n/a"}</p>
        </div>
      </Panel>
    </div>
  );
}
