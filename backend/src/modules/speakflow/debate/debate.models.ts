import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../language/language.registry.js";
import type {
  DebateCategory,
  DebateMode,
  DebateParticipantRole,
  DebatePhase,
  DebateSeatSlot,
  DebateTeam,
  PhaseTimingConfig,
  RubricCriterionResult,
} from "./debate.types.js";

/* -------------------------------------------------------------------------- */
/* 1. Debate Sessions                                                         */
/* -------------------------------------------------------------------------- */
export interface IDebateSession {
  hostId: Types.ObjectId;
  mode: DebateMode;
  topicId: string | null;
  category: DebateCategory;
  motion: string;
  neutralBriefing: string;
  language: SupportedLanguageCode;
  status: "active" | "completed" | "cancelled";
  currentPhase: DebatePhase;
  currentTurnIndex: number;
  currentSeat: DebateSeatSlot | null;
  phaseStartedAt: Date | null;
  phaseEndsAt: Date | null;
  timings: PhaseTimingConfig;
  livekitRoomName: string;
  audienceLimit: number;
  votingClosedAt: Date | null;
  allSpeakerConsentGiven: boolean;
  moderatorAnnouncements: Array<{
    phase: DebatePhase;
    text: string;
    timestamp: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const debateSessionSchema = new Schema<IDebateSession>(
  {
    hostId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    mode: { type: String, enum: ["live_2v2", "ai_practice", "quick_3turn"], required: true },
    topicId: { type: String, default: null },
    category: {
      type: String,
      enum: [
        "technology_ai",
        "education",
        "career_workplace",
        "business",
        "ethics_society",
        "environment",
      ],
      default: "career_workplace",
    },
    motion: { type: String, required: true, trim: true, maxlength: 300 },
    neutralBriefing: { type: String, default: "", trim: true, maxlength: 800 },
    language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: "en-IN", required: true },
    status: { type: String, enum: ["active", "completed", "cancelled"], default: "active" },
    currentPhase: {
      type: String,
      enum: [
        "lobby",
        "preparation",
        "opening",
        "constructive",
        "cross_examination",
        "rebuttal",
        "closing",
        "voting",
        "evaluation",
        "completed",
      ],
      default: "lobby",
    },
    currentTurnIndex: { type: Number, default: 0, min: 0 },
    currentSeat: {
      type: String,
      enum: ["for-1", "for-2", "against-1", "against-2", null],
      default: null,
    },
    phaseStartedAt: { type: Date, default: null },
    phaseEndsAt: { type: Date, default: null },
    timings: { type: Schema.Types.Mixed, required: true },
    livekitRoomName: { type: String, required: true, unique: true },
    audienceLimit: { type: Number, default: 50, min: 1, max: 200 },
    votingClosedAt: { type: Date, default: null },
    allSpeakerConsentGiven: { type: Boolean, default: false },
    moderatorAnnouncements: {
      type: [
        {
          phase: String,
          text: String,
          timestamp: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
      _id: false,
    },
  },
  { collection: "debate_sessions", timestamps: true },
);

debateSessionSchema.index({ status: 1, mode: 1, createdAt: -1 });

export type DebateSessionDoc = HydratedDocument<IDebateSession>;
export const DebateSessionModel: Model<IDebateSession> = mongoose.models.DebateSession
  ? mongoose.model<IDebateSession>("DebateSession")
  : mongoose.model<IDebateSession>("DebateSession", debateSessionSchema);

/* -------------------------------------------------------------------------- */
/* 2. Debate Participants                                                     */
/* -------------------------------------------------------------------------- */
export interface IDebateParticipant {
  sessionId: Types.ObjectId;
  userId: Types.ObjectId | null;
  displayName: string;
  role: DebateParticipantRole;
  team: DebateTeam | null;
  seatSlot: DebateSeatSlot | null;
  isReady: boolean;
  transcriptionConsent: boolean;
  joinedAt: Date;
}

const debateParticipantSchema = new Schema<IDebateParticipant>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: "DebateSession", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    displayName: { type: String, required: true, trim: true, maxlength: 60 },
    role: {
      type: String,
      enum: ["debater", "audience", "ai_debater", "moderator"],
      required: true,
    },
    team: { type: String, enum: ["for", "against", null], default: null },
    seatSlot: {
      type: String,
      enum: ["for-1", "for-2", "against-1", "against-2", null],
      default: null,
    },
    isReady: { type: Boolean, default: false },
    transcriptionConsent: { type: Boolean, default: false },
    joinedAt: { type: Date, default: () => new Date() },
  },
  { collection: "debate_participants", timestamps: false },
);

debateParticipantSchema.index(
  { sessionId: 1, seatSlot: 1 },
  { unique: true, partialFilterExpression: { seatSlot: { $type: "string" } } },
);
debateParticipantSchema.index(
  { sessionId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } },
);

