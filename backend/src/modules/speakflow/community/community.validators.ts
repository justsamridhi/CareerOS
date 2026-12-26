import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "../language/language.registry.js";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z.string().trim().regex(objectIdRegex, "Invalid identifier.");

export const proficiencyLevelSchema = z.enum([
  "beginner",
  "elementary",
  "intermediate",
  "upper_intermediate",
  "advanced",
  "native",
]);

export const availabilitySlotSchema = z
  .object({
    day: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
    startHour: z.number().int().min(0).max(23),
    endHour: z.number().int().min(1).max(24),
  })
  .refine((s) => s.endHour > s.startHour, {
    message: "Availability end hour must be after start hour.",
  });

export const updateCommunityProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  languagesSpoken: z.array(z.enum(SUPPORTED_LANGUAGE_CODES)).min(1).max(11),
  languagesLearning: z.array(z.enum(SUPPORTED_LANGUAGE_CODES)).min(1).max(11),
  proficiencyByLanguage: z.record(z.string(), proficiencyLevelSchema).default({}),
  interests: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  learningGoals: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  availability: z.array(availabilitySlotSchema).max(21).default([]),
  timezone: z.string().trim().min(2).max(60).default("Asia/Kolkata"),
  preferredFormats: z
    .array(z.enum(["text", "voice_note", "live_audio"]))
    .min(1)
    .max(3)
    .default(["text", "voice_note"]),
  feedbackPreferences: z
    .array(
      z.enum([
        "suggest_expressions",
        "correct_grammar",
        "explain_words",
        "no_interruption",
      ]),
    )
    .min(1)
    .max(4)
    .default(["suggest_expressions"]),
  bio: z.string().trim().max(300).default(""),
  isDiscoverable: z.boolean().default(true),
  notificationsOptIn: z.boolean().default(false),
});

export const matchQuerySchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  proficiency: proficiencyLevelSchema.optional(),
  interest: z.string().trim().max(40).optional(),
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createConnectionSchema = z.object({
  recipientProfileId: objectIdSchema,
});

export const updateConnectionSchema = z.object({
  action: z.enum(["accept", "reject", "cancel"]),
});

export const sendMessageSchema = z.object({
  text: z.string().trim().min(1).max(2000),
});

export const uploadVoiceNoteSchema = z.object({
  audioBase64: z.string().min(16).max(3 * 1024 * 1024),
  mimeType: z
    .enum(["audio/webm", "audio/wav", "audio/ogg", "audio/mp4", "audio/mpeg"])
    .default("audio/webm"),
  durationSeconds: z.number().min(0.5).max(60),
});

export const transcribeVoiceNoteSchema = z.object({
  languageCode: z.union([z.enum(SUPPORTED_LANGUAGE_CODES), z.literal("unknown")]).default("unknown"),
  mode: z.enum(["transcribe", "verbatim", "translit", "codemix", "translate"]).default("transcribe"),
});

export const createRoomSchema = z.object({
  title: z.string().trim().min(3).max(100),
  topic: z.string().trim().min(3).max(180),
  description: z.string().trim().max(500).default(""),
  language: z.enum(SUPPORTED_LANGUAGE_CODES),
  roomType: z.enum(["public", "private", "scheduled"]).default("public"),
  participantLimit: z.number().int().min(2).max(24).default(8),
  scheduledAt: z.string().datetime().nullable().optional(),
  durationMinutes: z.number().int().min(15).max(240).default(60),
});

export const createInvitationSchema = z.object({
  maxUses: z.number().int().min(1).max(100).default(10),
  expiresInHours: z.number().int().min(1).max(168).default(24),
});

export const joinByCodeSchema = z.object({
  code: z.string().trim().min(6).max(64),
});

export const reportSchema = z.object({
  targetType: z.enum(["user", "message", "room"]),
  targetId: objectIdSchema,
  reason: z.string().trim().min(3).max(100),
  details: z.string().trim().max(1000).default(""),
});

export const blockSchema = z.object({
  targetProfileId: objectIdSchema,
});

export const moderateParticipantSchema = z.object({
  participantProfileId: objectIdSchema,
});

