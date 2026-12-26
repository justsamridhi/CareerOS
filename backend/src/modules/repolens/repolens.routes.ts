import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../middleware/auth.js";
import { AppError } from "../../middleware/errorHandler.js";
import { parseRepoUrl, RepoLensUserError } from "./repolens.github.js";
import { runRepoAnalysisJob } from "./repolens.jobs.js";
import {
  DefenceAttemptModel,
  RepoAnalysisModel,
  RepoJobModel,
} from "./repolens.models.js";
import {
  evaluateDefenceAnswer,
  scoreDefenceAnswerWithPrism,
  synthesizeRepoSpeechBulbulV3,
  transcribeDefenceAnswer,
} from "./repolens.sarvam.js";

export const repolensRouter = Router();

const DAILY_ANALYSIS_LIMIT = 10;

const repolensLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
});

const objectIdSchema = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid identifier.");

const analyzeSchema = z.object({
  url: z.string().trim().min(5).max(300),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
});

const speakSchema = z.object({
  text: z.string().trim().min(1).max(1500),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
});

const answerSchema = z.object({
  questionIndex: z.number().int().min(0).max(4),
  audioBase64: z.string().min(16).max(3 * 1024 * 1024).optional(),
  mimeType: z.string().trim().max(80).default("audio/webm"),
  transcript: z.string().trim().min(2).max(2000).optional(),
});

repolensRouter.use(csrfOriginCheck);
repolensRouter.use(requireAuth);

repolensRouter.post("/analyze", repolensLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = analyzeSchema.parse(req.body);
  let ref;
  try {
    ref = parseRepoUrl(input.url);
  } catch (err) {
    throw new AppError(
      400,
      "INVALID_REPO_URL",
      err instanceof RepoLensUserError ? err.message : "Enter a valid public github.com URL.",
    );
  }

  // Per-user daily quota protection
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentJobs = await RepoJobModel.countDocuments({
    userId,
    createdAt: { $gte: dayAgo },
  }).exec();
  if (recentJobs >= DAILY_ANALYSIS_LIMIT) {
    throw new AppError(
      429,
      "DAILY_LIMIT_REACHED",
      `Daily limit of ${DAILY_ANALYSIS_LIMIT} repository analyses reached. Try again tomorrow.`,
    );
  }

  const job = await RepoJobModel.create({
    userId,
    owner: ref.owner.toLowerCase(),
    repo: ref.repo.toLowerCase(),
    repoUrl: ref.url,
    language: input.language,
    status: "queued",
    progressPercent: 5,
    stageLabel: "Queued for analysis…",
  });

  // Launch asynchronously without blocking the HTTP response.
  void runRepoAnalysisJob(job._id.toString());

  res.status(202).json({
    success: true,
    data: {
      jobId: job._id.toString(),
      status: job.status,
      progressPercent: job.progressPercent,
      stageLabel: job.stageLabel,
    },
  });
});

repolensRouter.get("/jobs/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const job = await RepoJobModel.findOne({ _id: id, userId }).lean().exec();
  if (!job) throw new AppError(404, "JOB_NOT_FOUND", "Analysis job not found.");

  res.status(200).json({
    success: true,
    data: {
      id: job._id.toString(),
      status: job.status,
      progressPercent: job.progressPercent,
      stageLabel: job.stageLabel,
      analysisId: job.analysisId ? job.analysisId.toString() : null,
      errorMessage: job.errorMessage,
    },
  });
});

repolensRouter.get("/analyses", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await RepoAnalysisModel.find({ userId })
    .sort({ createdAt: -1 })
    .limit(30)
    .select({
      repoUrl: 1,
      fullName: 1,
      commitSha: 1,
      language: 1,
      filesRead: 1,
      summary: 1,
      createdAt: 1,
    })
    .lean()
    .exec();

  res.status(200).json({
    success: true,
    data: {
      analyses: docs.map((d) => ({
        id: d._id.toString(),
        repoUrl: d.repoUrl,
        fullName: d.fullName,
        commitSha: d.commitSha.slice(0, 7),
        language: d.language,
        filesRead: d.filesRead,
        summary: d.summary,
        createdAt: d.createdAt.toISOString(),
      })),
    },
  });
});

