import { canonicalizeSkill, normalizeSkillKey } from "./skillNormalization.js";

/**
 * Deterministic, alias-aware, case- and whitespace-insensitive skill matching.
 * Unified onto skillNormalization.ts so all CareerOS endpoints share one canonicalizer.
 * Never ask the AI model to compute readiness counts or scores.
 */
export function normalizeSkill(raw: string): string {
  return normalizeSkillKey(canonicalizeSkill(raw));
}

export interface SkillMatchResult {
  youListSkills: string[];
  toBuildSkills: string[];
  matchedCount: number;
  totalSkills: number;
}

export function computeSkillMatch(
  userSkills: readonly string[],
  requiredSkills: readonly string[],
): SkillMatchResult {
  const userSet = new Set(
    userSkills.map((skill) => normalizeSkill(skill)).filter((s) => s.length > 0),
  );

  const seenRequired = new Set<string>();
  const youListSkills: string[] = [];
  const toBuildSkills: string[] = [];

  for (const rawSkill of requiredSkills) {
    const canonical = canonicalizeSkill(rawSkill);
    const norm = normalizeSkillKey(canonical);
    if (!norm || seenRequired.has(norm)) continue;
    seenRequired.add(norm);

    if (userSet.has(norm)) {
      youListSkills.push(canonical);
    } else {
      toBuildSkills.push(canonical);
    }
  }

  return {
    youListSkills,
    toBuildSkills,
    matchedCount: youListSkills.length,
    totalSkills: youListSkills.length + toBuildSkills.length,
  };
}
