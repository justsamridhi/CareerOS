import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";
import type { CurriculumAreaId } from "./curriculum.data.js";

export type ProgressStatus = "not_started" | "in_progress" | "completed";

export interface IProgressFeedback {
  summary: string;
  strengths: string[];
  improvedPhrasing: string;
  followUpQuestion: string;
  languageCode: string;
  generatedAt: Date;
}

export interface IAttemptRecord {
  response: string;
  languageCode: string;
  feedbackSummary?: string;
  createdAt: Date;
}

/**
 * User-scoped progress and optional private reflections for Companion curriculum exercises.
 * Strictly isolated per userId; editable and permanently deletable.
 */
export interface ICompanionProgress {
  userId: Types.ObjectId;
  exerciseId: string;
  areaId: CurriculumAreaId;
  status: ProgressStatus;
  languageCode: SupportedLanguageCode;
  responses: Record<string, string>;
  privateReflection: string;
  attemptCount: number;
  attemptHistory: IAttemptRecord[];
  lastFeedback?: IProgressFeedback;
  createdAt: Date;
  updatedAt: Date;
}

const progressFeedbackSchema = new Schema<IProgressFeedback>(
  {
    summary: { type: String, required: true, maxlength: 800 },
    strengths: { type: [String], default: [] },
    improvedPhrasing: { type: String, default: "", maxlength: 1200 },
    followUpQuestion: { type: String, default: "", maxlength: 400 },
    languageCode: { type: String, required: true, maxlength: 20 },
    generatedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const attemptRecordSchema = new Schema<IAttemptRecord>(
  {
    response: { type: String, required: true, maxlength: 3000 },
    languageCode: { type: String, required: true, maxlength: 20 },
    feedbackSummary: { type: String, maxlength: 800 },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const companionProgressSchema = new Schema<ICompanionProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    exerciseId: { type: String, required: true, trim: true, maxlength: 80 },
    areaId: {
      type: String,
      enum: [
        "know_yourself",
        "personal_brand",
        "communication",
        "emotional_intelligence",
        "real_world_practice",
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed"],
      default: "in_progress",
    },
    languageCode: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: "en-IN",
    },
    responses: { type: Schema.Types.Mixed, default: {} },
    privateReflection: { type: String, default: "", maxlength: 4000 },
    attemptCount: { type: Number, default: 1, min: 0, max: 10_000 },
    attemptHistory: { type: [attemptRecordSchema], default: [] },
    lastFeedback: { type: progressFeedbackSchema, default: undefined },
  },
  { collection: "companion_progress", timestamps: true },
);

companionProgressSchema.index({ userId: 1, exerciseId: 1 }, { unique: true });

export type CompanionProgressDoc = HydratedDocument<ICompanionProgress>;
export const CompanionProgressModel: Model<ICompanionProgress> =
  mongoose.models.CompanionProgress
    ? mongoose.model<ICompanionProgress>("CompanionProgress")
    : mongoose.model<ICompanionProgress>("CompanionProgress", companionProgressSchema);

