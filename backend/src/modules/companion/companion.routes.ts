import type { Request } from "express";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../middleware/auth.js";
import { AppError } from "../../middleware/errorHandler.js";
import { LanguagePreferenceModel } from "../speakflow/language/language.models.js";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";
import { translateWithSarvam } from "../speakflow/language/sarvamLanguage.service.js";
import { mapSarvamErrorToHttp } from "../../services/sarvamClient.js";
import {
  COMPANION_LIMITS,
  COMPANION_TASKS,
  getCompanionLanguageCapability,
  getCompanionLanguageMatrix,
} from "./companion.config.js";
import {
  CompanionSessionModel,
  type CompanionSessionDoc,
} from "./companion.model.js";
import {
  CURRICULUM_AREAS,
  CURRICULUM_EXERCISES,
  getCurriculumExercise,
} from "./curriculum.data.js";
import { BRAND_ACTIVITIES, getBrandActivity } from "../brand/brand.activities.js";
import { BrandProfileModel, BrandProgressModel } from "../brand/brand.model.js";
import { evaluateExerciseWithCoachingEngine } from "./coachingEngine.js";
import {
  COMPANION_DRAFT_TYPES,
  CompanionDraftModel,
  type CompanionDraftDoc,
} from "./drafts.model.js";
import {
  StudioDubbingJobModel,
  type StudioDubbingJobDoc,
} from "./dubbing.model.js";
import {
  createSarvamDubbingJob,
  getSarvamDubbingExports,
  getSarvamDubbingLiveStatus,
  startSarvamDubbingJob,
} from "./dubbing.service.js";
import {
  CompanionProgressModel,
  type CompanionProgressDoc,
} from "./curriculum.model.js";
import {
  generateCompanionFeedback,
  generateCompanionTurn,
  getDailyUsageSummary,
  synthesizeCompanionSpeech,
  transcribeCompanionVoice,
} from "./companion.service.js";

export const companionRouter = Router();

companionRouter.use(csrfOriginCheck);
companionRouter.use(requireAuth);

const userKeyGenerator = (req: Request): string => {
  const authReq = req as AuthenticatedRequest;
  if (authReq.user?.id) return `user:${authReq.user.id}`;
  return ipKeyGenerator(req.ip ?? "127.0.0.1");
};

const companionInteractionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many Companion requests. Please wait a few minutes.",
    },
  },
});

const companionFeedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many feedback requests. Please wait a few minutes.",
    },
  },
});

const MAX_AUDIO_BYTES = 5.5 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/m4a",
  "audio/mpeg",
  "audio/mp3",
]);

const objectIdSchema = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid session ID.");

const createSessionSchema = z.object({
  task: z.enum(COMPANION_TASKS),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
});

const messageBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please enter a message.")
    .max(
      COMPANION_LIMITS.maxMessageChars,
      `Message must be at most ${COMPANION_LIMITS.maxMessageChars} characters.`,
    ),
});

const voiceBodySchema = z.object({
  audioBase64: z.string().trim().min(16, "Audio data is required.").max(8 * 1024 * 1024),
  mimeType: z.string().trim().max(80).default("audio/webm"),
  languageCode: z.union([z.enum(SUPPORTED_LANGUAGE_CODES), z.literal("unknown")]).optional(),
  durationSeconds: z
    .number()
    .positive()
    .max(
      COMPANION_LIMITS.maxAudioDurationSeconds,
      `Audio clips must be ${COMPANION_LIMITS.maxAudioDurationSeconds} seconds or shorter.`,
    )
    .optional(),
});

const speakBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text is required.")
    .max(COMPANION_LIMITS.maxTtsChars)
    .optional(),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
});

/**
 * Prevents concurrent session-create requests from the same user from racing past
 * the daily quota check on a single Render instance.
 */
const activeSessionCreates = new Set<string>();

function mapSarvamFailure(code: string): { status: number; message: string } {
  switch (code) {
    case "EMPTY_TRANSCRIPT":
      return {
        status: 422,
        message: "We could not hear any clear speech in that recording. Please try again.",
      };
    case "NO_USER_MESSAGES":
      return {
        status: 400,
        message: "Send at least one practice message before requesting feedback.",
      };
    case "TTS_VOICE_NOT_VERIFIED":
      return {
        status: 422,
        message:
          "Spoken playback is awaiting a verified Bulbul v4 Flash voice ID for this language. Text replies remain available.",
      };
    default:
      return mapSarvamErrorToHttp(code);
  }
}

function normalizeMimeType(raw: string): string {
  const base = raw.split(";")[0]?.trim().toLowerCase() ?? "";
  return base;
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "m4a";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return "mp3";
  return "webm";
}

function decodeValidatedAudio(rawBase64: string, rawMimeType: string): {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
} {
  const mimeType = normalizeMimeType(rawMimeType);
  if (!ALLOWED_AUDIO_MIME_TYPES.has(mimeType)) {
    throw new AppError(
      400,
      "UNSUPPORTED_AUDIO_TYPE",
      "Unsupported audio format. Please record as WebM, OGG, WAV, M4A, or MP3.",
    );
  }

  const stripped = rawBase64.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, "").trim();
  if (!stripped || !/^[A-Za-z0-9+/=\s]+$/.test(stripped)) {
    throw new AppError(400, "INVALID_AUDIO", "Invalid audio encoding.");
  }

  const buffer = Buffer.from(stripped, "base64");
  if (buffer.length < 64) {
    throw new AppError(400, "INVALID_AUDIO", "Audio recording is too short or empty.");
  }
  if (buffer.length > MAX_AUDIO_BYTES) {
    throw new AppError(
      413,
      "AUDIO_TOO_LARGE",
      "Audio recording is too large. Please keep clips under 30 seconds.",
    );
  }

  return {
    buffer,
    mimeType,
    fileName: `companion-clip.${extensionForMime(mimeType)}`,
  };
}

