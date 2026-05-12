import Link from "next/link";

import { Panel, SectionHeading, StatusPill } from "@/components/ui-kit";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const toneByImportStatus = {
  PENDING: "warning",
  RUNNING: "info",
  COMPLETED: "success",
  FAILED: "danger"
} as const;

export default async function ImportsPage() {
  const imports = await prisma.leadSourceImport.findMany({
    include: {
      icp: true,
      _count: {
        select: {
          leads: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 50
  });

  return (
    <div className="space-y-6">
      <Panel className="space-y-5">
        <SectionHeading
          eyebrow="Sourcing"
          title="Import history"
          description="Every uploaded or Apollo-sourced batch stays inspectable, including processing counts and the leads attached to the batch."
        />
        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <table className="min-w-full divide-y divide-border/70 text-sm">
            <thead className="bg-ink/4 text-left">
              <tr>
                {["Created", "ICP", "Status", "Rows", "Imported", "Deduped", "Failed", "Leads", "Open"].map((column) => (
                  <th className="px-4 py-3 font-semibold text-ink/70" key={column}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-white/70">
              {imports.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-4 text-ink/70">{item.createdAt.toLocaleString()}</td>
                  <td className="px-4 py-4">{item.icp?.name ?? "No ICP"}</td>
                  <td className="px-4 py-4">
                    <StatusPill label={item.status} tone={toneByImportStatus[item.status]} />
                  </td>
                  <td className="px-4 py-4 text-ink/70">
                    {typeof item.requestPayload === "object" && item.requestPayload && "rowCount" in item.requestPayload
                      ? String(item.requestPayload.rowCount)
                      : item.totalPages}
                  </td>
                  <td className="px-4 py-4">{item.importedCount}</td>
                  <td className="px-4 py-4">{item.dedupedCount}</td>
                  <td className="px-4 py-4">{item.failedCount}</td>
                  <td className="px-4 py-4">{item._count.leads}</td>
                  <td className="px-4 py-4">
                    <Link className="font-semibold text-pine hover:text-pine/80" href={`/imports/${item.id}`}>
                      View
                    </Link>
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