repolensRouter.get("/analyses/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const [analysis, attempts] = await Promise.all([
    RepoAnalysisModel.findOne({ _id: id, userId }).lean().exec(),
    DefenceAttemptModel.find({ analysisId: id, userId }).sort({ createdAt: -1 }).lean().exec(),
  ]);
  if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

  res.status(200).json({
    success: true,
    data: {
      analysis: {
        id: analysis._id.toString(),
        repoUrl: analysis.repoUrl,
        owner: analysis.owner,
        repo: analysis.repo,
        fullName: analysis.fullName,
        commitSha: analysis.commitSha,
        language: analysis.language,
        truncated: analysis.truncated,
        filesRead: analysis.filesRead,
        facts: analysis.facts,
        summary: analysis.summary,
        modules: analysis.modules,
        slides: analysis.slides,
        questions: analysis.questions,
        digestText: analysis.digestText,
        mermaidDiagram: analysis.mermaidDiagram,
        createdAt: analysis.createdAt.toISOString(),
      },
      attempts: attempts.map((a) => ({
        id: a._id.toString(),
        questionIndex: a.questionIndex,
        question: a.question,
        transcript: a.transcript,
        verdict: a.verdict,
        feedback: a.feedback,
        clarityScore: a.clarityScore,
        correctnessScore: a.correctnessScore,
        createdAt: a.createdAt.toISOString(),
      })),
    },
  });
});

repolensRouter.delete("/analyses/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deleted = await RepoAnalysisModel.findOneAndDelete({ _id: id, userId }).exec();
  if (!deleted) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Analysis not found.");

  await DefenceAttemptModel.deleteMany({ analysisId: id, userId }).exec();
  res.status(200).json({ success: true, data: { deletedId: id } });
});

repolensRouter.post("/speak", repolensLimiter, async (req, res) => {
  const input = speakSchema.parse(req.body);
  const tts = await synthesizeRepoSpeechBulbulV3(input.text, input.language);
  if (!tts.ok) {
    throw new AppError(502, tts.code, "Could not generate RepoLens narration right now.");
  }
  res.status(200).json({ success: true, data: { audioBase64: tts.audioBase64, format: "wav" } });
});

repolensRouter.post(
  "/analyses/:id/answer",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const input = answerSchema.parse(req.body);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Analysis not found.");

    const question = analysis.questions[input.questionIndex];
    if (!question) throw new AppError(400, "INVALID_QUESTION", "Question index not found.");

    let transcript = input.transcript?.trim() ?? "";
    if (!transcript && input.audioBase64) {
      const buffer = Buffer.from(input.audioBase64, "base64");
      if (buffer.length > 2_000_000) {
        throw new AppError(413, "AUDIO_TOO_LARGE", "Keep your voice answer under 30 seconds.");
      }
      const stt = await transcribeDefenceAnswer({
        buffer,
        fileName: "defence.webm",
        mimeType: input.mimeType,
        languageCode: analysis.language,
      });
      if (!stt.ok) {
        throw new AppError(502, stt.code, "Could not transcribe your answer. Please retry.");
      }
      transcript = stt.transcript;
    }

    if (!transcript) {
      throw new AppError(400, "EMPTY_ANSWER", "Record or type an answer first.");
    }

    const [evalRes, prismScores] = await Promise.all([
      evaluateDefenceAnswer({
        summary: analysis.summary,
        question,
        transcript,
        language: analysis.language === "hi-IN" ? "Hindi" : "English",
      }),
      scoreDefenceAnswerWithPrism({ question, transcript }),
    ]);

    if (!evalRes.ok) {
      throw new AppError(502, evalRes.code, "Could not evaluate your answer right now.");
    }

    const attempt = await DefenceAttemptModel.create({
      userId,
      analysisId: analysis._id,
      questionIndex: input.questionIndex,
      question,
      transcript,
      verdict: evalRes.verdict,
      feedback: evalRes.feedback,
      clarityScore: prismScores.clarityScore,
      correctnessScore: prismScores.correctnessScore,
    });

    res.status(201).json({
      success: true,
      data: {
        attempt: {
          id: attempt._id.toString(),
          questionIndex: attempt.questionIndex,
          question: attempt.question,
          transcript: attempt.transcript,
          verdict: attempt.verdict,
          feedback: attempt.feedback,
          clarityScore: attempt.clarityScore,
          correctnessScore: attempt.correctnessScore,
          createdAt: attempt.createdAt.toISOString(),
        },
      },
    });
  },
);

