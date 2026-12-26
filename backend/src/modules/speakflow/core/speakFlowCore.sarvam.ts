import { z } from "zod";
import { env } from "../../../config/env.js";
import {
  postSarvamJson,
  postSarvamMultipart,
  SARVAM_CHAT_ENDPOINT,
} from "../../../services/sarvamClient.js";
import type {
  DebatePosition,
  IDebateMessage,
  IDebateReport,
  IPracticeFeedback,
  ITranscriptWord,
  SpeakLanguage,
  SpeakPurpose,
} from "./speakSession.model.js";

const SARVAM_STT_ENDPOINT = "https://api.sarvam.ai/speech-to-text";

interface SttWordItem {
  word?: string;
  start?: number;
  end?: number;
}

interface SttResponse {
  transcript?: string;
  timestamps?: { words?: string[]; start_time_seconds?: number[]; end_time_seconds?: number[] };
  words?: SttWordItem[];
}

interface ChatResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: { content?: string | null };
  }>;
}

function parseJsonClean(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

const practiceFeedbackSchema = z.object({
  grammarCorrections: z
    .array(
      z.object({
        originalQuote: z.string().trim().min(1).max(240),
        suggestedCorrection: z.string().trim().min(1).max(260),
        explanation: z.string().trim().min(3).max(260),
      }),
    )
    .max(5),
  betterPhrases: z
    .array(
      z.object({
        originalQuote: z.string().trim().min(1).max(240),
        alternative: z.string().trim().min(1).max(260),
        reason: z.string().trim().min(3).max(260),
      }),
    )
    .max(5),
  structureFeedback: z.object({
    observation: z.string().trim().min(3).max(320),
    suggestion: z.string().trim().min(3).max(320),
  }),
  strength: z.object({
    title: z.string().trim().min(2).max(120),
    evidenceQuote: z.string().trim().min(1).max(240),
    explanation: z.string().trim().min(3).max(260),
  }),
  improvement: z.object({
    title: z.string().trim().min(2).max(120),
    evidenceQuote: z.string().trim().max(240),
    actionableStep: z.string().trim().min(3).max(280),
  }),
});

const debateReportSchema = z.object({
  mainArgument: z.string().trim().min(3).max(320),
  strength: z.object({
    evidenceQuote: z.string().trim().min(1).max(240),
    explanation: z.string().trim().min(3).max(260),
  }),
  improvement: z.string().trim().min(3).max(300),
});

function quoteExistsInTranscript(quote: string, transcript: string): boolean {
  const cleanQ = quote.trim().replace(/\s+/g, " ").toLowerCase();
  const cleanT = transcript.trim().replace(/\s+/g, " ").toLowerCase();
  return cleanQ.length > 0 && cleanT.includes(cleanQ);
}

/**
 * Validates and grounds AI feedback strictly against verbatim transcript quotes.
 * Discards any hallucinated quotes or corrections.
 */
export function verifyPracticeFeedbackQuotes(
  rawJson: unknown,
  transcript: string,
): IPracticeFeedback {
  const parsed = practiceFeedbackSchema.parse(rawJson);

  return {
    grammarCorrections: parsed.grammarCorrections.filter((g) =>
      quoteExistsInTranscript(g.originalQuote, transcript),
    ),
    betterPhrases: parsed.betterPhrases.filter((p) =>
      quoteExistsInTranscript(p.originalQuote, transcript),
    ),
    structureFeedback: parsed.structureFeedback,
    strength: quoteExistsInTranscript(parsed.strength.evidenceQuote, transcript)
      ? parsed.strength
      : null,
    improvement:
      !parsed.improvement.evidenceQuote ||
      quoteExistsInTranscript(parsed.improvement.evidenceQuote, transcript)
        ? parsed.improvement
        : {
            title: parsed.improvement.title,
            evidenceQuote: "",
            actionableStep: parsed.improvement.actionableStep,
          },
  };
}

export async function transcribeAudioChunkWithSarvam(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  language: SpeakLanguage;
  chunkIndex: number;
  offsetSeconds: number;
}): Promise<
  { ok: true; transcript: string; words: ITranscriptWord[] } | { ok: false; code: string }
> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }), params.fileName);
  form.append("model", env.SARVAM_STT_MODEL);
  form.append("mode", "verbatim");
  form.append("language_code", params.language);
  form.append("with_timestamps", "true");

  const res = await postSarvamMultipart<SttResponse>(SARVAM_STT_ENDPOINT, form, 30_000);
  if (!res.ok) return { ok: false, code: res.code };

  const transcript = res.data.transcript?.trim() ?? "";
  const words: ITranscriptWord[] = [];

  if (Array.isArray(res.data.words)) {
    for (const w of res.data.words) {
      if (typeof w.word === "string" && typeof w.start === "number" && typeof w.end === "number") {
        words.push({
          word: w.word,
          startSec: Number((w.start + params.offsetSeconds).toFixed(3)),
          endSec: Number((w.end + params.offsetSeconds).toFixed(3)),
          chunkIndex: params.chunkIndex,
        });
      }
    }
  } else if (
    res.data.timestamps?.words &&
    res.data.timestamps.start_time_seconds &&
    res.data.timestamps.end_time_seconds
  ) {
    const { words: ws, start_time_seconds: starts, end_time_seconds: ends } = res.data.timestamps;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      const s = starts[i];
      const e = ends[i];
      if (typeof w === "string" && typeof s === "number" && typeof e === "number") {
        words.push({
          word: w,
          startSec: Number((s + params.offsetSeconds).toFixed(3)),
          endSec: Number((e + params.offsetSeconds).toFixed(3)),
          chunkIndex: params.chunkIndex,
        });
      }
    }
  }

  return { ok: true, transcript, words };
}

