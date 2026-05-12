import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:postgres@localhost:5432/leadgen?schema=public"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  OPENAI_API_KEY: z.string().default("development-openai-key"),
  APOLLO_API_KEY: z.string().default("development-apollo-key"),
  SMARTLEAD_API_KEY: z.string().default("development-smartlead-key"),
  APP_URL: z.string().default("http://localhost:3000"),
  AUTH_SECRET: z.string().default("replace-this-with-a-long-development-secret"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  SEED_ADMIN_EMAIL: z.string().email().default("admin@example.com"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("changeme123")
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  REDIS_URL: process.env.REDIS_URL,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  APOLLO_API_KEY: process.env.APOLLO_API_KEY,
  SMARTLEAD_API_KEY: process.env.SMARTLEAD_API_KEY,
  APP_URL: process.env.APP_URL,
  AUTH_SECRET: process.env.AUTH_SECRET,
  LOG_LEVEL: process.env.LOG_LEVEL,
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD
});
