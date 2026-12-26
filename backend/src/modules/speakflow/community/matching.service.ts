import type { SupportedLanguageCode } from "../language/language.registry.js";
import {
  DEFAULT_MATCH_WEIGHTS,
  type AvailabilitySlot,
  type MatchWeights,
  type PracticeFormat,
  type ProficiencyLevel,
} from "./community.types.js";

const PROFICIENCY_RANK: Record<ProficiencyLevel, number> = {
  beginner: 1,
  elementary: 2,
  intermediate: 3,
  upper_intermediate: 4,
  advanced: 5,
  native: 6,
};

export interface MatchableProfile {
  profileId: string;
  userId: string;
  languagesSpoken: SupportedLanguageCode[];
  languagesLearning: SupportedLanguageCode[];
  proficiencyByLanguage: Record<string, ProficiencyLevel>;
  interests: string[];
  learningGoals: string[];
  availability: AvailabilitySlot[];
  timezone: string;
  preferredFormats: PracticeFormat[];
  isDiscoverable: boolean;
  lastMatchedAt: Date | null;
}

export interface MatchEvaluation {
  candidate: MatchableProfile;
  matchType: "reciprocal" | "one_way";
  score: number; // 0..100 integer
  reasons: string[];
  sharedInterests: string[];
  breakdown: Record<keyof MatchWeights, number>;
}

function overlaps(a: AvailabilitySlot, b: AvailabilitySlot): number {
  if (a.day !== b.day) return 0;
  const start = Math.max(a.startHour, b.startHour);
  const end = Math.min(a.endHour, b.endHour);
  return Math.max(0, end - start);
}

function computeAvailabilityScore(a: AvailabilitySlot[], b: AvailabilitySlot[]): number {
  if (a.length === 0 || b.length === 0) return 0.35; // neutral when unspecified
  let overlapHours = 0;
  for (const sa of a) {
    for (const sb of b) {
      overlapHours += overlaps(sa, sb);
    }
  }
  return Math.min(1, overlapHours / 4);
}

function computeArrayOverlap(a: string[], b: string[]): { ratio: number; shared: string[] } {
  const normA = new Set(a.map((x) => x.trim().toLowerCase()).filter(Boolean));
  if (normA.size === 0 || b.length === 0) return { ratio: 0, shared: [] };
  const shared: string[] = [];
  for (const item of b) {
    const key = item.trim().toLowerCase();
    if (normA.has(key) && !shared.some((s) => s.toLowerCase() === key)) {
      shared.push(item);
    }
  }
  return { ratio: Math.min(1, shared.length / Math.max(1, Math.min(normA.size, b.length))), shared };
}

function computeProficiencySuitability(
  teacher: MatchableProfile,
  learner: MatchableProfile,
  lang: SupportedLanguageCode,
): number {
  const tRank = PROFICIENCY_RANK[teacher.proficiencyByLanguage[lang] ?? "intermediate"];
  const lRank = PROFICIENCY_RANK[learner.proficiencyByLanguage[lang] ?? "beginner"];
  const gap = tRank - lRank;
  if (gap >= 1 && gap <= 4) return 1;
  if (gap === 0 && tRank >= 3) return 0.65;
  if (gap > 4) return 0.8;
  return 0.25;
}

/**
 * Pure, deterministic two-stage partner matching engine.
 * Independent of MongoDB and UI so it can be thoroughly unit-tested and tuned.
 */
