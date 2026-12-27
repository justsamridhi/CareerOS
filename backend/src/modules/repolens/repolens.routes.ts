import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../middleware/auth.js";
import { AppError } from "../../middleware/errorHandler.js";
import { DEFAULT_CHUNK_BUDGET, filterAndRankFiles } from "./repolens.analyze.js";
import {
  DIAGRAM_VERSION,
  buildFallbackArchitecture,
  collectKnownFiles,
  validateArchitectureDraft,
} from "./repolens.architecture.js";
import { buildTypedDependencyEdges } from "./repolens.graph.js";
import {
  buildDirectoryMermaid,
  buildLayeredMermaid,
} from "./repolens.mermaid.js";
import { buildEvidenceBasedSlidesFallback } from "./repolens.slides.js";
import { loadRepoTree, parseRepoUrl, RepoLensUserError } from "./repolens.github.js";
import { runRepoAnalysisJob } from "./repolens.jobs.js";
import {
  DefenceAttemptModel,
  RepoAnalysisModel,
  RepoJobModel,
} from "./repolens.models.js";
import {
  describeUserFeaturesWithSarvam,
  enrichSlidesV2WithSarvam,
  evaluateDefenceAnswer,
  evaluatePitchPracticeWithSarvam,
  explainFileImpactWithSarvam,
  generateInterviewFollowUp,
  generateProjectPitchWithSarvam,
  scoreDefenceAnswerWithPrism,
  synthesizeArchitectureWithSarvam,
  synthesizeRepoSpeechBulbulV3,
  transcribeDefenceAnswer,
  verifyEdgeVerbWithPrism,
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
  maxChunks: z.number().int().min(1).max(60).optional(),
  maxTokens: z.number().int().min(4000).max(200_000).optional(),
  forceReanalyze: z.boolean().optional(),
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

repolensRouter.post("/estimate", repolensLimiter, async (req: AuthenticatedRequest, res) => {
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

  const tree = await loadRepoTree(ref.owner, ref.repo);
  const { selected, skipReport } = filterAndRankFiles(tree.files);
  const estTotalTokens = tree.files
    .filter((f) => selected.includes(f.path))
    .reduce((sum, f) => sum + Math.max(1, Math.ceil(f.size / 4)), 0);

  const maxChunks = input.maxChunks ?? DEFAULT_CHUNK_BUDGET.maxChunks;
  const estChunks = Math.min(maxChunks, Math.max(1, Math.ceil(estTotalTokens / 3200)));
  const translationCalls = input.language === "en-IN" ? 0 : 4;

  res.status(200).json({
    success: true,
    data: {
      fullName: ref.fullName,
      totalFiles: tree.files.length,
      selectedFiles: selected.length,
      estimatedChunks: estChunks,
      estimatedTokens: estTotalTokens,
      estimatedAiCalls: estChunks + 1 + translationCalls,
      skipReport,
    },
  });
});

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

  // Launch asynchronously without blocking the HTTP response; never leave an unhandled rejection.
  void runRepoAnalysisJob(
    job._id.toString(),
    {
      maxChunks: input.maxChunks,
      maxTokens: input.maxTokens,
    },
    { forceReanalyze: input.forceReanalyze },
  ).catch((err) => {
    console.error("[repolens] background job crashed", {
      jobId: job._id.toString(),
      message: err instanceof Error ? err.message : "unknown error",
    });
  });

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

repolensRouter.post("/jobs/:id/cancel", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const updated = await RepoJobModel.findOneAndUpdate(
    { _id: id, userId, status: { $in: ["queued", "running"] } },
    { $set: { status: "cancelled", stageLabel: "Cancelled by user" } },
    { new: true },
  ).exec();
  if (!updated) {
    throw new AppError(404, "JOB_NOT_RUNNING", "Running job not found.");
  }

  res.status(200).json({ success: true, data: { id, status: updated.status } });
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
        analyzerVersion: analysis.analyzerVersion ?? "1",
        truncated: analysis.truncated,
        filesRead: analysis.filesRead,
        facts: analysis.facts,
        summary: analysis.summary,
        modules: analysis.modules,
        slides: analysis.slides,
        questions: analysis.questions,
        digestText: analysis.digestText,
        mermaidDiagram: analysis.mermaidDiagram,
        overview: analysis.overview ?? null,
        architectureDiagram: analysis.architectureDiagram ?? null,
        slidesV2: analysis.slidesV2 ?? null,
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

    const [evalRes, prismScores, followUpQuestion] = await Promise.all([
      evaluateDefenceAnswer({
        summary: analysis.summary,
        question,
        transcript,
        language: "English",
      }),
      scoreDefenceAnswerWithPrism({ question, transcript }),
      generateInterviewFollowUp({
        question,
        transcript,
        summary: analysis.summary,
      }),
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
        followUpQuestion,
      },
    });
  },
);