function toSessionDto(doc: CompanionSessionDoc) {
  const capability = getCompanionLanguageCapability(doc.languageCode);
  return {
    id: doc._id.toString(),
    task: doc.task,
    languageCode: doc.languageCode,
    detectedLanguages: doc.detectedLanguages,
    status: doc.status,
    turnCount: doc.turnCount,
    maxTurns: doc.maxTurns,
    startedAt: doc.startedAt.toISOString(),
    endsAt: doc.endsAt.toISOString(),
    ttsSupported: capability?.ttsSupported ?? false,
    ttsVerified: capability?.ttsVerified ?? false,
    ttsVoiceSource: capability?.ttsVoiceSource ?? "none",
    ttsFallbackNote: capability?.ttsFallbackNote ?? null,
    messages: doc.messages.map((m) => ({
      role: m.role,
      content: m.content,
      inputMode: m.inputMode,
      detectedLanguage: m.detectedLanguage ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
    feedback: doc.feedback
      ? {
          strengths: doc.feedback.strengths,
          improvedAnswer: doc.feedback.improvedAnswer,
          nextSteps: doc.feedback.nextSteps,
          generatedAt: doc.feedback.generatedAt.toISOString(),
          model: doc.feedback.model,
        }
      : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function reserveSessionTurn(
  sessionId: string,
  userId: string,
): Promise<CompanionSessionDoc> {
  const now = new Date();
  const reserved = await CompanionSessionModel.findOneAndUpdate(
    {
      _id: sessionId,
      userId,
      status: "active",
      endsAt: { $gt: now },
      $expr: { $lt: ["$turnCount", "$maxTurns"] },
    },
    { $inc: { turnCount: 1 } },
    { new: true },
  ).exec();

  if (reserved) return reserved;

  const existing = await CompanionSessionModel.findOne({ _id: sessionId, userId }).exec();
  if (!existing) {
    throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
  }
  if (existing.status === "completed") {
    throw new AppError(409, "SESSION_CLOSED", "This practice session has already ended.");
  }
  if (existing.turnCount >= existing.maxTurns) {
    throw new AppError(
      409,
      "TURN_LIMIT_REACHED",
      `You have reached the ${existing.maxTurns}-turn limit for this session. Request feedback to finish.`,
    );
  }
  throw new AppError(
    409,
    "SESSION_EXPIRED",
    "This practice session has expired. Start a new session or request feedback.",
  );
}

async function rollbackReservedTurn(sessionId: string, userId: string): Promise<void> {
  await CompanionSessionModel.updateOne(
    { _id: sessionId, userId, turnCount: { $gt: 0 } },
    { $inc: { turnCount: -1 } },
  ).exec();
}

const saveProgressBodySchema = z.object({
  status: z.enum(["not_started", "in_progress", "completed"]).default("in_progress"),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  responses: z.record(z.string().max(80), z.string().max(3000)).default({}),
  privateReflection: z.string().max(4000).default(""),
  incrementAttempt: z.boolean().optional(),
  lastFeedback: z
    .object({
      summary: z.string().trim().min(1).max(800),
      strengths: z.array(z.string().trim().max(240)).max(5).default([]),
      improvedPhrasing: z.string().trim().max(1200).default(""),
      followUpQuestion: z.string().trim().max(400).default(""),
      languageCode: z.string().trim().max(20),
      generatedAt: z.string().datetime().optional(),
    })
    .optional(),
});

function toProgressDto(doc: CompanionProgressDoc) {
  return {
    exerciseId: doc.exerciseId,
    areaId: doc.areaId,
    status: doc.status,
    languageCode: doc.languageCode,
    responses: doc.responses ?? {},
    privateReflection: doc.privateReflection ?? "",
    attemptCount: doc.attemptCount,
    attemptHistory: (doc.attemptHistory ?? []).map((entry) => ({
      response: entry.response,
      languageCode: entry.languageCode,
      feedbackSummary: entry.feedbackSummary ?? "",
      createdAt: entry.createdAt.toISOString(),
    })),
    lastFeedback: doc.lastFeedback
      ? {
          summary: doc.lastFeedback.summary,
          strengths: doc.lastFeedback.strengths,
          improvedPhrasing: doc.lastFeedback.improvedPhrasing,
          followUpQuestion: doc.lastFeedback.followUpQuestion,
          languageCode: doc.lastFeedback.languageCode,
          generatedAt: doc.lastFeedback.generatedAt.toISOString(),
        }
      : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

const preferencesUpdateSchema = z.object({
  preferredPracticeLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  preferredVoice: z.string().trim().max(80).optional(),
  codeMixEnabled: z.boolean().optional(),
  autoDetectEnabled: z.boolean().optional(),
  speechOutputEnabled: z.boolean().optional(),
});

companionRouter.get("/overview", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [companionProgress, brandProgress, voiceSessionsCount, prefDoc] =
    await Promise.all([
      CompanionProgressModel.find({ userId })
        .select("areaId status")
        .lean()
        .exec(),
      BrandProgressModel.find({ userId })
        .select("activityId status")
        .lean()
        .exec(),
      CompanionSessionModel.countDocuments({ userId }).exec(),
      LanguagePreferenceModel.findOne({ userId })
        .select("preferredPracticeLanguage preferredVoice codeMixEnabled autoDetectEnabled speechOutputEnabled")
        .lean()
        .exec(),
    ]);

  const countArea = (areaId: string) => {
    const total = CURRICULUM_EXERCISES.filter((e) => e.areaId === areaId).length;
    const completed = companionProgress.filter(
      (p) => p.areaId === areaId && p.status === "completed",
    ).length;
    const inProgress = companionProgress.filter(
      (p) => p.areaId === areaId && p.status === "in_progress",
    ).length;
    return { completed, inProgress, total };
  };

  const personalBrand = {
    completed: brandProgress.filter((p) => p.status === "completed").length,
    inProgress: brandProgress.filter((p) => p.status === "in_progress").length,
    total: BRAND_ACTIVITIES.length,
  };
  const communication = countArea("communication");
  const emotionalIntelligence = countArea("emotional_intelligence");
  const realWorldPractice = countArea("real_world_practice");

  const completedTotal =
    personalBrand.completed +
    communication.completed +
    emotionalIntelligence.completed +
    realWorldPractice.completed;
  const inProgressTotal =
    personalBrand.inProgress +
    communication.inProgress +
    emotionalIntelligence.inProgress +
    realWorldPractice.inProgress;
  const exercisesTotal =
    personalBrand.total +
    communication.total +
    emotionalIntelligence.total +
    realWorldPractice.total;

  res.status(200).json({
    success: true,
    data: {
      overview: {
        personalBrand,
        communication,
        emotionalIntelligence,
        realWorldPractice,
        voiceSessionsCount,
        completedTotal,
        inProgressTotal,
        exercisesTotal,
      },
      preferences: {
        preferredPracticeLanguage: prefDoc?.preferredPracticeLanguage ?? "en-IN",
        preferredVoice: prefDoc?.preferredVoice ?? "simran_en_customer",
        codeMixEnabled: prefDoc?.codeMixEnabled ?? true,
        autoDetectEnabled: prefDoc?.autoDetectEnabled ?? false,
        speechOutputEnabled: prefDoc?.speechOutputEnabled ?? false,
      },
    },
  });
});

companionRouter.get("/preferences", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const prefDoc = await LanguagePreferenceModel.findOne({ userId })
    .select("preferredPracticeLanguage preferredVoice codeMixEnabled autoDetectEnabled speechOutputEnabled")
    .lean()
    .exec();

  res.status(200).json({
    success: true,
    data: {
      preferences: {
        preferredPracticeLanguage: prefDoc?.preferredPracticeLanguage ?? "en-IN",
        preferredVoice: prefDoc?.preferredVoice ?? "simran_en_customer",
        codeMixEnabled: prefDoc?.codeMixEnabled ?? true,
        autoDetectEnabled: prefDoc?.autoDetectEnabled ?? false,
        speechOutputEnabled: prefDoc?.speechOutputEnabled ?? false,
      },
    },
  });
});

companionRouter.put("/preferences", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = preferencesUpdateSchema.parse(req.body);
  const setFields: Record<string, unknown> = {};
  if (input.preferredPracticeLanguage !== undefined) {
    setFields.preferredPracticeLanguage = input.preferredPracticeLanguage;
  }
  if (input.preferredVoice !== undefined) setFields.preferredVoice = input.preferredVoice;
  if (input.codeMixEnabled !== undefined) setFields.codeMixEnabled = input.codeMixEnabled;
  if (input.autoDetectEnabled !== undefined) setFields.autoDetectEnabled = input.autoDetectEnabled;
  if (input.speechOutputEnabled !== undefined) {
    setFields.speechOutputEnabled = input.speechOutputEnabled;
  }

  const updated = await LanguagePreferenceModel.findOneAndUpdate(
    { userId },
    { $set: setFields },
    { upsert: true, new: true },
  )
    .lean()
    .exec();

  res.status(200).json({
    success: true,
    data: {
      preferences: {
        preferredPracticeLanguage: updated.preferredPracticeLanguage,
        preferredVoice: updated.preferredVoice,
        codeMixEnabled: updated.codeMixEnabled,
        autoDetectEnabled: updated.autoDetectEnabled,
        speechOutputEnabled: updated.speechOutputEnabled,
      },
    },
  });
});

function toDraftDto(doc: CompanionDraftDoc) {
  return {
    id: doc._id.toString(),
    type: doc.type,
    title: doc.title,
    content: doc.content,
    languageCode: doc.languageCode,
    sourceLabel: doc.sourceLabel,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

const createDraftSchema = z.object({
  type: z.enum(COMPANION_DRAFT_TYPES).default("polished_response"),
  title: z.string().trim().min(2).max(140),
  content: z.string().trim().min(2).max(4000),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  sourceLabel: z.string().trim().max(120).default(""),
});

function toDubbingJobDto(doc: StudioDubbingJobDoc) {
  return {
    id: doc._id.toString(),
    sarvamJobId: doc.sarvamJobId,
    title: doc.title,
    sourceLanguageCode: doc.sourceLanguageCode,
    targetLanguageCodes: doc.targetLanguageCodes,
    estimatedDurationSeconds: doc.estimatedDurationSeconds,
    estimatedCostInr: Math.ceil(doc.estimatedDurationSeconds / 60) * doc.targetLanguageCodes.length * 40,
    status: doc.status,
    progressPercent: doc.progressPercent,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

const createDubbingSchema = z.object({
  title: z.string().trim().min(2).max(140),
  sourceLanguageCode: z.string().trim().min(2).max(20).default("auto"),
  targetLanguageCodes: z.array(z.enum(SUPPORTED_LANGUAGE_CODES)).min(1).max(3),
  estimatedDurationSeconds: z.number().int().min(1).max(300),
  consentConfirmed: z.literal(true, {
    message: "Explicit user consent is required before creating a dubbing job.",
  }),
});

companionRouter.get("/studio/dubbing/jobs", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await StudioDubbingJobModel.find({ userId })
    .sort({ createdAt: -1 })
    .limit(20)
    .exec();

  res.status(200).json({
    success: true,
    data: { jobs: docs.map(toDubbingJobDto) },
  });
});

companionRouter.post(
  "/studio/dubbing/jobs",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const input = createDubbingSchema.parse(req.body);
    const createdRemote = await createSarvamDubbingJob({
      title: input.title,
      sourceLanguageCode: input.sourceLanguageCode,
      targetLanguageCodes: input.targetLanguageCodes,
    });
    if (!createdRemote.ok) {
      const mapped = mapSarvamFailure(createdRemote.code);
      throw new AppError(mapped.status, createdRemote.code, mapped.message);
    }

    const doc = await StudioDubbingJobModel.create({
      userId,
      sarvamJobId: createdRemote.jobId,
      title: input.title,
      sourceLanguageCode: input.sourceLanguageCode,
      targetLanguageCodes: input.targetLanguageCodes,
      consentConfirmed: true,
      estimatedDurationSeconds: input.estimatedDurationSeconds,
      status: "created",
      progressPercent: 0,
    });

    res.status(201).json({
      success: true,
      data: {
        job: toDubbingJobDto(doc),
        uploadUrl: createdRemote.uploadUrl,
      },
    });
  },
);

companionRouter.post(
  "/studio/dubbing/jobs/:id/start",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const id = objectIdSchema.parse(req.params.id);
    const doc = await StudioDubbingJobModel.findOne({ _id: id, userId }).exec();
    if (!doc) throw new AppError(404, "JOB_NOT_FOUND", "Dubbing job not found.");

    const started = await startSarvamDubbingJob(doc.sarvamJobId);
    if (!started.ok) {
      const mapped = mapSarvamFailure(started.code);
      throw new AppError(mapped.status, started.code, mapped.message);
    }

    doc.status = "queued";
    await doc.save();

    res.status(200).json({
      success: true,
      data: { job: toDubbingJobDto(doc) },
    });
  },
);

companionRouter.get("/studio/dubbing/jobs/:id/status", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const doc = await StudioDubbingJobModel.findOne({ _id: id, userId }).exec();
  if (!doc) throw new AppError(404, "JOB_NOT_FOUND", "Dubbing job not found.");

  const live = await getSarvamDubbingLiveStatus(doc.sarvamJobId);
  if (!live.ok) {
    const mapped = mapSarvamFailure(live.code);
    throw new AppError(mapped.status, live.code, mapped.message);
  }

  const allowedStatuses = new Set([
    "created",
    "queued",
    "in_progress",
    "completed",
    "partial_failure",
    "failed",
  ]);
  if (allowedStatuses.has(live.status)) {
    doc.status = live.status as StudioDubbingJobDoc["status"];
  }
  doc.progressPercent = live.progressPercent;
  await doc.save();

  res.status(200).json({
    success: true,
    data: { job: toDubbingJobDto(doc), currentStep: live.currentStep },
  });
});

companionRouter.get("/studio/dubbing/jobs/:id/exports", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const doc = await StudioDubbingJobModel.findOne({ _id: id, userId }).exec();
  if (!doc) throw new AppError(404, "JOB_NOT_FOUND", "Dubbing job not found.");

  const exp = await getSarvamDubbingExports(doc.sarvamJobId);
  if (!exp.ok) {
    const mapped = mapSarvamFailure(exp.code);
    throw new AppError(mapped.status, exp.code, mapped.message);
  }

  res.status(200).json({
    success: true,
    data: { jobId: doc._id.toString(), exports: exp.exports },
  });
});

companionRouter.delete("/studio/dubbing/jobs/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deleted = await StudioDubbingJobModel.findOneAndDelete({ _id: id, userId }).exec();
  if (!deleted) throw new AppError(404, "JOB_NOT_FOUND", "Dubbing job not found.");

  res.status(200).json({
    success: true,
    data: { deletedId: id },
  });
});

companionRouter.get("/drafts", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await CompanionDraftModel.find({ userId })
    .sort({ updatedAt: -1 })
    .limit(50)
    .exec();

  res.status(200).json({
    success: true,
    data: { drafts: docs.map(toDraftDto) },
  });
});

companionRouter.post("/drafts", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createDraftSchema.parse(req.body);
  const created = await CompanionDraftModel.create({ userId, ...input });

  res.status(201).json({
    success: true,
    data: { draft: toDraftDto(created) },
  });
});

