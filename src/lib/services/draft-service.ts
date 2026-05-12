import { AuditActorType, DraftDecision, LeadStatus, PromptKind, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { openaiDraftService } from "@/lib/integrations/openai-draft-service";
import { auditService } from "@/lib/services/audit-service";
import { leadScoringService } from "@/lib/services/lead-scoring-service";
import { researchService } from "@/lib/services/research-service";
import { angleSelectionSchema, draftOutputSchema, validatorOutputSchema } from "@/types/domain";
import { buildFullText } from "@/lib/utils/text";
import { HttpError } from "@/lib/utils/http";

type DraftOptions = {
  escalation: boolean;
  targetWordCount: number;
};

export class DraftService {
  async generateDraft(leadId: string, options: DraftOptions) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId }
    });

    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }

    const context = await researchService.getOrBuildLatestContext(leadId);
    if (!context) {
      throw new HttpError(500, "Lead context could not be created");
    }
    const sourceFacts = context.sourceFactsJson as Record<string, unknown>;
    const inference = context.inferenceJson as {
      summary: unknown;
      inferredPainHypotheses: unknown;
      outreachAngleCandidates: Array<Record<string, unknown>>;
      confidence: number;
    };

    const model = options.escalation ? "gpt-5.4" : "gpt-5.4-mini";

    const angleSelection = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.ANGLE_SELECTION,
      schemaName: "selected_outreach_angle",
      schema: angleSelectionSchema,
      model,
      payload: {
        facts: sourceFacts,
        angles: inference.outreachAngleCandidates
      }
    });

    const selectedAngle =
      inference.outreachAngleCandidates.find((angle) => angle.label === angleSelection.parsed.selectedLabel) ??
      inference.outreachAngleCandidates[0];

    const draftResponse = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.DRAFT_GENERATION,
      schemaName: "outbound_draft",
      schema: draftOutputSchema,
      model,
      payload: {
        facts: sourceFacts,
        contextSummary: inference.summary,
        painHypotheses: inference.inferredPainHypotheses,
        selectedAngle,
        targetWordCount: options.targetWordCount
      }
    });

    const fullText = buildFullText(
      draftResponse.parsed.subject,
      draftResponse.parsed.firstLine,
      draftResponse.parsed.body,
      draftResponse.parsed.cta
    );

    const deterministic = leadScoringService.validateDraft(fullText, draftResponse.parsed.wordCount, context.contextQualityScore);

    const validatorResponse = await openaiDraftService.runStructuredPrompt({
      kind: PromptKind.VALIDATION_REWRITE,
      schemaName: "validated_outbound_draft",
      schema: validatorOutputSchema,
      model,
      payload: {
        facts: sourceFacts,
        selectedAngle,
        draft: draftResponse.parsed,
        deterministicValidation: deterministic
      }
    });

    const finalScore = Math.round((deterministic.score + validatorResponse.parsed.score) / 2);
    const finalStatus = finalScore < 70 || context.contextQualityScore < 45 ? LeadStatus.NEEDS_REVIEW : LeadStatus.DRAFTED;

    const version = (await prisma.draft.count({ where: { leadId } })) + 1;

    await prisma.draft.updateMany({
      where: {
        leadId,
        decision: DraftDecision.ACTIVE
      },
      data: {
        decision: DraftDecision.SUPERSEDED
      }
    });

    const draft = await prisma.draft.create({
      data: {
        leadId,
        version,
        decision: DraftDecision.ACTIVE,
        angle: angleSelection.parsed.selectedLabel,
        subject: validatorResponse.parsed.revisedSubject,
        firstLine: validatorResponse.parsed.revisedFirstLine,
        body: validatorResponse.parsed.revisedBody,
        cta: validatorResponse.parsed.revisedCta,
        fullText: validatorResponse.parsed.revisedFullText,
        promptVersionId: draftResponse.promptVersionId,
        promptVersionIdsJson: {
          angleSelectionPromptVersionId: angleSelection.promptVersionId,
          draftPromptVersionId: draftResponse.promptVersionId,
          validatorPromptVersionId: validatorResponse.promptVersionId
        } as Prisma.InputJsonValue,
        aiModel: model,
        validationScore: finalScore,
        validationFlagsJson: {
          deterministicFlags: deterministic.flags,
          modelFlags: validatorResponse.parsed.flags
        } as Prisma.InputJsonValue,
        pipelineArtifactsJson: {
          selectedAngle,
          angleSelection: angleSelection.parsed,
          rawDraft: draftResponse.parsed,
          contextId: context.id
        } as Prisma.InputJsonValue
      }
    });

    await prisma.draftValidation.create({
      data: {
        draftId: draft.id,
        validatorPromptVersionId: validatorResponse.promptVersionId,
        aiModel: model,
        score: finalScore,
        flagsJson: {
          deterministic: deterministic.flags,
          validator: validatorResponse.parsed.flags
        } as Prisma.InputJsonValue,
        reasons: [...deterministic.reasons, ...validatorResponse.parsed.reasons],
        bannedPhraseHits: [...new Set([...deterministic.bannedPhraseHits, ...validatorResponse.parsed.bannedPhraseHits])]
      }
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: {
        status: finalStatus
      }
    });

    await auditService.log({
      actorType: AuditActorType.SYSTEM,
      action: "lead.drafted",
      entityType: "Lead",
      entityId: leadId,
      metadataJson: {
        draftId: draft.id,
        score: finalScore
      }
    });

    return prisma.draft.findUnique({
      where: { id: draft.id },
      include: {
        validation: true
      }
    });
  }

  async updateActiveDraft(
    leadId: string,
    input: {
      draftId: string;
      angle?: string;
      subject: string;
      firstLine: string;
      body: string;
      cta: string;
      reviewNotes?: string;
    },
    editedByUserId: string
  ) {
    const draft = await prisma.draft.findFirst({
      where: {
        id: input.draftId,
        leadId,
        decision: DraftDecision.ACTIVE
      }
    });

    if (!draft) {
      throw new HttpError(404, "Active draft not found");
    }

    const latestContext = await prisma.leadContext.findFirst({
      where: { leadId },
      orderBy: { createdAt: "desc" }
    });

    const fullText = buildFullText(input.subject, input.firstLine, input.body, input.cta);
    const wordCount = fullText.split(/\s+/).filter(Boolean).length;
    const deterministic = leadScoringService.validateDraft(fullText, wordCount, latestContext?.contextQualityScore ?? 60);
    const nextStatus = deterministic.recommendedStatus;

    await prisma.draft.update({
      where: { id: draft.id },
      data: {
        angle: input.angle ?? draft.angle,
        subject: input.subject,
        firstLine: input.firstLine,
        body: input.body,
        cta: input.cta,
        fullText,
        validationScore: deterministic.score,
        validationFlagsJson: {
          deterministicFlags: deterministic.flags,
          modelFlags: []
        } as Prisma.InputJsonValue,
        approvedByUserId: null,
        approvedAt: null,
        editedByUserId,
        editedAt: new Date(),
        reviewNotes: input.reviewNotes?.trim() || null
      },
      include: {
        validation: true
      }
    });

    await prisma.draftValidation.upsert({
      where: { draftId: draft.id },
      update: {
        aiModel: draft.aiModel,
        score: deterministic.score,
        flagsJson: {
          deterministic: deterministic.flags,
          validator: []
        } as Prisma.InputJsonValue,
        reasons: deterministic.reasons,
        bannedPhraseHits: deterministic.bannedPhraseHits
      },
      create: {
        draftId: draft.id,
        aiModel: draft.aiModel,
        score: deterministic.score,
        flagsJson: {
          deterministic: deterministic.flags,
          validator: []
        } as Prisma.InputJsonValue,
        reasons: deterministic.reasons,
        bannedPhraseHits: deterministic.bannedPhraseHits
      }
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: {
        status: nextStatus
      }
    });

    await auditService.log({
      actorType: AuditActorType.USER,
      actorUserId: editedByUserId,
      action: "draft.edited",
      entityType: "Draft",
      entityId: draft.id,
      metadataJson: {
        leadId,
        score: deterministic.score,
        flags: deterministic.flags
      }
    });

    return prisma.draft.findUnique({
      where: { id: draft.id },
      include: {
        validation: true
      }
    });
  }
}

export const draftService = new DraftService();
