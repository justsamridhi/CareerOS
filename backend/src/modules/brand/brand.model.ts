import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";

export type BrandActivityStatus = "not_started" | "in_progress" | "completed";

export interface IBrandActivityFeedback {
  summary: string;
  strengths: string[];
  followUpQuestion: string;
  improvedPhasing: string;
  preservedMeaningNote: string;
  languageCode: string;
  generatedAt: Date;
  model: string;
}

export interface IBrandProgress {
  userId: Types.ObjectId;
  activityId: string;
  status: BrandActivityStatus;
  languageCode: SupportedLanguageCode;
  answers: Record<string, string>;
  lastStepIndex: number;
  feedback?: IBrandActivityFeedback;
  createdAt: Date;
  updatedAt: Date;
}

const brandFeedbackSchema = new Schema<IBrandActivityFeedback>(
  {
    summary: { type: String, required: true, maxlength: 600 },
    strengths: { type: [String], default: [] },
    followUpQuestion: { type: String, default: "", maxlength: 400 },
    improvedPhasing: { type: String, default: "", maxlength: 1000 },
    preservedMeaningNote: { type: String, default: "", maxlength: 400 },
    languageCode: { type: String, required: true, maxlength: 20 },
    generatedAt: { type: Date, default: () => new Date() },
    model: { type: String, required: true, maxlength: 64 },
  },
  { _id: false },
);

const brandProgressSchema = new Schema<IBrandProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    activityId: { type: String, required: true, trim: true, maxlength: 64 },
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
    answers: { type: Schema.Types.Mixed, default: {} },
    lastStepIndex: { type: Number, default: 0, min: 0, max: 20 },
    feedback: { type: brandFeedbackSchema, default: undefined },
  },
  { collection: "brand_progress", timestamps: true },
);

brandProgressSchema.index({ userId: 1, activityId: 1 }, { unique: true });

export type BrandProgressDoc = HydratedDocument<IBrandProgress>;
export const BrandProgressModel: Model<IBrandProgress> = mongoose.models.BrandProgress
  ? mongoose.model<IBrandProgress>("BrandProgress")
  : mongoose.model<IBrandProgress>("BrandProgress", brandProgressSchema);

export interface IBrandProfile {
  userId: Types.ObjectId;
  languageCode: SupportedLanguageCode;
  coreStrengths: string[];
  personalValues: string[];
  motivationsAndPurpose: string;
  xFactor: string;
  professionalIdentity: string;
  brandStatement: string;
  elevatorPitch: string;
  professionalBio: string;
  developmentAreas: string[];
  actionPlan: string[];
  userSourceSummary: string;
  aiSuggestionsNote: string;
  generatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const brandProfileSchema = new Schema<IBrandProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    languageCode: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: "en-IN",
    },
    coreStrengths: { type: [String], default: [] },
    personalValues: { type: [String], default: [] },
    motivationsAndPurpose: { type: String, default: "", maxlength: 1000 },
    xFactor: { type: String, default: "", maxlength: 800 },
    professionalIdentity: { type: String, default: "", maxlength: 800 },
    brandStatement: { type: String, default: "", maxlength: 600 },
    elevatorPitch: { type: String, default: "", maxlength: 1200 },
    professionalBio: { type: String, default: "", maxlength: 1600 },
    developmentAreas: { type: [String], default: [] },
    actionPlan: { type: [String], default: [] },
    userSourceSummary: { type: String, default: "", maxlength: 1200 },
    aiSuggestionsNote: { type: String, default: "", maxlength: 600 },
    generatedAt: { type: Date, default: undefined },
  },
  { collection: "brand_profiles", timestamps: true },
);

export type BrandProfileDoc = HydratedDocument<IBrandProfile>;
export const BrandProfileModel: Model<IBrandProfile> = mongoose.models.BrandProfile
  ? mongoose.model<IBrandProfile>("BrandProfile")
  : mongoose.model<IBrandProfile>("BrandProfile", brandProfileSchema);