export async function generatePracticeFeedback(params: {
  transcript: string;
  language: SpeakLanguage;
  purpose: SpeakPurpose;
  topic: string;
}): Promise<{ ok: true; feedback: IPracticeFeedback } | { ok: false; code: string }> {
  const langName = params.language === "hi-IN" ? "Hindi" : "English";

  const res = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 3000,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "speaking_practice_feedback",
          schema: {
            type: "object",
            properties: {
              grammarCorrections: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    originalQuote: { type: "string" },
                    suggestedCorrection: { type: "string" },
                    explanation: { type: "string" },
                  },
                  required: ["originalQuote", "suggestedCorrection", "explanation"],
                  additionalProperties: false,
                },
              },
              betterPhrases: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    originalQuote: { type: "string" },
                    alternative: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["originalQuote", "alternative", "reason"],
                  additionalProperties: false,
                },
              },
              structureFeedback: {
                type: "object",
                properties: {
                  observation: { type: "string" },
                  suggestion: { type: "string" },
                },
                required: ["observation", "suggestion"],
                additionalProperties: false,
              },
              strength: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  evidenceQuote: { type: "string" },
                  explanation: { type: "string" },
                },
                required: ["title", "evidenceQuote", "explanation"],
                additionalProperties: false,
              },
              improvement: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  evidenceQuote: { type: "string" },
                  actionableStep: { type: "string" },
                },
                required: ["title", "evidenceQuote", "actionableStep"],
                additionalProperties: false,
              },
            },
            required: [
              "grammarCorrections",
              "betterPhrases",
              "structureFeedback",
              "strength",
              "improvement",
            ],
            additionalProperties: false,
          },
        },
      },
      messages: [
        {
          role: "system",
          content: [
            `You are a speaking coach evaluating a ${params.purpose} response in ${langName} on the topic "${params.topic}".`,
            "CRITICAL: Every originalQuote and evidenceQuote MUST be copied EXACTLY verbatim from the user's transcript.",
            "Do NOT output confidence scores, overall scores, grades, personality judgments, accent judgments, or tone ratings.",
            "Respond strictly in JSON matching the schema.",
          ].join(" "),
        },
        { role: "user", content: params.transcript },
      ],
    },
    30_000,
    1,
  );

  if (!res.ok) {
    console.warn("[speakflow-core] practice report failed", {
      code: res.code,
      status: res.status,
      errorBody: res.errorBody,
    });
    return { ok: false, code: res.code };
  }
  const choice = res.data.choices?.[0];
  const content = choice?.message?.content?.trim();
  if (!content) {
    console.warn("[speakflow-core] practice report empty output", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "EMPTY_OUTPUT" };
  }

  let rawJson: unknown;
  try {
    rawJson = parseJsonClean(content);
  } catch {
    console.warn("[speakflow-core] practice report invalid JSON", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  const schemaCheck = practiceFeedbackSchema.safeParse(rawJson);
  if (!schemaCheck.success) {
    console.warn("[speakflow-core] practice report schema error", {
      finish_reason: choice?.finish_reason ?? null,
      issues: schemaCheck.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  return { ok: true, feedback: verifyPracticeFeedbackQuotes(schemaCheck.data, params.transcript) };
}

export async function generateDebateReply(params: {
  topic: string;
  userPosition: DebatePosition;
  language: SpeakLanguage;
  history: IDebateMessage[];
}): Promise<{ ok: true; reply: string } | { ok: false; code: string }> {
  const aiPosition = params.userPosition === "for" ? "AGAINST" : "FOR";
  const langName = params.language === "hi-IN" ? "Hindi" : "English";

  const res = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_CONVERSATION_MODEL,
      max_tokens: 350,
      messages: [
        {
          role: "system",
          content: [
            `You are debating the topic "${params.topic}" in ${langName}.`,
            `The user argues ${params.userPosition.toUpperCase()}. You MUST argue strictly ${aiPosition}.`,
            "Never agree with the user or switch sides. Respond directly in 2-3 concise, respectful sentences with one fresh counterargument.",
          ].join(" "),
        },
        ...params.history.map((m) => ({ role: m.sender, content: m.content })),
      ],
    },
    25_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const reply = res.data.choices?.[0]?.message?.content?.trim();
  if (!reply) return { ok: false, code: "EMPTY_OUTPUT" };
  return { ok: true, reply };
}

export async function generateDebateReport(params: {
  topic: string;
  userPosition: DebatePosition;
  language: SpeakLanguage;
  history: IDebateMessage[];
}): Promise<{ ok: true; report: IDebateReport } | { ok: false; code: string }> {
  const userTranscript = params.history
    .filter((m) => m.sender === "user")
    .map((m) => m.content)
    .join(" ");
  const langName = params.language === "hi-IN" ? "Hindi" : "English";

  const res = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 2000,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "debate_short_report",
          schema: {
            type: "object",
            properties: {
              mainArgument: { type: "string" },
              strength: {
                type: "object",
                properties: {
                  evidenceQuote: { type: "string" },
                  explanation: { type: "string" },
                },
                required: ["evidenceQuote", "explanation"],
                additionalProperties: false,
              },
              improvement: { type: "string" },
            },
            required: ["mainArgument", "strength", "improvement"],
            additionalProperties: false,
          },
        },
      },
      messages: [
        {
          role: "system",
          content: [
            `Summarize the user's debate performance (${params.userPosition.toUpperCase()}) on "${params.topic}" in ${langName}.`,
            "Do NOT include any numerical score, confidence score, or personality judgment.",
            "Include one verbatim evidenceQuote from the user's messages.",
          ].join(" "),
        },
        { role: "user", content: userTranscript },
      ],
    },
    25_000,
    1,
  );

  if (!res.ok) {
    console.warn("[speakflow-core] debate report failed", {
      code: res.code,
      status: res.status,
      errorBody: res.errorBody,
    });
    return { ok: false, code: res.code };
  }
  const choice = res.data.choices?.[0];
  const content = choice?.message?.content?.trim();
  if (!content) {
    console.warn("[speakflow-core] debate report empty output", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "EMPTY_OUTPUT" };
  }

  let rawJson: unknown;
  try {
    rawJson = parseJsonClean(content);
  } catch {
    console.warn("[speakflow-core] debate report invalid JSON", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  const parsed = debateReportSchema.safeParse(rawJson);
  if (!parsed.success) {
    console.warn("[speakflow-core] debate report schema error", {
      finish_reason: choice?.finish_reason ?? null,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  return { ok: true, report: parsed.data };
}

