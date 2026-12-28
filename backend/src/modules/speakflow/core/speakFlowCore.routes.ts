import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import { mapSarvamErrorToHttp } from "../../../services/sarvamClient.js";
import { synthesizeCharacterSpeech } from "../soft-skills/speakflowSarvam.service.js";
import {
  generateDebateReply,
  generateDebateReport,
  generatePracticeFeedback,
  scoreDebateWithPrism,
  transcribeAudioChunkWithSarvam,
} from "./speakFlowCore.sarvam.js";
import {
  createSpeakSessionSchema,
  debateTurnSchema,
  sessionIdParamSchema,
  transcribeChunksSchema,
  ttsBodySchema,
} from "./speakFlowCore.validators.js";
import {
  compareSpeakingAttempts,
  computeSpeakingMeasures,
  mergeChunkTranscripts,
} from "./speakingMetrics.service.js";
import { SpeakSessionModel, type ITranscriptWord } from "./speakSession.model.js";

export const speakFlowCoreRouter = Router();

const coreAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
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
      message: "Too many SpeakFlow requests. Please wait a few minutes.",
    },
  },
});

// Scope CSRF and auth strictly to this router's own endpoints so sibling routers
// mounted under /api/v1/speakflow (e.g. public soft-skills scenario catalogue)
// are never accidentally blocked with 401.
speakFlowCoreRouter.use(["/sessions", "/debates", "/tts"], csrfOriginCheck, requireAuth);

function toDto(doc: InstanceType<typeof SpeakSessionModel>) {
  return {
    id: doc._id.toString(),
    activityType: doc.activityType,
    purpose: doc.purpose,
    topic: doc.topic,
    language: doc.language,
    status: doc.status,
    transcript: doc.transcript,
    transcriptWords: doc.transcriptWords,
    recordingDurationSeconds: doc.recordingDurationSeconds,
    measures: doc.measures,
    feedback: doc.feedback,
    attemptGroupId: doc.attemptGroupId,
    previousAttemptId: doc.previousAttemptId ? doc.previousAttemptId.toString() : null,
    attemptNumber: doc.attemptNumber,
    debatePosition: doc.debatePosition,
    debateMessages: doc.debateMessages.map((m) => ({
      sender: m.sender,
      content: m.content,
      turnNumber: m.turnNumber,
      timestamp: m.timestamp.toISOString(),
    })),
    debateReport: doc.debateReport,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

speakFlowCoreRouter.post("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createSpeakSessionSchema.parse(req.body);
  const created = await SpeakSessionModel.create({
    userId,
    activityType: input.activityType,
    purpose: input.activityType === "practice" ? (input.purpose ?? "interview") : null,
    topic: input.topic,
    language: input.language,
    status: "created",
    attemptGroupId: randomUUID(),
    previousAttemptId: null,
    attemptNumber: 1,
    debatePosition: input.activityType === "debate" ? (input.debatePosition ?? "for") : null,
  });

  res.status(201).json({ success: true, data: { session: toDto(created) } });
});

speakFlowCoreRouter.get("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await SpeakSessionModel.find({ userId })
    .sort({ createdAt: -1 })
    .limit(40)
    .exec();

  res.status(200).json({ success: true, data: { sessions: docs.map(toDto) } });
});

speakFlowCoreRouter.get("/sessions/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = sessionIdParamSchema.parse(req.params);
  const doc = await SpeakSessionModel.findOne({ _id: id, userId }).exec();
  if (!doc) throw new AppError(404, "SESSION_NOT_FOUND", "SpeakFlow session not found.");

  let comparison = null;
  if (doc.previousAttemptId && doc.measures) {
    const prev = await SpeakSessionModel.findOne({ _id: doc.previousAttemptId, userId }).exec();
    if (prev?.measures) {
      comparison = compareSpeakingAttempts(prev.measures, doc.measures);
    }
  }

  res.status(200).json({ success: true, data: { session: toDto(doc), comparison } });
});

