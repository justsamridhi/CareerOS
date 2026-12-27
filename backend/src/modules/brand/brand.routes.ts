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
import { mapSarvamErrorToHttp } from "../../services/sarvamClient.js";
import {
  COMPANION_LIMITS,
  getCompanionLanguageMatrix,
  synthesizeCompanionSpeech,
  transcribeCompanionVoice,
} from "../companion/index.js";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";
import { BRAND_ACTIVITIES, getBrandActivity } from "./brand.activities.js";
import {
  BrandProfileModel,
  BrandProgressModel,
  type BrandProfileDoc,
  type BrandProgressDoc,
} from "./brand.model.js";
import {
  generateBrandActivityFeedback,
  generateBrandProfileDraft,
} from "./brand.service.js";

export const brandRouter = Router();

brandRouter.use(csrfOriginCheck);
brandRouter.use(requireAuth);

const userKeyGenerator = (req: Request): string => {
  const authReq = req as AuthenticatedRequest;
  if (authReq.user?.id) return `user:${authReq.user.id}`;
  return ipKeyGenerator(req.ip ?? "127.0.0.1");
};

const brandAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: userKeyGenerator,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many AI feedback requests. Please wait a few minutes.",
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

const saveProgressSchema = z.object({
  answers: z.record(z.string().max(64), z.string().max(2000)).default({}),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  lastStepIndex: z.number().int().min(0).max(20).default(0),
  status: z.enum(["in_progress", "completed"]).default("in_progress"),
});

const feedbackBodySchema = z.object({
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  answers: z.record(z.string().max(64), z.string().max(2000)).optional(),
});

const voiceBodySchema = z.object({
  audioBase64: z.string().trim().min(16).max(8 * 1024 * 1024),
  mimeType: z.string().trim().max(80).default("audio/webm"),
  languageCode: z.union([z.enum(SUPPORTED_LANGUAGE_CODES), z.literal("unknown")]).optional(),
  durationSeconds: z
    .number()
    .positive()
    .max(COMPANION_LIMITS.maxAudioDurationSeconds)
    .optional(),
});

const speakBodySchema = z.object({
  text: z.string().trim().min(1).max(COMPANION_LIMITS.maxTtsChars),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
});

const generateProfileSchema = z.object({
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
});

const updateProfileSchema = z.object({
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  coreStrengths: z.array(z.string().trim().max(120)).max(8).default([]),
  personalValues: z.array(z.string().trim().max(80)).max(6).default([]),
  motivationsAndPurpose: z.string().trim().max(1000).default(""),
  xFactor: z.string().trim().max(800).default(""),
  professionalIdentity: z.string().trim().max(800).default(""),
  brandStatement: z.string().trim().max(600).default(""),
  elevatorPitch: z.string().trim().max(1200).default(""),
  professionalBio: z.string().trim().max(1600).default(""),
  developmentAreas: z.array(z.string().trim().max(160)).max(6).default([]),
  actionPlan: z.array(z.string().trim().max(200)).max(6).default([]),
  userSourceSummary: z.string().trim().max(1200).default(""),
  aiSuggestionsNote: z.string().trim().max(600).default(""),
});

function mapAiError(code: string): { status: number; message: string } {
  switch (code) {
    case "NO_ANSWERS":
      return { status: 400, message: "Write or record at least one answer first." };
    case "NO_SAVED_ACTIVITIES":
      return {
        status: 400,
        message: "Complete at least one activity before generating your Personal Brand Profile.",
      };
    case "EMPTY_TRANSCRIPT":
      return { status: 422, message: "Could not hear clear speech. Please try again." };
    case "TTS_VOICE_NOT_VERIFIED":
      return { status: 422, message: "Spoken playback is unavailable for this language." };
    default:
      return mapSarvamErrorToHttp(code);
  }
}

