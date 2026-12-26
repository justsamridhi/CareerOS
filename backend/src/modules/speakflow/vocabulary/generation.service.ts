import { z } from "zod";
import { env } from "../../../config/env.js";
import {
  SARVAM_CHAT_ENDPOINT,
  postSarvamJson,
} from "../../../services/sarvamClient.js";
import { getLanguageEntry, type SupportedLanguageCode } from "../language/language.registry.js";
import type { GeneratedCardSuggestion, VocabularyDifficulty } from "./vocabulary.types.js";
import { generatedCardArraySchema } from "./vocabulary.validators.js";

interface SarvamChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

const sentenceFeedbackOutputSchema = z.object({
  isCorrectUsage: z.boolean(),
  feedback: z.string().trim().min(5).max(400),
  suggestedSentence: z.string().trim().max(400).optional(),
});

function parseJsonObject(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

/**
 * Generates structured vocabulary card suggestions using Sarvam-105B.
 * Never auto-saves cards, deduplicates against existingWords, and validates strictly with Zod.
 */
export async function generateVocabularyWithSarvam(params: {
  topic: string;
  targetLanguage: SupportedLanguageCode;
  explanationLanguage: SupportedLanguageCode;
  difficulty: VocabularyDifficulty;
  count: number;
  includeExamples: boolean;
  existingWords: string[];
}): Promise<{ ok: true; suggestions: GeneratedCardSuggestion[] } | { ok: false; code: string }> {
  const targetName = getLanguageEntry(params.targetLanguage)?.displayName ?? params.targetLanguage;
  const explainName =
    getLanguageEntry(params.explanationLanguage)?.displayName ?? params.explanationLanguage;

  const existingNormalized = new Set(
    params.existingWords.map((w) => w.trim().toLowerCase()).filter(Boolean),
  );

  const systemPrompt = [
    "You are a careful vocabulary curriculum assistant.",
    `Return ONLY valid JSON matching { "cards": [ { "word", "nativeScript", "meaning", "partOfSpeech", "exampleSentence", "exampleTranslation", "usageNote", "synonyms" } ] }.`,
    `Target language: ${targetName} (${params.targetLanguage}).`,
    `Explanation/meaning language: ${explainName} (${params.explanationLanguage}).`,
    `Difficulty: ${params.difficulty}.`,
    "Preserve native script accurately when the target language is non-Latin.",
    "Do not invent dictionary etymologies or fake frequency statistics.",
    "Every example sentence must sound natural and practical.",
    existingNormalized.size > 0
      ? `Avoid repeating these existing words: ${params.existingWords.slice(0, 60).join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const userPrompt = `Generate ${params.count} useful ${params.difficulty} vocabulary entries for the topic: "${params.topic}". ${
    params.includeExamples ? "Include natural example sentences and translations." : "Omit example sentences if not needed."
  }`;

  const res = await postSarvamJson<SarvamChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      reasoning_effort: "low",
      max_tokens: 2400,
      temperature: 0.35,
      response_format: { type: "json_object" },
    },
    30_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const content = res.data.choices?.[0]?.message?.content;
  if (!content) return { ok: false, code: "EMPTY_OUTPUT" };

  let parsedRaw: unknown;
  try {
    parsedRaw = parseJsonObject(content);
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  }

  const validated = generatedCardArraySchema.safeParse(parsedRaw);
  if (!validated.success) {
    return { ok: false, code: "INVALID_SCHEMA" };
  }

  const seen = new Set(existingNormalized);
  const suggestions: GeneratedCardSuggestion[] = [];
  for (const card of validated.data.cards) {
    const key = card.word.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      word: card.word,
      nativeScript: card.nativeScript,
      meaning: card.meaning,
      partOfSpeech: card.partOfSpeech,
      exampleSentence: params.includeExamples ? card.exampleSentence : undefined,
      exampleTranslation: params.includeExamples ? card.exampleTranslation : undefined,
      usageNote: card.usageNote,
      synonyms: card.synonyms,
      source: "ai_suggested",
    });
  }

  if (suggestions.length === 0) {
    return { ok: false, code: "DUPLICATE_ONLY" };
  }

  return { ok: true, suggestions };
}

/**
 * Optional Sarvam-105B feedback for learner-written sentences using a target vocabulary word.
 */
export async function evaluateSentenceWithSarvam(params: {
  word: string;
  meaning: string;
  sentence: string;
  language: SupportedLanguageCode;
}): Promise<
  | { ok: true; isCorrectUsage: boolean; feedback: string; suggestedSentence?: string }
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
            'Evaluate whether the learner used the target vocabulary word accurately and naturally. Return ONLY JSON: { "isCorrectUsage": boolean, "feedback": string, "suggestedSentence"?: string }. Be respectful and concise.',
        },
        {
          role: "user",
          content: `Target word: "${params.word}" (meaning: "${params.meaning}", language: ${params.language}). Learner sentence: "${params.sentence}"`,
        },
      ],
      reasoning_effort: "low",
      max_tokens: 600,
      temperature: 0.2,
      response_format: { type: "json_object" },
    },
    20_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const content = res.data.choices?.[0]?.message?.content;
  if (!content) return { ok: false, code: "EMPTY_OUTPUT" };

  try {
    const parsed = sentenceFeedbackOutputSchema.safeParse(parseJsonObject(content));
    if (!parsed.success) return { ok: false, code: "INVALID_SCHEMA" };
    return { ok: true, ...parsed.data };
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  }
}

