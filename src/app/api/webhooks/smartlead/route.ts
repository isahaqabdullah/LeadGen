import { NextResponse } from "next/server";

import { enqueueSmartleadWebhookProcessJob } from "@/lib/queue";
import { webhookService } from "@/lib/services/webhook-service";

export async function POST(request: Request) {
  const payload = (await request.json()) as Record<string, unknown>;
  const event = await webhookService.storeIncomingWebhook(payload);
  await enqueueSmartleadWebhookProcessJob({
    webhookEventId: event.id
  });

  return NextResponse.json({ received: true });
}
