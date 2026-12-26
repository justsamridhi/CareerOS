import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "../language/language.registry.js";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid identifier.");

export const difficultySchema = z.enum(["beginner", "intermediate", "advanced"]);

export const createDeckSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).default(""),
  language: z.enum(SUPPORTED_LANGUAGE_CODES),
  explanationLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  difficulty: difficultySchema.default("intermediate"),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
});

export const updateDeckSchema = createDeckSchema.partial().extend({
  visibility: z.enum(["private", "public"]).optional(),
});

export const createCardSchema = z.object({
  word: z.string().trim().min(1).max(120),
  nativeScript: z.string().trim().max(120).default(""),
  meaning: z.string().trim().min(1).max(300),
  partOfSpeech: z.string().trim().max(40).default(""),
  pronunciation: z.string().trim().max(120).default(""),
  exampleSentence: z.string().trim().max(400).default(""),
  exampleTranslation: z.string().trim().max(400).default(""),
  usageNote: z.string().trim().max(300).default(""),
  synonyms: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  difficulty: difficultySchema.default("intermediate"),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  source: z.enum(["manual", "ai_suggested", "csv_import"]).default("manual"),
});

export const updateCardSchema = createCardSchema.partial();

export const importCsvSchema = z.object({
  csv: z.string().trim().min(3).max(200_000),
});

export const generateVocabularySchema = z.object({
  topic: z.string().trim().min(2).max(180),
  targetLanguage: z.enum(SUPPORTED_LANGUAGE_CODES),
  explanationLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  difficulty: difficultySchema.default("intermediate"),
  count: z.number().int().min(1).max(15).default(6),
  includeExamples: z.boolean().default(true),
  existingWords: z.array(z.string().trim().max(120)).max(200).default([]),
});

export const sentenceFeedbackSchema = z.object({
  cardId: objectIdSchema,
  sentence: z.string().trim().min(3).max(500),
});

export const submitReviewSchema = z.object({
  cardId: objectIdSchema,
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  timezoneOffsetMinutes: z.number().int().min(-840).max(840).default(330), // IST default
});

export const reportDeckSchema = z.object({
  reason: z.string().trim().min(3).max(100),
  details: z.string().trim().max(1000).default(""),
});

export const communityDeckQuerySchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  difficulty: difficultySchema.optional(),
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});

export const generatedCardArraySchema = z.object({
  cards: z
    .array(
      z.object({
        word: z.string().trim().min(1).max(120),
        nativeScript: z.string().trim().max(120).optional(),
        meaning: z.string().trim().min(1).max(300),
        partOfSpeech: z.string().trim().max(40).optional(),
        exampleSentence: z.string().trim().max(400).optional(),
        exampleTranslation: z.string().trim().max(400).optional(),
        usageNote: z.string().trim().max(300).optional(),
        synonyms: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
      }),
    )
    .min(1)
    .max(15),
});

