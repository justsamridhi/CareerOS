import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  COMPANION_LIMITS,
  COMPANION_TASKS,
  type CompanionTaskType,
} from "./companion.config.js";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";

export type CompanionSessionStatus = "active" | "completed";
export type CompanionMessageRole = "user" | "assistant";

export interface ICompanionMessage {
  role: CompanionMessageRole;
  content: string;
  inputMode: "text" | "voice";
  detectedLanguage?: string;
  createdAt: Date;
}

export interface ICompanionFeedback {
  strengths: Array<{ point: string; quote: string }>;
  improvedAnswer: string;
  nextSteps: Array<{ label: string; route: string }>;
  generatedAt: Date;
  model: string;
}

/**
 * Stores lightweight text transcripts and structured feedback only.
 * Never stores raw audio bytes, base64 audio strings, or copied PII.
 */
export interface ICompanionSession {
  userId: Types.ObjectId;
  task: CompanionTaskType;
  languageCode: SupportedLanguageCode;
  detectedLanguages: string[];
  status: CompanionSessionStatus;
  turnCount: number;
  maxTurns: number;
  startedAt: Date;
  endsAt: Date;
  messages: ICompanionMessage[];
  feedback?: ICompanionFeedback;
  createdAt: Date;
  updatedAt: Date;
}

const companionMessageSchema = new Schema<ICompanionMessage>(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    inputMode: { type: String, enum: ["text", "voice"], default: "text" },
    detectedLanguage: { type: String, trim: true, maxlength: 20 },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const companionFeedbackSchema = new Schema<ICompanionFeedback>(
  {
    strengths: {
      type: [
        {
          point: { type: String, required: true, maxlength: 240 },
          quote: { type: String, default: "", maxlength: 240 },
        },
      ],
      default: [],
      _id: false,
    },
    improvedAnswer: { type: String, default: "", maxlength: 1200 },
    nextSteps: {
      type: [
        {
          label: { type: String, required: true, maxlength: 120 },
          route: { type: String, required: true, maxlength: 120 },
        },
      ],
      default: [],
      _id: false,
    },
    generatedAt: { type: Date, default: () => new Date() },
    model: { type: String, required: true, maxlength: 64 },
  },
  { _id: false },
);

const companionSessionSchema = new Schema<ICompanionSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    task: { type: String, enum: COMPANION_TASKS, required: true },
    languageCode: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      required: true,
      default: "en-IN",
    },
    detectedLanguages: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["active", "completed"],
      default: "active",
      index: true,
    },
    turnCount: { type: Number, default: 0, min: 0, max: COMPANION_LIMITS.maxTurnsPerSession },
    maxTurns: {
      type: Number,
      default: COMPANION_LIMITS.maxTurnsPerSession,
      min: 1,
      max: COMPANION_LIMITS.maxTurnsPerSession,
    },
    startedAt: { type: Date, default: () => new Date() },
    endsAt: { type: Date, required: true },
    messages: { type: [companionMessageSchema], default: [] },
    feedback: { type: companionFeedbackSchema, default: undefined },
  },
  { collection: "companion_sessions", timestamps: true },
);

companionSessionSchema.index({ userId: 1, createdAt: -1 });

export type CompanionSessionDoc = HydratedDocument<ICompanionSession>;
export const CompanionSessionModel: Model<ICompanionSession> = mongoose.models.CompanionSession
  ? mongoose.model<ICompanionSession>("CompanionSession")
  : mongoose.model<ICompanionSession>("CompanionSession", companionSessionSchema);

