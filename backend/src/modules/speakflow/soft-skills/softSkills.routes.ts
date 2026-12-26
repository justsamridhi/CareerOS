import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import { LanguagePreferenceModel } from "../language/language.models.js";
import { getLanguageEntry } from "../language/language.registry.js";
import { analyzeTranscriptDeterministically } from "./analysis.service.js";
import { DEFAULT_SOFT_SKILL_SCENARIOS } from "./scenarios/scenario.data.js";
import {
  SimulationMessageModel,
  SimulationSessionModel,
  SoftSkillProgressModel,
  SoftSkillReportModel,
  SoftSkillScenarioModel,
  SpeechAnalysisModel,
} from "./softskill.models.js";
import {
  createSessionSchema,
  idParamSchema,
  listScenariosQuerySchema,
  sendMessageSchema,
  uploadAudioSchema,
} from "./softSkills.validators.js";
import {
  evaluateSoftSkillSession,
  generateCharacterReply,
  synthesizeCharacterSpeech,
  transcribeAudioVerbatim,
} from "./speakflowSarvam.service.js";

export const softSkillsRouter = Router();

const aiTurnLimiter = rateLimit({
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
      message: "Too many simulation turns. Please wait a few minutes.",
    },
  },
});

async function ensureDefaultScenarios(): Promise<void> {
  const count = await SoftSkillScenarioModel.countDocuments({}).exec();
  if (count > 0) return;
  await SoftSkillScenarioModel.insertMany(DEFAULT_SOFT_SKILL_SCENARIOS);
}

softSkillsRouter.get("/scenarios", async (req, res) => {
  const query = listScenariosQuerySchema.parse(req.query);
  await ensureDefaultScenarios();

  const filter: Record<string, unknown> = { active: true };
  if (query.category) filter.category = query.category;
  if (query.difficulty) filter.difficulty = query.difficulty;

  const docs = await SoftSkillScenarioModel.find(filter).sort({ title: 1 }).exec();
  res.status(200).json({
    success: true,
    data: {
      scenarios: docs.map((d) => ({
        id: d._id.toString(),
        slug: d.slug,
        title: d.title,
        category: d.category,
        description: d.description,
        context: d.context,
        userRole: d.userRole,
        aiCharacter: { name: d.aiCharacter.name, role: d.aiCharacter.role },
        objective: d.objective,
        difficulty: d.difficulty,
        skillsEvaluated: d.skillsEvaluated,
        evaluationRubric: d.evaluationRubric,
        completionConditions: d.completionConditions,
      })),
    },
  });
});

softSkillsRouter.get("/scenarios/:id", async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await ensureDefaultScenarios();

  const doc = mongoose.Types.ObjectId.isValid(id)
    ? await SoftSkillScenarioModel.findById(id).exec()
    : await SoftSkillScenarioModel.findOne({ slug: id.toLowerCase(), active: true }).exec();

  if (!doc || !doc.active) {
    throw new AppError(404, "SCENARIO_NOT_FOUND", "Scenario not found.");
  }

  res.status(200).json({
    success: true,
    data: {
      scenario: {
        id: doc._id.toString(),
        slug: doc.slug,
        title: doc.title,
        category: doc.category,
        description: doc.description,
        context: doc.context,
        userRole: doc.userRole,
        aiCharacter: { name: doc.aiCharacter.name, role: doc.aiCharacter.role },
        objective: doc.objective,
        difficulty: doc.difficulty,
        skillsEvaluated: doc.skillsEvaluated,
        evaluationRubric: doc.evaluationRubric,
        completionConditions: doc.completionConditions,
      },
    },
  });
});

softSkillsRouter.post(
  "/sessions",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const input = createSessionSchema.parse(req.body);
    await ensureDefaultScenarios();

    const scenario = mongoose.Types.ObjectId.isValid(input.scenarioId)
      ? await SoftSkillScenarioModel.findById(input.scenarioId).exec()
      : await SoftSkillScenarioModel.findOne({
          slug: input.scenarioId.toLowerCase(),
          active: true,
        }).exec();

    if (!scenario || !scenario.active) {
      throw new AppError(404, "SCENARIO_NOT_FOUND", "Scenario not found.");
    }

    const prefs = await LanguagePreferenceModel.findOne({ userId }).exec();
    const chosenCode = input.languageCode ?? prefs?.preferredPracticeLanguage ?? "en-IN";
    const langEntry = getLanguageEntry(chosenCode) ?? getLanguageEntry("en-IN")!;
    const chosenInputScript = input.inputScript ?? prefs?.preferredInputScript ?? "native";
    const chosenOutputScript = input.outputScript ?? prefs?.preferredOutputScript ?? "native";

    const session = await SimulationSessionModel.create({
      userId,
      scenarioId: scenario._id,
      scenarioSlug: scenario.slug,
      scenarioTitle: scenario.title,
      status: "active",
      conversationMode: input.conversationMode,
      practiceLanguage: langEntry.displayName,
      languageCode: langEntry.code,
      inputScript: chosenInputScript,
      outputScript: chosenOutputScript,
      transcriptionMode: chosenInputScript === "roman" ? "translit" : chosenInputScript === "codemix" ? "codemix" : "verbatim",
      translationEnabled: true,
      startedAt: new Date(),
    });

    res.status(201).json({
      success: true,
      data: {
        session: {
          id: session._id.toString(),
          scenarioId: scenario._id.toString(),
          scenarioSlug: session.scenarioSlug,
          scenarioTitle: session.scenarioTitle,
          status: session.status,
          conversationMode: session.conversationMode,
          practiceLanguage: session.practiceLanguage,
          languageCode: session.languageCode,
          inputScript: session.inputScript,
          outputScript: session.outputScript,
          startedAt: session.startedAt.toISOString(),
        },
      },
    });
  },
);