companionRouter.put("/drafts/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const draftId = objectIdSchema.parse(req.params.id);
  const input = createDraftSchema.partial().parse(req.body);
  const updated = await CompanionDraftModel.findOneAndUpdate(
    { _id: draftId, userId },
    { $set: input },
    { new: true },
  ).exec();

  if (!updated) throw new AppError(404, "DRAFT_NOT_FOUND", "Draft not found.");
  res.status(200).json({
    success: true,
    data: { draft: toDraftDto(updated) },
  });
});

companionRouter.delete("/drafts/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const draftId = objectIdSchema.parse(req.params.id);
  const deleted = await CompanionDraftModel.findOneAndDelete({
    _id: draftId,
    userId,
  }).exec();

  if (!deleted) throw new AppError(404, "DRAFT_NOT_FOUND", "Draft not found.");
  res.status(200).json({
    success: true,
    data: { deletedId: draftId },
  });
});

companionRouter.get("/history", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [sessions, brandProgress, curriculumProgress] = await Promise.all([
    CompanionSessionModel.find({ userId }).sort({ updatedAt: -1 }).limit(50).lean().exec(),
    BrandProgressModel.find({ userId }).sort({ updatedAt: -1 }).lean().exec(),
    CompanionProgressModel.find({ userId }).sort({ updatedAt: -1 }).lean().exec(),
  ]);

  const items = [
    ...sessions.map((s) => ({
      id: s._id.toString(),
      category: "voice" as const,
      title: `Voice Session (${s.task.replace(/_/g, " ")})`,
      languageCode: s.languageCode,
      status: s.status,
      detail: `${s.turnCount}/${s.maxTurns} turns`,
      updatedAt: s.updatedAt.toISOString(),
    })),
    ...brandProgress.map((b) => ({
      id: b.activityId,
      category: "brand" as const,
      title: getBrandActivity(b.activityId)?.title ?? b.activityId,
      languageCode: b.languageCode,
      status: b.status,
      detail: `${Object.keys(b.answers ?? {}).length} responses saved`,
      updatedAt: b.updatedAt.toISOString(),
    })),
    ...curriculumProgress.map((c) => ({
      id: c.exerciseId,
      category:
        c.areaId === "communication"
          ? ("communication" as const)
          : c.areaId === "emotional_intelligence"
            ? ("eq" as const)
            : ("practice" as const),
      title: getCurriculumExercise(c.exerciseId)?.title ?? c.exerciseId,
      languageCode: c.languageCode,
      status: c.status,
      detail: `${c.attemptCount} attempt${c.attemptCount === 1 ? "" : "s"}`,
      updatedAt: c.updatedAt.toISOString(),
    })),
  ].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  res.status(200).json({
    success: true,
    data: { items },
  });
});

