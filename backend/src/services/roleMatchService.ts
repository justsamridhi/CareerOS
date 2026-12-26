import { randomUUID } from "node:crypto";
import {
  FIT_TIER_THRESHOLDS,
  ROLE_MATCH_FALLBACK_WEIGHTS,
  ROLE_MATCH_WEIGHTS,
  SKILL_EVIDENCE_WEIGHTS,
  TRANSFERABLE_SKILL_CREDIT,
  UPLOAD_CONSTRAINTS,
  type SkillEvidenceSource,
} from "../config/roleMatchConfig.js";
import { AppError } from "../middleware/errorHandler.js";
import type { CareerExperienceLevel, CareerRoleDoc, CareerWorkMode } from "../models/CareerRole.js";
import {
  cosineSimilarity,
  embedCandidateQuery,
  ensureRoleEmbeddings,
} from "./sarvamEmbeddings.js";
import {
  canonicalizeSkill,
  evaluateSkillGroup,
  normalizeSkillList,
  type TransferableMatch,
} from "../utils/skillNormalization.js";

export type FitTier = "Strong Fit" | "Good Fit" | "Stretch / Adjacent Fit";
export type MatchCategory = "strong_match" | "transition" | "exploratory";

export type CandidateExperienceLevel =
  | "unknown"
  | "beginner"
  | "entry"
  | "mid"
  | "senior";

export interface SkillEvidenceInput {
  skill: string;
  source: SkillEvidenceSource;
  note?: string;
}

export interface CandidateMatchProfile {
  skills: string[];
  skillEvidence?: SkillEvidenceInput[];
  description?: string;
  experienceLevel: CandidateExperienceLevel;
  yearsExperience: number | null; // null = unknown (distinct from 0)
  education?: string;
  interests?: string[];
  preferredWorkMode?: CareerWorkMode | "any";
  preferredLocation?: string;
}

export interface MatchedSkillEvidence {
  skill: string;
  source: SkillEvidenceSource;
}

export interface RoleMatchResultItem {
  slug: string;
  title: string;
  industry: string;
  description: string;
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
  workMode?: CareerWorkMode;
  dayInLife: string;
  fitTier: FitTier;
  category: MatchCategory;
  interestAligned: boolean;
  oneLineReason: string;
  skillsYouBring: string[];
  skillEvidenceUsed: MatchedSkillEvidence[];
  transferableSkills: TransferableMatch[];
  importantGaps: string[];
  skillsToGrowInto: string[];
  experienceNote: string;
  nextStepHint: string;
  semanticMode: "embedding" | "deterministic_fallback";
}

export interface RoleMatchCategories {
  strongMatches: RoleMatchResultItem[];
  transitionOpportunities: RoleMatchResultItem[];
  exploratoryCareers: RoleMatchResultItem[];
}

export interface RoleMatchResponsePayload {
  ephemeralSessionId: string;
  candidateProfile: CandidateMatchProfile;
  results: RoleMatchResultItem[];
  categories: RoleMatchCategories;
  hasStrongMatches: boolean;
  embeddingUsed: boolean;
  notice: string | null;
}

export interface ResumeFileCheckInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Content?: string;
}