softSkillsRouter.get("/sessions", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const sessions = await SimulationSessionModel.find({ userId })
    .sort({ startedAt: -1 })
    .limit(30)
    .exec();

  res.status(200).json({
    success: true,
    data: {
      sessions: sessions.map((s) => ({
        id: s._id.toString(),
        scenarioSlug: s.scenarioSlug,
        scenarioTitle: s.scenarioTitle,
        status: s.status,
        conversationMode: s.conversationMode,
        durationSec: s.durationSec,
        startedAt: s.startedAt.toISOString(),
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
      })),
    },
  });
});

softSkillsRouter.get("/sessions/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = idParamSchema.parse(req.params);
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_SESSION_ID", "Invalid session identifier.");
  }

  const session = await SimulationSessionModel.findOne({ _id: id, userId }).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Simulation session not found.");

  const messages = await SimulationMessageModel.find({ sessionId: session._id })
    .sort({ timestamp: 1 })
    .exec();

  res.status(200).json({
    success: true,
    data: {
      session: {
        id: session._id.toString(),
        scenarioSlug: session.scenarioSlug,
        scenarioTitle: session.scenarioTitle,
        status: session.status,
        conversationMode: session.conversationMode,
        startedAt: session.startedAt.toISOString(),
        completedAt: session.completedAt ? session.completedAt.toISOString() : null,
      },
      messages: messages.map((m) => ({
        id: m._id.toString(),
        sender: m.sender,
        content: m.content,
        inputMode: m.inputMode,
        timestamp: m.timestamp.toISOString(),
      })),
    },
  });
});

softSkillsRouter.post(
  "/sessions/:id/messages",
  csrfOriginCheck,
  requireAuth,
  aiTurnLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = idParamSchema.parse(req.params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_SESSION_ID", "Invalid session identifier.");
    }

    const input = sendMessageSchema.parse(req.body);
    const session = await SimulationSessionModel.findOne({ _id: id, userId }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Simulation session not found.");
    if (session.status !== "active") {
      throw new AppError(409, "SESSION_CLOSED", "This simulation session has already ended.");
    }

    const scenario = await SoftSkillScenarioModel.findById(session.scenarioId).exec();
    if (!scenario) throw new AppError(404, "SCENARIO_NOT_FOUND", "Scenario not found.");

    const userMsg = await SimulationMessageModel.create({
      sessionId: session._id,
      sender: "user",
      content: input.content,
      inputMode: "text",
      timestamp: new Date(),
    });

    const historyDocs = await SimulationMessageModel.find({ sessionId: session._id })
      .sort({ timestamp: 1 })
      .exec();

    const aiRes = await generateCharacterReply({
      scenario,
      history: historyDocs.map((m) => ({ role: m.sender, content: m.content })),
      practiceLanguage: session.practiceLanguage ?? "English",
      languageCode: session.languageCode ?? "en-IN",
      outputScript: session.outputScript ?? "native",
      codeMixEnabled: session.outputScript === "codemix",
    });

    if (!aiRes.ok) {
      throw new AppError(
        aiRes.code === "RATE_LIMITED" ? 429 : 502,
        aiRes.code,
        "Could not generate the character's response right now. Please retry.",
      );
    }

    const assistantMsg = await SimulationMessageModel.create({
      sessionId: session._id,
      sender: "assistant",
      content: aiRes.reply,
      inputMode: "text",
      timestamp: new Date(),
    });

    let audioBase64: string | null = null;
    if (input.voiceEnabled) {
      const tts = await synthesizeCharacterSpeech(aiRes.reply, {
        languageCode: session.languageCode ?? "en-IN",
      });
      if (tts.ok) audioBase64 = tts.audioBase64;
    }

    res.status(201).json({
      success: true,
      data: {
        userMessage: {
          id: userMsg._id.toString(),
          sender: "user",
          content: userMsg.content,
          inputMode: userMsg.inputMode,
          timestamp: userMsg.timestamp.toISOString(),
        },
        assistantMessage: {
          id: assistantMsg._id.toString(),
          sender: "assistant",
          content: assistantMsg.content,
          inputMode: assistantMsg.inputMode,
          timestamp: assistantMsg.timestamp.toISOString(),
        },
        audioBase64,
      },
    });
  },
);

