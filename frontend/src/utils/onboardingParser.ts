import { z } from "zod";

export const SUPPORTED_EXPERIENCE_LEVELS = [
  "",
  "beginner",
  "exploring",
  "some_experience",
  "experienced",
] as const;

export type AiPromptMode = "existing_context" | "interview";

export const profileDraftSchema = z.object({
  fullName: z.string().trim().max(100).default(""),
  education: z.string().trim().max(160).default(""),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  interests: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  goals: z.string().trim().max(600).default(""),
  experience: z.string().trim().max(1000).default(""),
  projects: z.string().trim().max(1000).default(""),
  preferredPaths: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  workingStyle: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  experienceLevel: z.enum(SUPPORTED_EXPERIENCE_LEVELS).default(""),
});

export type ProfileDraft = z.infer<typeof profileDraftSchema>;

export const EMPTY_PROFILE_DRAFT: ProfileDraft = {
  fullName: "",
  education: "",
  skills: [],
  interests: [],
  goals: "",
  experience: "",
  projects: "",
  preferredPaths: [],
  workingStyle: [],
  experienceLevel: "",
};

export interface PromptContext {
  careerInterests: string[];
  rolesAndCourses: string[];
  education: string;
  experienceLevel: string;
  skills: string[];
  projects: string;
  workExperience: string;
  workingStyle: string[];
  primaryGoal: string;
}

const SCHEMA_TEMPLATE = `{
  "education": "",
  "skills": [],
  "projects": "",
  "workExperience": "",
  "careerGoals": "",
  "careerInterests": [],
  "rolesAndCourses": [],
  "workingStyle": [],
  "experienceLevel": ""
}`;

/**
 * Concise, generic prompt containing career-related schema fields only.
 * Never embeds user-specific or personal information.
 */
export function buildPersonalizedAiPrompt(
  _context?: Partial<PromptContext>,
  mode: AiPromptMode = "existing_context",
): string {
  const taskLine =
    mode === "interview"
      ? "Ask up to 3 short career questions (one at a time), then return the final JSON."
      : "Summarize only factual career details available in this chat into the JSON below.";

  return `${taskLine}

Rules:
- Never invent skills, qualifications, projects, internships, or achievements.
- Keep entries concise and factual. Leave unknown fields empty ("" or []).
- experienceLevel must be one of: "", "beginner", "exploring", "some_experience", "experienced".
- Return valid JSON only (no Markdown, no explanations).

${SCHEMA_TEMPLATE}`;
}

export const AI_ONBOARDING_PROMPT = buildPersonalizedAiPrompt(undefined, "existing_context");

const MAX_IMPORT_LENGTH = 15000;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  amp: "&",
};

/**
 * Safely decodes HTML entities (e.g. `&#x20;`, `&#32;`, `&nbsp;`, `&quot;`, `&#39;`)
 * using a pure lookup/code-point decoder — never parses or executes HTML.
 */
export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

function normalizeRawJsonInput(raw: string): string {
  // Normalize HTML-encoded whitespace/quotes and replace non-breaking spaces without touching backslashes.
  const decoded = decodeHtmlEntities(raw).replace(/\u00a0/g, " ").trim();
  const fenced = decoded.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1] !== undefined) {
    return fenced[1].trim();
  }
  const inlineFence = decoded.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (inlineFence && inlineFence[1] !== undefined) {
    return inlineFence[1].trim();
  }
  return decoded;
}

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function normalizeExperienceLevel(
  value: unknown,
): { ok: true; value: "" | "beginner" | "exploring" | "some_experience" | "experienced" } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: "" };
  if (typeof value !== "string") return { ok: false };
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (
    normalized === "" ||
    normalized === "beginner" ||
    normalized === "exploring" ||
    normalized === "some_experience" ||
    normalized === "experienced"
  ) {
    return { ok: true, value: normalized };
  }
  return { ok: false };
}

export interface ParseResult {
  ok: true;
  data: ProfileDraft;
  detectedFields: number;
  ignoredKeys: string[];
  invalidExperienceIgnored: boolean;
}

export interface ParseFailure {
  ok: false;
  error: string;
}

const STRING_FIELDS = [
  "fullName",
  "education",
  "projects",
  "workExperience",
  "experience",
  "careerGoals",
  "goals",
] as const;

const ARRAY_FIELDS = [
  "skills",
  "careerInterests",
  "interests",
  "rolesAndCourses",
  "preferredPaths",
  "workingStyle",
] as const;

const ALLOWED_KEYS = new Set<string>([
  ...STRING_FIELDS,
  ...ARRAY_FIELDS,
  "experienceLevel",
]);

