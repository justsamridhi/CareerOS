import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import type {
  SoftSkillCategory,
  SoftSkillDifficulty,
} from "./scenarios/scenario.data.js";

/* ---------------- Scenario ---------------- */
export interface ISoftSkillScenario {
  slug: string;
  title: string;
  category: SoftSkillCategory;
  description: string;
  context: string;
  userRole: string;
  aiCharacter: {
    name: string;
    role: string;
    personaInstructions: string;
  };
  objective: string;
  difficulty: SoftSkillDifficulty;
  skillsEvaluated: string[];
  evaluationRubric: Array<{ name: string; weight: number }>;
  completionConditions: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const scenarioSchema = new Schema<ISoftSkillScenario>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "leadership",
        "negotiation",
        "sales",
        "interview",
        "public_speaking",
        "conflict_resolution",
      ],
      required: true,
    },
    description: { type: String, required: true },
    context: { type: String, required: true },
    userRole: { type: String, required: true },
    aiCharacter: {
      name: { type: String, required: true },
      role: { type: String, required: true },
      personaInstructions: { type: String, required: true },
    },
    objective: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      required: true,
    },
    skillsEvaluated: { type: [String], default: [] },
    evaluationRubric: {
      type: [{ name: String, weight: Number }],
      default: [],
    },
    completionConditions: { type: String, required: true },
    active: { type: Boolean, default: true, required: true },
  },
  { collection: "softskill_scenarios", timestamps: true },
);

export type SoftSkillScenarioDoc = HydratedDocument<ISoftSkillScenario>;
export const SoftSkillScenarioModel: Model<ISoftSkillScenario> = mongoose.models.SoftSkillScenario
  ? mongoose.model<ISoftSkillScenario>("SoftSkillScenario")
  : mongoose.model<ISoftSkillScenario>("SoftSkillScenario", scenarioSchema);

/* ---------------- Simulation Session ---------------- */
export type SimulationStatus = "active" | "completed" | "abandoned";
export type ConversationMode = "text" | "voice";

export interface ISimulationSession {
  userId: Types.ObjectId;
  scenarioId: Types.ObjectId;
  scenarioSlug: string;
  scenarioTitle: string;
  status: SimulationStatus;
  startedAt: Date;
  completedAt: Date | null;
  durationSec: number;
  conversationMode: ConversationMode;
  practiceLanguage?: string;
  languageCode?: string;
  inputScript?: "native" | "roman" | "codemix";
  outputScript?: "native" | "roman" | "codemix";
  transcriptionMode?: "transcribe" | "verbatim" | "translit" | "codemix" | "translate";
  translationEnabled?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISimulationSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scenarioId: {
      type: Schema.Types.ObjectId,
      ref: "SoftSkillScenario",
      required: true,
    },
    scenarioSlug: { type: String, required: true },
    scenarioTitle: { type: String, required: true },
    status: {
      type: String,
      enum: ["active", "completed", "abandoned"],
      default: "active",
      required: true,
    },
    startedAt: { type: Date, default: () => new Date(), required: true },
    completedAt: { type: Date, default: null },
    durationSec: { type: Number, default: 0, min: 0 },
    conversationMode: { type: String, enum: ["text", "voice"], default: "text", required: true },
    practiceLanguage: { type: String, default: "English" },
    languageCode: { type: String, default: "en-IN" },
    inputScript: { type: String, enum: ["native", "roman", "codemix"], default: "native" },
    outputScript: { type: String, enum: ["native", "roman", "codemix"], default: "native" },
    transcriptionMode: {
      type: String,
      enum: ["transcribe", "verbatim", "translit", "codemix", "translate"],
      default: "verbatim",
    },
    translationEnabled: { type: Boolean, default: true },
  },
  { collection: "simulation_sessions", timestamps: true },
);
sessionSchema.index({ userId: 1, startedAt: -1 });

export type SimulationSessionDoc = HydratedDocument<ISimulationSession>;
export const SimulationSessionModel: Model<ISimulationSession> = mongoose.models.SimulationSession
  ? mongoose.model<ISimulationSession>("SimulationSession")
  : mongoose.model<ISimulationSession>("SimulationSession", sessionSchema);

/* ---------------- Simulation Message ---------------- */
export interface ISimulationMessage {
  sessionId: Types.ObjectId;
  sender: "user" | "assistant";
  content: string;
  timestamp: Date;
  audioDurationSec: number | null;
  inputMode: "text" | "voice";
}

const messageSchema = new Schema<ISimulationMessage>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "SimulationSession",
      required: true,
      index: true,
    },
    sender: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    timestamp: { type: Date, default: () => new Date(), required: true },
    audioDurationSec: { type: Number, default: null },
    inputMode: { type: String, enum: ["text", "voice"], default: "text", required: true },
  },
  { collection: "simulation_messages", timestamps: false },
);
messageSchema.index({ sessionId: 1, timestamp: 1 });