softSkillsRouter.post(
  "/sessions/:id/audio",
  csrfOriginCheck,
  requireAuth,
  aiTurnLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = idParamSchema.parse(req.params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_SESSION_ID", "Invalid session identifier.");
    }

    const input = uploadAudioSchema.parse(req.body);
    if (typeof input.durationSec === "number" && input.durationSec > 30) {
      throw new AppError(
        400,
        "AUDIO_DURATION_EXCEEDED",
        "Recordings over 30 seconds require the Batch Speech-to-Text flow. Please keep voice clips under 30 seconds for now.",
      );
    }
    const session = await SimulationSessionModel.findOne({ _id: id, userId }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Simulation session not found.");
    if (session.status !== "active") {
      throw new AppError(409, "SESSION_CLOSED", "This simulation session has already ended.");
    }

    const scenario = await SoftSkillScenarioModel.findById(session.scenarioId).exec();
    if (!scenario) throw new AppError(404, "SCENARIO_NOT_FOUND", "Scenario not found.");

    const buffer = Buffer.from(input.audioBase64, "base64");
    const stt = await transcribeAudioVerbatim({
      buffer,
      fileName: input.fileName,
      mimeType: input.mimeType,
    });
    if (!stt.ok) {
      throw new AppError(
        stt.code === "RATE_LIMITED" ? 429 : 502,
        stt.code,
        "Could not transcribe audio right now. You can type your response instead.",
      );
    }

    const speechMetrics = analyzeTranscriptDeterministically(stt.transcript, input.durationSec);
    await SpeechAnalysisModel.create({
      sessionId: session._id,
      transcript: stt.transcript,
      ...speechMetrics,
    });

    const userMsg = await SimulationMessageModel.create({
      sessionId: session._id,
      sender: "user",
      content: stt.transcript,
      inputMode: "voice",
      audioDurationSec: input.durationSec,
      timestamp: new Date(),
    });

    const historyDocs = await SimulationMessageModel.find({ sessionId: session._id })
      .sort({ timestamp: 1 })
      .exec();

    const aiRes = await generateCharacterReply({
      scenario,
      history: historyDocs.map((m) => ({ role: m.sender, content: m.content })),
    });
    if (!aiRes.ok) {
      throw new AppError(
        aiRes.code === "RATE_LIMITED" ? 429 : 502,
        aiRes.code,
        "Transcript saved, but the character reply failed. Please retry.",
      );
    }

    const assistantMsg = await SimulationMessageModel.create({
      sessionId: session._id,
      sender: "assistant",
      content: aiRes.reply,
      inputMode: "text",
      timestamp: new Date(),
    });

    let audioBase64: string | null = null;
    if (input.voiceEnabled) {
      const tts = await synthesizeCharacterSpeech(aiRes.reply);
      if (tts.ok) audioBase64 = tts.audioBase64;
    }

    res.status(201).json({
      success: true,
      data: {
        transcript: stt.transcript,
        speechMetrics,
        userMessage: {
          id: userMsg._id.toString(),
          sender: "user",
          content: userMsg.content,
          inputMode: "voice",
          timestamp: userMsg.timestamp.toISOString(),
        },
        assistantMessage: {
          id: assistantMsg._id.toString(),
          sender: "assistant",
          content: assistantMsg.content,
          inputMode: "text",
          timestamp: assistantMsg.timestamp.toISOString(),
        },
        audioBase64,
      },
    });
  },
);

