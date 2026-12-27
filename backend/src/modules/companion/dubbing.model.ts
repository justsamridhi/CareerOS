import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";

export type StudioDubbingStatus =
  | "created"
  | "queued"
  | "in_progress"
  | "completed"
  | "partial_failure"
  | "failed";

/**
 * Lightweight job record for Sarvam Content Studio Dubbing API.
 * NEVER stores video or audio bytes in MongoDB — media uploads go directly
 * from the browser to Sarvam's short-lived signed upload_url.
 */
export interface IStudioDubbingJob {
  userId: Types.ObjectId;
  sarvamJobId: string;
  title: string;
  sourceLanguageCode: string;
  targetLanguageCodes: SupportedLanguageCode[];
  consentConfirmed: boolean;
  estimatedDurationSeconds: number;
  status: StudioDubbingStatus;
  progressPercent: number;
  createdAt: Date;
  updatedAt: Date;
}

const studioDubbingJobSchema = new Schema<IStudioDubbingJob>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    sarvamJobId: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    sourceLanguageCode: { type: String, required: true, trim: true, maxlength: 20 },
    targetLanguageCodes: {
      type: [String],
      enum: SUPPORTED_LANGUAGE_CODES,
      required: true,
    },
    consentConfirmed: { type: Boolean, required: true },
    estimatedDurationSeconds: { type: Number, required: true, min: 1, max: 300 },
    status: {
      type: String,
      enum: ["created", "queued", "in_progress", "completed", "partial_failure", "failed"],
      default: "created",
    },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
  },
  { collection: "studio_dubbing_jobs", timestamps: true },
);

studioDubbingJobSchema.index({ userId: 1, createdAt: -1 });
studioDubbingJobSchema.index({ userId: 1, sarvamJobId: 1 }, { unique: true });

export type StudioDubbingJobDoc = HydratedDocument<IStudioDubbingJob>;
export const StudioDubbingJobModel: Model<IStudioDubbingJob> =
  mongoose.models.StudioDubbingJob
    ? mongoose.model<IStudioDubbingJob>("StudioDubbingJob")
    : mongoose.model<IStudioDubbingJob>("StudioDubbingJob", studioDubbingJobSchema);

