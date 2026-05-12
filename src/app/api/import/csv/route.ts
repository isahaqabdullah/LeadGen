import { NextResponse } from "next/server";

import { handleRouteError, requireApiAdmin } from "@/lib/auth/api";
import { enqueueCsvImportJob } from "@/lib/queue";
import { leadService } from "@/lib/services/lead-service";
import { csvCleaningRuleValues, defaultCsvCleaningRules, parseCsv, type CsvCleaningRule } from "@/lib/utils/csv";
import { csvImportMetadataSchema } from "@/types/domain";

const MAX_CSV_ROWS = 2000;
const MAX_CSV_BYTES = 5 * 1024 * 1024;
const allowedCleaningRules = new Set<string>(csvCleaningRuleValues);

function parseCleaningRules(value: FormDataEntryValue | null): CsvCleaningRule[] {
  if (!value) return defaultCsvCleaningRules;

  try {
    const parsed = JSON.parse(String(value)) as unknown;
    if (!Array.isArray(parsed)) return defaultCsvCleaningRules;

    const rules = parsed.filter((rule): rule is CsvCleaningRule => typeof rule === "string" && allowedCleaningRules.has(rule));
    return rules.length > 0 ? rules : defaultCsvCleaningRules;
  } catch {
    return defaultCsvCleaningRules;
  }
}

export async function POST(request: Request) {
  const session = await requireApiAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const formData = await request.formData();
    const icpId = String(formData.get("icpId") ?? "");
    const enrichWithApollo = String(formData.get("enrichWithApollo") ?? "false") === "true";
    const cleanImport = String(formData.get("cleanImport") ?? "false") === "true";
    const cleaningRules = cleanImport ? parseCleaningRules(formData.get("cleaningRules")) : [];
    const manualCompanyNotes = String(formData.get("manualCompanyNotes") ?? "").trim() || undefined;
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
    }

    if (file.size > MAX_CSV_BYTES) {
      return NextResponse.json({ error: "CSV file exceeds 5MB limit" }, { status: 400 });
    }

    const text = await file.text();
    const parsed = parseCsv(text);

    if (parsed.records.length > MAX_CSV_ROWS) {
      return NextResponse.json({ error: `CSV exceeds ${MAX_CSV_ROWS} supported rows for v1` }, { status: 400 });
    }

    const metadata = csvImportMetadataSchema.parse({
      icpId,
      enrichWithApollo,
      manualCompanyNotes,
      cleanImport,
      cleaningRules,
      fileName: file.name,
      rowCount: parsed.records.length,
      headers: parsed.headers
    });

    const importRecord = await leadService.createCsvImport({
      icpId: metadata.icpId,
      requestPayload: metadata,
      rawRows: parsed.records
    });

    const job = await enqueueCsvImportJob({
      importId: importRecord.id,
      enrichWithApollo,
      manualCompanyNotes,
      cleanImport,
      cleaningRules
    });

    return NextResponse.json(
      {
        data: {
          importId: importRecord.id,
          jobId: job.id,
          rowCount: parsed.records.length
        }
      },
      { status: 202 }
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