export function validateResumeUpload(file: ResumeFileCheckInput): {
  kind: "pdf" | "docx";
  buffer: Buffer;
} {
  const lowerName = file.fileName.trim().toLowerCase();
  const ext = lowerName.endsWith(".pdf")
    ? ".pdf"
    : lowerName.endsWith(".docx")
      ? ".docx"
      : null;

  if (!ext || !(UPLOAD_CONSTRAINTS.allowedExtensions as readonly string[]).includes(ext)) {
    throw new AppError(400, "UNSUPPORTED_FILE_TYPE", "Only PDF and DOCX files are supported.");
  }
  if (file.sizeBytes <= 0) {
    throw new AppError(400, "EMPTY_FILE", "The uploaded file is empty.");
  }
  if (file.sizeBytes > UPLOAD_CONSTRAINTS.maxBytes) {
    throw new AppError(413, "FILE_TOO_LARGE", "Resume file must be 5 MB or smaller.");
  }
  if (!(UPLOAD_CONSTRAINTS.allowedMimeTypes as readonly string[]).includes(file.mimeType)) {
    throw new AppError(
      400,
      "INVALID_MIME_TYPE",
      "The file MIME type does not match a supported PDF or DOCX document.",
    );
  }
  if (!file.base64Content) {
    throw new AppError(400, "CORRUPTED_FILE", "Uploaded file contents could not be read.");
  }

  const buffer = Buffer.from(file.base64Content, "base64");
  if (buffer.length === 0) {
    throw new AppError(400, "EMPTY_FILE", "The uploaded file is empty.");
  }
  if (buffer.length > UPLOAD_CONSTRAINTS.maxBytes) {
    throw new AppError(413, "FILE_TOO_LARGE", "Resume file must be 5 MB or smaller.");
  }

  if (ext === ".pdf") {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      throw new AppError(
        400,
        "INVALID_FILE_SIGNATURE",
        "This file does not have a valid PDF signature.",
      );
    }
    if (buffer.toString("latin1").includes("/Encrypt")) {
      throw new AppError(
        422,
        "PASSWORD_PROTECTED_PDF",
        "Password-protected PDFs cannot be processed. Please upload an unlocked copy or enter skills manually.",
      );
    }
    return { kind: "pdf", buffer };
  }

  if (
    buffer.length < 4 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    throw new AppError(
      400,
      "INVALID_FILE_SIGNATURE",
      "This file does not have a valid DOCX signature.",
    );
  }

  return { kind: "docx", buffer };
}

function levelRank(level: CareerExperienceLevel | CandidateExperienceLevel): number | null {
  switch (level) {
    case "beginner":
    case "entry":
      return 1;
    case "mid":
      return 2;
    case "senior":
      return 3;
    case "all":
      return 0;
    case "unknown":
    default:
      return null;
  }
}

export function evaluateExperienceCompatibility(
  candidateLevel: CandidateExperienceLevel,
  yearsExperience: number | null,
  roleLevel: CareerExperienceLevel,
  roleMinYears?: number | null,
): { score: number; note: string; majorMismatch: boolean } {
  if (roleLevel === "all") {
    return {
      score: 1,
      note: "This role is open across experience levels.",
      majorMismatch: false,
    };
  }

  if (candidateLevel === "unknown" && yearsExperience === null) {
    return {
      score: 0.65,
      note: "Experience level not specified; confirm your background to refine seniority fit.",
      majorMismatch: false,
    };
  }

  if (typeof roleMinYears === "number" && yearsExperience !== null) {
    if (yearsExperience >= roleMinYears) {
      return {
        score: 1,
        note: `Your listed experience (${yearsExperience} yr${yearsExperience === 1 ? "" : "s"}) meets the typical baseline.`,
        majorMismatch: false,
      };
    }
    if (roleMinYears - yearsExperience >= 2) {
      return {
        score: 0.25,
        note: `This role typically expects around ${roleMinYears}+ years of experience.`,
        majorMismatch: true,
      };
    }
    return {
      score: 0.6,
      note: `Slightly below the typical ${roleMinYears}+ years guideline; achievable as a stretch move.`,
      majorMismatch: false,
    };
  }

  const candRank = levelRank(candidateLevel);
  const targetRank = levelRank(roleLevel);
  if (candRank === null || targetRank === null || targetRank === 0) {
    return {
      score: 0.65,
      note: "Seniority alignment could not be determined from the supplied details.",
      majorMismatch: false,
    };
  }

  const gap = targetRank - candRank;
  if (gap <= 0) {
    return {
      score: 1,
      note: `Matches ${roleLevel}-level expectations based on your stated experience.`,
      majorMismatch: false,
    };
  }
  if (gap === 1) {
    return {
      score: 0.6,
      note: `A step up toward ${roleLevel}-level expectations.`,
      majorMismatch: false,
    };
  }
  return {
    score: 0.2,
    note: `Seniority stretch: this is typically a ${roleLevel}-level role.`,
    majorMismatch: true,
  };
}

/**
 * Builds canonical skill -> strongest evidence source map (backward compatible with plain skills[]).
 */
