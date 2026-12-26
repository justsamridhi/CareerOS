import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16).optional(),
  JWT_EXPIRES_IN: z.string().default("1d"),
  COOKIE_SECRET: z.string().min(16).optional(),
  SARVAM_API_KEY: z.string().trim().min(1).optional(),
  SARVAM_MODEL: z.string().trim().min(1).default("sarvam-105b"),
  SARVAM_EMBEDDING_MODEL: z.string().trim().min(1).default("embeddinggemma-2"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid backend environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";

