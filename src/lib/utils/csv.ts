import { buildFullName, companyDomainFromEmail, normalizeText, normalizeUrl } from "@/lib/utils/text";

type CsvRow = Record<string, string>;

export const csvCleaningRuleValues = [
  "missingWorkEmail",
  "unverifiedEmail",
  "lowEmailConfidence",
  "catchAllEmail",
  "emailBounced",
  "alreadyReplied",
  "alreadyContacted",
  "doNotCall",
  "duplicateInFile"
] as const;

export type CsvCleaningRule = (typeof csvCleaningRuleValues)[number];

export const defaultCsvCleaningRules: CsvCleaningRule[] = [
  "missingWorkEmail",
  "unverifiedEmail",
  "lowEmailConfidence",
  "emailBounced",
  "alreadyReplied",
  "alreadyContacted",
  "doNotCall",
  "duplicateInFile"
];

export const csvCleaningRuleLabels: Record<CsvCleaningRule, string> = {
  missingWorkEmail: "missing work email",
  unverifiedEmail: "unverified email",
  lowEmailConfidence: "low email confidence",
  catchAllEmail: "catch-all email",
  emailBounced: "email bounced",
  alreadyReplied: "already replied",
  alreadyContacted: "already contacted",
  doNotCall: "do not call",
  duplicateInFile: "duplicate in file"
};

export type CsvLeadHygieneFlag = {
  code: CsvCleaningRule;
  label: string;
  value?: string;
};

const headerAliases: Record<string, string[]> = {
  firstName: ["first_name", "firstname", "first"],
  lastName: ["last_name", "lastname", "last"],
  fullName: ["full_name", "fullname", "name"],
  workEmail: ["work_email", "email", "email_address", "business_email"],
  title: ["job_title", "title", "role", "position"],
  linkedinUrl: ["linkedin", "linkedin_url", "linkedin_profile", "linkedin_profile_url", "person_linkedin_url"],
  companyName: ["company", "company_name", "company_name_for_emails", "organization", "account_name"],
  companyDomain: ["company_domain", "domain", "website_domain"],
  website: ["website", "company_website", "company_url"],
  location: ["location", "city", "region", "geo"]
};

function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function splitCsvLine(input: string) {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
      continue;
    }

    currentField += char;
  }

  currentRow.push(currentField);
  if (currentRow.some((value) => value.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function findValue(row: CsvRow, key: keyof typeof headerAliases) {
  const aliases = headerAliases[key];

  for (const alias of aliases) {
    if (row[alias]) {
      return row[alias];
    }
  }

  return "";
}

function findAnyValue(row: CsvRow, aliases: string[]) {
  for (const alias of aliases) {
    if (row[alias]) {
      return row[alias];
    }
  }

  return "";
}

function splitList(value: string, limit = 40) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function parseNumber(value: string) {
  const cleaned = value.replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseBoolean(value: string) {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (["true", "yes", "1"].includes(normalized)) return true;
  if (["false", "no", "0"].includes(normalized)) return false;
  return null;
}

function normalizedMetric(value: string | null | undefined) {
  return normalizeText(value ?? "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function hasUnverifiedEmailStatus(value: string | null | undefined) {
  const normalized = normalizedMetric(value);
  if (!normalized) return false;

  return !["verified", "valid"].includes(normalized);
}

function hasLowEmailConfidence(value: string | null | undefined) {
  const normalized = normalizedMetric(value);
  if (!normalized) return false;

  const numericValue = parseNumber(value ?? "");
  if (numericValue !== null) {
    return numericValue > 1 ? numericValue < 70 : numericValue < 0.7;
  }

  return ["low", "very_low", "poor", "weak"].includes(normalized);
}

function hasCatchAllStatus(value: string | null | undefined) {
  const normalized = normalizedMetric(value);
  if (!normalized) return false;

  return !["false", "no", "none", "not_catch_all", "notcatchall"].includes(normalized);
}

function joinedLocation(...parts: Array<string | null | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
}

function compactJson<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => compactJson(item)).filter((item) => item !== null && item !== "" && !(Array.isArray(item) && item.length === 0)) as T;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([key, entry]) => [key, compactJson(entry)])
        .filter(([, entry]) => entry !== null && entry !== undefined && entry !== "" && !(Array.isArray(entry) && entry.length === 0))
    ) as T;
  }

  return value;
}

