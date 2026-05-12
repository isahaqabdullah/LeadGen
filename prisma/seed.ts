import bcrypt from "bcryptjs";
import { DraftDecision, LeadStatus, PromptKind, SuppressionReason } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/config/env";
import { promptRegistry } from "@/lib/prompts/registry";

async function main() {
  const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: env.SEED_ADMIN_EMAIL },
    update: {
      passwordHash,
      name: "Admin"
    },
    create: {
      email: env.SEED_ADMIN_EMAIL,
      passwordHash,
      name: "Admin"
    }
  });

  await promptRegistry.syncPromptVersions();
  const researchPrompt = await prisma.promptVersion.findFirstOrThrow({
    where: { kind: PromptKind.RESEARCH, isActive: true }
  });
  const draftPrompt = await prisma.promptVersion.findFirstOrThrow({
    where: { kind: PromptKind.DRAFT_GENERATION, isActive: true }
  });
  const validatorPrompt = await prisma.promptVersion.findFirstOrThrow({
    where: { kind: PromptKind.VALIDATION_REWRITE, isActive: true }
  });

  const icp = await prisma.iCP.upsert({
    where: {
      id: "seed_icp_saas_ops"
    },
    update: {},
    create: {
      id: "seed_icp_saas_ops",
      name: "US B2B SaaS Revenue Ops",
      description: "Series A/B SaaS teams with lean RevOps and outbound pressure.",
      industries: ["B2B SaaS", "Software"],
      personLocations: ["United States"],
      companyLocations: ["United States"],
      employeeCountRanges: ["51,200", "201,500"],
      seniorities: ["director", "vp", "head"],
      titles: ["Head of Revenue Operations", "VP Sales", "Director of Growth"],
      keywords: ["pipeline", "outbound", "sales efficiency"],
      exclusions: ["agency", "consultancy"]
    }
  });

  const company = await prisma.company.upsert({
    where: { domain: "northstar.io" },
    update: {
      name: "Northstar",
      industry: "B2B SaaS",
      employeeCount: 180,
      location: "Austin, Texas"
    },
    create: {
      name: "Northstar",
      domain: "northstar.io",
      industry: "B2B SaaS",
      employeeCount: 180,
      location: "Austin, Texas",
      notes: "Demo company from seed data."
    }
  });

  const leadOne = await prisma.lead.upsert({
    where: {
      normalizedWorkEmail: "jane.doe@northstar.io"
    },
    update: {},
    create: {
      firstName: "Jane",
      lastName: "Doe",
      fullName: "Jane Doe",
      workEmail: "jane.doe@northstar.io",
      title: "Head of Revenue Operations",
      linkedinUrl: "linkedin.com/in/jane-doe",
      companyName: company.name,
      companyDomain: company.domain,
      location: "Austin, Texas",
      apolloPersonId: "apollo_jane_demo",
      rawApolloData: {
        source: "seed"
      },
      status: LeadStatus.APPROVED,
      source: "APOLLO",
      normalizedWorkEmail: "jane.doe@northstar.io",
      normalizedLinkedinUrl: "linkedin.com/in/jane-doe",
      normalizedFullName: "jane doe",
      normalizedCompanyDomain: "northstar.io",
      enrichmentFingerprint: "seed-jane",
      lastEnrichedAt: new Date(),
      companyId: company.id,
      icpId: icp.id
    }
  });

  const leadTwo = await prisma.lead.upsert({
    where: {
      normalizedWorkEmail: "alex.chan@northstar.io"
    },
    update: {},
    create: {
      firstName: "Alex",
      lastName: "Chan",
      fullName: "Alex Chan",
      workEmail: "alex.chan@northstar.io",
      title: "Director of Growth",
      linkedinUrl: "linkedin.com/in/alex-chan",
      companyName: company.name,
      companyDomain: company.domain,
      location: "Austin, Texas",
      apolloPersonId: "apollo_alex_demo",
      rawApolloData: {
        source: "seed"
      },
      status: LeadStatus.NEEDS_REVIEW,
      source: "APOLLO",
      normalizedWorkEmail: "alex.chan@northstar.io",
      normalizedLinkedinUrl: "linkedin.com/in/alex-chan",
      normalizedFullName: "alex chan",
      normalizedCompanyDomain: "northstar.io",
      enrichmentFingerprint: "seed-alex",
      lastEnrichedAt: new Date(),
      companyId: company.id,
      icpId: icp.id
    }
  });

  const leadThree = await prisma.lead.upsert({
    where: {
      normalizedWorkEmail: "maria.lopez@northstar.io"
    },
    update: {},
    create: {
      firstName: "Maria",
      lastName: "Lopez",
      fullName: "Maria Lopez",
      workEmail: "maria.lopez@northstar.io",
      title: "VP Sales",
      linkedinUrl: "linkedin.com/in/maria-lopez",
      companyName: company.name,
      companyDomain: company.domain,
      location: "Austin, Texas",
      apolloPersonId: "apollo_maria_demo",
      rawApolloData: {
        source: "seed"
      },
      status: LeadStatus.SUPPRESSED,
      source: "APOLLO",
      normalizedWorkEmail: "maria.lopez@northstar.io",
      normalizedLinkedinUrl: "linkedin.com/in/maria-lopez",
      normalizedFullName: "maria lopez",
      normalizedCompanyDomain: "northstar.io",
      enrichmentFingerprint: "seed-maria",
      lastEnrichedAt: new Date(),
      companyId: company.id,
      icpId: icp.id
    }
  });

  await prisma.leadContext.upsert({
    where: { id: "seed_context_jane" },
    update: {},
    create: {
      id: "seed_context_jane",
      leadId: leadOne.id,
      sourceFactsJson: {
        person: {
          fullName: leadOne.fullName,
          title: leadOne.title,
          email: leadOne.workEmail
        },
        company: {
          name: company.name,
          domain: company.domain,
          industry: company.industry
        },
        apollo: {
          source: "seed"
        },
        manualNotes: "Northstar is likely tightening pipeline quality after recent team growth."
      },
      inferenceJson: {
        summary: {
          companySummary: "Northstar appears to be a growth-stage B2B SaaS company.",
          personSummary: "Jane runs revenue operations and likely owns process and tooling decisions.",
          evidence: ["RevOps title", "180 employees", "B2B SaaS industry"]
        },
        inferredPainHypotheses: [
          {
            label: "Pipeline efficiency pressure",
            explanation: "Growth-stage RevOps teams often need more signal quality from outbound."
          }
        ],
        outreachAngleCandidates: [
          {
            label: "Tighten outbound targeting",
            rationale: "Focus on reducing wasted outbound volume with stronger research and personalization."
          }
        ],
        confidence: 78
      },
      sourceFingerprint: "seed-context-jane",
      manualCompanyNotes: "Northstar is likely tightening pipeline quality after recent team growth.",
      researchPromptVersionId: researchPrompt.id,
      contextQualityScore: 78
    }
  });

  const activeDraft = await prisma.draft.upsert({
    where: {
      leadId_version: {
        leadId: leadOne.id,
        version: 2
      }
    },
    update: {},
    create: {
      leadId: leadOne.id,
      version: 2,
      decision: DraftDecision.ACTIVE,
      angle: "Tighten outbound targeting",
      subject: "Northstar outbound quality",
      firstLine: "Jane, outbound quality usually becomes a RevOps bottleneck before volume does.",
      body: "You likely already have enough activity. The harder part is deciding which accounts deserve a rep's time and which messages sound specific enough to earn a reply.",
      cta: "Worth comparing notes on how you're deciding who gets personalized outreach today?",
      fullText:
        "Northstar outbound quality\n\nJane, outbound quality usually becomes a RevOps bottleneck before volume does.\n\nYou likely already have enough activity. The harder part is deciding which accounts deserve a rep's time and which messages sound specific enough to earn a reply.\n\nWorth comparing notes on how you're deciding who gets personalized outreach today?",
      promptVersionId: draftPrompt.id,
      promptVersionIdsJson: {
        draftPromptVersionId: draftPrompt.id,
        validatorPromptVersionId: validatorPrompt.id
      },
      aiModel: "gpt-5.4-mini",
      validationScore: 84,
      validationFlagsJson: {
        deterministicFlags: [],
        modelFlags: []
      },
      pipelineArtifactsJson: {
        source: "seed"
      },
      approvedByUserId: user.id,
      approvedAt: new Date()
    }
  });

  await prisma.draftValidation.upsert({
    where: { draftId: activeDraft.id },
    update: {},
    create: {
      draftId: activeDraft.id,
      validatorPromptVersionId: validatorPrompt.id,
      aiModel: "gpt-5.4-mini",
      score: 84,
      flagsJson: {
        deterministic: [],
        validator: []
      },
      reasons: ["Specific to RevOps and avoids fluff."],
      bannedPhraseHits: []
    }
  });

  await prisma.draft.upsert({
    where: {
      leadId_version: {
        leadId: leadOne.id,
        version: 1
      }
    },
    update: {},
    create: {
      leadId: leadOne.id,
      version: 1,
      decision: DraftDecision.SUPERSEDED,
      angle: "Generic intro",
      subject: "Quick idea for Northstar",
      firstLine: "Jane, noticed you're leading RevOps at Northstar.",
      body: "Thought it might be worth reaching out with a quick idea.",
      cta: "Open to a quick chat?",
      fullText:
        "Quick idea for Northstar\n\nJane, noticed you're leading RevOps at Northstar.\n\nThought it might be worth reaching out with a quick idea.\n\nOpen to a quick chat?",
      promptVersionId: draftPrompt.id,
      promptVersionIdsJson: {
        draftPromptVersionId: draftPrompt.id
      },
      aiModel: "gpt-5.4-mini",
      validationScore: 58,
      validationFlagsJson: {
        deterministicFlags: ["too_generic"],
        modelFlags: ["weak_specificity"]
      },
      pipelineArtifactsJson: {
        source: "seed"
      }
    }
  });

  const campaign = await prisma.campaign.upsert({
    where: {
      smartleadCampaignId: 1001
    },
    update: {},
    create: {
      smartleadCampaignId: 1001,
      name: "RevOps pilot",
      status: "ACTIVE",
      dailyCap: 40,
      metadataJson: {
        source: "seed"
      },
      lastSyncedAt: new Date()
    }
  });

  await prisma.campaignLead.upsert({
    where: {
      campaignId_leadId: {
        campaignId: campaign.id,
        leadId: leadOne.id
      }
    },
    update: {},
    create: {
      campaignId: campaign.id,
      leadId: leadOne.id,
      status: "PUSHED",
      smartleadLeadId: "demo_smartlead_1",
      customFieldsJson: {
        angle: "Tighten outbound targeting"
      },
      pushedAt: new Date()
    }
  });

  await prisma.suppression.upsert({
    where: { id: "seed_maria_suppression" },
    update: {},
    create: {
      id: "seed_maria_suppression",
      leadId: leadThree.id,
      email: leadThree.workEmail,
      companyDomain: leadThree.companyDomain,
      reason: SuppressionReason.MANUAL,
      source: "seed",
      notes: "Do not contact demo suppression.",
      createdByUserId: user.id
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