const patchPitchSchema = z.object({
  pitch30s: z.string().trim().max(1200).optional(),
  pitch2m: z.string().trim().max(3000).optional(),
});

const pitchFeedbackBodySchema = z.object({
  mode: z.enum(["30s", "2m"]).default("30s"),
  audioBase64: z.string().min(16).max(3 * 1024 * 1024).optional(),
  mimeType: z.string().trim().max(80).default("audio/webm"),
  transcript: z.string().trim().min(2).max(3000).optional(),
});

repolensRouter.post(
  "/analyses/:id/pitch",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    if (!force && analysis.overview?.pitch30s && analysis.overview?.pitch2m) {
      res.status(200).json({ success: true, data: { overview: analysis.overview } });
      return;
    }

    const gen = await generateProjectPitchWithSarvam({
      repoName: analysis.fullName,
      summary: analysis.summary,
      facts: analysis.facts,
      language: analysis.language === "hi-IN" ? "Hindi" : "English",
    });
    if (!gen.ok) {
      throw new AppError(502, gen.code, "Could not generate project pitch right now.");
    }

    const nextOverview = {
      whatItDoes: gen.pitch.whatItDoes,
      whoItIsFor: gen.pitch.whoItIsFor,
      inferredNote: gen.pitch.inferredNote,
      pitch30s: gen.pitch.pitch30s,
      pitch2m: gen.pitch.pitch2m,
      startHere: analysis.overview?.startHere ?? [],
      health: analysis.overview?.health ?? [],
      stackGrouped: analysis.overview?.stackGrouped ?? [],
      folderTree: analysis.overview?.folderTree ?? [],
    };

    analysis.overview = nextOverview;
    analysis.markModified("overview");
    await analysis.save();

    res.status(200).json({ success: true, data: { overview: nextOverview } });
  },
);

repolensRouter.patch(
  "/analyses/:id/pitch",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const input = patchPitchSchema.parse(req.body);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    const current = analysis.overview ?? {
      whatItDoes: analysis.summary,
      whoItIsFor: "Developers and reviewers exploring this codebase.",
      inferredNote: "Inferred from analysed code.",
      pitch30s: "",
      pitch2m: "",
      startHere: [],
      health: [],
      stackGrouped: [],
      folderTree: [],
    };

    analysis.overview = {
      ...current,
      pitch30s: input.pitch30s ?? current.pitch30s,
      pitch2m: input.pitch2m ?? current.pitch2m,
    };
    analysis.markModified("overview");
    await analysis.save();

    res.status(200).json({ success: true, data: { overview: analysis.overview } });
  },
);