export const DebateParticipantModel: Model<IDebateParticipant> = mongoose.models
  .DebateParticipant
  ? mongoose.model<IDebateParticipant>("DebateParticipant")
  : mongoose.model<IDebateParticipant>("DebateParticipant", debateParticipantSchema);

/* -------------------------------------------------------------------------- */
/* 3. Debate Turns                                                            */
/* -------------------------------------------------------------------------- */
export interface IDebateTurn {
  sessionId: Types.ObjectId;
  participantId: Types.ObjectId;
  seatSlot: DebateSeatSlot;
  team: DebateTeam;
  speakerName: string;
  isAi: boolean;
  phase: DebatePhase;
  turnOrder: number;
  transcript: string;
  sourceLinks: string[];
  durationSeconds: number | null;
  startedAt: Date;
  endedAt: Date;
}

const debateTurnSchema = new Schema<IDebateTurn>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: "DebateSession", required: true, index: true },
    participantId: { type: Schema.Types.ObjectId, ref: "DebateParticipant", required: true },
    seatSlot: { type: String, enum: ["for-1", "for-2", "against-1", "against-2"], required: true },
    team: { type: String, enum: ["for", "against"], required: true },
    speakerName: { type: String, required: true, trim: true, maxlength: 60 },
    isAi: { type: Boolean, default: false },
    phase: { type: String, required: true },
    turnOrder: { type: Number, required: true, min: 0 },
    transcript: { type: String, required: true, trim: true, maxlength: 5000 },
    sourceLinks: { type: [String], default: [] },
    durationSeconds: { type: Number, default: null },
    startedAt: { type: Date, default: () => new Date() },
    endedAt: { type: Date, default: () => new Date() },
  },
  { collection: "debate_turns", timestamps: false },
);

debateTurnSchema.index({ sessionId: 1, turnOrder: 1 });

export const DebateTurnModel: Model<IDebateTurn> = mongoose.models.DebateTurn
  ? mongoose.model<IDebateTurn>("DebateTurn")
  : mongoose.model<IDebateTurn>("DebateTurn", debateTurnSchema);

/* -------------------------------------------------------------------------- */
/* 4. Private Preparation Notes (never exposed to opponents or audience)      */
/* -------------------------------------------------------------------------- */
export interface IDebatePreparation {
  sessionId: Types.ObjectId;
  userId: Types.ObjectId;
  centralClaim: string;
  supportingReasoning: string;
  evidenceNotes: string;
  sourceLinks: string[];
  predictedOpposingArguments: string;
  plannedCounterarguments: string;
  updatedAt: Date;
}

const debatePreparationSchema = new Schema<IDebatePreparation>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: "DebateSession", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    centralClaim: { type: String, default: "", maxlength: 1000 },
    supportingReasoning: { type: String, default: "", maxlength: 1500 },
    evidenceNotes: { type: String, default: "", maxlength: 1500 },
    sourceLinks: { type: [String], default: [] },
    predictedOpposingArguments: { type: String, default: "", maxlength: 1500 },
    plannedCounterarguments: { type: String, default: "", maxlength: 1500 },
  },
  { collection: "debate_preparations", timestamps: { createdAt: false, updatedAt: true } },
);

