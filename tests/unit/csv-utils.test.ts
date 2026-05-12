import { describe, expect, test } from "vitest";

import { defaultCsvCleaningRules, evaluateCsvLeadHygiene, mapCsvRowToLead, parseCsv } from "@/lib/utils/csv";

describe("csv utilities", () => {
  test("parses quoted CSV rows", () => {
    const parsed = parseCsv(`name,email,company_name\n"Jane Doe",jane@example.com,"Northstar, Inc."`);

    expect(parsed.headers).toEqual(["name", "email", "company_name"]);
    expect(parsed.records).toEqual([
      {
        name: "Jane Doe",
        email: "jane@example.com",
        company_name: "Northstar, Inc."
      }
    ]);
  });

  test("maps common CSV aliases into lead fields", () => {
    const mapped = mapCsvRowToLead({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      linkedin_url: "https://linkedin.com/in/jane-doe",
      company_name: "Northstar",
      website: "https://northstar.io",
      title: "Head of Revenue Operations",
      location: "Austin"
    });

    expect(mapped.fullName).toBe("Jane Doe");
    expect(mapped.companyDomain).toBe("northstar.io");
    expect(mapped.linkedinUrl).toBe("linkedin.com/in/jane-doe");
    expect(mapped.title).toBe("Head of Revenue Operations");
  });

  test("maps Apollo export fields into structured signals", () => {
    const mapped = mapCsvRowToLead({
      first_name: "Salah",
      last_name: "Ammari",
      title: "Supply Chain Director",
      email: "salah@example.com",
      email_status: "Verified",
      seniority: "Director",
      departments: "Operations",
      sub_departments: "Supply Chain",
      person_linkedin_url: "https://www.linkedin.com/in/salah",
      company_name: "WETICO",
      website: "https://wetico.com",
      company_linkedin_url: "https://www.linkedin.com/company/wetico",
      employees: "640",
      industry: "utilities",
      keywords: "water treatment, reverse osmosis, activated carbon, desalination",
      technologies: "Outlook, WordPress.org, Apache",
      annual_revenue: "82000000",
      total_funding: "255180000",
      latest_funding: "Debt Financing",
      latest_funding_amount: "255180000",
      last_raised_at: "2025-10-01T00:00:00+00:00",
      country: "Saudi Arabia",
      company_city: "Riyadh",
      company_country: "Saudi Arabia",
      email_open: "false",
      replied: "false",
      apollo_contact_id: "apollo_contact_1",
      apollo_account_id: "apollo_account_1"
    });

    expect(mapped.linkedinUrl).toBe("www.linkedin.com/in/salah");
    expect(mapped.companyDomain).toBe("wetico.com");
    expect(mapped.employeeCount).toBe(640);
    expect(mapped.companyIndustry).toBe("utilities");
    expect(mapped.apolloContactId).toBe("apollo_contact_1");
    expect(mapped.apolloCsvSignals.company.keywords).toContain("activated carbon");
    expect(mapped.apolloCsvSignals.company.technologies).toContain("WordPress.org");
    expect(mapped.apolloCsvSignals.company.annualRevenue).toBe(82000000);
    expect(mapped.apolloCsvSignals.engagement.emailOpen).toBe(false);
  });

  test("flags Apollo rows that should be cleaned before outbound", () => {
    const seen = new Set<string>();
    const missingEmail = mapCsvRowToLead({
      first_name: "Amir",
      last_name: "Fathy",
      company_name: "IETOS",
      website: "https://ietos.com",
      email_status: "Unavailable"
    });
    const bounced = mapCsvRowToLead({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      company_name: "Northstar",
      website: "https://northstar.io",
      email_status: "Verified",
      email_bounced: "true"
    });
    const duplicate = mapCsvRowToLead({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      company_name: "Northstar",
      website: "https://northstar.io",
      email_status: "Verified"
    });

    expect(evaluateCsvLeadHygiene(missingEmail, { activeRules: defaultCsvCleaningRules, seenKeys: seen }).skipReasons.map((flag) => flag.code)).toContain(
      "missingWorkEmail"
    );

    const bouncedResult = evaluateCsvLeadHygiene(bounced, { activeRules: defaultCsvCleaningRules, seenKeys: seen });
    expect(bouncedResult.skipReasons.map((flag) => flag.code)).toContain("emailBounced");
    seen.add(bouncedResult.importKey);

    expect(evaluateCsvLeadHygiene(duplicate, { activeRules: defaultCsvCleaningRules, seenKeys: seen }).skipReasons.map((flag) => flag.code)).toContain(
      "duplicateInFile"
    );
  });
});
