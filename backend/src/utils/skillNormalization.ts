/**
 * Skill alias normalization and transferable-skill relationship mapping.
 * Keep this module editable and thoroughly tested.
 * Transferable skills receive partial credit and are NEVER marked as exact mastery.
 */

export const SKILL_ALIASES: Readonly<Record<string, string>> = {
  reactjs: "React",
  "react.js": "React",
  react: "React",
  nodejs: "Node.js",
  "node.js": "Node.js",
  node: "Node.js",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  vuejs: "Vue.js",
  "vue.js": "Vue.js",
  vue: "Vue.js",
  angularjs: "Angular",
  angular: "Angular",
  py: "Python",
  python3: "Python",
  python: "Python",
  "rest api": "REST APIs",
  "rest apis": "REST APIs",
  restful: "REST APIs",
  mongo: "MongoDB",
  mongodb: "MongoDB",
  mysql: "MySQL",
  sql: "SQL",
  css3: "CSS",
  css: "CSS",
  html5: "HTML",
  html: "HTML",
  "git/github": "Git",
  github: "Git",
  git: "Git",
  "automated testing": "Testing",
  "unit testing": "Testing",
  vitest: "Testing",
  jest: "Testing",
  testing: "Testing",
  "data structure": "Data Structures",
  "data structures": "Data Structures",
  dsa: "Data Structures",
  "ms excel": "Excel",
  excel: "Excel",
  spreadsheets: "Excel",
};

/**
 * Map from canonical target skill → list of related candidate skills that transfer partially.
 */
export const TRANSFERABLE_SKILL_MAP: Readonly<Record<string, readonly string[]>> = {
  React: ["Vue.js", "Angular", "JavaScript", "HTML"],
  "Vue.js": ["React", "Angular", "JavaScript"],
  PostgreSQL: ["MySQL", "SQL"],
  MySQL: ["PostgreSQL", "SQL"],
  SQL: ["PostgreSQL", "MySQL"],
  TypeScript: ["JavaScript"],
  JavaScript: ["TypeScript"],
  MongoDB: ["SQL", "PostgreSQL"],
  "Node.js": ["JavaScript", "TypeScript", "REST APIs"],
  "REST APIs": ["Node.js", "Python"],
  "Data Structures": ["Python", "JavaScript", "TypeScript"],
  Testing: ["TypeScript", "JavaScript", "Python"],
};

export function normalizeSkillKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function canonicalizeSkill(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const key = cleaned.toLowerCase();
  return SKILL_ALIASES[key] ?? cleaned;
}

/**
 * Deduplicate and canonicalize a list of skills without losing original casing for unknown skills.
 */
export function normalizeSkillList(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const canonical = canonicalizeSkill(raw);
    const key = canonical.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(canonical);
  }
  return result;
}

export interface TransferableMatch {
  targetSkill: string;
  viaCandidateSkill: string;
}

export interface StructuredSkillBreakdown {
  exactMatches: string[];
  transferableMatches: TransferableMatch[];
  missingSkills: string[];
}

export function evaluateSkillGroup(
  candidateSkills: readonly string[],
  roleSkills: readonly string[],
): StructuredSkillBreakdown {
  const normalizedCandidate = normalizeSkillList(candidateSkills);
  const candidateByKey = new Map(normalizedCandidate.map((s) => [s.toLowerCase(), s]));
  const normalizedRole = normalizeSkillList(roleSkills);

  const exactMatches: string[] = [];
  const transferableMatches: TransferableMatch[] = [];
  const missingSkills: string[] = [];

  for (const target of normalizedRole) {
    const targetKey = target.toLowerCase();
    if (candidateByKey.has(targetKey)) {
      exactMatches.push(target);
      continue;
    }

    const relatedCandidates = TRANSFERABLE_SKILL_MAP[target] ?? [];
    const matchedVia = relatedCandidates.find((rel) => candidateByKey.has(rel.toLowerCase()));
    if (matchedVia) {
      transferableMatches.push({
        targetSkill: target,
        viaCandidateSkill: candidateByKey.get(matchedVia.toLowerCase()) ?? matchedVia,
      });
    } else {
      missingSkills.push(target);
    }
  }

  return {
    exactMatches,
    transferableMatches,
    missingSkills,
  };
}