companionRouter.get("/history/export", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [sessions, brandProgress, brandProfile, curriculumProgress, drafts, dubbingJobs] =
    await Promise.all([
      CompanionSessionModel.find({ userId })
        .select("-__v -userId")
        .sort({ createdAt: -1 })
        .lean()
        .exec(),
      BrandProgressModel.find({ userId }).select("-__v -userId").lean().exec(),
      BrandProfileModel.findOne({ userId }).select("-__v -userId").lean().exec(),
      CompanionProgressModel.find({ userId }).select("-__v -userId").lean().exec(),
      CompanionDraftModel.find({ userId })
        .select("-__v -userId")
        .sort({ updatedAt: -1 })
        .lean()
        .exec(),
      StudioDubbingJobModel.find({ userId })
        .select("-__v -userId")
        .sort({ createdAt: -1 })
        .lean()
        .exec(),
    ]);

  res.status(200).json({
    success: true,
    data: {
      exportedAt: new Date().toISOString(),
      voiceSessions: sessions,
      personalBrandProgress: brandProgress,
      personalBrandProfile: brandProfile,
      curriculumProgress,
      contentDrafts: drafts,
      studioDubbingJobs: dubbingJobs,
    },
  });
});

companionRouter.delete("/history/:category", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const category = String(req.params.category).trim();
  const allowed = new Set([
    "voice",
    "brand",
    "communication",
    "eq",
    "practice",
    "drafts",
    "studio",
    "all",
  ]);
  if (!allowed.has(category)) {
    throw new AppError(400, "INVALID_CATEGORY", "Unsupported history category.");
  }

  const tasks: Array<{ name: string; run: () => Promise<{ deletedCount?: number }> }> = [];
  if (category === "voice" || category === "all") {
    tasks.push({
      name: "voice",
      run: () => CompanionSessionModel.deleteMany({ userId }).exec(),
    });
  }
  if (category === "brand" || category === "all") {
    tasks.push({
      name: "brand_progress",
      run: () => BrandProgressModel.deleteMany({ userId }).exec(),
    });
    if (category === "all") {
      tasks.push({
        name: "brand_profile",
        run: () => BrandProfileModel.deleteOne({ userId }).exec(),
      });
    }
  }
  if (category === "all") {
    tasks.push({
      name: "curriculum_progress",
      run: () => CompanionProgressModel.deleteMany({ userId }).exec(),
    });
  } else if (category === "communication") {
    tasks.push({
      name: "communication",
      run: () => CompanionProgressModel.deleteMany({ userId, areaId: "communication" }).exec(),
    });
  } else if (category === "eq") {
    tasks.push({
      name: "eq",
      run: () =>
        CompanionProgressModel.deleteMany({ userId, areaId: "emotional_intelligence" }).exec(),
    });
  } else if (category === "practice") {
    tasks.push({
      name: "practice",
      run: () =>
        CompanionProgressModel.deleteMany({ userId, areaId: "real_world_practice" }).exec(),
    });
  }
  if (category === "drafts" || category === "all") {
    tasks.push({
      name: "drafts",
      run: () => CompanionDraftModel.deleteMany({ userId }).exec(),
    });
  }
  if (category === "studio" || category === "all") {
    tasks.push({
      name: "studio",
      run: () => StudioDubbingJobModel.deleteMany({ userId }).exec(),
    });
  }

  const results = await Promise.allSettled(tasks.map((t) => t.run()));
  let deletedCount = 0;
  const failedTargets: string[] = [];

  results.forEach((result, idx) => {
    if (result.status === "fulfilled") {
      deletedCount += result.value.deletedCount ?? 0;
    } else {
      failedTargets.push(tasks[idx]!.name);
    }
  });

  if (failedTargets.length > 0) {
    res.status(500).json({
      success: false,
      error: {
        code: "PARTIAL_DELETE_FAILURE",
        message: "Some Companion records could not be deleted. Please retry.",
      },
      data: { category, deletedCount, failedTargets },
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: { category, deletedCount },
  });
});