speakFlowCoreRouter.delete("/sessions/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = sessionIdParamSchema.parse(req.params);
  const deleted = await SpeakSessionModel.findOneAndDelete({ _id: id, userId }).exec();
  if (!deleted) throw new AppError(404, "SESSION_NOT_FOUND", "SpeakFlow session not found.");

  res.status(200).json({ success: true, data: { deletedId: id } });
});

speakFlowCoreRouter.post(
  "/sessions/:id/transcribe",
  coreAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = sessionIdParamSchema.parse(req.params);
    const input = transcribeChunksSchema.parse(req.body);
    const session = await SpeakSessionModel.findOne({ _id: id, userId }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "SpeakFlow session not found.");

    const transcriptParts: string[] = [];
    const mergedWords: ITranscriptWord[] = [];

    for (let i = 0; i < input.chunks.length; i++) {
      const chunk = input.chunks[i]!;
      const buffer = Buffer.from(chunk.audioBase64, "base64");
      if (buffer.length === 0) {
        throw new AppError(400, "EMPTY_AUDIO", "Audio chunk is empty.");
      }

      const stt = await transcribeAudioChunkWithSarvam({
        buffer,
        fileName: chunk.fileName,
        mimeType: chunk.mimeType,
        language: session.language,
        chunkIndex: i,
        offsetSeconds: chunk.offsetSeconds,
      });
      if (!stt.ok) {
        throw new AppError(
          stt.code === "RATE_LIMITED" ? 429 : 502,
          stt.code,
          "Transcription failed for an audio segment. Please retry.",
        );
      }
      if (stt.transcript) transcriptParts.push(stt.transcript);
      mergedWords.push(...stt.words);
    }

    const joined = mergeChunkTranscripts(transcriptParts);
    if (!joined) {
      throw new AppError(
        422,
        "EMPTY_TRANSCRIPT",
        "No speech was detected in your recording. Please try speaking closer to the microphone.",
      );
    }

    session.transcript = joined;
    session.transcriptWords = mergedWords;
    session.recordingDurationSeconds = input.durationSeconds;
    session.status = "transcribed";
    await session.save();

    res.status(200).json({ success: true, data: { session: toDto(session) } });
  },
);

speakFlowCoreRouter.post(
  "/sessions/:id/analyze",
  coreAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = sessionIdParamSchema.parse(req.params);
    const session = await SpeakSessionModel.findOne({ _id: id, userId }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "SpeakFlow session not found.");
    if (!session.transcript.trim()) {
      throw new AppError(400, "NO_TRANSCRIPT", "Transcribe a recording before running analysis.");
    }

    const measures = computeSpeakingMeasures({
      transcript: session.transcript,
      words: session.transcriptWords,
      durationSeconds: session.recordingDurationSeconds,
      language: session.language,
    });

    const fbRes = await generatePracticeFeedback({
      transcript: session.transcript,
      language: session.language,
      purpose: session.purpose ?? "interview",
      topic: session.topic,
    });

    if (!fbRes.ok) {
      throw new AppError(
        fbRes.code === "RATE_LIMITED" ? 429 : 502,
        fbRes.code,
        "Could not generate AI feedback right now. Please retry analysis.",
      );
    }

    session.measures = measures;
    session.feedback = fbRes.feedback;
    session.status = "completed";
    await session.save();

    let comparison = null;
    if (session.previousAttemptId) {
      const prev = await SpeakSessionModel.findOne({
        _id: session.previousAttemptId,
        userId,
      }).exec();
      if (prev?.measures) {
        comparison = compareSpeakingAttempts(prev.measures, measures);
      }
    }

    res.status(200).json({ success: true, data: { session: toDto(session), comparison } });
  },
);

speakFlowCoreRouter.post("/sessions/:id/retry", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = sessionIdParamSchema.parse(req.params);
  const previous = await SpeakSessionModel.findOne({ _id: id, userId }).exec();
  if (!previous) throw new AppError(404, "SESSION_NOT_FOUND", "Previous session not found.");

  const next = await SpeakSessionModel.create({
    userId,
    activityType: "practice",
    purpose: previous.purpose ?? "interview",
    topic: previous.topic,
    language: previous.language,
    status: "created",
    attemptGroupId: previous.attemptGroupId,
    previousAttemptId: previous._id,
    attemptNumber: previous.attemptNumber + 1,
  });

  res.status(201).json({ success: true, data: { session: toDto(next) } });
});

