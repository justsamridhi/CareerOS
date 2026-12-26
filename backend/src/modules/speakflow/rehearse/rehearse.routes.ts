import { randomUUID } from "node:crypto";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../../../config/env.js";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import { SARVAM_CHAT_ENDPOINT, postSarvamJson } from "../../../services/sarvamClient.js";
import { computeSpeakingMeasures } from "../core/speakingMetrics.service.js";
import { synthesizeCharacterSpeech } from "../soft-skills/speakflowSarvam.service.js";
import { RehearseSessionModel, type IRehearseReport } from "./rehearse.model.js";

export const rehearseRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
});

interface ChatResponse {
  choices?: Array<{ finish_reason?: string | null; message?: { content?: string | null } }>;
}

function parseJsonClean(raw: string): unknown {
  return JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
}

function verifyQuote(quote: string | null | undefined, transcript: string): string | null {
  if (!quote) return null;
  const q = quote.trim();
  if (!q) return null;
  return transcript.toLowerCase().replace(/\s+/g, " ").includes(q.toLowerCase().replace(/\s+/g, " "))
    ? q
    : null;
}

const briefRequestSchema = z.object({
  preparingFor: z.string().trim().min(3).max(400),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
});

const briefOutputSchema = z.object({
  listener: z.string().trim().min(3).max(240),
  pushback: z.string().trim().min(3).max(300),
  goals: z.tuple([
    z.string().trim().min(3).max(180),
    z.string().trim().min(3).max(180),
    z.string().trim().min(3).max(180),
  ]),
});

const createSessionSchema = z.object({
  preparingFor: z.string().trim().min(3).max(400),
  language: z.enum(["en-IN", "hi-IN"]).default("en-IN"),
  brief: briefOutputSchema,
  previousAttemptId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),
});

const turnSchema = z.object({
  content: z.string().trim().min(1).max(3000),
  mode: z.enum(["text", "voice"]).default("text"),
  durationSeconds: z.number().min(0.5).max(300).nullable().optional(),
  voiceEnabled: z.boolean().default(false),
});

const reportOutputSchema = z.object({
  goalsStatus: z
    .array(
      z.object({
        goal: z.string().trim().min(1).max(200),
        status: z.enum(["met", "not_yet"]),
        quote: z.string().trim().max(260).nullable().optional(),
        note: z.string().trim().min(2).max(260),
      }),
    )
    .length(3),
  oneBetterSentence: z
    .object({
      originalQuote: z.string().trim().min(1).max(260),
      improved: z.string().trim().min(1).max(280),
      reason: z.string().trim().min(2).max(240),
    })
    .nullable()
    .optional(),
  wordsToPractise: z
    .array(
      z.object({
        word: z.string().trim().min(1).max(60),
        meaning: z.string().trim().min(2).max(180),
      }),
    )
    .max(5),
});

const idParamSchema = z.object({
  id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/),
});

rehearseRouter.use(csrfOriginCheck);
rehearseRouter.use(requireAuth);