companionRouter.get("/curriculum", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      areas: CURRICULUM_AREAS,
      exercises: CURRICULUM_EXERCISES,
      languages: getCompanionLanguageMatrix(),
    },
  });
});

companionRouter.get("/progress", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await CompanionProgressModel.find({ userId })
    .sort({ updatedAt: -1 })
    .exec();

  res.status(200).json({
    success: true,
    data: { progress: docs.map(toProgressDto) },
  });
});

companionRouter.get("/progress/:exerciseId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const exerciseId = String(req.params.exerciseId).trim();
  const exercise = getCurriculumExercise(exerciseId);
  if (!exercise) {
    throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
  }

  const doc = await CompanionProgressModel.findOne({ userId, exerciseId }).exec();
  res.status(200).json({
    success: true,
    data: { progress: doc ? toProgressDto(doc) : null },
  });
});

companionRouter.put("/progress/:exerciseId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const exerciseId = String(req.params.exerciseId).trim();
  const exercise = getCurriculumExercise(exerciseId);
  if (!exercise) {
    throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
  }

  const input = saveProgressBodySchema.parse(req.body);
  const setFields: Record<string, unknown> = {
    areaId: exercise.areaId,
    status: input.status,
    languageCode: input.languageCode,
    responses: input.responses,
    privateReflection: input.privateReflection,
  };
  if (input.lastFeedback) {
    setFields.lastFeedback = {
      ...input.lastFeedback,
      generatedAt: input.lastFeedback.generatedAt
        ? new Date(input.lastFeedback.generatedAt)
        : new Date(),
    };
  }

  const updateDoc: Record<string, unknown> = {
    $set: setFields,
  };
  if (input.incrementAttempt) {
    updateDoc.$inc = { attemptCount: 1 };
  } else {
    updateDoc.$setOnInsert = { attemptCount: 1 };
  }

  const updated = await CompanionProgressModel.findOneAndUpdate(
    { userId, exerciseId },
    updateDoc,
    { upsert: true, new: true },
  ).exec();

  res.status(200).json({
    success: true,
    data: { progress: toProgressDto(updated) },
  });
});

