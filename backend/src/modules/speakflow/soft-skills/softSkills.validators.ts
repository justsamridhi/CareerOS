import { z } from "zod";

export const listScenariosQuerySchema = z.object({
  category: z
    .enum([
      "leadership",
      "negotiation",
      "sales",
      "interview",
      "public_speaking",
      "conflict_resolution",
    ])
    .optional(),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).optional(),
});

export const idParamSchema = z.object({
  id: z.string().trim().min(1).max(120),
});

import { SUPPORTED_LANGUAGE_CODES } from "../language/language.registry.js";

export const createSessionSchema = z.object({
  scenarioId: z.string().trim().min(1).max(120),
  conversationMode: z.enum(["text", "voice"]).default("text"),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  inputScript: z.enum(["native", "roman", "codemix"]).optional(),
  outputScript: z.enum(["native", "roman", "codemix"]).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty.").max(2000),
  voiceEnabled: z.boolean().default(false),
});

export const uploadAudioSchema = z.object({
  audioBase64: z.string().min(16).max(8 * 1024 * 1024),
  fileName: z.string().trim().min(1).max(120).default("recording.webm"),
  mimeType: z
    .enum([
      "audio/webm",
      "audio/wav",
      "audio/x-wav",
      "audio/mpeg",
      "audio/mp3",
      "audio/mp4",
      "audio/ogg",
      "audio/aac",
      "audio/flac",
    ])
    .default("audio/webm"),
  durationSec: z.number().min(0).max(180).nullable().default(null),
  voiceEnabled: z.boolean().default(false),
});