rehearseRouter.post("/brief", limiter, async (req, res) => {
  const input = briefRequestSchema.parse(req.body);
  const langName = input.language === "hi-IN" ? "Hindi" : "English";

  const aiRes = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 700,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Create a realistic rehearsal brief in ${langName}. Return ONLY JSON: { "listener": string, "pushback": string, "goals": [string, string, string] }. Exactly 3 clear, practical goals. No scores.`,
        },
        { role: "user", content: input.preparingFor },
      ],
    },
    20_000,
    1,
  );

  if (!aiRes.ok) {
    console.warn("[rehearse] brief failed", { status: aiRes.status, errorBody: aiRes.errorBody });
    throw new AppError(502, aiRes.code, "Could not generate brief right now. Please try again.");
  }

  const content = aiRes.data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new AppError(502, "EMPTY_OUTPUT", "Empty brief returned.");

  const parsed = briefOutputSchema.safeParse(parseJsonClean(content));
  if (!parsed.success) {
    console.warn("[rehearse] brief schema error", {
      finish_reason: aiRes.data.choices?.[0]?.finish_reason ?? null,
      issues: parsed.error.issues.map((i) => i.path.join(".")),
    });
    throw new AppError(502, "INVALID_OUTPUT", "Could not parse rehearsal brief. Please retry.");
  }

  res.status(200).json({ success: true, data: { brief: parsed.data } });
});

rehearseRouter.get("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await RehearseSessionModel.find({ userId }).sort({ createdAt: -1 }).limit(30).exec();
  res.status(200).json({
    success: true,
    data: {
      sessions: docs.map((d) => ({
        id: d._id.toString(),
        language: d.language,
        preparingFor: d.preparingFor,
        brief: d.brief,
        attemptNumber: d.attemptNumber,
        status: d.status,
        hasReport: Boolean(d.report),
        createdAt: d.createdAt.toISOString(),
      })),
    },
  });
});

rehearseRouter.post("/sessions", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createSessionSchema.parse(req.body);
  let attemptGroupId: string = randomUUID();
  let attemptNumber = 1;

  if (input.previousAttemptId) {
    const prev = await RehearseSessionModel.findOne({ _id: input.previousAttemptId, userId }).exec();
    if (prev) {
      attemptGroupId = prev.attemptGroupId;
      attemptNumber = prev.attemptNumber + 1;
    }
  }

  const created = await RehearseSessionModel.create({
    userId,
    language: input.language,
    preparingFor: input.preparingFor,
    brief: input.brief,
    attemptGroupId,
    previousAttemptId: input.previousAttemptId ?? null,
    attemptNumber,
    status: "active",
  });

  res.status(201).json({ success: true, data: { session: created } });
});

rehearseRouter.post("/sessions/:id/turn", limiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = idParamSchema.parse(req.params);
  const input = turnSchema.parse(req.body);
  const session = await RehearseSessionModel.findOne({ _id: id, userId }).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Rehearsal session not found.");

  session.messages.push({
    sender: "user",
    content: input.content,
    mode: input.mode,
    durationSeconds: input.durationSeconds ?? null,
    timestamp: new Date(),
  });

  const langName = session.language === "hi-IN" ? "Hindi" : "English";
  const aiRes = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_CONVERSATION_MODEL,
      max_tokens: 320,
      messages: [
        {
          role: "system",
          content: `You are this listener: "${session.brief.listener}". Prepare the user for: "${session.preparingFor}". Apply this pushback naturally: "${session.brief.pushback}". Respond in ${langName} in 2-3 concise sentences. Stay in character.`,
        },
        ...session.messages.slice(-12).map((m) => ({
          role: m.sender === "user" ? "user" : "assistant",
          content: m.content,
        })),
      ],
    },
    20_000,
    1,
  );

  if (!aiRes.ok) {
    await session.save();
    throw new AppError(502, aiRes.code, "Could not generate listener reply. Your message was saved.");
  }

  const reply = aiRes.data.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    await session.save();
    throw new AppError(502, "EMPTY_OUTPUT", "Listener reply was empty. Your message was saved.");
  }

  session.messages.push({
    sender: "listener",
    content: reply,
    mode: "text",
    durationSeconds: null,
    timestamp: new Date(),
  });
  await session.save();

  let audioBase64: string | null = null;
  if (input.voiceEnabled) {
    const tts = await synthesizeCharacterSpeech(reply, { languageCode: session.language });
    if (tts.ok) audioBase64 = tts.audioBase64;
  }

  res.status(200).json({ success: true, data: { session, latestReply: reply, audioBase64 } });
});

rehearseRouter.post("/sessions/:id/report", limiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = idParamSchema.parse(req.params);
  const session = await RehearseSessionModel.findOne({ _id: id, userId }).exec();
  if (!session) throw new AppError(404, "SESSION_NOT_FOUND", "Rehearsal session not found.");

  const userMsgs = session.messages.filter((m) => m.sender === "user");
  if (userMsgs.length === 0) {
    throw new AppError(400, "NO_MESSAGES", "Practise at least one response before requesting a report.");
  }

  const transcript = userMsgs.map((m) => m.content).join(" ");
  const totalDuration = userMsgs.reduce((sum, m) => sum + (m.durationSeconds ?? 0), 0);
  const measures = computeSpeakingMeasures({
    transcript,
    words: [],
    durationSeconds: totalDuration > 0 ? totalDuration : null,
    language: session.language,
  });

  const langName = session.language === "hi-IN" ? "Hindi" : "English";
  const aiRes = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            `Evaluate the user's rehearsal in ${langName} against these 3 goals: ${session.brief.goals.join(" | ")}.`,
            "Return ONLY JSON: { goalsStatus: [{ goal, status: 'met'|'not_yet', quote, note }] (3 items), oneBetterSentence: { originalQuote, improved, reason } | null, wordsToPractise: [{ word, meaning }] }.",
            "Every quote MUST appear verbatim in the user's messages. No tone score, confidence score, or overall score.",
          ].join(" "),
        },
        { role: "user", content: transcript },
      ],
    },
    25_000,
    1,
  );

  if (!aiRes.ok) {
    console.warn("[rehearse] report failed", { status: aiRes.status, errorBody: aiRes.errorBody });
    throw new AppError(502, aiRes.code, "Could not generate report. Your transcript is safely saved.");
  }

  const content = aiRes.data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new AppError(502, "EMPTY_OUTPUT", "Report was empty. Your transcript is saved.");

  const parsed = reportOutputSchema.safeParse(parseJsonClean(content));
  if (!parsed.success) {
    console.warn("[rehearse] report schema error", {
      finish_reason: aiRes.data.choices?.[0]?.finish_reason ?? null,
      issues: parsed.error.issues.map((i) => i.path.join(".")),
    });
    throw new AppError(502, "INVALID_OUTPUT", "Report format was invalid. Your transcript is saved.");
  }

  const report: IRehearseReport = {
    goalsStatus: parsed.data.goalsStatus.map((g) => ({
      goal: g.goal,
      status: g.status,
      quote: verifyQuote(g.quote, transcript),
      note: g.note,
    })),
    oneBetterSentence:
      parsed.data.oneBetterSentence &&
      verifyQuote(parsed.data.oneBetterSentence.originalQuote, transcript)
        ? parsed.data.oneBetterSentence
        : null,
    paceWpm: measures.paceWpm,
    fillerWordCount: measures.fillerWordCount,
    detectedFillers: measures.detectedFillers,
    wordCount: measures.wordCount,
    wordsToPractise: parsed.data.wordsToPractise,
  };

  session.report = report;
  session.status = "completed";
  await session.save();

  let comparison: {
    paceChange: string | null;
    fillerChange: string | null;
    previousGoalsMet: number;
    currentGoalsMet: number;
  } | null = null;

  if (session.previousAttemptId) {
    const prev = await RehearseSessionModel.findOne({ _id: session.previousAttemptId, userId }).exec();
    if (prev?.report) {
      comparison = {
        paceChange:
          prev.report.paceWpm !== null && report.paceWpm !== null
            ? `${prev.report.paceWpm} → ${report.paceWpm} WPM`
            : null,
        fillerChange:
          prev.report.fillerWordCount !== null && report.fillerWordCount !== null
            ? `${prev.report.fillerWordCount} → ${report.fillerWordCount} fillers`
            : null,
        previousGoalsMet: prev.report.goalsStatus.filter((g) => g.status === "met").length,
        currentGoalsMet: report.goalsStatus.filter((g) => g.status === "met").length,
      };
    }
  }

  res.status(200).json({ success: true, data: { session, report, comparison } });
});

