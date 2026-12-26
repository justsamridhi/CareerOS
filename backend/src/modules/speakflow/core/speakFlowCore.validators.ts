import { z } from "zod";

export const createSpeakSessionSchema = z.object({
  activityType: z.enum(["practice", "debate"]),
  purpose: z.enum(["interview", "presentation", "casual"]).nullable().optional(),
  topic: z.string().trim().min(2, "Enter a topic.").max(300),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
  debatePosition: z.enum(["for", "against"]).nullable().optional(),
});

export const sessionIdParamSchema = z.object({
  id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid session identifier."),
});

export const transcribeChunksSchema = z.object({
  durationSeconds: z.number().min(0.5).max(65),
  consentGiven: z.literal(true),
  chunks: z
    .array(
      z.object({
        audioBase64: z.string().min(16).max(8 * 1024 * 1024),
        fileName: z.string().trim().min(1).max(120).default("chunk.wav"),
        mimeType: z.string().trim().min(1).max(80).default("audio/wav"),
        offsetSeconds: z.number().min(0).max(65),
      }),
    )
    .min(1)
    .max(6),
});

export const debateTurnSchema = z.object({
  argument: z.string().trim().min(2, "Write your argument first.").max(1500),
  voiceEnabled: z.boolean().default(true),
});

export const ttsBodySchema = z.object({
  text: z.string().trim().min(1).max(2500),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
});