repolensRouter.post(
  "/analyses/:id/pitch-feedback",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const input = pitchFeedbackBodySchema.parse(req.body);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    let transcript = input.transcript?.trim() ?? "";
    if (!transcript && input.audioBase64) {
      const buffer = Buffer.from(input.audioBase64, "base64");
      if (buffer.length > 2_000_000) {
        throw new AppError(413, "AUDIO_TOO_LARGE", "Keep your pitch recording under 30 seconds.");
      }
      const stt = await transcribeDefenceAnswer({
        buffer,
        fileName: "pitch.webm",
        mimeType: input.mimeType,
        languageCode: analysis.language,
      });
      if (!stt.ok) {
        throw new AppError(502, stt.code, "Could not transcribe your pitch. Please retry.");
      }
      transcript = stt.transcript;
    }

    if (!transcript) {
      throw new AppError(400, "EMPTY_PITCH", "Record or type your pitch first.");
    }

    const referencePitch =
      input.mode === "2m"
        ? analysis.overview?.pitch2m || analysis.summary
        : analysis.overview?.pitch30s || analysis.summary;

    const evalRes = await evaluatePitchPracticeWithSarvam({
      referencePitch,
      userTranscript: transcript,
      repoFactsSummary: `${analysis.fullName}: ${analysis.summary}. Stack: ${analysis.facts.stack.join(", ")}. Routes: ${analysis.facts.routes.length}. Models: ${analysis.facts.models.length}.`,
      language: analysis.language === "hi-IN" ? "Hindi" : "English",
    });
    if (!evalRes.ok) {
      throw new AppError(502, evalRes.code, "Could not evaluate your pitch right now.");
    }

    res.status(200).json({
      success: true,
      data: {
        transcript,
        coveredPoints: evalRes.feedback.coveredPoints,
        missedPoints: evalRes.feedback.missedPoints,
        tip: evalRes.feedback.tip,
      },
    });
  },
);

repolensRouter.post(
  "/analyses/:id/architecture",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    if (
      !force &&
      analysis.architectureDiagram &&
      analysis.architectureDiagram.diagramVersion === DIAGRAM_VERSION
    ) {
      const mermaidLayered = buildLayeredMermaid(analysis.architectureDiagram);
      const tree = (analysis.facts as { directoryTree?: Parameters<typeof buildDirectoryMermaid>[0] }).directoryTree ?? null;
      const mermaidDirectories = tree ? buildDirectoryMermaid(tree, analysis.facts) : analysis.mermaidDiagram;
      res.status(200).json({
        success: true,
        data: {
          architecture: analysis.architectureDiagram,
          mermaidLayered,
          mermaidDirectories,
          directoryTree: tree,
          typedEdges: buildTypedDependencyEdges(analysis.facts),
        },
      });
      return;
    }

    const knownFiles = [...collectKnownFiles(analysis.facts)];
    const tree = (analysis.facts as { directoryTree?: Parameters<typeof buildDirectoryMermaid>[0] }).directoryTree ?? null;
    const typedEdges = buildTypedDependencyEdges(analysis.facts);
    const mermaidDirectories = tree ? buildDirectoryMermaid(tree, analysis.facts) : analysis.mermaidDiagram;

    const aiRes = await synthesizeArchitectureWithSarvam({
      repoName: analysis.fullName,
      facts: analysis.facts,
      knownFiles,
      readmeExcerpt: analysis.archContext?.readmeExcerpt,
      fileTree: (analysis.overview?.folderTree ?? []).map((f) => f.path),
      topFileExcerpts: analysis.archContext?.topFileExcerpts,
    });

    if (!aiRes.ok) {
      console.warn("[repolens:architecture] sarvam-105b failed — returning uncached fallback", {
        analysisId,
        code: aiRes.code,
      });
      const fallback = buildFallbackArchitecture(
        analysis.facts,
        `AI architecture grouping failed (${aiRes.code}); showing deterministic diagram from code facts.`,
      );
      // Do NOT cache AI failure fallbacks so a subsequent retry can succeed!
      res.status(200).json({
        success: true,
        data: {
          architecture: fallback,
          mermaidLayered: buildLayeredMermaid(fallback),
          mermaidDirectories,
          directoryTree: tree,
          typedEdges,
        },
      });
      return;
    }

    const validated = validateArchitectureDraft(aiRes.draft, analysis.facts);

    // Step 3: verify non-inferred edge verbs with sarvam-prism (yes/no). Replace rejected verbs with "calls".
    const nodeById = new Map(validated.nodes.map((n) => [n.id, n]));
    const edgesToVerify = validated.edges
      .map((e, idx) => ({ e, idx }))
      .filter(({ e }) => !e.inferred && Boolean(e.proof))
      .slice(0, 12);

    await Promise.all(
      edgesToVerify.map(async ({ e, idx }) => {
        const fromNode = nodeById.get(e.from);
        const toNode = nodeById.get(e.to);
        if (!fromNode || !toNode || !e.proof) return;
        const ok = await verifyEdgeVerbWithPrism({
          fromName: fromNode.name,
          toName: toNode.name,
          verb: e.verb,
          proof: e.proof,
        });
        const target = validated.edges[idx];
        if (target) {
          target.verbVerified = ok;
          if (!ok) target.verb = "calls";
        }
      }),
    );

    if (validated.nodes.length === 0) {
      const fallback = buildFallbackArchitecture(
        analysis.facts,
        "AI returned no valid code-backed nodes; showing diagram built directly from code facts.",
      );
      analysis.architectureDiagram = fallback;
      analysis.markModified("architectureDiagram");
      await analysis.save();
      res.status(200).json({ success: true, data: { architecture: fallback } });
      return;
    }

    analysis.architectureDiagram = validated;
    analysis.markModified("architectureDiagram");
    await analysis.save();

    res.status(200).json({
      success: true,
      data: {
        architecture: validated,
        mermaidLayered: buildLayeredMermaid(validated),
        mermaidDirectories,
        directoryTree: tree,
        typedEdges,
      },
    });
  },
);

