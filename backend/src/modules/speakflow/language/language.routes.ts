import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import {
  LanguagePreferenceModel,
  toLanguagePreferenceDto,
} from "./language.models.js";
import { LANGUAGE_REGISTRY, isCapabilitySupported } from "./language.registry.js";
import {
  multilingualSttSchema,
  translateRequestSchema,
  transliterateRequestSchema,
  updateLanguagePreferencesSchema,
} from "./language.validators.js";
import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "./language.registry.js";
import { synthesizeCharacterSpeech } from "../soft-skills/speakflowSarvam.service.js";
import {
  getBatchSttStatus,
  startBatchSttPipeline,
} from "./sarvamBatchStt.service.js";
import {
  transcribeMultilingualWithSarvam,
  translateWithSarvam,
  transliterateWithSarvam,
} from "./sarvamLanguage.service.js";

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(2500),
  languageCode: z.enum(SUPPORTED_LANGUAGE_CODES).default("en-IN"),
  speaker: z.string().trim().max(80).optional(),
});

export const languageRouter = Router();

const langApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many language requests. Please try again in a few minutes.",
    },
  },
});

languageRouter.get("/languages", (_req, res) => {
  res.status(200).json({
    success: true,
    data: { languages: LANGUAGE_REGISTRY },
  });
});

languageRouter.get(
  "/language/preferences",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const doc = await LanguagePreferenceModel.findOne({ userId }).exec();
    res.status(200).json({
      success: true,
      data: { preferences: toLanguagePreferenceDto(doc) },
    });
  },
);

languageRouter.put(
  "/language/preferences",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const input = updateLanguagePreferencesSchema.parse(req.body);
    const updated = await LanguagePreferenceModel.findOneAndUpdate(
      { userId },
      { $set: input },
      { upsert: true, new: true, runValidators: true },
    ).exec();

    res.status(200).json({
      success: true,
      data: { preferences: toLanguagePreferenceDto(updated) },
    });
  },
);

languageRouter.post(
  "/language/translate",
  csrfOriginCheck,
  requireAuth,
  langApiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const input = translateRequestSchema.parse(req.body);
    const capability =
      input.mode === "formal" ? "translateFormal" : "translateConversational";
    if (!isCapabilitySupported(input.targetLanguageCode, capability)) {
      throw new AppError(
        400,
        "UNSUPPORTED_LANGUAGE_CAPABILITY",
        "Translation is not supported for the selected target language.",
      );
    }

    const result = await translateWithSarvam(input);
    if (!result.ok) {
      throw new AppError(
        result.code === "RATE_LIMITED" ? 429 : 502,
        result.code,
        "Could not translate text right now. Please retry.",
      );
    }

    res.status(200).json({
      success: true,
      data: {
        translatedText: result.translatedText,
        model: result.model,
        detectedSource: result.detectedSource ?? null,
      },
    });
  },
);

languageRouter.post(
  "/language/transliterate",
  csrfOriginCheck,
  requireAuth,
  langApiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const input = transliterateRequestSchema.parse(req.body);
    if (
      !isCapabilitySupported(input.sourceLanguageCode, "transliterate") &&
      !isCapabilitySupported(input.targetLanguageCode, "transliterate")
    ) {
      throw new AppError(
        400,
        "UNSUPPORTED_LANGUAGE_CAPABILITY",
        "Transliteration is not supported for this language pair.",
      );
    }

    const result = await transliterateWithSarvam(input);
    if (!result.ok) {
      throw new AppError(
        result.code === "RATE_LIMITED" ? 429 : 502,
        result.code,
        "Could not transliterate text right now. Please retry.",
      );
    }

    res.status(200).json({
      success: true,
      data: { transliteratedText: result.transliteratedText },
    });
  },
);

languageRouter.post(
  "/language/speech-to-text",
  csrfOriginCheck,
  requireAuth,
  langApiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const input = multilingualSttSchema.parse(req.body);
    const buffer = Buffer.from(input.audioBase64, "base64");

    const result = await transcribeMultilingualWithSarvam({
      buffer,
      fileName: input.fileName,
      mimeType: input.mimeType,
      languageCode: input.languageCode,
      mode: input.mode,
    });
    if (!result.ok) {
      throw new AppError(
        result.code === "RATE_LIMITED" ? 429 : 502,
        result.code,
        "Could not transcribe speech right now. Please retry.",
      );
    }

    res.status(200).json({
      success: true,
      data: {
        transcript: result.transcript,
        detectedLanguage: result.detectedLanguage ?? null,
      },
    });
  },
);

languageRouter.post(
  "/language/text-to-speech",
  csrfOriginCheck,
  requireAuth,
  langApiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const input = ttsRequestSchema.parse(req.body);
    if (!isCapabilitySupported(input.languageCode, "tts")) {
      throw new AppError(
        400,
        "UNSUPPORTED_LANGUAGE_CAPABILITY",
        "Voice playback is not supported for the selected language.",
      );
    }

    const result = await synthesizeCharacterSpeech(input.text, {
      languageCode: input.languageCode,
      speaker: input.speaker,
    });
    if (!result.ok) {
      throw new AppError(
        result.code === "RATE_LIMITED" ? 429 : 502,
        result.code,
        "Could not synthesize audio right now.",
      );
    }

    res.status(200).json({
      success: true,
      data: { audioBase64: result.audioBase64, format: "wav" },
    });
  },
);

languageRouter.post(
  "/language/speech-to-text/batch",
  csrfOriginCheck,
  requireAuth,
  langApiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const input = multilingualSttSchema.parse(req.body);
    const buffer = Buffer.from(input.audioBase64, "base64");

    const started = await startBatchSttPipeline({
      buffer,
      fileName: input.fileName,
      mimeType: input.mimeType,
      mode: input.mode,
    });
    if (!started.ok) {
      throw new AppError(
        started.code === "RATE_LIMITED" ? 429 : 502,
        started.code,
        "Could not start batch transcription job right now.",
      );
    }

    res.status(202).json({
      success: true,
      data: {
        jobId: started.jobId,
        state: started.state,
      },
    });
  },
);

languageRouter.get(
  "/language/speech-to-text/batch/:jobId",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const jobId = String(req.params.jobId ?? "").trim();
    if (!jobId || jobId.length > 160) {
      throw new AppError(400, "INVALID_JOB_ID", "Invalid batch job identifier.");
    }

    const statusRes = await getBatchSttStatus(jobId);
    if (!statusRes.ok) {
      throw new AppError(
        statusRes.code === "RATE_LIMITED" ? 429 : 502,
        statusRes.code,
        "Could not retrieve batch job status.",
      );
    }

    res.status(200).json({
      success: true,
      data: statusRes.data,
    });
  },
);

