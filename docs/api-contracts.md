# API Contracts

## `POST /api/icps`

- Body: ICP name, description, industries, person locations, company locations, employee count ranges, seniorities, titles, keywords, exclusions.
- Response: created ICP object.

## `GET /api/icps`

- Response: list of ICPs.

## `POST /api/import/csv`

- Content type: `multipart/form-data`
- Fields:
  - `icpId`
  - `file`
  - `enrichWithApollo`
  - `manualCompanyNotes`
- Response `202`: `importId`, `jobId`, `rowCount`

## `POST /api/import/apollo`

- Body:
  - `icpId`
  - `pages`
  - `perPage`
  - `revealPhoneNumber`
  - `revealPersonalEmails`
  - `manualCompanyNotes`
- Response `202`: `importId`, `jobId`

## `GET /api/leads`

- Query:
  - `search`
  - `status`
- Response: lead list with company, latest context, latest drafts, suppressions, campaign links, and ICP.

## `GET /api/leads/:id`

- Response: single lead with company, contexts, drafts, suppressions, campaign history, and ICP.

## `POST /api/leads/:id/research`

- Body: optional `manualCompanyNotes`
- Response `202`: `jobId`

## `POST /api/leads/:id/draft`

- Body: optional `escalation`, optional `targetWordCount`
- Response `202`: `jobId`

## `POST /api/leads/:id/regenerate`

- Body: optional `escalation`, optional `targetWordCount`
- Response `202`: `jobId`

## `POST /api/leads/:id/approve`

- Body: `draftId`
- Response: updated lead payload

## `POST /api/leads/:id/suppress`

- Body: `reason`, optional `notes`
- Response: updated lead payload

## `GET /api/campaigns`

- Response: Smartlead campaigns synced into local storage.

## `POST /api/campaigns/:id/push-leads`

- Body: `leadIds[]`
- Response `202`: `jobId`

## `POST /api/webhooks/smartlead`

- Body: raw Smartlead webhook payload.
- Response: `{ "received": true }`

## `GET /api/analytics/overview`

- Query:
  - `from`
  - `to`
  - `icpId`
  - `campaignId`
- Response: totals plus breakdowns for ICPs, campaigns, and draft angles.
