import { z } from "zod";
import { env } from "../../../config/env.js";
import {
  SARVAM_CHAT_ENDPOINT,
  postSarvamJson,
} from "../../../services/sarvamClient.js";
import type { SupportedLanguageCode } from "../language/language.registry.js";
import { computeSpeakingMeasures } from "../core/speakingMetrics.service.js";
import {
  DEBATE_RUBRIC_VERSION,
  INDIVIDUAL_RUBRIC_CRITERIA,
  type DebatePhase,
  type DebateSeatSlot,
  type DebateTeam,
  type RubricCriterionResult,
} from "./debate.types.js";

interface SarvamChatResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: { content?: string | null };
  }>;
}

function parseJsonClean(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

/**
 * Deterministic verbatim check so AI feedback quotes cannot be fabricated.
 */
export function verifyVerbatimQuote(
  quote: string | null | undefined,
  fullSpeakerTranscript: string,
): string | null {
  if (!quote) return null;
  const q = quote.trim();
  if (q.length < 4) return null;
  const normText = fullSpeakerTranscript.toLowerCase().replace(/\s+/g, " ");
  const normQuote = q.toLowerCase().replace(/\s+/g, " ");
  return normText.includes(normQuote) ? q : null;
}

/**
 * Converts AI 0..5 ratings into exact backend-computed weighted points summing to 100.
 */
export function computeWeightedRubricTotal(
  rawScores: Array<{ key: RubricCriterionResult["key"]; rawScore: number }>,
): { totalScore: number; pointsByKey: Map<string, number> } {
  const scoreMap = new Map(rawScores.map((s) => [s.key, Math.min(5, Math.max(0, s.rawScore))]));
  const pointsByKey = new Map<string, number>();
  let total = 0;

  for (const crit of INDIVIDUAL_RUBRIC_CRITERIA) {
    const raw = scoreMap.get(crit.key) ?? 0;
    const weighted = Number(((raw / 5) * crit.weight).toFixed(2));
    pointsByKey.set(crit.key, weighted);
    total += weighted;
  }

  return { totalScore: Number(total.toFixed(1)), pointsByKey };
}

/**
 * Generates a neutral, concise AI Moderator announcement for phase transitions.
 * Never favours either team; falls back deterministically if Sarvam is unreachable.
 */
export function buildNeutralModeratorAnnouncement(params: {
  phase: DebatePhase;
  motion: string;
  currentSeat: DebateSeatSlot | null;
}): string {
  switch (params.phase) {
    case "lobby":
      return `Welcome to the CareerOS Debate Arena. Motion: "${params.motion}". Up to four debaters may take the FOR and AGAINST seats while audience members listen.`;
    case "preparation":
      return "Preparation has begun. Use the Claim → Reasoning → Evidence → Counterargument framework. Your notes remain private to you.";
    case "opening":
      return `Opening statements begin now. Current speaker: ${params.currentSeat ?? "for-1"}. Please stay respectful and within your time limit.`;
    case "constructive":
      return `Moving to constructive arguments. Current speaker: ${params.currentSeat ?? "for-2"}. Build upon your team's opening case.`;
    case "cross_examination":
      return `Cross-examination is now open. Current speaker: ${params.currentSeat ?? "for-1"}. Ask focused, respectful questions or respond directly.`;
    case "rebuttal":
      return `Rebuttal round begins. Current speaker: ${params.currentSeat ?? "against-1"}. Address the opposing team's strongest claims.`;
    case "closing":
      return `Final closing statements begin. Current speaker: ${params.currentSeat ?? "for-2"}. Summarise why your team's case stands.`;
    case "voting":
      return "Speaking rounds are complete. Audience members may now cast their anonymous final vote. Results remain hidden until voting closes.";
    case "evaluation":
      return "Voting is closed. Preparing rubric-based individual and team evaluations from available transcripts.";
    case "completed":
      return "This debate is now complete. Review your individual report, team analysis, and recommended practice drill.";
  }
}

const prepCoachOutputSchema = z.object({
  strongestOpposingArguments: z.array(z.string().trim().min(5).max(300)).min(2).max(4),
  assumptionsToTest: z.array(z.string().trim().min(5).max(300)).min(1).max(3),
  evidenceSuggestions: z.array(z.string().trim().min(5).max(300)).min(1).max(3),
});

export async function generatePreparationCoaching(params: {
  motion: string;
  team: DebateTeam;
  centralClaim: string;
  language: SupportedLanguageCode;
}): Promise<
  | {
      ok: true;
      strongestOpposingArguments: string[];
      assumptionsToTest: string[];
      evidenceSuggestions: string[];
    }
  | { ok: false; code: string }
> {
  const res = await postSarvamJson<SarvamChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      messages: [
        {
          role: "system",
          content:
            'You are a debate preparation coach. Help the learner think critically — do NOT write a full speech. Return ONLY JSON: { "strongestOpposingArguments": string[], "assumptionsToTest": string[], "evidenceSuggestions": string[] }.',
        },
        {
          role: "user",
          content: `Motion: "${params.motion}". Learner team: ${params.team.toUpperCase()}. Language: ${params.language}. Learner's draft claim: "${params.centralClaim}".`,
        },
      ],
      reasoning_effort: "low",
      max_tokens: 900,
      temperature: 0.4,
      response_format: { type: "json_object" },
    },
    25_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const content = res.data.choices?.[0]?.message?.content;
  if (!content) return { ok: false, code: "EMPTY_OUTPUT" };

  try {
    const validated = prepCoachOutputSchema.safeParse(parseJsonClean(content));
    if (!validated.success) return { ok: false, code: "INVALID_SCHEMA" };
    return { ok: true, ...validated.data };
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  }
}

