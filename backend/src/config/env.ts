import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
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
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;
    if (!data.MONGODB_URI?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI is required in production.",
      });
    }
    if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_SECRET"],
        message: "JWT_SECRET must be at least 32 characters in production.",
      });
    }
    if (!data.COOKIE_SECRET || data.COOKIE_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["COOKIE_SECRET"],
        message: "COOKIE_SECRET must be at least 32 characters in production.",
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid backend environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";