export type SimulationMessageDoc = HydratedDocument<ISimulationMessage>;
export const SimulationMessageModel: Model<ISimulationMessage> = mongoose.models.SimulationMessage
  ? mongoose.model<ISimulationMessage>("SimulationMessage")
  : mongoose.model<ISimulationMessage>("SimulationMessage", messageSchema);

/* ---------------- Speech Analysis ---------------- */
export interface ISpeechAnalysis {
  sessionId: Types.ObjectId;
  transcript: string;
  wordCount: number;
  wordsPerMinute: number | null;
  fillerWordCount: number;
  fillerWordsFound: string[];
  repeatedPhrases: string[];
  pauseMetrics: { available: boolean; note: string };
  pitchMetrics: { available: boolean; note: string };
  volumeMetrics: { available: boolean; note: string };
  analysisConfidence: "high" | "limited" | "insufficient_audio";
  createdAt: Date;
}

const speechAnalysisSchema = new Schema<ISpeechAnalysis>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "SimulationSession",
      required: true,
      index: true,
    },
    transcript: { type: String, required: true },
    wordCount: { type: Number, default: 0 },
    wordsPerMinute: { type: Number, default: null },
    fillerWordCount: { type: Number, default: 0 },
    fillerWordsFound: { type: [String], default: [] },
    repeatedPhrases: { type: [String], default: [] },
    pauseMetrics: {
      available: { type: Boolean, default: false },
      note: { type: String, default: "Pause metrics require acoustic analysis." },
    },
    pitchMetrics: {
      available: { type: Boolean, default: false },
      note: { type: String, default: "Pitch metrics require Python FastAPI audio analysis." },
    },
    volumeMetrics: {
      available: { type: Boolean, default: false },
      note: { type: String, default: "Volume metrics require Python FastAPI audio analysis." },
    },
    analysisConfidence: {
      type: String,
      enum: ["high", "limited", "insufficient_audio"],
      default: "limited",
    },
  },
  { collection: "speech_analyses", timestamps: true },
);

export type SpeechAnalysisDoc = HydratedDocument<ISpeechAnalysis>;
export const SpeechAnalysisModel: Model<ISpeechAnalysis> = mongoose.models.SpeechAnalysis
  ? mongoose.model<ISpeechAnalysis>("SpeechAnalysis")
  : mongoose.model<ISpeechAnalysis>("SpeechAnalysis", speechAnalysisSchema);

/* ---------------- Soft Skill Report ---------------- */
export interface ISoftSkillReport {
  sessionId: Types.ObjectId;
  userId: Types.ObjectId;
  scenarioTitle: string;
  criterionScores: Array<{ name: string; weight: number; score: number; feedback: string }>;
  overallScore: number;
  strengths: string[];
  improvements: string[];
  evidence: string[];
  suggestedResponses: string[];
  recommendedExercise: string;
  evaluationSource: "sarvam_105b" | "deterministic_fallback";
  createdAt: Date;
}

const reportSchema = new Schema<ISoftSkillReport>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "SimulationSession",
      required: true,
      unique: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scenarioTitle: { type: String, required: true },
    criterionScores: {
      type: [{ name: String, weight: Number, score: Number, feedback: String }],
      default: [],
    },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    evidence: { type: [String], default: [] },
    suggestedResponses: { type: [String], default: [] },
    recommendedExercise: { type: String, required: true },
    evaluationSource: {
      type: String,
      enum: ["sarvam_105b", "deterministic_fallback"],
      required: true,
    },
  },
  { collection: "softskill_reports", timestamps: true },
);
reportSchema.index({ userId: 1, createdAt: -1 });

export type SoftSkillReportDoc = HydratedDocument<ISoftSkillReport>;
export const SoftSkillReportModel: Model<ISoftSkillReport> = mongoose.models.SoftSkillReport
  ? mongoose.model<ISoftSkillReport>("SoftSkillReport")
  : mongoose.model<ISoftSkillReport>("SoftSkillReport", reportSchema);

/* ---------------- Soft Skill Progress ---------------- */
export interface ISoftSkillProgress {
  userId: Types.ObjectId;
  skill: string;
  previousScores: number[];
  currentScore: number;
  completedSessions: number;
  updatedAt: Date;
}

const progressSchema = new Schema<ISoftSkillProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    skill: { type: String, required: true, trim: true },
    previousScores: { type: [Number], default: [] },
    currentScore: { type: Number, required: true, min: 0, max: 100 },
    completedSessions: { type: Number, default: 1, min: 1 },
  },
  { collection: "softskill_progress", timestamps: true },
);
progressSchema.index({ userId: 1, skill: 1 }, { unique: true });

export type SoftSkillProgressDoc = HydratedDocument<ISoftSkillProgress>;
export const SoftSkillProgressModel: Model<ISoftSkillProgress> = mongoose.models.SoftSkillProgress
  ? mongoose.model<ISoftSkillProgress>("SoftSkillProgress")
  : mongoose.model<ISoftSkillProgress>("SoftSkillProgress", progressSchema);

