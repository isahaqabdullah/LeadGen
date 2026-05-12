# Architecture

## Runtime shape

- `src/app`: Next.js pages and route handlers.
- `src/lib/services`: business logic boundary for sourcing, research, drafting, Smartlead sync, webhooks, and analytics.
- `src/lib/integrations`: thin vendor adapters for Apollo, OpenAI, and Smartlead.
- `src/lib/queue`: BullMQ queue helpers.
- `worker/index.ts`: asynchronous job processor for imports, research, drafting, push jobs, and webhook processing.

## Data flow

1. Admin defines an ICP.
2. `POST /api/import/csv` is the primary source path. It parses uploaded CSV rows, creates `LeadSourceImport`, and enqueues a CSV import job.
3. Worker normalizes CSV rows, deduplicates them, optionally enriches with Apollo People Match when there is enough identity data, and stores raw row JSON for audit.
4. `POST /api/import/apollo` remains available as a secondary path for net-new sourcing directly from Apollo search.
5. Research builds `LeadContext` with factual source data separated from inference.
6. Draft generation selects an angle, drafts copy, validates it, and stores a versioned `Draft` plus `DraftValidation`.
7. Approved leads are pushed into Smartlead campaigns through queued jobs.
8. Smartlead webhooks are stored idempotently and then processed asynchronously to update lead state.

## Fact vs inference

- `Lead.rawApolloData` and `LeadContext.sourceFactsJson` hold source data.
- `LeadContext.inferenceJson` holds model-derived summary, pain hypotheses, and angle candidates.
- Draft validation lowers confidence and sets `NEEDS_REVIEW` when context quality is weak.

## Queue boundaries

- Apollo import: network-bound and retryable.
- Research + drafting: model-bound and retryable.
- Smartlead push: rate-limit-aware and campaign-cap aware.
- Webhook processing: idempotent replay-safe state transitions.
