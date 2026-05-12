import { describe, expect, test } from "vitest";

import { apolloService } from "@/lib/integrations/apollo-service";

describe("apolloService", () => {
  test("maps ICP filters into apollo params", () => {
    const params = apolloService.mapIcpToSearchParams(
      {
        id: "icp_1",
        name: "Demo",
        description: null,
        industries: ["Software"],
        personLocations: ["United States"],
        companyLocations: ["United States"],
        employeeCountRanges: ["51,200"],
        seniorities: ["director"],
        titles: ["Head of Revenue Operations"],
        keywords: ["pipeline", "outbound"],
        exclusions: [],
        createdAt: new Date(),
        updatedAt: new Date()
      },
      2,
      25
    );

    expect(params.getAll("person_titles[]")).toContain("Head of Revenue Operations");
    expect(params.getAll("organization_num_employees_ranges[]")).toContain("51,200");
    expect(params.get("page")).toBe("2");
    expect(params.get("per_page")).toBe("25");
    expect(params.get("q_keywords")).toBe("pipeline outbound");
  });
});
