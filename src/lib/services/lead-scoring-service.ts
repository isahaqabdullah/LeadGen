import { LeadStatus } from "@prisma/client";

type DeterministicValidationResult = {
  score: number;
  flags: string[];
  reasons: string[];
  bannedPhraseHits: string[];
  recommendedStatus: LeadStatus;
};

const bannedPhrases = [
  "hope you're doing well",
  "revolutionize",
  "cutting-edge",
  "just following up",
  "ai-powered"
];

export class LeadScoringService {
  scoreContextQuality(facts: {
    person: { title?: string | null; email?: string | null; linkedinUrl?: string | null; location?: string | null };
    company: { name?: string | null; domain?: string | null; industry?: string | null; employeeCount?: number | null; location?: string | null };
    manualNotes?: string | null;
  }) {
    const signals = [
      facts.person.title,
      facts.person.email,
      facts.person.linkedinUrl,
      facts.person.location,
      facts.company.name,
      facts.company.domain,
      facts.company.industry,
      facts.company.location,
      typeof facts.company.employeeCount === "number" ? String(facts.company.employeeCount) : null,
      facts.manualNotes
    ].filter(Boolean).length;

    return Math.min(100, signals * 10);
  }

  validateDraft(fullText: string, wordCount: number, contextQualityScore: number): DeterministicValidationResult {
    const lowered = fullText.toLowerCase();
    const bannedPhraseHits = bannedPhrases.filter((phrase) => lowered.includes(phrase));
    const flags: string[] = [];
    const reasons: string[] = [];
    let score = 100;

    if (wordCount < 60 || wordCount > 120) {
      flags.push("word_count_out_of_range");
      reasons.push(`Word count ${wordCount} is outside the 60-120 target.`);
      score -= 15;
    }

    if (bannedPhraseHits.length > 0) {
      flags.push("contains_banned_phrase");
      reasons.push(`Contains banned phrases: ${bannedPhraseHits.join(", ")}.`);
      score -= bannedPhraseHits.length * 12;
    }

    if (lowered.includes("congrats") || lowered.includes("impressed by")) {
      flags.push("potential_flattery");
      reasons.push("Potential compliment detected; review whether evidence supports it.");
      score -= 10;
    }

    if (contextQualityScore < 50) {
      flags.push("low_context_quality");
      reasons.push("Context quality is low, so any personalization should be reviewed manually.");
      score -= 20;
    }

    if (!lowered.includes("?")) {
      flags.push("missing_question_cta");
      reasons.push("CTA does not appear to ask a low-friction question.");
      score -= 8;
    }

    const recommendedStatus = score < 70 || contextQualityScore < 45 ? LeadStatus.NEEDS_REVIEW : LeadStatus.DRAFTED;

    return {
      score: Math.max(0, score),
      flags,
      reasons,
      bannedPhraseHits,
      recommendedStatus
    };
  }
}

export const leadScoringService = new LeadScoringService();