softSkillsRouter.post(
  "/sessions/:id/complete",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = idParamSchema.parse(req.params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_SESSION_ID", "Invalid session identifier.");
    }

    const session = await SimulationSessionModel.findOne({ _id: id, userId }).exec();
    if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Simulation session not found.");

    const existingReport = await SoftSkillReportModel.findOne({
      sessionId: session._id,
      userId,
    }).exec();
    if (existingReport) {
      res.status(200).json({ success: true, data: { report: existingReport } });
      return;
    }

    const scenario = await SoftSkillScenarioModel.findById(session.scenarioId).exec();
    if (!scenario) throw new AppError(404, "SCENARIO_NOT_FOUND", "Scenario not found.");

    const messages = await SimulationMessageModel.find({ sessionId: session._id })
      .sort({ timestamp: 1 })
      .exec();

    const userText = messages
      .filter((m) => m.sender === "user")
      .map((m) => m.content)
      .join(" ");

    const totalAudioSec = messages.reduce((sum, m) => sum + (m.audioDurationSec ?? 0), 0);
    const metrics = analyzeTranscriptDeterministically(
      userText,
      totalAudioSec > 0 ? totalAudioSec : null,
    );

    const evalRes = await evaluateSoftSkillSession({
      scenario,
      transcriptLines: messages.map((m) => ({ role: m.sender, content: m.content })),
      fillerWordCount: metrics.fillerWordCount,
      wordsPerMinute: metrics.wordsPerMinute,
    });

    if (!evalRes.ok) {
      throw new AppError(
        502,
        evalRes.code,
        "Could not generate your speaking report right now. Please try again.",
      );
    }

    const now = new Date();
    const durationSec = Math.max(0, Math.round((now.getTime() - session.startedAt.getTime()) / 1000));
    session.status = "completed";
    session.completedAt = now;
    session.durationSec = durationSec;
    await session.save();

    const report = await SoftSkillReportModel.create({
      sessionId: session._id,
      userId,
      scenarioTitle: scenario.title,
      ...evalRes.data,
      evaluationSource: evalRes.source,
    });

    // Update progress per evaluated skill
    for (const skill of scenario.skillsEvaluated) {
      const existing = await SoftSkillProgressModel.findOne({ userId, skill }).exec();
      if (existing) {
        existing.previousScores.push(existing.currentScore);
        existing.currentScore = evalRes.data.overallScore;
        existing.completedSessions += 1;
        await existing.save();
      } else {
        await SoftSkillProgressModel.create({
          userId,
          skill,
          previousScores: [],
          currentScore: evalRes.data.overallScore,
          completedSessions: 1,
        });
      }
    }

    res.status(201).json({
      success: true,
      data: {
        report: {
          id: report._id.toString(),
          sessionId: session._id.toString(),
          scenarioTitle: report.scenarioTitle,
          criterionScores: report.criterionScores,
          overallScore: report.overallScore,
          strengths: report.strengths,
          improvements: report.improvements,
          evidence: report.evidence,
          suggestedResponses: report.suggestedResponses,
          recommendedExercise: report.recommendedExercise,
          evaluationSource: report.evaluationSource,
          speechMetrics: metrics,
          createdAt: report.createdAt.toISOString(),
        },
      },
    });
  },
);

softSkillsRouter.get(
  "/sessions/:id/report",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { id } = idParamSchema.parse(req.params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_SESSION_ID", "Invalid session identifier.");
    }

    const report = await SoftSkillReportModel.findOne({ sessionId: id, userId }).exec();
    if (!report) throw new AppError(404, "REPORT_NOT_FOUND", "Report not found.");

    const latestAnalysis = await SpeechAnalysisModel.findOne({ sessionId: id })
      .sort({ createdAt: -1 })
      .exec();

    res.status(200).json({
      success: true,
      data: {
        report: {
          id: report._id.toString(),
          sessionId: report.sessionId.toString(),
          scenarioTitle: report.scenarioTitle,
          criterionScores: report.criterionScores,
          overallScore: report.overallScore,
          strengths: report.strengths,
          improvements: report.improvements,
          evidence: report.evidence,
          suggestedResponses: report.suggestedResponses,
          recommendedExercise: report.recommendedExercise,
          evaluationSource: report.evaluationSource,
          speechMetrics: latestAnalysis ?? null,
          createdAt: report.createdAt.toISOString(),
        },
      },
    });
  },
);

softSkillsRouter.get("/progress", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const [skills, reports] = await Promise.all([
    SoftSkillProgressModel.find({ userId }).sort({ skill: 1 }).exec(),
    SoftSkillReportModel.find({ userId }).sort({ createdAt: -1 }).limit(10).exec(),
  ]);

  const completedSessions = reports.length;
  const averageScore =
    completedSessions > 0
      ? Math.round(reports.reduce((sum, r) => sum + r.overallScore, 0) / completedSessions)
      : null;

  res.status(200).json({
    success: true,
    data: {
      completedSessions,
      averageScore,
      skills: skills.map((s) => ({
        skill: s.skill,
        currentScore: s.currentScore,
        previousScores: s.previousScores,
        completedSessions: s.completedSessions,
      })),
      recentReports: reports.map((r) => ({
        id: r._id.toString(),
        sessionId: r.sessionId.toString(),
        scenarioTitle: r.scenarioTitle,
        overallScore: r.overallScore,
        createdAt: r.createdAt.toISOString(),
      })),
    },
  });
});

