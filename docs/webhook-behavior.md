# Webhook Behavior

## Ingestion

- `POST /api/webhooks/smartlead` accepts raw payloads and stores them in `SmartleadWebhookEvent`.
- Processing is asynchronous through BullMQ.
- Idempotency key format:
  - normalized event type
  - Smartlead campaign id
  - Smartlead lead id or normalized email
  - timestamp
  - reply message id when present

## Event normalization

Supported aliases are normalized into canonical event types:

- Reply: `EMAIL_REPLIED`, `REPLIED`, `LEAD_REPLIED`, `EMAIL_REPLY`
- Open: `EMAIL_OPENED`, `OPENED`, `LEAD_OPENED`, `EMAIL_OPEN`
- Bounce: `EMAIL_BOUNCED`, `BOUNCED`, `LEAD_BOUNCED`
- Unsubscribe: `EMAIL_UNSUBSCRIBED`, `UNSUBSCRIBED`, `LEAD_UNSUBSCRIBED`

Unknown events are stored as `UNKNOWN` instead of dropped.

## State changes

- Reply: lead -> `REPLIED`, create suppression, campaign lead -> `REPLIED`
- Bounce: lead -> `BOUNCED`, create suppression, campaign lead -> `BOUNCED`
- Unsubscribe: lead -> `UNSUBSCRIBED`, create suppression, campaign lead -> `UNSUBSCRIBED`
- Open: campaign lead -> `OPENED`

## Verification note

Smartlead’s webhook docs expose inconsistent event shapes and naming. This implementation stores the raw payload first, normalizes conservatively, and keeps registration/manual verification documented rather than assuming one fixed schema.
