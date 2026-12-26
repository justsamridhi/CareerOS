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
  SARVAM_CONVERSATION_MODEL: z.string().trim().min(1).default("sarvam-105b-conversations"),
  SARVAM_EMBEDDING_MODEL: z.string().trim().min(1).default("embeddinggemma-2"),
  SARVAM_TTS_MODEL: z.string().trim().min(1).default("bulbul:v4-flash"),
  SARVAM_STT_MODEL: z.string().trim().min(1).default("saaras:v4"),
  LIVEKIT_URL: z.string().url().optional(),
  LIVEKIT_API_KEY: z.string().trim().min(1).optional(),
  LIVEKIT_API_SECRET: z.string().trim().min(1).optional(),
  N8N_WEBHOOK_BASE_URL: z.string().url().optional(),
  N8N_WEBHOOK_SECRET: z.string().trim().min(16).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid backend environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";

