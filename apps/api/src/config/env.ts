import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@localhost:5432/krikbuzz_live?schema=public"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("krikbuzz-live-dev-secret-change-in-production-2026"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  DEMO_MATCH_ID: z.string().default("demo"),
  SIMULATOR_AUTO_START: z
    .string()
    .default("true")
    .transform((v) => v === "true" || v === "1"),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(60000).default(3000),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_COMMENTARY_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_QA_MODEL: z.string().default("gemini-4-hydrogen"),
  GEMINI_MODERATION_MODEL: z.string().default("gemini-3.5-flash-lite"),
  REDIS_URL: z.string().optional().default(""),
  CRICKET_API_KEY: z.string().optional().default(""),
  CRICKET_API_BASE_URL: z.string().default("https://api.cricapi.com/v1"),
  CRICKET_API_DAILY_LIMIT: z.coerce.number().int().min(1).max(100000).default(80),
  CRICKET_POLL_INTERVAL_ACTIVE_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(900_000),
  CRICKET_POLL_INTERVAL_IDLE_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(1_800_000),
  CRICKET_STALE_AFTER_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(1_200_000),
  CRICKET_SYNC_ENABLED: z
    .string()
    .default("true")
    .transform((v) => v === "true" || v === "1"),
  ADMIN_EMAIL: z.string().optional().default("admin@krikbuzz.live"),
  ADMIN_PASSWORD: z.string().optional().default("ChangeMeAdmin123!"),
  ADMIN_NAME: z.string().optional().default("Krikbuzz Admin"),
});

export const env = envSchema.parse(process.env);

export const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