companionRouter.post(
  "/progress/:exerciseId/voice",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const exerciseId = String(req.params.exerciseId).trim();
    const exercise = getCurriculumExercise(exerciseId);
    if (!exercise) {
      throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
    }

    const input = voiceBodySchema.parse(req.body);
    const audio = decodeValidatedAudio(input.audioBase64, input.mimeType);
    const sttResult = await transcribeCompanionVoice({
      buffer: audio.buffer,
      fileName: audio.fileName,
      mimeType: audio.mimeType,
      languageCode: input.languageCode ?? "unknown",
    });

    if (!sttResult.ok) {
      const mapped = mapSarvamFailure(sttResult.code);
      throw new AppError(mapped.status, sttResult.code, mapped.message);
    }

    res.status(200).json({
      success: true,
      data: {
        transcript: sttResult.transcript.slice(0, COMPANION_LIMITS.maxMessageChars),
        detectedLanguage: sttResult.detectedLanguage ?? null,
      },
    });
  },
);

companionRouter.post(
  "/progress/:exerciseId/speak",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const exerciseId = String(req.params.exerciseId).trim();
    const exercise = getCurriculumExercise(exerciseId);
    if (!exercise) {
      throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
    }

    const input = z
      .object({
        text: z.string().trim().min(1, "Text is required.").max(COMPANION_LIMITS.maxTtsChars),
        languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
      })
      .parse(req.body);

    const ttsResult = await synthesizeCompanionSpeech({
      text: input.text,
      languageCode: input.languageCode,
    });

    if (!ttsResult.ok) {
      const mapped = mapSarvamFailure(ttsResult.code);
      throw new AppError(mapped.status, ttsResult.code, ttsResult.message ?? mapped.message);
    }

    res.status(200).json({
      success: true,
      data: {
        audioBase64: ttsResult.audioBase64,
        contentType: "audio/wav",
        speaker: ttsResult.speaker,
        voiceSource: ttsResult.voiceSource,
        languageCode: input.languageCode,
      },
    });
  },
);

companionRouter.post(
  "/progress/:exerciseId/feedback",
  companionFeedbackLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const exerciseId = String(req.params.exerciseId).trim();
    const exercise = getCurriculumExercise(exerciseId);
    if (!exercise) {
      throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
    }

    const bodySchema = z.object({
      languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
      responses: z.record(z.string().max(80), z.string().max(3000)).default({}),
      privateReflection: z.string().max(4000).default(""),
      useBrandContext: z.boolean().optional(),
    });
    const input = bodySchema.parse(req.body);

    const existing = await CompanionProgressModel.findOne({ userId, exerciseId }).exec();
    const previousResponse = existing?.responses?.practice ?? "";

    let brandContext: {
      coreStrengths?: string[];
      personalValues?: string[];
      brandStatement?: string;
    } | null = null;
    if (input.useBrandContext) {
      const brandDoc = await BrandProfileModel.findOne({ userId })
        .select("coreStrengths personalValues brandStatement")
        .lean()
        .exec();
      if (brandDoc) {
        brandContext = {
          coreStrengths: brandDoc.coreStrengths,
          personalValues: brandDoc.personalValues,
          brandStatement: brandDoc.brandStatement,
        };
      }
    }

    const currentResponse = Object.values(input.responses)
      .map((s) => s.trim())
      .filter(Boolean)
      .join("\n\n");

    const engineRes = await evaluateExerciseWithCoachingEngine({
      exercise,
      languageCode: input.languageCode,
      currentResponse,
      privateReflection: input.privateReflection,
      previousResponse,
      brandContext,
    });

    if (!engineRes.ok) {
      const mapped = mapSarvamFailure(engineRes.code);
      throw new AppError(mapped.status, engineRes.code, mapped.message);
    }

    const fb = engineRes.feedback;
    const storedFeedback = {
      summary: fb.summary,
      strengths: fb.strengths,
      improvedPhrasing: fb.improvedPhrasing,
      followUpQuestion: fb.followUpQuestion || fb.retryInstruction,
      languageCode: fb.languageCode,
      generatedAt: fb.generatedAt,
    };

    const updated = await CompanionProgressModel.findOneAndUpdate(
      { userId, exerciseId },
      {
        $set: {
          areaId: exercise.areaId,
          languageCode: input.languageCode,
          responses: input.responses,
          privateReflection: input.privateReflection,
          lastFeedback: storedFeedback,
        },
        $push: {
          attemptHistory: {
            $each: [
              {
                response: currentResponse.slice(0, 3000),
                languageCode: input.languageCode,
                feedbackSummary: fb.summary.slice(0, 800),
                createdAt: fb.generatedAt,
              },
            ],
            $slice: -10,
          },
        },
        $inc: { attemptCount: 1 },
        $setOnInsert: { status: "in_progress" },
      },
      { upsert: true, new: true },
    ).exec();

    res.status(200).json({
      success: true,
      data: {
        progress: toProgressDto(updated),
        feedback: storedFeedback,
        coaching: fb,
        model: fb.model,
      },
    });
  },
);