const NON_FEATURE_SEGMENTS = new Set([
  "(root)",
  "backend",
  "frontend",
  "src",
  "app",
  "tests",
  "test",
  "__tests__",
  "docs",
  "scripts",
  "config",
  "utils",
  "lib",
  "shared",
  "common",
  "middleware",
  "models",
  "routes",
  "services",
  "components",
  "pages",
  "assets",
  "public",
  "types",
  "styles",
  "hooks",
]);

function isUserFeatureId(id: string): boolean {
  const leaf = (id.split("/").filter(Boolean).pop() ?? id).toLowerCase();
  if (!leaf || NON_FEATURE_SEGMENTS.has(leaf)) return false;
  return true;
}

function humanizeFeatureId(id: string): string {
  const leaf = id.split("/").filter(Boolean).pop() ?? id;
  return leaf.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

repolensRouter.post(
  "/analyses/:id/features",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    if (!force && analysis.overview?.userFeatures && analysis.overview.userFeatures.length > 0) {
      res.status(200).json({
        success: true,
        data: { userFeatures: analysis.overview.userFeatures },
      });
      return;
    }

    const rawFeatures = (analysis.facts.features ?? [])
      .filter((f) => isUserFeatureId(f.id))
      .slice(0, 8);

    const candidates = rawFeatures.map((f) => {
      const key = (f.id.split("/").pop() ?? f.id).toLowerCase();
      return {
        id: f.id,
        files: f.files.slice(0, 6),
        routes: analysis.facts.routes.filter((r) => r.toLowerCase().includes(key)).slice(0, 5),
        models: analysis.facts.models
          .filter((m) => m.file.toLowerCase().includes(key) || m.name.toLowerCase().includes(key))
          .map((m) => m.name)
          .slice(0, 4),
      };
    });

    if (candidates.length === 0) {
      res.status(200).json({ success: true, data: { userFeatures: [] } });
      return;
    }

    const aiRes = await describeUserFeaturesWithSarvam({
      repoName: analysis.fullName,
      summary: analysis.summary,
      candidates,
    });

    const described = candidates.map((c) => {
      const match = aiRes.ok ? aiRes.features.find((f) => f.id === c.id) : undefined;
      return {
        id: c.id,
        name: match?.name ?? humanizeFeatureId(c.id),
        summary: match?.summary ?? "",
        howItWorks: match?.howItWorks ?? "",
        keyFiles: c.files,
        routes: c.routes,
        models: c.models,
      };
    });

    const currentOverview = analysis.overview ?? {
      whatItDoes: analysis.summary,
      whoItIsFor: "Developers and reviewers exploring this codebase.",
      inferredNote: "Inferred from analysed code.",
      pitch30s: "",
      pitch2m: "",
      startHere: [],
      health: [],
      stackGrouped: [],
      folderTree: [],
    };
    analysis.overview = { ...currentOverview, userFeatures: described };
    analysis.markModified("overview");
    await analysis.save();

    res.status(200).json({ success: true, data: { userFeatures: described } });
  },
);

