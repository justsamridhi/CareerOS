/**
 * Central, documented configuration for the CareerOS Role Match v2 engine.
 * Adjust weights, evidence provenance factors, and category thresholds here.
 */

export type SkillEvidenceSource =
  | "resume"
  | "project"
  | "certification"
  | "education"
  | "declared";

/**
 * Provenance multiplier applied when scoring skill compatibility.
 * Demonstrated evidence (resume/project) carries more weight than self-declared skills.
 * Interests are NEVER included in this table — interest is not proof of capability.
 */
export const SKILL_EVIDENCE_WEIGHTS: Readonly<Record<SkillEvidenceSource, number>> = {
  resume: 1.0,
  project: 1.0,
  certification: 0.95,
  education: 0.85,
  declared: 0.75,
};

/**
 * Hybrid capability weights (when embeddings are available).
 * Must-have skills hold the highest weight so semantic similarity alone cannot
 * promote an unbacked role into Strong Career Matches.
 */
export const ROLE_MATCH_WEIGHTS = {
  semantic: 0.35,
  mustHave: 0.4,
  niceToHave: 0.15,
  experience: 0.1,
} as const;

/**
 * Deterministic capability weights (when embeddings are unavailable).
 */
export const ROLE_MATCH_FALLBACK_WEIGHTS = {
  mustHave: 0.65,
  niceToHave: 0.2,
  experience: 0.15,
} as const;

/**
 * Transparent category thresholds applied after seniority & critical-gap guardrails.
 */
export const FIT_TIER_THRESHOLDS = {
  strongFit: 0.68,
  goodFit: 0.38,
} as const;

export const TRANSFERABLE_SKILL_CREDIT = 0.5;

export const UPLOAD_CONSTRAINTS = {
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedExtensions: [".pdf", ".docx"] as const,
  allowedMimeTypes: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ] as const,
} as const;