/**
 * Generates a context-aware turn for an AI teammate or AI opponent using sarvam-105b-conversations.
 */
export async function generateAiDebaterTurn(params: {
  motion: string;
  phase: DebatePhase;
  team: DebateTeam;
  seatSlot: DebateSeatSlot;
  speakerName: string;
  language: SupportedLanguageCode;
  priorTurns: Array<{ speakerName: string; team: DebateTeam; phase: string; transcript: string }>;
}): Promise<{ ok: true; transcript: string } | { ok: false; code: string }> {
  const historyBlock =
    params.priorTurns.length > 0
      ? params.priorTurns
          .slice(-6)
          .map((t) => `[${t.phase}] ${t.speakerName} (${t.team.toUpperCase()}): ${t.transcript}`)
          .join("\n")
      : "No prior turns yet.";

  const res = await postSarvamJson<SarvamChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_CONVERSATION_MODEL,
      messages: [
        {
          role: "system",
          content: `You are ${params.speakerName}, arguing strictly for the ${params.team.toUpperCase()} team (${params.seatSlot}) in a structured 2v2 debate on "${params.motion}". Current phase: ${params.phase}. Respond directly to the actual arguments made so far in 3–5 concise, respectful sentences. Language: ${params.language}. Do not claim unverified statistics.`,
        },
        {
          role: "user",
          content: `Debate transcript so far:\n${historyBlock}\n\nDeliver your ${params.phase} turn now.`,
        },
      ],
      max_tokens: 450,
      temperature: 0.55,
    },
    25_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const text = res.data.choices?.[0]?.message?.content?.trim();
  if (!text) return { ok: false, code: "EMPTY_OUTPUT" };
  return { ok: true, transcript: text.slice(0, 2000) };
}

const rawEvaluationSchema = z.object({
  criteria: z.array(
    z.object({
      key: z.enum([
        "argument_construction",
        "evidence_reasoning",
        "rebuttal_responsiveness",
        "logical_consistency",
        "clarity_organisation",
        "respectful_engagement",
      ]),
      rawScore: z.number().min(0).max(5),
      explanation: z.string().trim().min(5).max(400),
      evidenceQuote: z.string().trim().max(300).optional(),
      strength: z.string().trim().min(3).max(250),
      weakness: z.string().trim().min(3).max(250),
      improvementSuggestion: z.string().trim().min(3).max(250),
      strengthenedExample: z.string().trim().min(3).max(300),
    }),
  ),
  strongestArgument: z.string().trim().min(3).max(300),
  weakestArgument: z.string().trim().min(3).max(300),
  recommendedDrill: z.string().trim().min(3).max(250),
});

export interface SpeakerTranscriptBundle {
  userId: string | null;
  seatSlot: DebateSeatSlot;
  team: DebateTeam;
  speakerName: string;
  transcript: string;
  totalDurationSeconds: number | null;
}

/**
 * Evaluates a single debater using Sarvam-105B with strict verbatim quote checks
 * and deterministic backend weighted rubric scoring.
 */