function toProgressDto(doc: BrandProgressDoc) {
  return {
    activityId: doc.activityId,
    status: doc.status,
    languageCode: doc.languageCode,
    answers: doc.answers ?? {},
    lastStepIndex: doc.lastStepIndex,
    feedback: doc.feedback
      ? {
          ...doc.feedback,
          generatedAt: doc.feedback.generatedAt.toISOString(),
        }
      : null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toProfileDto(doc: BrandProfileDoc) {
  return {
    languageCode: doc.languageCode,
    coreStrengths: doc.coreStrengths,
    personalValues: doc.personalValues,
    motivationsAndPurpose: doc.motivationsAndPurpose,
    xFactor: doc.xFactor,
    professionalIdentity: doc.professionalIdentity,
    brandStatement: doc.brandStatement,
    elevatorPitch: doc.elevatorPitch,
    professionalBio: doc.professionalBio,
    developmentAreas: doc.developmentAreas,
    actionPlan: doc.actionPlan,
    userSourceSummary: doc.userSourceSummary,
    aiSuggestionsNote: doc.aiSuggestionsNote,
    generatedAt: doc.generatedAt ? doc.generatedAt.toISOString() : null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function decodeValidatedAudio(rawBase64: string, rawMimeType: string) {
  const mimeType = (rawMimeType.split(";")[0] ?? "").trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIME_TYPES.has(mimeType)) {
    throw new AppError(400, "UNSUPPORTED_AUDIO_TYPE", "Unsupported audio format.");
  }
  const stripped = rawBase64.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, "").trim();
  if (!stripped || !/^[A-Za-z0-9+/=\s]+$/.test(stripped)) {
    throw new AppError(400, "INVALID_AUDIO", "Invalid audio encoding.");
  }
  const buffer = Buffer.from(stripped, "base64");
  if (buffer.length < 64) {
    throw new AppError(400, "INVALID_AUDIO", "Audio recording is too short.");
  }
  if (buffer.length > MAX_AUDIO_BYTES) {
    throw new AppError(413, "AUDIO_TOO_LARGE", "Audio clip is too large.");
  }
  const ext = mimeType.includes("wav") ? "wav" : mimeType.includes("ogg") ? "ogg" : "webm";
  return { buffer, mimeType, fileName: `brand-answer.${ext}` };
}

brandRouter.get("/activities", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      activities: BRAND_ACTIVITIES,
      languages: getCompanionLanguageMatrix(),
      limits: COMPANION_LIMITS,
    },
  });
});

brandRouter.get("/progress", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [progressDocs, profileDoc] = await Promise.all([
    BrandProgressModel.find({ userId }).exec(),
    BrandProfileModel.findOne({ userId }).exec(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      progress: progressDocs.map(toProgressDto),
      brandProfile: profileDoc ? toProfileDto(profileDoc) : null,
    },
  });
});

brandRouter.put("/progress/:activityId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const activity = getBrandActivity(String(req.params.activityId));
  if (!activity) {
    throw new AppError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
  }

  const input = saveProgressSchema.parse(req.body);
  const allowedKeys = new Set(activity.steps.map((s) => s.key));
  const sanitizedAnswers: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.answers)) {
    if (allowedKeys.has(key)) {
      sanitizedAnswers[key] = value.trim();
    }
  }

  const updated = await BrandProgressModel.findOneAndUpdate(
    { userId, activityId: activity.id },
    {
      $set: {
        answers: sanitizedAnswers,
        languageCode: input.languageCode,
        lastStepIndex: Math.min(input.lastStepIndex, activity.steps.length - 1),
        status: input.status,
      },
    },
    { upsert: true, new: true },
  ).exec();

  res.status(200).json({
    success: true,
    data: { progress: toProgressDto(updated) },
  });
});

brandRouter.delete("/progress/:activityId", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const activity = getBrandActivity(String(req.params.activityId));
  if (!activity) {
    throw new AppError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
  }

  const deleted = await BrandProgressModel.findOneAndDelete({
    userId,
    activityId: activity.id,
  }).exec();

  if (!deleted) {
    throw new AppError(404, "PROGRESS_NOT_FOUND", "No saved progress found for this activity.");
  }

  res.status(200).json({
    success: true,
    data: { deletedActivityId: activity.id },
  });
});

