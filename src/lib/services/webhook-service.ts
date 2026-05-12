import { AuditActorType, CampaignLeadStatus, LeadStatus, SmartleadEventType, SuppressionReason, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/lib/services/audit-service";
import type { NormalizedWebhook } from "@/types/domain";
import { normalizeEmail } from "@/lib/utils/text";
import { HttpError } from "@/lib/utils/http";

function mapEventType(raw: string): SmartleadEventType {
  const normalized = raw.trim().toUpperCase();

  if (["EMAIL_REPLIED", "REPLIED", "LEAD_REPLIED", "EMAIL_REPLY"].includes(normalized)) {
    return SmartleadEventType.EMAIL_REPLIED;
  }
  if (["EMAIL_OPENED", "OPENED", "LEAD_OPENED", "EMAIL_OPEN"].includes(normalized)) {
    return SmartleadEventType.EMAIL_OPENED;
  }
  if (["EMAIL_CLICKED", "CLICKED", "LEAD_CLICKED", "EMAIL_LINK_CLICK"].includes(normalized)) {
    return SmartleadEventType.EMAIL_CLICKED;
  }
  if (["EMAIL_BOUNCED", "BOUNCED", "LEAD_BOUNCED"].includes(normalized)) {
    return SmartleadEventType.EMAIL_BOUNCED;
  }
  if (["EMAIL_UNSUBSCRIBED", "UNSUBSCRIBED", "LEAD_UNSUBSCRIBED"].includes(normalized)) {
    return SmartleadEventType.EMAIL_UNSUBSCRIBED;
  }
  if (["EMAIL_SENT", "SENT"].includes(normalized)) {
    return SmartleadEventType.EMAIL_SENT;
  }

  return SmartleadEventType.UNKNOWN;
}

export class WebhookService {
  normalizePayload(payload: Record<string, unknown>): NormalizedWebhook {
    const rawEventType = String(payload.event_type ?? payload.event ?? "UNKNOWN");
    const eventType = mapEventType(rawEventType);
    const timestamp = String(payload.timestamp ?? "");
    const campaignId = typeof payload.campaign_id === "number" ? payload.campaign_id : null;
    const leadId = typeof payload.lead_id === "number" ? String(payload.lead_id) : null;
    const leadEmail =
      typeof payload.lead_email === "string"
        ? payload.lead_email
        : typeof payload.lead === "object" && payload.lead && typeof (payload.lead as Record<string, unknown>).email === "string"
          ? ((payload.lead as Record<string, unknown>).email as string)
          : null;
    const replyMessageId =
      typeof payload.reply === "object" && payload.reply && typeof (payload.reply as Record<string, unknown>).message_id === "string"
        ? ((payload.reply as Record<string, unknown>).message_id as string)
        : null;

    return {
      eventType,
      rawEventType,
      smartleadCampaignId: campaignId,
      smartleadLeadId: leadId,
      leadEmail,
      idempotencyKey: [eventType, campaignId ?? "", leadId ?? normalizeEmail(leadEmail) ?? "", timestamp, replyMessageId ?? ""].join("|")
    };
  }

  async storeIncomingWebhook(payload: Record<string, unknown>) {
    const normalized = this.normalizePayload(payload);

    const campaign = normalized.smartleadCampaignId
      ? await prisma.campaign.findUnique({
          where: {
            smartleadCampaignId: normalized.smartleadCampaignId
          }
        })
      : null;

    const lead = normalized.leadEmail
      ? await prisma.lead.findFirst({
          where: {
            normalizedWorkEmail: normalizeEmail(normalized.leadEmail)
          }
        })
      : null;

    const event = await prisma.smartleadWebhookEvent.upsert({
      where: { smartleadEventKey: normalized.idempotencyKey },
      update: {},
      create: {
        smartleadEventKey: normalized.idempotencyKey,
        campaignId: campaign?.id ?? null,
        leadId: lead?.id ?? null,
        smartleadCampaignId: normalized.smartleadCampaignId,
        smartleadLeadId: normalized.smartleadLeadId,
        leadEmail: normalized.leadEmail,
        rawEventType: normalized.rawEventType,
        normalizedEventType: normalized.eventType,
        payloadJson: payload as Prisma.InputJsonValue
      }
    });

    return event;
  }

  async processWebhookEvent(webhookEventId: string) {
    const webhookEvent = await prisma.smartleadWebhookEvent.findUnique({
      where: { id: webhookEventId }
    });

    if (!webhookEvent) {
      throw new HttpError(404, "Webhook event not found");
    }

    if (webhookEvent.processedAt) {
      return webhookEvent;
    }

    const lead =
      webhookEvent.leadId
        ? await prisma.lead.findUnique({ where: { id: webhookEvent.leadId } })
        : webhookEvent.leadEmail
          ? await prisma.lead.findFirst({
              where: {
                normalizedWorkEmail: normalizeEmail(webhookEvent.leadEmail)
              }
            })
          : null;

    if (lead) {
      switch (webhookEvent.normalizedEventType) {
        case SmartleadEventType.EMAIL_REPLIED:
          await prisma.lead.update({
            where: { id: lead.id },
            data: { status: LeadStatus.REPLIED }
          });
          await prisma.suppression.create({
            data: {
              leadId: lead.id,
              email: lead.workEmail,
              companyDomain: lead.companyDomain,
              source: "smartlead_webhook",
              reason: SuppressionReason.REPLIED
            }
          });
          await prisma.campaignLead.updateMany({
            where: { leadId: lead.id },
            data: { status: CampaignLeadStatus.REPLIED }
          });
          break;
        case SmartleadEventType.EMAIL_BOUNCED:
          await prisma.lead.update({
            where: { id: lead.id },
            data: { status: LeadStatus.BOUNCED }
          });
          await prisma.suppression.create({
            data: {
              leadId: lead.id,
              email: lead.workEmail,
              companyDomain: lead.companyDomain,
              source: "smartlead_webhook",
              reason: SuppressionReason.BOUNCED
            }
          });
          await prisma.campaignLead.updateMany({
            where: { leadId: lead.id },
            data: { status: CampaignLeadStatus.BOUNCED }
          });
          break;
        case SmartleadEventType.EMAIL_UNSUBSCRIBED:
          await prisma.lead.update({
            where: { id: lead.id },
            data: { status: LeadStatus.UNSUBSCRIBED }
          });
          await prisma.suppression.create({
            data: {
              leadId: lead.id,
              email: lead.workEmail,
              companyDomain: lead.companyDomain,
              source: "smartlead_webhook",
              reason: SuppressionReason.UNSUBSCRIBED
            }
          });
          await prisma.campaignLead.updateMany({
            where: { leadId: lead.id },
            data: { status: CampaignLeadStatus.UNSUBSCRIBED }
          });
          break;
        case SmartleadEventType.EMAIL_OPENED:
          await prisma.campaignLead.updateMany({
            where: { leadId: lead.id },
            data: { status: CampaignLeadStatus.OPENED }
          });
          break;
        default:
          break;
      }
    }

    await prisma.smartleadWebhookEvent.update({
      where: { id: webhookEventId },
      data: { processedAt: new Date() }
    });

    await auditService.log({
      actorType: AuditActorType.SYSTEM,
      action: "smartlead.webhook.processed",
      entityType: "SmartleadWebhookEvent",
      entityId: webhookEventId,
      metadataJson: {
        normalizedEventType: webhookEvent.normalizedEventType
      }
    });

    return prisma.smartleadWebhookEvent.findUnique({
      where: { id: webhookEventId }
    });
  }
}

export const webhookService = new WebhookService();