function checkStringArrayField(
  record: Record<string, unknown>,
  key: string,
): { ok: true; value: string[] } | { ok: false; error: string } {
  const val = record[key];
  if (val === undefined || val === null) return { ok: true, value: [] };
  if (typeof val === "string") {
    return { ok: true, value: dedupeStrings(val.split(",")) };
  }
  if (Array.isArray(val)) {
    if (val.some((item) => typeof item !== "string")) {
      return {
        ok: false,
        error: `Invalid field type for "${key}": all items must be strings.`,
      };
    }
    return { ok: true, value: dedupeStrings(val as string[]) };
  }
  return {
    ok: false,
    error: `Invalid field type for "${key}": expected an array of strings or comma-separated text.`,
  };
}

export function parseImportedProfile(raw: string): ParseResult | ParseFailure {
  if (!raw.trim()) {
    return { ok: false, error: "Paste the JSON response from your AI assistant first." };
  }

  if (raw.length > MAX_IMPORT_LENGTH) {
    return {
      ok: false,
      error: "Input is too large (limit: 15,000 characters). Trim extra text and try again.",
    };
  }

  const normalized = normalizeRawJsonInput(raw);
  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(normalized);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "check quotes, commas, and braces";
    return {
      ok: false,
      error: `Invalid JSON syntax (${detail}). Paste raw JSON only, or edit manually.`,
    };
  }

  if (!parsedUnknown || typeof parsedUnknown !== "object" || Array.isArray(parsedUnknown)) {
    return {
      ok: false,
      error: "Expected a JSON object with profile fields (not a list, number, or plain text).",
    };
  }

  const record = parsedUnknown as Record<string, unknown>;
  const keys = Object.keys(record);
  const recognizedKeys = keys.filter((k) => ALLOWED_KEYS.has(k));
  const ignoredKeys = keys.filter((k) => !ALLOWED_KEYS.has(k));

  if (recognizedKeys.length === 0) {
    return {
      ok: false,
      error:
        "Missing required profile fields. Include fields such as education, skills, projects, workExperience, or careerGoals.",
    };
  }

  // Validate string fields strictly
  for (const field of STRING_FIELDS) {
    const val = record[field];
    if (val !== undefined && val !== null && typeof val !== "string") {
      return {
        ok: false,
        error: `Invalid field type for "${field}": expected a string.`,
      };
    }
  }

  // Validate array fields strictly
  const skillsRes = checkStringArrayField(record, "skills");
  if (!skillsRes.ok) return skillsRes;

  const interestsKey = record.careerInterests !== undefined ? "careerInterests" : "interests";
  const interestsRes = checkStringArrayField(record, interestsKey);
  if (!interestsRes.ok) return interestsRes;

  const rolesKey = record.rolesAndCourses !== undefined ? "rolesAndCourses" : "preferredPaths";
  const rolesRes = checkStringArrayField(record, rolesKey);
  if (!rolesRes.ok) return rolesRes;

  const styleRes = checkStringArrayField(record, "workingStyle");
  if (!styleRes.ok) return styleRes;

  // Validate experienceLevel strictly
  const expCheck = normalizeExperienceLevel(record.experienceLevel);
  if (!expCheck.ok) {
    return {
      ok: false,
      error: `Invalid experienceLevel value. Allowed values are: "", "beginner", "exploring", "some_experience", or "experienced".`,
    };
  }

  const candidate = {
    fullName: typeof record.fullName === "string" ? record.fullName : "",
    education: typeof record.education === "string" ? record.education : "",
    skills: skillsRes.value,
    interests: interestsRes.value,
    goals:
      typeof record.careerGoals === "string"
        ? record.careerGoals
        : typeof record.goals === "string"
          ? record.goals
          : "",
    experience:
      typeof record.workExperience === "string"
        ? record.workExperience
        : typeof record.experience === "string"
          ? record.experience
          : "",
    projects: typeof record.projects === "string" ? record.projects : "",
    preferredPaths: rolesRes.value,
    workingStyle: styleRes.value,
    experienceLevel: expCheck.value,
  };

  const validated = profileDraftSchema.safeParse(candidate);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const path = firstIssue?.path.join(".") || "profile";
    return {
      ok: false,
      error: `Invalid value for "${path}": ${firstIssue?.message ?? "check length limits."}`,
    };
  }

  const d = validated.data;
  const detectedFields = [
    Boolean(d.education),
    d.skills.length > 0,
    d.interests.length > 0,
    Boolean(d.goals),
    Boolean(d.experience),
    Boolean(d.projects),
    d.preferredPaths.length > 0,
    d.workingStyle.length > 0,
    Boolean(d.experienceLevel),
  ].filter(Boolean).length;

  return {
    ok: true,
    data: d,
    detectedFields,
    ignoredKeys,
    invalidExperienceIgnored: false,
  };
}