function buildEvidenceMap(
  skills: readonly string[],
  evidenceItems: readonly SkillEvidenceInput[] = [],
): Map<string, SkillEvidenceSource> {
  const map = new Map<string, SkillEvidenceSource>();

  for (const item of evidenceItems) {
    const key = canonicalizeSkill(item.skill).toLowerCase();
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || SKILL_EVIDENCE_WEIGHTS[item.source] > SKILL_EVIDENCE_WEIGHTS[prev]) {
      map.set(key, item.source);
    }
  }

  for (const raw of skills) {
    const key = canonicalizeSkill(raw).toLowerCase();
    if (!key || map.has(key)) continue;
    map.set(key, "declared");
  }

  return map;
}

function evidenceWeightedCoverage(
  exactMatches: readonly string[],
  transferableMatches: readonly TransferableMatch[],
  total: number,
  evidenceMap: ReadonlyMap<string, SkillEvidenceSource>,
): number {
  if (total === 0) return 0.5;
  let score = 0;

  for (const skill of exactMatches) {
    const source = evidenceMap.get(skill.toLowerCase()) ?? "declared";
    score += SKILL_EVIDENCE_WEIGHTS[source];
  }
  for (const t of transferableMatches) {
    const viaSource = evidenceMap.get(t.viaCandidateSkill.toLowerCase()) ?? "declared";
    score += TRANSFERABLE_SKILL_CREDIT * SKILL_EVIDENCE_WEIGHTS[viaSource];
  }

  return Math.max(0, Math.min(1, score / total));
}

function isInterestAligned(role: CareerRoleDoc, interests: readonly string[]): boolean {
  if (interests.length === 0) return false;
  const haystack = `${role.title} ${role.industry} ${role.description} ${role.typicalRoles.join(" ")}`.toLowerCase();

  return interests.some((interest) => {
    const tokens = interest
      .toLowerCase()
      .split(/[\s,/&-]+/)
      .filter((t) => t.length >= 3);
    return tokens.some((token) => haystack.includes(token));
  });
}

function buildNextStepHint(
  category: MatchCategory,
  missingGaps: readonly string[],
  roleTitle: string,
): string {
  if (missingGaps.length > 0) {
    const focus = missingGaps.slice(0, 2).join(" and ");
    if (category === "strong_match") {
      return `Strengthen ${focus} and try a ${roleTitle} task in Job Simulator.`;
    }
    if (category === "transition") {
      return `Build hands-on proof in ${focus} to bridge into ${roleTitle}.`;
    }
    return `Start exploring fundamentals in ${focus} before committing to ${roleTitle}.`;
  }
  return `Try a realistic ${roleTitle} task in Job Simulator to test day-to-day fit.`;
}

function buildOneLineReason(
  role: CareerRoleDoc,
  category: MatchCategory,
  exactCount: number,
  totalMustHave: number,
  transferableCount: number,
  interestAligned: boolean,
): string {
  if (category === "strong_match") {
    return `Strong Fit: ${exactCount} of ${totalMustHave} core skills supported by your profile for ${role.title}.`;
  }
  if (category === "transition") {
    if (transferableCount > 0) {
      return `Good Fit: ${transferableCount} transferable skill${transferableCount === 1 ? "" : "s"} bridge into ${role.title}.`;
    }
    return `Good Fit: Partial foundation for ${role.title} (${exactCount} of ${totalMustHave} core skills).`;
  }
  if (interestAligned) {
    return `Exploratory: Matches your stated interests, with limited demonstrated skill evidence yet.`;
  }
  return `Stretch / Adjacent Fit: Related option in ${role.industry} to explore with further skill-building.`;
}

