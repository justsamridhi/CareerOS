import { z } from "zod";
import { env } from "../../../config/env.js";
import {
  postSarvamJson,
  postSarvamMultipart,
  SARVAM_CHAT_ENDPOINT,
} from "../../../services/sarvamClient.js";
import type { ISoftSkillScenario } from "./softskill.models.js";

const SARVAM_STT_ENDPOINT = "https://api.sarvam.ai/speech-to-text";
const SARVAM_TTS_ENDPOINT = "https://api.sarvam.ai/text-to-speech";
const DEFAULT_TTS_SPEAKER = "simran_en_customer";

interface ChatApiResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: { content?: string | null };
  }>;
}

function parseJsonClean(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

interface SttApiResponse {
  transcript?: string;
}

interface TtsApiResponse {
  audios?: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const evaluationOutputSchema = z.object({
  criterionScores: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        weight: z.number().min(0).max(100),
        score: z.number().min(0).max(100),
        feedback: z.string().trim().min(3).max(300),
      }),
    )
    .min(1)
    .max(6),
  overallScore: z.number().min(0).max(100),
  strengths: z.array(z.string().trim().min(2).max(220)).max(5),
  improvements: z.array(z.string().trim().min(2).max(220)).max(5),
  evidence: z.array(z.string().trim().min(2).max(260)).max(5),
  suggestedResponses: z.array(z.string().trim().min(5).max(320)).max(4),
  recommendedExercise: z.string().trim().min(5).max(320),
});

export type EvaluationOutput = z.infer<typeof evaluationOutputSchema>;

const EVALUATION_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "softskill_evaluation",
    schema: {
      type: "object",
      properties: {
        criterionScores: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              weight: { type: "number" },
              score: { type: "number" },
              feedback: { type: "string" },
            },
            required: ["name", "weight", "score", "feedback"],
            additionalProperties: false,
          },
        },
        overallScore: { type: "number" },
        strengths: { type: "array", items: { type: "string" } },
        improvements: { type: "array", items: { type: "string" } },
        evidence: { type: "array", items: { type: "string" } },
        suggestedResponses: { type: "array", items: { type: "string" } },
        recommendedExercise: { type: "string" },
      },
      required: [
        "criterionScores",
        "overallScore",
        "strengths",
        "improvements",
        "evidence",
        "suggestedResponses",
        "recommendedExercise",
      ],
      additionalProperties: false,
    },
  },
} as const;