export function parseCsv(text: string) {
  const rows = splitCsvLine(text.trim());
  if (rows.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = rows[0].map((header) => normalizeHeader(header));
  const records = rows.slice(1).map((columns) => {
    const record: CsvRow = {};

    headers.forEach((header, index) => {
      record[header] = (columns[index] ?? "").trim();
    });

    return record;
  });

  return {
    headers,
    records: records.filter((record) => Object.values(record).some(Boolean))
  };
}

export function mapCsvRowToLead(row: CsvRow) {
  const firstName = findValue(row, "firstName") || null;
  const lastName = findValue(row, "lastName") || null;
  const rawFullName = findValue(row, "fullName") || null;
  const workEmail = findValue(row, "workEmail") || null;
  const title = findValue(row, "title") || null;
  const linkedinUrl = normalizeUrl(findValue(row, "linkedinUrl")) || null;
  const companyName = findValue(row, "companyName") || null;
  const website = findValue(row, "website") || null;
  const personLocation =
    findValue(row, "location") ||
    joinedLocation(findAnyValue(row, ["city"]), findAnyValue(row, ["state"]), findAnyValue(row, ["country"]));
  const companyLocation = joinedLocation(
    findAnyValue(row, ["company_city"]),
    findAnyValue(row, ["company_state"]),
    findAnyValue(row, ["company_country"])
  );
  const normalizedWebsite = website
    ? website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
    : "";
  const companyDomain =
    normalizeText(findValue(row, "companyDomain") || normalizedWebsite) ||
    companyDomainFromEmail(workEmail);
  const employeeCount = parseNumber(findAnyValue(row, ["employees", "employee_count", "number_of_employees"]));
  const annualRevenue = parseNumber(findAnyValue(row, ["annual_revenue"]));
  const totalFunding = parseNumber(findAnyValue(row, ["total_funding"]));
  const latestFundingAmount = parseNumber(findAnyValue(row, ["latest_funding_amount"]));
  const keywords = splitList(findAnyValue(row, ["keywords"]), 60);
  const technologies = splitList(findAnyValue(row, ["technologies"]), 40);
  const emailStatus = findAnyValue(row, ["email_status"]) || null;
  const emailConfidence = findAnyValue(row, ["email_confidence"]) || null;
  const catchAllStatus = findAnyValue(row, ["primary_email_catch_all_status"]) || null;
  const lastContacted = findAnyValue(row, ["last_contacted"]) || null;
  const emailSent = parseBoolean(findAnyValue(row, ["email_sent"]));
  const emailOpen = parseBoolean(findAnyValue(row, ["email_open"]));
  const emailBounced = parseBoolean(findAnyValue(row, ["email_bounced"]));
  const replied = parseBoolean(findAnyValue(row, ["replied"]));
  const demoed = parseBoolean(findAnyValue(row, ["demoed"]));
  const doNotCall = parseBoolean(findAnyValue(row, ["do_not_call"]));
  const apolloCsvSignals = compactJson({
    contact: {
      apolloContactId: findAnyValue(row, ["apollo_contact_id"]) || null,
      seniority: findAnyValue(row, ["seniority"]) || null,
      departments: splitList(findAnyValue(row, ["departments"]), 10),
      subDepartments: splitList(findAnyValue(row, ["sub_departments"]), 10),
      emailStatus,
      emailConfidence,
      emailSource: findAnyValue(row, ["primary_email_source"]) || null,
      emailVerificationSource: findAnyValue(row, ["primary_email_verification_source"]) || null,
      emailLastVerifiedAt: findAnyValue(row, ["primary_email_last_verified_at"]) || null,
      catchAllStatus,
      stage: findAnyValue(row, ["stage"]) || null,
      lists: findAnyValue(row, ["lists"]) || null,
      lastContacted
    },
    company: {
      apolloAccountId: findAnyValue(row, ["apollo_account_id"]) || null,
      employeeCount,
      industry: findAnyValue(row, ["industry"]) || null,
      keywords,
      technologies,
      companyLinkedinUrl: normalizeUrl(findAnyValue(row, ["company_linkedin_url"])) || null,
      facebookUrl: findAnyValue(row, ["facebook_url"]) || null,
      twitterUrl: findAnyValue(row, ["twitter_url"]) || null,
      address: findAnyValue(row, ["company_address"]) || null,
      location: companyLocation || null,
      phone: findAnyValue(row, ["company_phone", "corporate_phone"]) || null,
      annualRevenue,
      totalFunding,
      latestFunding: findAnyValue(row, ["latest_funding"]) || null,
      latestFundingAmount,
      lastRaisedAt: findAnyValue(row, ["last_raised_at"]) || null,
      subsidiaryOf: findAnyValue(row, ["subsidiary_of"]) || null,
      numberOfRetailLocations: parseNumber(findAnyValue(row, ["number_of_retail_locations"]))
    },
    engagement: {
      emailSent,
      emailOpen,
      emailBounced,
      replied,
      demoed,
      doNotCall
    }
  });

  return {
    firstName,
    lastName,
    fullName: buildFullName(firstName, lastName, rawFullName),
    workEmail,
    title,
    linkedinUrl,
    companyName,
    companyDomain: companyDomain || null,
    location: personLocation || null,
    companyLocation: companyLocation || null,
    companyIndustry: findAnyValue(row, ["industry"]) || null,
    employeeCount,
    annualRevenue,
    totalFunding,
    latestFunding: findAnyValue(row, ["latest_funding"]) || null,
    latestFundingAmount,
    lastRaisedAt: findAnyValue(row, ["last_raised_at"]) || null,
    seniority: findAnyValue(row, ["seniority"]) || null,
    departments: splitList(findAnyValue(row, ["departments"]), 10),
    subDepartments: splitList(findAnyValue(row, ["sub_departments"]), 10),
    emailStatus,
    emailConfidence,
    catchAllStatus,
    lastContacted,
    emailSent,
    emailOpen,
    emailBounced,
    replied,
    demoed,
    doNotCall,
    keywords,
    technologies,
    companyLinkedinUrl: normalizeUrl(findAnyValue(row, ["company_linkedin_url"])) || null,
    apolloContactId: findAnyValue(row, ["apollo_contact_id"]) || null,
    apolloAccountId: findAnyValue(row, ["apollo_account_id"]) || null,
    apolloCsvSignals,
    rawRow: row
  };
}

type CsvLeadMapping = ReturnType<typeof mapCsvRowToLead>;

export function buildCsvLeadImportKey(mapped: CsvLeadMapping) {
  return mapped.workEmail?.toLowerCase() || `${mapped.fullName.toLowerCase()}|${mapped.companyDomain ?? ""}`;
}

export function evaluateCsvLeadHygiene(
  mapped: CsvLeadMapping,
  options: {
    activeRules?: CsvCleaningRule[];
    seenKeys?: ReadonlySet<string>;
  } = {}
) {
  const activeRules = new Set(options.activeRules ?? []);
  const importKey = buildCsvLeadImportKey(mapped);
  const flags: CsvLeadHygieneFlag[] = [];

  function addFlag(code: CsvCleaningRule, value?: string | null) {
    flags.push({
      code,
      label: csvCleaningRuleLabels[code],
      value: value ?? undefined
    });
  }

  if (!mapped.workEmail) addFlag("missingWorkEmail");
  if (mapped.workEmail && hasUnverifiedEmailStatus(mapped.emailStatus)) addFlag("unverifiedEmail", mapped.emailStatus);
  if (mapped.workEmail && hasLowEmailConfidence(mapped.emailConfidence)) addFlag("lowEmailConfidence", mapped.emailConfidence);
  if (mapped.workEmail && hasCatchAllStatus(mapped.catchAllStatus)) addFlag("catchAllEmail", mapped.catchAllStatus);
  if (mapped.emailBounced) addFlag("emailBounced");
  if (mapped.replied) addFlag("alreadyReplied");
  if (mapped.emailSent || mapped.lastContacted) addFlag("alreadyContacted", mapped.lastContacted);
  if (mapped.doNotCall) addFlag("doNotCall");
  if (importKey && options.seenKeys?.has(importKey)) addFlag("duplicateInFile");

  const skipReasons = flags.filter((flag) => activeRules.has(flag.code));

  return {
    flags,
    importKey,
    shouldSkip: skipReasons.length > 0,
    skipReasons
  };
}
