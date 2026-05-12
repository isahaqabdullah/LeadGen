import { LeadStatus } from "@prisma/client";
import { describe, expect, test } from "vitest";

import { leadScoringService } from "@/lib/services/lead-scoring-service";

describe("leadScoringService", () => {
  test("flags banned phrases and low-context drafts", () => {
    const result = leadScoringService.validateDraft(
      "Hope you're doing well. This AI-powered platform will revolutionize your outbound motions.",
      14,
      35
    );

    expect(result.flags).toContain("contains_banned_phrase");
    expect(result.flags).toContain("low_context_quality");
    expect(result.recommendedStatus).toBe(LeadStatus.NEEDS_REVIEW);
    expect(result.bannedPhraseHits).toEqual(expect.arrayContaining(["hope you're doing well", "ai-powered", "revolutionize"]));
  });

  test("keeps strong drafts in drafted state", () => {
    const result = leadScoringService.validateDraft(
      "Jane, outbound quality usually becomes a RevOps bottleneck before volume does. Worth comparing notes on how you're deciding which accounts deserve custom outreach today?",
      24,
      80
    );

    expect(result.recommendedStatus).toBe(LeadStatus.DRAFTED);
    expect(result.score).toBeGreaterThan(70);
  });
});