repolensRouter.post(
  "/analyses/:id/slides",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const force = Boolean((req.body as { force?: boolean } | undefined)?.force);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    if (!force && analysis.slidesV2 && analysis.slidesV2.length > 0) {
      res.status(200).json({
        success: true,
        data: { slidesV2: analysis.slidesV2, source: "cached" },
      });
      return;
    }

    const { archetype, slides: baseSlides } = buildEvidenceBasedSlidesFallback({
      fullName: analysis.fullName,
      repoUrl: analysis.repoUrl,
      commitSha: analysis.commitSha,
      summary: analysis.summary,
      facts: analysis.facts,
      overview: analysis.overview,
      architectureDiagram: analysis.architectureDiagram,
    });

    const aiRes = await enrichSlidesV2WithSarvam({
      repoName: analysis.fullName,
      archetype,
      language: analysis.language === "hi-IN" ? "Hindi" : "English",
      baseSlides: baseSlides.map((s) => ({
        id: s.id,
        section: s.section,
        title: s.title,
        bullets: s.bullets,
        evidence: s.evidence,
      })),
    });

    const finalSlides = baseSlides.map((base) => {
      const enriched = aiRes.ok ? aiRes.slides.find((e) => e.id === base.id) : undefined;
      if (!enriched) return base;
      return {
        ...base,
        title: enriched.title,
        bullets: enriched.bullets,
        speakerNotes: enriched.speakerNotes,
      };
    });

    analysis.slidesV2 = finalSlides;
    analysis.markModified("slidesV2");
    await analysis.save();

    res.status(200).json({
      success: true,
      data: {
        slidesV2: finalSlides,
        archetype,
        source: aiRes.ok ? "ai_enriched" : "deterministic_fallback",
      },
    });
  },
);

const impactBodySchema = z.object({
  file: z.string().trim().min(1).max(260),
});

repolensRouter.post(
  "/analyses/:id/impact",
  repolensLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const analysisId = objectIdSchema.parse(req.params.id);
    const { file } = impactBodySchema.parse(req.body);
    const analysis = await RepoAnalysisModel.findOne({ _id: analysisId, userId }).exec();
    if (!analysis) throw new AppError(404, "ANALYSIS_NOT_FOUND", "Repository analysis not found.");

    // Dependents derived strictly from code edgeProofs.
    const dependents = Array.from(
      new Set(
        (analysis.facts.edgeProofs ?? [])
          .filter((e) => e.toFile === file && e.fromFile !== file)
          .map((e) => e.fromFile),
      ),
    ).sort();

    const cache = analysis.impactCache ?? {};
    let explanation: string | null = cache[file] ?? null;

    if (!explanation) {
      explanation = await explainFileImpactWithSarvam({
        repoName: analysis.fullName,
        file,
        dependents,
      });
      if (explanation) {
        analysis.impactCache = { ...cache, [file]: explanation };
        analysis.markModified("impactCache");
        await analysis.save();
      }
    }

    res.status(200).json({
      success: true,
      data: {
        file,
        dependents,
        explanation,
        suggestedQuestion: `If you modified ${file.split("/").pop() ?? file}, what could break and how would you verify it?`,
      },
    });
  },
);