export async function generateCharacterReply(params: {
  scenario: ISoftSkillScenario;
  history: ChatTurn[];
  practiceLanguage?: string;
  languageCode?: string;
  outputScript?: "native" | "roman" | "codemix";
  codeMixEnabled?: boolean;
}): Promise<{ ok: true; reply: string } | { ok: false; code: string }> {
  const langLabel = params.practiceLanguage || "English";
  const langCode = params.languageCode || "en-IN";
  const scriptRule =
    params.outputScript === "roman"
      ? "Write your responses using Roman (Latin) script even when speaking an Indian language."
      : params.outputScript === "codemix" || params.codeMixEnabled
        ? `Respond naturally in ${langLabel} (${langCode}); natural code-mixing with English terms is welcome when appropriate.`
        : `Respond naturally in ${langLabel} (${langCode}) using its native script.`;

  const systemPrompt = [
    `You are playing ${params.scenario.aiCharacter.name}, a ${params.scenario.aiCharacter.role}, in a realistic workplace simulation.`,
    `Scenario context: ${params.scenario.context}`,
    `Your character instructions: ${params.scenario.aiCharacter.personaInstructions}`,
    `Language requirement: ALWAYS stay in ${langLabel} (${langCode}). ${scriptRule} Do not silently switch to English unless ${langLabel} is English.`,
    "Stay completely in character. Respond naturally in 2-4 concise sentences.",
    "Challenge vague reasoning, ask realistic follow-up questions, and NEVER break character to act like a tutor or reveal the ideal answer.",
  ].join(" ");

  const res = await postSarvamJson<ChatApiResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_CONVERSATION_MODEL,
      max_tokens: 450,
      messages: [
        { role: "system", content: systemPrompt },
        ...params.history.slice(-16).map((m) => ({ role: m.role, content: m.content })),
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

export async function transcribeAudioVerbatim(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{ ok: true; transcript: string } | { ok: false; code: string }> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  form.append("file", blob, params.fileName);
  form.append("model", env.SARVAM_STT_MODEL);
  form.append("mode", "verbatim");

  const res = await postSarvamMultipart<SttApiResponse>(SARVAM_STT_ENDPOINT, form, 30_000);
  if (!res.ok) return { ok: false, code: res.code };
  const transcript = res.data.transcript?.trim() ?? "";
  if (!transcript) return { ok: false, code: "EMPTY_TRANSCRIPT" };
  return { ok: true, transcript };
}

export async function synthesizeCharacterSpeech(
  text: string,
  options?: { languageCode?: string; speaker?: string },
): Promise<{ ok: true; audioBase64: string } | { ok: false; code: string }> {
  const trimmed = text.trim().slice(0, 2500);
  if (!trimmed) return { ok: false, code: "EMPTY_TEXT" };

  const languageCode = options?.languageCode || "en-IN";
  const speaker = options?.speaker?.trim() || (languageCode === "hi-IN" ? "kavya_hi_conversational" : DEFAULT_TTS_SPEAKER);

  const res = await postSarvamJson<TtsApiResponse>(
    SARVAM_TTS_ENDPOINT,
    {
      text: trimmed,
      language_code: languageCode,
      model: env.SARVAM_TTS_MODEL,
      speaker,
      pace: 1.0,
      speech_sample_rate: 24000,
    },
    20_000,
    0,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const audioBase64 = res.data.audios?.[0];
  if (!audioBase64) return { ok: false, code: "EMPTY_AUDIO" };
  return { ok: true, audioBase64 };
}

export async function evaluateSoftSkillSession(params: {
  scenario: ISoftSkillScenario;
  transcriptLines: ChatTurn[];
  fillerWordCount: number;
  wordsPerMinute: number | null;
}): Promise<
  { ok: true; data: EvaluationOutput; source: "sarvam_105b" } | { ok: false; code: string }
> {
  const rubricText = params.scenario.evaluationRubric
    .map((r) => `${r.name}: ${r.weight}%`)
    .join(", ");

  const deliveryNote =
    params.wordsPerMinute !== null
      ? `Measured speaking rate: ${params.wordsPerMinute} WPM, filler words counted: ${params.fillerWordCount}.`
      : `Text-only or unmeasured duration; filler words counted in text: ${params.fillerWordCount}. Do not invent pitch or volume scores.`;

  const res = await postSarvamJson<ChatApiResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 3000,
      response_format: EVALUATION_RESPONSE_FORMAT,
      messages: [
        {
          role: "system",
          content: [
            "You are a workplace communication evaluator.",
            `Evaluate ONLY the user's messages in this ${params.scenario.title} simulation (${params.scenario.objective}).`,
            `Use this exact rubric: ${rubricText}.`,
            deliveryNote,
            "Quote short actual excerpts from the user's messages as evidence.",
            "Do NOT invent statements the user did not make or fabricate pitch/volume data.",
            "Return valid JSON matching the schema only.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify(params.transcriptLines),
        },
      ],
    },
    30_000,
    1,
  );

  if (!res.ok) {
    console.warn("[soft-skills] evaluation failed", {
      code: res.code,
      status: res.status,
      errorBody: res.errorBody,
    });
    return { ok: false, code: res.code };
  }
  const choice = res.data.choices?.[0];
  const content = choice?.message?.content?.trim();
  if (!content) {
    console.warn("[soft-skills] evaluation empty output", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "EMPTY_OUTPUT" };
  }

  let rawJson: unknown;
  try {
    rawJson = parseJsonClean(content);
  } catch {
    console.warn("[soft-skills] evaluation invalid JSON", {
      finish_reason: choice?.finish_reason ?? null,
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  const parsed = evaluationOutputSchema.safeParse(rawJson);
  if (!parsed.success) {
    console.warn("[soft-skills] evaluation schema error", {
      finish_reason: choice?.finish_reason ?? null,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
    });
    return { ok: false, code: "INVALID_OUTPUT" };
  }

  return { ok: true, data: parsed.data, source: "sarvam_105b" };
}

