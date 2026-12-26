import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "./language.registry.js";

const langCodeEnum = z.enum(SUPPORTED_LANGUAGE_CODES);
const scriptEnum = z.enum(["native", "roman", "codemix"]);

export const updateLanguagePreferencesSchema = z.object({
  uiLanguage: langCodeEnum.optional(),
  preferredLanguage: langCodeEnum.optional(),
  preferredPracticeLanguage: langCodeEnum.optional(),
  preferredInputScript: scriptEnum.optional(),
  preferredOutputScript: scriptEnum.optional(),
  codeMixEnabled: z.boolean().optional(),
  autoDetectEnabled: z.boolean().optional(),
  speechOutputEnabled: z.boolean().optional(),
  preferredVoice: z.string().trim().max(80).optional(),
});

export const translateRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(2000),
  sourceLanguageCode: z.union([langCodeEnum, z.literal("auto")]).default("auto"),
  targetLanguageCode: langCodeEnum,
  mode: z.enum(["conversational", "formal", "code-mixed"]).default("conversational"),
});

export const transliterateRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(1000),
  sourceLanguageCode: langCodeEnum,
  targetLanguageCode: langCodeEnum,
});

export const multilingualSttSchema = z.object({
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
  languageCode: z.union([langCodeEnum, z.literal("unknown")]).default("unknown"),
  mode: z
    .enum(["transcribe", "verbatim", "translit", "codemix", "translate"])
    .default("transcribe"),
});