speakFlowCoreRouter.post(
  "/debates/:id/turns",
  coreAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = sessionIdParamSchema.parse(req.params);
    const input = debateTurnSchema.parse(req.body);

    const session = await SpeakSessionModel.findOne({
      _id: id,
      userId,
      activityType: "debate",
    }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Debate session not found.");

    const userTurns = session.debateMessages.filter((m) => m.sender === "user").length;
    if (userTurns >= 3) {
      throw new AppError(409, "DEBATE_COMPLETE", "All three debate exchanges are already complete.");
    }

    const turnNumber = userTurns + 1;
    session.debateMessages.push({
      sender: "user",
      content: input.argument,
      turnNumber,
      timestamp: new Date(),
    });
    // Persist the user's turn before calling the AI so turns are never lost on failure.
    session.status = "in_progress";
    await session.save();

    const aiRes = await generateDebateReply({
      topic: session.topic,
      userPosition: session.debatePosition ?? "for",
      language: session.language,
      history: session.debateMessages,
    });

    if (!aiRes.ok) {
      const mapped = mapSarvamErrorToHttp(aiRes.code);
      throw new AppError(
        mapped.status,
        aiRes.code,
        "Could not generate the counterargument right now. Your turn is saved — please retry.",
      );
    }

    session.debateMessages.push({
      sender: "assistant",
      content: aiRes.reply,
      turnNumber,
      timestamp: new Date(),
    });
    session.status = turnNumber >= 3 ? "summary_pending" : "in_progress";
    await session.save();

    let audioBase64: string | null = null;
    if (input.voiceEnabled) {
      const tts = await synthesizeCharacterSpeech(aiRes.reply, {
        languageCode: session.language,
      });
      if (tts.ok) audioBase64 = tts.audioBase64;
    }

    res.status(200).json({
      success: true,
      data: {
        session: toDto(session),
        latestReply: aiRes.reply,
        audioBase64,
        completedExchanges: turnNumber,
      },
    });
  },
);

speakFlowCoreRouter.post(
  "/debates/:id/complete",
  coreAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = sessionIdParamSchema.parse(req.params);
    const session = await SpeakSessionModel.findOne({
      _id: id,
      userId,
      activityType: "debate",
    }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Debate session not found.");

    if (session.debateReport) {
      res.status(200).json({ success: true, data: { session: toDto(session) } });
      return;
    }

    const [reportRes, prismScorecard] = await Promise.all([
      generateDebateReport({
        topic: session.topic,
        userPosition: session.debatePosition ?? "for",
        language: session.language,
        history: session.debateMessages,
      }),
      scoreDebateWithPrism({
        topic: session.topic,
        userPosition: session.debatePosition ?? "for",
        history: session.debateMessages,
      }),
    ]);
    if (!reportRes.ok) {
      // Keep all saved turns and mark status clearly so History never says "created".
      session.status = "summary_pending";
      await session.save();
      const mapped = mapSarvamErrorToHttp(reportRes.code);
      throw new AppError(
        mapped.status,
        reportRes.code,
        "Could not generate the debate summary right now. All your turns are saved — click Retry summary to try again.",
      );
    }

    session.debateReport = prismScorecard
      ? { ...reportRes.report, prismScorecard }
      : reportRes.report;
    session.status = "completed";
    await session.save();

    res.status(200).json({ success: true, data: { session: toDto(session) } });
  },
);

speakFlowCoreRouter.post("/tts", coreAiLimiter, async (req, res) => {
  const input = ttsBodySchema.parse(req.body);
  const tts = await synthesizeCharacterSpeech(input.text, { languageCode: input.language });
  if (!tts.ok) {
    throw new AppError(
      tts.code === "RATE_LIMITED" ? 429 : 502,
      tts.code,
      "Could not synthesize audio right now.",
    );
  }
  res.status(200).json({ success: true, data: { audioBase64: tts.audioBase64, format: "wav" } });
});