export async function runRoleMatch(params: {
  candidate: CandidateMatchProfile;
  activeRoles: CareerRoleDoc[];
  useEmbeddings?: boolean;
}): Promise<RoleMatchResponsePayload> {
  const combinedSkills = [
    ...params.candidate.skills,
    ...(params.candidate.skillEvidence?.map((e) => e.skill) ?? []),
  ];
  const normalizedSkills = normalizeSkillList(combinedSkills);
  const evidenceMap = buildEvidenceMap(params.candidate.skills, params.candidate.skillEvidence);
  const interests = params.candidate.interests ?? [];

  const candidate: CandidateMatchProfile = {
    ...params.candidate,
    skills: normalizedSkills,
  };

  const eligibleRoles = params.activeRoles.filter((role) => {
    if (!role.isActive) return false;
    if (
      candidate.preferredWorkMode &&
      candidate.preferredWorkMode !== "any" &&
      role.workMode &&
      role.workMode !== "flexible" &&
      role.workMode !== candidate.preferredWorkMode
    ) {
      return false;
    }
    return true;
  });

  const pool =
    eligibleRoles.length > 0 ? eligibleRoles : params.activeRoles.filter((r) => r.isActive);

  let embeddingUsed = false;
  let candidateVector: number[] | null = null;
  let roleVectors = new Map<string, number[]>();

  // CRITICAL: Exclude `interests` from the capability embedding query so interests
  // can never override demonstrated skills in semantic similarity.
  if (params.useEmbeddings !== false && pool.length > 0) {
    const capabilityQuery = [
      normalizedSkills.join(", "),
      candidate.description ?? "",
      candidate.education ?? "",
    ]
      .filter(Boolean)
      .join(" | ");

    if (capabilityQuery) {
      const [candVec, cachedRoleVecs] = await Promise.all([
        embedCandidateQuery(capabilityQuery),
        ensureRoleEmbeddings(pool),
      ]);
      if (candVec && cachedRoleVecs.size > 0) {
        candidateVector = candVec;
        roleVectors = cachedRoleVecs;
        embeddingUsed = true;
      }
    }
  }

  const scored = pool.map((role) => {
    const mustHaveSource =
      role.mustHaveSkills && role.mustHaveSkills.length > 0
        ? role.mustHaveSkills
        : role.requiredSkills;
    const niceToHaveSource = role.niceToHaveSkills ?? [];

    const mustHaveEval = evaluateSkillGroup(normalizedSkills, mustHaveSource);
    const niceToHaveEval = evaluateSkillGroup(normalizedSkills, niceToHaveSource);

    const mustHaveCoverage = evidenceWeightedCoverage(
      mustHaveEval.exactMatches,
      mustHaveEval.transferableMatches,
      mustHaveSource.length,
      evidenceMap,
    );
    const niceToHaveCoverage =
      niceToHaveSource.length > 0
        ? evidenceWeightedCoverage(
            niceToHaveEval.exactMatches,
            niceToHaveEval.transferableMatches,
            niceToHaveSource.length,
            evidenceMap,
          )
        : mustHaveCoverage;

    const exp = evaluateExperienceCompatibility(
      candidate.experienceLevel,
      candidate.yearsExperience,
      role.experienceLevel,
      role.minYearsExperience,
    );

    const roleVec = roleVectors.get(role.slug);
    const semanticSim =
      embeddingUsed && candidateVector && roleVec
        ? cosineSimilarity(candidateVector, roleVec)
        : null;

    // Pure capability score — interests are NOT added here.
    const capabilityScore =
      semanticSim !== null
        ? semanticSim * ROLE_MATCH_WEIGHTS.semantic +
          mustHaveCoverage * ROLE_MATCH_WEIGHTS.mustHave +
          niceToHaveCoverage * ROLE_MATCH_WEIGHTS.niceToHave +
          exp.score * ROLE_MATCH_WEIGHTS.experience
        : mustHaveCoverage * ROLE_MATCH_FALLBACK_WEIGHTS.mustHave +
          niceToHaveCoverage * ROLE_MATCH_FALLBACK_WEIGHTS.niceToHave +
          exp.score * ROLE_MATCH_FALLBACK_WEIGHTS.experience;

    const interestAligned = isInterestAligned(role, interests);
    const missingCritical = mustHaveEval.missingSkills.length > mustHaveEval.exactMatches.length;

    let adjustedScore = capabilityScore;
    if (exp.majorMismatch) {
      adjustedScore = Math.min(adjustedScore, FIT_TIER_THRESHOLDS.goodFit - 0.01);
    }

    let category: MatchCategory = "exploratory";
    let fitTier: FitTier = "Stretch / Adjacent Fit";

    if (
      adjustedScore >= FIT_TIER_THRESHOLDS.strongFit &&
      !exp.majorMismatch &&
      !missingCritical &&
      mustHaveEval.exactMatches.length > 0
    ) {
      category = "strong_match";
      fitTier = "Strong Fit";
    } else if (
      adjustedScore >= FIT_TIER_THRESHOLDS.goodFit ||
      mustHaveEval.transferableMatches.length > 0
    ) {
      category = "transition";
      fitTier = "Good Fit";
    }

    const allExact = normalizeSkillList([
      ...mustHaveEval.exactMatches,
      ...niceToHaveEval.exactMatches,
    ]);
    const skillEvidenceUsed: MatchedSkillEvidence[] = allExact.map((skill) => ({
      skill,
      source: evidenceMap.get(skill.toLowerCase()) ?? "declared",
    }));
    const allTransferable = [
      ...mustHaveEval.transferableMatches,
      ...niceToHaveEval.transferableMatches,
    ];

    const item: RoleMatchResultItem = {
      slug: role.slug,
      title: role.title,
      industry: role.industry,
      description: role.description,
      experienceLevel: role.experienceLevel,
      workEnvironment: role.workEnvironment,
      workMode: role.workMode,
      dayInLife: role.dayInLife,
      fitTier,
      category,
      interestAligned,
      oneLineReason: buildOneLineReason(
        role,
        category,
        mustHaveEval.exactMatches.length,
        mustHaveSource.length,
        mustHaveEval.transferableMatches.length,
        interestAligned,
      ),
      skillsYouBring: allExact,
      skillEvidenceUsed,
      transferableSkills: allTransferable,
      importantGaps: mustHaveEval.missingSkills,
      skillsToGrowInto: niceToHaveEval.missingSkills,
      experienceNote: exp.note,
      nextStepHint: buildNextStepHint(category, mustHaveEval.missingSkills, role.title),
      semanticMode: semanticSim !== null ? "embedding" : "deterministic_fallback",
    };

    const categoryRank = category === "strong_match" ? 3 : category === "transition" ? 2 : 1;
    const interestTieBreak = interestAligned ? 0.05 : 0;

    return { item, score: adjustedScore + interestTieBreak, categoryRank };
  });

  scored.sort((a, b) => {
    if (b.categoryRank !== a.categoryRank) return b.categoryRank - a.categoryRank;
    if (b.score !== a.score) return b.score - a.score;
    return a.item.title.localeCompare(b.item.title);
  });

  const strongMatches = scored
    .filter((s) => s.item.category === "strong_match")
    .map((s) => s.item)
    .slice(0, 4);
  const transitionOpportunities = scored
    .filter((s) => s.item.category === "transition")
    .map((s) => s.item)
    .slice(0, 4);
  const exploratoryCareers = scored
    .filter((s) => s.item.category === "exploratory" && (s.item.interestAligned || normalizedSkills.length === 0))
    .map((s) => s.item)
    .slice(0, 4);

  // Deduplicated flat list preserved for backward compatibility
  const combined: RoleMatchResultItem[] = [
    ...strongMatches,
    ...transitionOpportunities,
    ...exploratoryCareers,
  ];
  const topResults = combined.length > 0 ? combined.slice(0, 8) : scored.slice(0, 4).map((s) => s.item);

  const hasStrongMatches = strongMatches.length > 0 || transitionOpportunities.length > 0;

  let notice: string | null = null;
  if (!embeddingUsed) {
    notice =
      "Semantic matching is temporarily unavailable; showing results using structured evidence-based skill and experience matching.";
  } else if (!hasStrongMatches) {
    notice =
      "No strong evidence-backed matches were found yet—showing exploratory or adjacent roles based on your interests and catalogue data.";
  }

  return {
    ephemeralSessionId: randomUUID(),
    candidateProfile: candidate,
    results: topResults,
    categories: {
      strongMatches,
      transitionOpportunities,
      exploratoryCareers,
    },
    hasStrongMatches,
    embeddingUsed,
    notice,
  };
}
