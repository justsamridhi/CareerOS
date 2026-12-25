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
  interests: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  goals: z.string().trim().max(600).default(""),
  experience: z.string().trim().max(1000).default(""),
  projects: z.string().trim().max(1000).default(""),
  preferredPaths: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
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

const DATA_QUALITY_RULES = `Data quality rules:
1. Normalize casing and phrasing (for example, "bba" -> "BBA").
2. Remove duplicate skills, interests, and roles.
3. Keep array items concise.
4. Preserve my actual meaning without exaggerating.
5. Leave unknown values empty ("" or []).
6. Never convert an interest into professional experience.
7. Never describe a course as a completed qualification unless confirmed.
8. Never invent project outcomes, metrics, internships, or achievements.
9. Exclude passwords, phone numbers, addresses, emails, and other sensitive identifiers.
10. Return valid JSON only (no Markdown, no code fences, no extra prose) once you are ready.`;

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

export function buildPersonalizedAiPrompt(
  context?: Partial<PromptContext>,
  mode: AiPromptMode = "existing_context",
): string {
  const knownLines: string[] = [];
  if (context?.careerInterests?.length) {
    knownLines.push(`- careerInterests: ${context.careerInterests.join(", ")}`);
  }
  if (context?.rolesAndCourses?.length) {
    knownLines.push(`- rolesAndCourses: ${context.rolesAndCourses.join(", ")}`);
  }
  if (context?.education?.trim()) {
    knownLines.push(`- education: ${context.education.trim()}`);
  }
  if (context?.experienceLevel) {
    knownLines.push(`- experienceLevel: ${context.experienceLevel}`);
  }
  if (context?.skills?.length) {
    knownLines.push(`- skills: ${context.skills.join(", ")}`);
  }
  if (context?.projects?.trim()) {
    knownLines.push(`- projects: ${context.projects.trim()}`);
  }
  if (context?.workExperience?.trim()) {
    knownLines.push(`- workExperience: ${context.workExperience.trim()}`);
  }
  if (context?.workingStyle?.length) {
    knownLines.push(`- workingStyle: ${context.workingStyle.join(", ")}`);
  }
  if (context?.primaryGoal?.trim()) {
    knownLines.push(`- careerGoals: ${context.primaryGoal.trim()}`);
  }

  const contextBlock =
    knownLines.length > 0
      ? `\nInformation I already entered in CareerOS (preserve and do not contradict or repeat questions about these):\n${knownLines.join("\n")}\n`
      : "\nI have not entered any details in CareerOS yet.\n";

  const modeInstructions =
    mode === "interview"
      ? `Your task:
- Help me build my CareerOS profile by asking up to 3 concise, relevant questions — ONE question at a time.
- Focus on missing details across education, skills, projects, work experience, and career goals.
- Accept informal answers, short phrases, or rough brain-dumps.
- Do not ask again for information I already entered below.
- Only AFTER I answer your questions, output the final JSON matching the schema below.`
      : `Your task:
- Build my CareerOS profile using factual information from our previous conversations and available memory (ONLY if you have access to them), plus any resume, notes, or details I share next.
- Do not assume you have access to memory or history if you do not.
- Combine new factual details with the CareerOS information below without duplication.
- If a detail is unavailable or unconfirmed, leave it empty rather than inventing it.`;

  return `Help organize my CareerOS profile.
${modeInstructions}
${contextBlock}
${DATA_QUALITY_RULES}

Field guide:
- education: Degree, qualification, or current studies.
- skills: Specific technical and soft skills.
- projects: Genuine projects and practical work.
- workExperience: Actual internships, employment, volunteering, or leadership.
- careerGoals: Career direction and desired outcomes.
- careerInterests: Broad industries and fields of interest.
- rolesAndCourses: Specific job roles, courses, and learning paths.
- workingStyle: Preferred work environment and collaboration style.
- experienceLevel: ONLY one of "", "beginner", "exploring", "some_experience", "experienced".

Output JSON schema:
${SCHEMA_TEMPLATE}`;
}

export const AI_ONBOARDING_PROMPT = buildPersonalizedAiPrompt(undefined, "existing_context");

const MAX_IMPORT_LENGTH = 15000;

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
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

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return dedupeStrings(value.filter((item): item is string => typeof item === "string"));
  }
  if (typeof value === "string") {
    return dedupeStrings(value.split(","));
  }
  return [];
}

function normalizeExperienceLevel(
  value: unknown,
): "" | "beginner" | "exploring" | "some_experience" | "experienced" {
  if (typeof value !== "string") return "";
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (
    normalized === "beginner" ||
    normalized === "exploring" ||
    normalized === "some_experience" ||
    normalized === "experienced"
  ) {
    return normalized;
  }
  return "";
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

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(extractJsonBlock(raw));
  } catch {
    return {
      ok: false,
      error:
        "Could not read valid JSON. Paste only the JSON object returned by your assistant, or edit manually.",
    };
  }

  if (!parsedUnknown || typeof parsedUnknown !== "object" || Array.isArray(parsedUnknown)) {
    return {
      ok: false,
      error: "Expected a JSON object with profile fields (not a list or plain text).",
    };
  }

  const record = parsedUnknown as Record<string, unknown>;
  const allowedKeys = new Set([
    "fullName",
    "education",
    "skills",
    "interests",
    "careerInterests",
    "goals",
    "careerGoals",
    "experience",
    "workExperience",
    "projects",
    "preferredPaths",
    "rolesAndCourses",
    "workingStyle",
    "experienceLevel",
  ]);
  const ignoredKeys = Object.keys(record).filter((k) => !allowedKeys.has(k));

  const rawExp = record.experienceLevel;
  const normalizedExp = normalizeExperienceLevel(rawExp);
  const invalidExperienceIgnored =
    typeof rawExp === "string" && rawExp.trim() !== "" && normalizedExp === "";

  const candidate = {
    fullName: typeof record.fullName === "string" ? record.fullName : "",
    education: typeof record.education === "string" ? record.education : "",
    skills: toStringArray(record.skills),
    interests: toStringArray(record.careerInterests ?? record.interests),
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
    preferredPaths: toStringArray(record.rolesAndCourses ?? record.preferredPaths),
    workingStyle: toStringArray(record.workingStyle),
    experienceLevel: normalizedExp,
  };

  const validated = profileDraftSchema.safeParse(candidate);
  if (!validated.success) {
    return {
      ok: false,
      error: "Some fields exceeded length limits or had invalid formats. Review and try again.",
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
    invalidExperienceIgnored,
  };
}