companionRouter.delete("/progress/:exerciseId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const exerciseId = String(req.params.exerciseId).trim();
  const exercise = getCurriculumExercise(exerciseId);
  if (!exercise) {
    throw new AppError(404, "EXERCISE_NOT_FOUND", "Curriculum exercise not found.");
  }

  const deleted = await CompanionProgressModel.findOneAndDelete({
    userId,
    exerciseId,
  }).exec();

  if (!deleted) {
    throw new AppError(404, "PROGRESS_NOT_FOUND", "No saved progress found for this exercise.");
  }

  res.status(200).json({
    success: true,
    data: { deletedExerciseId: exerciseId },
  });
});

companionRouter.post(
  "/translate",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const schema = z.object({
      text: z.string().trim().min(1, "Text is required.").max(COMPANION_LIMITS.maxTtsChars),
      sourceLanguageCode: z
        .union([z.enum(SUPPORTED_LANGUAGE_CODES), z.literal("auto")])
        .default("auto"),
      targetLanguageCode: z.enum(SUPPORTED_LANGUAGE_CODES),
      mode: z.enum(["conversational", "formal", "code-mixed"]).default("conversational"),
    });

    const input = schema.parse(req.body);
    const result = await translateWithSarvam({
      text: input.text,
      sourceLanguageCode: input.sourceLanguageCode,
      targetLanguageCode: input.targetLanguageCode,
      mode: input.mode,
    });

    if (!result.ok) {
      const mapped = mapSarvamFailure(result.code);
      throw new AppError(mapped.status, result.code, mapped.message);
    }

    res.status(200).json({
      success: true,
      data: {
        originalText: input.text,
        translatedText: result.translatedText,
        sourceLanguageCode: input.sourceLanguageCode,
        targetLanguageCode: input.targetLanguageCode,
        detectedSource: result.detectedSource ?? null,
        model: result.model,
      },
    });
  },
);

companionRouter.get("/languages", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      languages: getCompanionLanguageMatrix(),
      limits: COMPANION_LIMITS,
    },
  });
});

companionRouter.get("/usage", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const usage = await getDailyUsageSummary(userId);
  res.status(200).json({
    success: true,
    data: { usage },
  });
});

companionRouter.get("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await CompanionSessionModel.find({ userId })
    .sort({ createdAt: -1 })
    .limit(20)
    .exec();

  res.status(200).json({
    success: true,
    data: { sessions: docs.map(toSessionDto) },
  });
});

companionRouter.get("/sessions/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const sessionId = objectIdSchema.parse(req.params.id);
  const doc = await CompanionSessionModel.findOne({ _id: sessionId, userId }).exec();
  if (!doc) {
    throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
  }

  res.status(200).json({
    success: true,
    data: { session: toSessionDto(doc) },
  });
});

companionRouter.post(
  "/sessions",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    if (activeSessionCreates.has(userId)) {
      throw new AppError(
        409,
        "SESSION_CREATE_IN_PROGRESS",
        "A session is already being created. Please wait a moment.",
      );
    }

    const input = createSessionSchema.parse(req.body);
    activeSessionCreates.add(userId);
    try {
      // Daily session-count limit intentionally removed; rate limiting, auth,
      // concurrency protection, per-session turns, duration, and audio caps remain active.
      let languageCode: SupportedLanguageCode = input.languageCode ?? "en-IN";
      if (!input.languageCode) {
        const pref = await LanguagePreferenceModel.findOne({ userId })
          .select("preferredPracticeLanguage")
          .lean()
          .exec();
        const savedCode = pref?.preferredPracticeLanguage;
        if (
          typeof savedCode === "string" &&
          (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(savedCode)
        ) {
          languageCode = savedCode as SupportedLanguageCode;
        }
      }

      const now = new Date();
      const endsAt = new Date(
        now.getTime() + COMPANION_LIMITS.maxSessionDurationMinutes * 60 * 1000,
      );

      const created = await CompanionSessionModel.create({
        userId,
        task: input.task,
        languageCode,
        detectedLanguages: [],
        status: "active",
        turnCount: 0,
        maxTurns: COMPANION_LIMITS.maxTurnsPerSession,
        startedAt: now,
        endsAt,
        messages: [],
      });

      const updatedUsage = await getDailyUsageSummary(userId);
      res.status(201).json({
        success: true,
        data: {
          session: toSessionDto(created),
          usage: updatedUsage,
        },
      });
    } finally {
      activeSessionCreates.delete(userId);
    }
  },
);

companionRouter.post(
  "/sessions/:id/messages",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const input = messageBodySchema.parse(req.body);
    const reserved = await reserveSessionTurn(sessionId, userId);

    const turnResult = await generateCompanionTurn({
      userId,
      session: reserved,
      userText: input.content,
    });

    if (!turnResult.ok) {
      await rollbackReservedTurn(sessionId, userId);
      const mapped = mapSarvamFailure(turnResult.code);
      throw new AppError(mapped.status, turnResult.code, mapped.message);
    }

    const now = new Date();
    const shouldComplete = reserved.turnCount >= reserved.maxTurns;
    const updated = await CompanionSessionModel.findOneAndUpdate(
      { _id: sessionId, userId },
      {
        $push: {
          messages: {
            $each: [
              {
                role: "user" as const,
                content: input.content,
                inputMode: "text" as const,
                createdAt: now,
              },
              {
                role: "assistant" as const,
                content: turnResult.reply,
                inputMode: "text" as const,
                createdAt: now,
              },
            ],
            $slice: -COMPANION_LIMITS.maxStoredMessages,
          },
        },
        ...(shouldComplete ? { $set: { status: "completed" as const } } : {}),
      },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    const usage = await getDailyUsageSummary(userId);
    res.status(200).json({
      success: true,
      data: {
        session: toSessionDto(updated),
        reply: turnResult.reply,
        model: turnResult.model,
        usage,
      },
    });
  },
);