export async function evaluateDebateSpeaker(params: {
  motion: string;
  language: SupportedLanguageCode;
  speaker: SpeakerTranscriptBundle;
  fullDebateContext: string;
}): Promise<{
  ok: true;
  evaluation: {
    userId: string | null;
    seatSlot: DebateSeatSlot;
    team: DebateTeam;
    speakerName: string;
    totalScore: number;
    criteria: RubricCriterionResult[];
    strongestArgument: string;
    weakestArgument: string;
    recommendedDrill: string;
    deliveryMetrics: {
      wordCount: number;
      paceWpm: number | null;
      fillerWordCount: number | null;
    };
  };
}> {
  const speakLang = params.language === "hi-IN" ? "hi-IN" : "en-IN";
  const measures = computeSpeakingMeasures({
    transcript: params.speaker.transcript,
    words: [],
    durationSeconds: params.speaker.totalDurationSeconds,
    language: speakLang,
  });

  const aiRes = await postSarvamJson<SarvamChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      messages: [
        {
          role: "system",
          content: [
            "You are an impartial debate adjudicator applying an explicit 0–5 rubric across 6 criteria:",
            "argument_construction, evidence_reasoning, rebuttal_responsiveness, logical_consistency, clarity_organisation, respectful_engagement.",
            "Evaluate argument quality objectively regardless of side. Do NOT calculate total scores.",
            "Quote ONLY exact verbatim phrases from the speaker's transcript. Never claim unverified facts are true.",
            'Return ONLY JSON matching { "criteria": [...], "strongestArgument": string, "weakestArgument": string, "recommendedDrill": string }.',
          ].join(" "),
        },
        {
          role: "user",
          content: `Motion: "${params.motion}"\nSpeaker: ${params.speaker.speakerName} (${params.speaker.team.toUpperCase()}, ${params.speaker.seatSlot})\nSpeaker transcript: "${params.speaker.transcript}"\nDebate context: "${params.fullDebateContext.slice(0, 2000)}"`,
        },
      ],
      reasoning_effort: "low",
      max_tokens: 2000,
      temperature: 0.2,
      response_format: { type: "json_object" },
    },
    30_000,
    1,
  );

  let parsed: z.infer<typeof rawEvaluationSchema> | null = null;
  if (!aiRes.ok) {
    console.warn("[debate-arena] evaluation failed", {
      code: aiRes.code,
      status: aiRes.status,
      errorBody: aiRes.errorBody,
    });
  } else {
    const choice = aiRes.data.choices?.[0];
    const content = choice?.message?.content?.trim();
    if (!content) {
      console.warn("[debate-arena] evaluation empty output", {
        finish_reason: choice?.finish_reason ?? null,
      });
    } else {
      try {
        const check = rawEvaluationSchema.safeParse(parseJsonClean(content));
        if (check.success) {
          parsed = check.data;
        } else {
          console.warn("[debate-arena] evaluation schema error", {
            finish_reason: choice?.finish_reason ?? null,
            issues: check.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
          });
        }
      } catch {
        console.warn("[debate-arena] evaluation invalid JSON", {
          finish_reason: choice?.finish_reason ?? null,
        });
      }
    }
  }

  const rawByKey = new Map(parsed?.criteria.map((c) => [c.key, c]) ?? []);
  const { totalScore, pointsByKey } = computeWeightedRubricTotal(
    INDIVIDUAL_RUBRIC_CRITERIA.map((c) => ({
      key: c.key,
      rawScore: rawByKey.get(c.key)?.rawScore ?? 0,
    })),
  );

  const criteria: RubricCriterionResult[] = INDIVIDUAL_RUBRIC_CRITERIA.map((meta) => {
    const item = rawByKey.get(meta.key);
    return {
      key: meta.key,
      label: meta.label,
      weight: meta.weight,
      rawScore: item ? Number(Math.min(5, Math.max(0, item.rawScore)).toFixed(1)) : 0,
      weightedPoints: pointsByKey.get(meta.key) ?? 0,
      explanation: item?.explanation ?? "Evaluation unavailable for this criterion.",
      evidenceQuote: verifyVerbatimQuote(item?.evidenceQuote, params.speaker.transcript),
      strength: item?.strength ?? "Contributed to the round.",
      weakness: item?.weakness ?? "Insufficient transcript data to assess deeply.",
      improvementSuggestion:
        item?.improvementSuggestion ?? "Add clearer supporting evidence tied to the claim.",
      strengthenedExample:
        item?.strengthenedExample ?? "State your claim, give reasoning, and directly address the opponent.",
    };
  });

  return {
    ok: true,
    evaluation: {
      userId: params.speaker.userId,
      seatSlot: params.speaker.seatSlot,
      team: params.speaker.team,
      speakerName: params.speaker.speakerName,
      totalScore,
      criteria,
      strongestArgument: parsed?.strongestArgument ?? "See transcript turns for your strongest claim.",
      weakestArgument: parsed?.weakestArgument ?? "Automated weakness summary unavailable.",
      recommendedDrill: parsed?.recommendedDrill ?? "Practise a 60-second rebuttal directly answering one opposing claim.",
      deliveryMetrics: {
        wordCount: measures.wordCount,
        paceWpm: measures.paceWpm,
        fillerWordCount: measures.fillerWordCount,
      },
    },
  };
}

export { DEBATE_RUBRIC_VERSION };