debatePreparationSchema.index({ sessionId: 1, userId: 1 }, { unique: true });

export const DebatePreparationModel: Model<IDebatePreparation> = mongoose.models
  .DebatePreparation
  ? mongoose.model<IDebatePreparation>("DebatePreparation")
  : mongoose.model<IDebatePreparation>("DebatePreparation", debatePreparationSchema);

/* -------------------------------------------------------------------------- */
/* 5. Anonymous Audience Votes (HMAC-derived voter key, never raw userId)     */
/* -------------------------------------------------------------------------- */
export interface IDebateVote {
  sessionId: Types.ObjectId;
  pollType: "pre_poll" | "final_winner";
  voterKeyHash: string;
  choice: "for" | "against" | "undecided";
  bestSpeakerSeat: DebateSeatSlot | null;
  submittedAt: Date;
}

const debateVoteSchema = new Schema<IDebateVote>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: "DebateSession", required: true, index: true },
    pollType: { type: String, enum: ["pre_poll", "final_winner"], required: true },
    voterKeyHash: { type: String, required: true, maxlength: 64 },
    choice: { type: String, enum: ["for", "against", "undecided"], required: true },
    bestSpeakerSeat: {
      type: String,
      enum: ["for-1", "for-2", "against-1", "against-2", null],
      default: null,
    },
    submittedAt: { type: Date, default: () => new Date() },
  },
  { collection: "debate_votes", timestamps: false },
);

debateVoteSchema.index({ sessionId: 1, pollType: 1, voterKeyHash: 1 }, { unique: true });

export const DebateVoteModel: Model<IDebateVote> = mongoose.models.DebateVote
  ? mongoose.model<IDebateVote>("DebateVote")
  : mongoose.model<IDebateVote>("DebateVote", debateVoteSchema);

/* -------------------------------------------------------------------------- */
/* 6. Post-Debate Reports (deterministic weighted rubric scores)              */
/* -------------------------------------------------------------------------- */
export interface IDebateReport {
  sessionId: Types.ObjectId;
  rubricVersion: string;
  coverageStatus: "complete" | "partial";
  coverageNote: string;
  individualEvaluations: Array<{
    userId: string | null;
    seatSlot: DebateSeatSlot;
    team: DebateTeam;
    speakerName: string;
    totalScore: number; // 0..100 computed deterministically on backend
    criteria: RubricCriterionResult[];
    strongestArgument: string;
    weakestArgument: string;
    recommendedDrill: string;
    deliveryMetrics: {
      wordCount: number;
      paceWpm: number | null;
      fillerWordCount: number | null;
    };
  }>;
  teamEvaluation: {
    forTeam: {
      coordination: string;
      consistency: string;
      rebuttalCoordination: string;
    };
    againstTeam: {
      coordination: string;
      consistency: string;
      rebuttalCoordination: string;
    };
  };
  missedOpportunity: string;
  suggestedNextTopic: string;
  createdAt: Date;
}

const debateReportSchema = new Schema<IDebateReport>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: "DebateSession", required: true, unique: true },
    rubricVersion: { type: String, required: true },
    coverageStatus: { type: String, enum: ["complete", "partial"], required: true },
    coverageNote: { type: String, default: "" },
    individualEvaluations: { type: Schema.Types.Mixed, default: [] },
    teamEvaluation: { type: Schema.Types.Mixed, required: true },
    missedOpportunity: { type: String, default: "" },
    suggestedNextTopic: { type: String, default: "" },
  },
  { collection: "debate_reports", timestamps: { createdAt: true, updatedAt: false } },
);

export const DebateReportModel: Model<IDebateReport> = mongoose.models.DebateReport
  ? mongoose.model<IDebateReport>("DebateReport")
  : mongoose.model<IDebateReport>("DebateReport", debateReportSchema);