companionRouter.post(
  "/sessions/:id/voice",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const input = voiceBodySchema.parse(req.body);
    const audio = decodeValidatedAudio(input.audioBase64, input.mimeType);
    const reserved = await reserveSessionTurn(sessionId, userId);

    const sttLanguage = input.languageCode ?? reserved.languageCode;
    const sttResult = await transcribeCompanionVoice({
      buffer: audio.buffer,
      fileName: audio.fileName,
      mimeType: audio.mimeType,
      languageCode: sttLanguage,
    });

    if (!sttResult.ok) {
      await rollbackReservedTurn(sessionId, userId);
      const mapped = mapSarvamFailure(sttResult.code);
      throw new AppError(mapped.status, sttResult.code, mapped.message);
    }

    const clippedTranscript = sttResult.transcript.slice(0, COMPANION_LIMITS.maxMessageChars);
    const turnResult = await generateCompanionTurn({
      userId,
      session: reserved,
      userText: clippedTranscript,
    });

    if (!turnResult.ok) {
      await rollbackReservedTurn(sessionId, userId);
      const mapped = mapSarvamFailure(turnResult.code);
      throw new AppError(mapped.status, turnResult.code, mapped.message);
    }

    const now = new Date();
    const shouldComplete = reserved.turnCount >= reserved.maxTurns;
    const detected = sttResult.detectedLanguage?.trim() || undefined;

    const updateDoc: Record<string, unknown> = {
      $push: {
        messages: {
          $each: [
            {
              role: "user" as const,
              content: clippedTranscript,
              inputMode: "voice" as const,
              ...(detected ? { detectedLanguage: detected } : {}),
              createdAt: now,
            },
            {
              role: "assistant" as const,
              content: turnResult.reply,
              inputMode: "text" as const,
              createdAt: now,
            },
          ],
          $slice: -COMPANION_LIMITS.maxStoredMessages,
        },
      },
    };
    if (shouldComplete) {
      updateDoc.$set = { status: "completed" as const };
    }
    if (detected) {
      updateDoc.$addToSet = { detectedLanguages: detected };
    }

    const updated = await CompanionSessionModel.findOneAndUpdate(
      { _id: sessionId, userId },
      updateDoc,
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    const usage = await getDailyUsageSummary(userId);
    res.status(200).json({
      success: true,
      data: {
        session: toSessionDto(updated),
        transcript: clippedTranscript,
        detectedLanguage: detected ?? null,
        reply: turnResult.reply,
        model: turnResult.model,
        usage,
      },
    });
  },
);

companionRouter.post(
  "/sessions/:id/speak",
  companionInteractionLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const input = speakBodySchema.parse(req.body);
    const session = await CompanionSessionModel.findOne({ _id: sessionId, userId }).exec();
    if (!session) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    const lastAssistant = [...session.messages]
      .reverse()
      .find((m) => m.role === "assistant")?.content;
    const textToSpeak = input.text ?? lastAssistant ?? "";
    if (!textToSpeak.trim()) {
      throw new AppError(400, "EMPTY_TEXT", "There is no Companion reply to speak yet.");
    }

    const targetLanguage = input.languageCode ?? session.languageCode;
    const ttsResult = await synthesizeCompanionSpeech({
      text: textToSpeak,
      languageCode: targetLanguage,
    });

    if (!ttsResult.ok) {
      const mapped = mapSarvamFailure(ttsResult.code);
      throw new AppError(
        mapped.status,
        ttsResult.code,
        ttsResult.message ?? mapped.message,
      );
    }

    res.status(200).json({
      success: true,
      data: {
        audioBase64: ttsResult.audioBase64,
        contentType: "audio/wav",
        speaker: ttsResult.speaker,
        voiceSource: ttsResult.voiceSource,
        languageCode: targetLanguage,
      },
    });
  },
);

companionRouter.post(
  "/sessions/:id/end",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const updated = await CompanionSessionModel.findOneAndUpdate(
      { _id: sessionId, userId },
      { $set: { status: "completed" } },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    res.status(200).json({
      success: true,
      data: { session: toSessionDto(updated) },
    });
  },
);

companionRouter.post(
  "/sessions/:id/feedback",
  companionFeedbackLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const session = await CompanionSessionModel.findOne({ _id: sessionId, userId }).exec();
    if (!session) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    if (session.feedback) {
      res.status(200).json({
        success: true,
        data: { session: toSessionDto(session), feedback: session.feedback, cached: true },
      });
      return;
    }

    const feedbackResult = await generateCompanionFeedback(session);
    if (!feedbackResult.ok) {
      const mapped = mapSarvamFailure(feedbackResult.code);
      throw new AppError(mapped.status, feedbackResult.code, mapped.message);
    }

    const updated = await CompanionSessionModel.findOneAndUpdate(
      { _id: sessionId, userId },
      {
        $set: {
          status: "completed",
          feedback: feedbackResult.feedback,
        },
      },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    res.status(200).json({
      success: true,
      data: {
        session: toSessionDto(updated),
        feedback: feedbackResult.feedback,
        cached: false,
      },
    });
  },
);

companionRouter.delete(
  "/sessions/:id",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const sessionId = objectIdSchema.parse(req.params.id);
    const deleted = await CompanionSessionModel.findOneAndDelete({
      _id: sessionId,
      userId,
    }).exec();

    if (!deleted) {
      throw new AppError(404, "SESSION_NOT_FOUND", "Companion session not found.");
    }

    res.status(200).json({
      success: true,
      data: { deletedId: sessionId },
    });
  },
);
