# Leadgen Outbound MVP

AI-assisted cold outbound system built with Next.js 15, Prisma/Postgres, BullMQ/Redis, Apollo, OpenAI Responses, and Smartlead.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind
- Backend: Next.js route handlers + shared service layer
- Database: PostgreSQL + Prisma
- Queue: BullMQ + Redis
- Auth: Auth.js credentials + Prisma sessions
- AI: OpenAI Responses API with structured JSON outputs

## Setup

1. Copy `.env.example` to `.env`.
2. Start infrastructure:

```bash
docker compose up -d postgres redis
```

The sample `.env` uses `localhost` so the app can run on your host machine while Postgres and Redis run in Docker. The Compose `app` and `worker` services override those values internally to use `postgres` and `redis`.

3. Install dependencies:

```bash
npm install
```

4. Generate Prisma client and run migrations:

```bash
npm run prisma:generate
npm run prisma:migrate
```

5. Seed demo data:

```bash
npm run prisma:seed
```

6. Start the app and worker in separate shells:

```bash
npm run dev
npm run worker
```

## Scripts

- `npm run dev`: start the Next.js app
- `npm run worker`: start the BullMQ worker
- `npm run build`: production build
- `npm run test`: run Vitest
- `npm run prisma:migrate`: run Prisma migrations locally
- `npm run prisma:seed`: load demo admin user, ICP, leads, prompts, and sample campaign data

## Default credentials

- Email: `admin@example.com`
- Password: `changeme123`

Override with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

## Vendor notes

- Apollo search uses `POST /api/v1/mixed_people/api_search`.
- Apollo enrichment uses `POST /api/v1/people/match`.
- CSV upload is the primary ingestion path for v1 through `POST /api/import/csv`.
- Smartlead campaign sync uses `GET /api/v1/campaigns/`.
- Smartlead push uses `POST /api/v1/campaigns/{campaign_id}/leads`.
- Smartlead webhooks are normalized to canonical reply/open/bounce/unsubscribe events and processed idempotently.

## Docs

- [Architecture](./docs/architecture.md)
- [API contracts](./docs/api-contracts.md)
- [Prompt design](./docs/prompt-design.md)
- [Webhook behavior](./docs/webhook-behavior.md)
