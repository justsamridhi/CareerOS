import type { SupportedLanguageCode } from "../language/language.registry.js";

export type DebateMode = "live_2v2" | "ai_practice" | "quick_3turn";
export type DebateTeam = "for" | "against";
export type DebateParticipantRole = "debater" | "audience" | "ai_debater" | "moderator";
export type DebateSeatSlot = "for-1" | "for-2" | "against-1" | "against-2";

export type DebatePhase =
  | "lobby"
  | "preparation"
  | "opening"
  | "constructive"
  | "cross_examination"
  | "rebuttal"
  | "closing"
  | "voting"
  | "evaluation"
  | "completed";

export type DebateCategory =
  | "technology_ai"
  | "education"
  | "career_workplace"
  | "business"
  | "ethics_society"
  | "environment";

export interface DebateTopicTemplate {
  id: string;
  category: DebateCategory;
  categoryLabel: string;
  motion: string;
  neutralBriefing: string;
  suggestedAnglesFor: string[];
  suggestedAnglesAgainst: string[];
}

export interface PhaseTimingConfig {
  preparation: number;
  opening: number;
  constructive: number;
  cross_examination: number;
  rebuttal: number;
  closing: number;
  voting: number;
}

export interface IndividualRubricCriterion {
  key:
    | "argument_construction"
    | "evidence_reasoning"
    | "rebuttal_responsiveness"
    | "logical_consistency"
    | "clarity_organisation"
    | "respectful_engagement";
  label: string;
  weight: number;
}

export const DEBATE_RUBRIC_VERSION = "careeros-debate-rubric-v1";

/**
 * 100-point weighted individual rubric. Each criterion is scored 0..5 by the AI evaluator
 * and deterministically converted to a weighted score on the backend.
 */
export const INDIVIDUAL_RUBRIC_CRITERIA: readonly IndividualRubricCriterion[] = [
  { key: "argument_construction", label: "Argument construction and claim development", weight: 25 },
  { key: "evidence_reasoning", label: "Evidence and supporting reasoning", weight: 20 },
  { key: "rebuttal_responsiveness", label: "Rebuttal and responsiveness", weight: 20 },
  { key: "logical_consistency", label: "Logical consistency", weight: 15 },
  { key: "clarity_organisation", label: "Clarity and organisation", weight: 10 },
  { key: "respectful_engagement", label: "Respectful engagement and listening", weight: 10 },
] as const;

export interface RubricCriterionResult {
  key: IndividualRubricCriterion["key"];
  label: string;
  weight: number;
  rawScore: number; // 0..5
  weightedPoints: number; // computed deterministically on backend
  explanation: string;
  evidenceQuote: string | null; // verified verbatim or null if unsupported
  strength: string;
  weakness: string;
  improvementSuggestion: string;
  strengthenedExample: string;
}

