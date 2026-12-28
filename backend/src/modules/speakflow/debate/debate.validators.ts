import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "../language/language.registry.js";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid identifier.");

export const seatSlotSchema = z.enum(["for-1", "for-2", "against-1", "against-2"]);

export const createDebateSessionSchema = z.object({
  mode: z.enum(["live_2v2", "ai_practice"]),
  visibility: z.enum(["public", "private"]).default("public"),
  alias: z.string().trim().min(2).max(32).optional(),
  topicId: z.string().trim().max(80).optional(),
  customMotion: z.string().trim().min(10).max(300).optional(),
  language: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  preferredTeam: z.enum(["for", "against"]).optional(),
  preferredSeat: seatSlotSchema.optional(),
  transcriptionConsent: z.boolean().default(false),
});

export const joinDebateSchema = z.object({
  role: z.enum(["debater", "audience"]),
  alias: z.string().trim().min(2).max(32).optional(),
  seatSlot: seatSlotSchema.optional(),
  transcriptionConsent: z.boolean().default(false),
});

export const safetyActionSchema = z.object({
  targetParticipantId: objectIdSchema,
  action: z.enum(["mute", "report", "block"]),
  reason: z.string().trim().max(300).default(""),
});

export const friendRequestSchema = z.object({
  targetParticipantId: objectIdSchema,
});

export const friendRespondSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
});

export const savePreparationSchema = z.object({
  centralClaim: z.string().trim().max(1000).default(""),
  supportingReasoning: z.string().trim().max(1500).default(""),
  evidenceNotes: z.string().trim().max(1500).default(""),
  sourceLinks: z.array(z.string().url()).max(6).default([]),
  predictedOpposingArguments: z.string().trim().max(1500).default(""),
  plannedCounterarguments: z.string().trim().max(1500).default(""),
});

export const prepCoachSchema = z.object({
  centralClaim: z.string().trim().min(5).max(1000),
});

export const submitTurnSchema = z.object({
  transcript: z.string().trim().min(5, "Enter at least a short argument.").max(5000),
  sourceLinks: z.array(z.string().url()).max(4).default([]),
  durationSeconds: z.number().min(1).max(300).nullable().optional(),
});

export const submitVoteSchema = z.object({
  pollType: z.enum(["pre_poll", "final_winner"]),
  choice: z.enum(["for", "against", "undecided"]),
  bestSpeakerSeat: seatSlotSchema.nullable().optional(),
});

