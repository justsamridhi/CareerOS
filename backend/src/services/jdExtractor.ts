import { z } from "zod";
import { env } from "../config/env.js";
import { postSarvamJson, SARVAM_CHAT_ENDPOINT } from "./sarvamClient.js";

const EXTRACTION_TIMEOUT_MS = 25_000;
export const EXTRACTION_VERSION = "1.0";

const extractedJdSchema = z.object({
  requiredSkills: z.array(z.string().trim().min(1).max(80)).max(25),
  preferredSkills: z.array(z.string().trim().min(1).max(80)).max(20),
  responsibilities: z.array(z.string().trim().min(3).max(240)).max(15),
  experienceRequirements: z.string().trim().max(300),
  educationRequirements: z.string().trim().max(240),
});

export type ExtractedJdData = z.infer<typeof extractedJdSchema>;

const RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "job_description_extraction",
    schema: {
      type: "object",
      properties: {
        requiredSkills: { type: "array", items: { type: "string" } },
        preferredSkills: { type: "array", items: { type: "string" } },
        responsibilities: { type: "array", items: { type: "string" } },
        experienceRequirements: { type: "string" },
        educationRequirements: { type: "string" },
      },
      required: [
        "requiredSkills",
        "preferredSkills",
        "responsibilities",
        "experienceRequirements",
        "educationRequirements",
      ],
      additionalProperties: false,
    },
  },
} as const;

interface SarvamResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
}

/**
 * Grounding guard: keeps only extracted skill terms actually present in the posting text.
 */
function filterGroundedTerms(terms: string[], sourceText: string): string[] {
  const lowerSource = sourceText.toLowerCase();
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const term of terms) {
    const cleaned = term.trim();
    const norm = cleaned.toLowerCase();
    if (!norm || seen.has(norm)) continue;
    if (lowerSource.includes(norm)) {
      seen.add(norm);
      kept.push(cleaned);
    }
  }
  return kept;
}

export function validateAndGroundExtraction(
  rawContent: string,
  descriptionText: string,
): ExtractedJdData {
  const parsedJson: unknown = JSON.parse(rawContent);
  const data = extractedJdSchema.parse(parsedJson);

  return {
    requiredSkills: filterGroundedTerms(data.requiredSkills, descriptionText),
    preferredSkills: filterGroundedTerms(data.preferredSkills, descriptionText),
    responsibilities: data.responsibilities.filter((r) => r.trim().length >= 5),
    experienceRequirements: data.experienceRequirements,
    educationRequirements: data.educationRequirements,
  };
}

export async function extractJobDescriptionWithSarvam(
  descriptionText: string,
): Promise<{ ok: true; data: ExtractedJdData; model: string } | { ok: false; reason: string }> {
  const trimmed = descriptionText.trim();
  if (!trimmed) {
    return { ok: false, reason: "EMPTY_DESCRIPTION" };
  }

  const result = await postSarvamJson<SarvamResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 3000,
      response_format: RESPONSE_FORMAT,
      messages: [
        {
          role: "system",
          content:
            "Extract ONLY facts explicitly stated in the provided job description text. Never invent skills, responsibilities, years of experience, salary, or degrees. Return empty strings or empty arrays when not stated. Respond strictly in JSON matching the schema.",
        },
        { role: "user", content: trimmed.slice(0, 12_000) },
      ],
    },
    EXTRACTION_TIMEOUT_MS,
    1,
  );

  if (!result.ok) {
    if (result.code === "HTTP_ERROR" && result.status) {
      return { ok: false, reason: `HTTP_${result.status}` };
    }
    return { ok: false, reason: result.code };
  }

  const content = result.data.choices?.[0]?.message?.content?.trim();
  if (!content) return { ok: false, reason: "EMPTY_OUTPUT" };

  try {
    const grounded = validateAndGroundExtraction(content, trimmed);
    return { ok: true, data: grounded, model: env.SARVAM_MODEL };
  } catch {
    return { ok: false, reason: "INVALID_OUTPUT" };
  }
}