export function rankLanguagePartners(params: {
  me: MatchableProfile;
  candidates: MatchableProfile[];
  blockedUserIds: Set<string>;
  existingConnectionUserIds?: Set<string>;
  weights?: MatchWeights;
  now?: Date;
}): MatchEvaluation[] {
  const weights = params.weights ?? DEFAULT_MATCH_WEIGHTS;
  const now = params.now ?? new Date();
  const me = params.me;

  const reciprocal: MatchEvaluation[] = [];
  const oneWay: MatchEvaluation[] = [];

  for (const candidate of params.candidates) {
    // Stage 1 — Eligibility filtering
    if (candidate.userId === me.userId) continue;
    if (!candidate.isDiscoverable) continue;
    if (params.blockedUserIds.has(candidate.userId)) continue;

    const myLearnCandidateSpeaks = me.languagesLearning.filter((l) =>
      candidate.languagesSpoken.includes(l),
    );
    const candidateLearnISpeak = candidate.languagesLearning.filter((l) =>
      me.languagesSpoken.includes(l),
    );

    const isReciprocal = myLearnCandidateSpeaks.length > 0 && candidateLearnISpeak.length > 0;
    const isOneWay = !isReciprocal && myLearnCandidateSpeaks.length > 0;
    if (!isReciprocal && !isOneWay) continue;

    const formatOverlap = candidate.preferredFormats.some((f) => me.preferredFormats.includes(f));
    if (me.preferredFormats.length > 0 && candidate.preferredFormats.length > 0 && !formatOverlap) {
      continue;
    }

    // Stage 2 — Compatibility ranking
    const reciprocalLanguage = isReciprocal ? 1 : 0.4;

    const profScores: number[] = [];
    for (const lang of myLearnCandidateSpeaks) {
      profScores.push(computeProficiencySuitability(candidate, me, lang));
    }
    for (const lang of candidateLearnISpeak) {
      profScores.push(computeProficiencySuitability(me, candidate, lang));
    }
    const proficiency =
      profScores.length > 0
        ? profScores.reduce((sum, n) => sum + n, 0) / profScores.length
        : 0.3;

    const availability = computeAvailabilityScore(me.availability, candidate.availability);
    const interestMatch = computeArrayOverlap(me.interests, candidate.interests);
    const goalMatch = computeArrayOverlap(me.learningGoals, candidate.learningGoals);

    const timezone =
      me.timezone && candidate.timezone && me.timezone.toLowerCase() === candidate.timezone.toLowerCase()
        ? 1
        : 0.4;

    // Waiting time fairness: boost partners who haven't been matched recently
    let fairnessWaitTime = 1;
    if (candidate.lastMatchedAt) {
      const hoursSince = Math.max(0, (now.getTime() - candidate.lastMatchedAt.getTime()) / 3_600_000);
      fairnessWaitTime = Math.min(1, hoursSince / (24 * 7));
    }

    const breakdown: Record<keyof MatchWeights, number> = {
      reciprocalLanguage,
      proficiency,
      availability,
      sharedInterests: interestMatch.ratio,
      timezone,
      learningGoals: goalMatch.ratio,
      fairnessWaitTime,
    };

    const weightedSum =
      breakdown.reciprocalLanguage * weights.reciprocalLanguage +
      breakdown.proficiency * weights.proficiency +
      breakdown.availability * weights.availability +
      breakdown.sharedInterests * weights.sharedInterests +
      breakdown.timezone * weights.timezone +
      breakdown.learningGoals * weights.learningGoals +
      breakdown.fairnessWaitTime * weights.fairnessWaitTime;

    const score = Math.round(Math.max(0, Math.min(1, weightedSum)) * 100);

    // Human-readable compatibility reasons (no fake precision)
    const reasons: string[] = [];
    if (isReciprocal) {
      reasons.push("Both want to practise each other's languages");
    } else {
      reasons.push("One-way practice partner for a language you are learning");
    }
    if (availability >= 0.5 && me.availability.length > 0 && candidate.availability.length > 0) {
      reasons.push("Compatible availability");
    }
    if (interestMatch.shared.length > 0) {
      reasons.push(`Shared interest in ${interestMatch.shared[0]}`);
    }
    if (formatOverlap) {
      reasons.push("Similar preferred conversation format");
    }

    const evaluation: MatchEvaluation = {
      candidate,
      matchType: isReciprocal ? "reciprocal" : "one_way",
      score,
      reasons,
      sharedInterests: interestMatch.shared,
      breakdown,
    };

    if (isReciprocal) {
      reciprocal.push(evaluation);
    } else {
      oneWay.push(evaluation);
    }
  }

  reciprocal.sort((a, b) => b.score - a.score);
  oneWay.sort((a, b) => b.score - a.score);

  // Reciprocal matches strictly precede one-way partners.
  return [...reciprocal, ...oneWay];
}

