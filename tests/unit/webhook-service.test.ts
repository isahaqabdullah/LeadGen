import { SmartleadEventType } from "@prisma/client";
import { describe, expect, test } from "vitest";

import { webhookService } from "@/lib/services/webhook-service";

describe("webhookService", () => {
  test("normalizes reply events with variant names", () => {
    const normalized = webhookService.normalizePayload({
      event: "lead_replied",
      campaign_id: 321,
      lead_id: 99,
      lead_email: "prospect@example.com",
      timestamp: "2026-04-21T00:00:00Z"
    });

    expect(normalized.eventType).toBe(SmartleadEventType.EMAIL_REPLIED);
    expect(normalized.smartleadCampaignId).toBe(321);
    expect(normalized.smartleadLeadId).toBe("99");
    expect(normalized.idempotencyKey).toContain("EMAIL_REPLIED");
  });

  test("keeps unknown events explicit", () => {
    const normalized = webhookService.normalizePayload({
      event_type: "mystery_event"
    });

    expect(normalized.eventType).toBe(SmartleadEventType.UNKNOWN);
  });
});