brandRouter.post(
  "/progress/:activityId/voice",
  brandAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const activity = getBrandActivity(String(req.params.activityId));
    if (!activity) {
      throw new AppError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
    }

    const input = voiceBodySchema.parse(req.body);
    const audio = decodeValidatedAudio(input.audioBase64, input.mimeType);
    const sttRes = await transcribeCompanionVoice({
      buffer: audio.buffer,
      fileName: audio.fileName,
      mimeType: audio.mimeType,
      languageCode: input.languageCode ?? "unknown",
    });

    if (!sttRes.ok) {
      const mapped = mapAiError(sttRes.code);
      throw new AppError(mapped.status, sttRes.code, mapped.message);
    }

    res.status(200).json({
      success: true,
      data: {
        transcript: sttRes.transcript,
        detectedLanguage: sttRes.detectedLanguage ?? null,
      },
    });
  },
);

brandRouter.post(
  "/progress/:activityId/feedback",
  brandAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const activity = getBrandActivity(String(req.params.activityId));
    if (!activity) {
      throw new AppError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
    }

    const input = feedbackBodySchema.parse(req.body);
    const existing = await BrandProgressModel.findOne({
      userId,
      activityId: activity.id,
    }).exec();

    const answersToUse = input.answers ?? existing?.answers ?? {};
    const fbRes = await generateBrandActivityFeedback({
      activity,
      answers: answersToUse,
      languageCode: input.languageCode as SupportedLanguageCode,
    });

    if (!fbRes.ok) {
      const mapped = mapAiError(fbRes.code);
      throw new AppError(mapped.status, fbRes.code, mapped.message);
    }

    const updated = await BrandProgressModel.findOneAndUpdate(
      { userId, activityId: activity.id },
      {
        $set: {
          answers: answersToUse,
          languageCode: input.languageCode,
          feedback: fbRes.feedback,
        },
        $setOnInsert: {
          status: "in_progress",
          lastStepIndex: 0,
        },
      },
      { upsert: true, new: true },
    ).exec();

    res.status(200).json({
      success: true,
      data: {
        progress: toProgressDto(updated),
        feedback: toProgressDto(updated).feedback,
      },
    });
  },
);

brandRouter.post("/speak", brandAiLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = speakBodySchema.parse(req.body);
  const ttsRes = await synthesizeCompanionSpeech({
    text: input.text,
    languageCode: input.languageCode,
  });

  if (!ttsRes.ok) {
    const mapped = mapAiError(ttsRes.code);
    throw new AppError(mapped.status, ttsRes.code, ttsRes.message ?? mapped.message);
  }

  res.status(200).json({
    success: true,
    data: {
      audioBase64: ttsRes.audioBase64,
      contentType: "audio/wav",
      speaker: ttsRes.speaker,
      voiceSource: ttsRes.voiceSource,
      languageCode: input.languageCode,
    },
  });
});

brandRouter.post(
  "/profile/generate",
  brandAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const input = generateProfileSchema.parse(req.body);
    const docs = await BrandProgressModel.find({ userId }).exec();

    const combined = docs
      .map((doc) => {
        const act = getBrandActivity(doc.activityId);
        if (!act) return null;
        return { title: act.title, answers: doc.answers ?? {} };
      })
      .filter((x): x is { title: string; answers: Record<string, string> } => Boolean(x));

    const draftRes = await generateBrandProfileDraft({
      allAnswersByActivity: combined,
      languageCode: input.languageCode,
    });

    if (!draftRes.ok) {
      const mapped = mapAiError(draftRes.code);
      throw new AppError(mapped.status, draftRes.code, mapped.message);
    }

    const updated = await BrandProfileModel.findOneAndUpdate(
      { userId },
      { $set: draftRes.profile },
      { upsert: true, new: true },
    ).exec();

    res.status(200).json({
      success: true,
      data: { brandProfile: toProfileDto(updated) },
    });
  },
);

brandRouter.put("/profile", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = updateProfileSchema.parse(req.body);
  const updated = await BrandProfileModel.findOneAndUpdate(
    { userId },
    { $set: input },
    { upsert: true, new: true },
  ).exec();

  res.status(200).json({
    success: true,
    data: { brandProfile: toProfileDto(updated) },
  });
});

