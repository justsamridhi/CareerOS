import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";

export type SavedApplicationStatus = "saved" | "preparing" | "applied" | "archived";

export interface ISavedApplication {
  userId: Types.ObjectId;
  jobPostingId: Types.ObjectId;
  companyNameSnapshot: string;
  jobTitleSnapshot: string;
  originalApplicationUrlSnapshot: string;
  status: SavedApplicationStatus;
  notes: string;
  savedAt: Date;
  appliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SavedApplicationDto {
  id: string;
  jobPostingId: string;
  companyNameSnapshot: string;
  jobTitleSnapshot: string;
  originalApplicationUrlSnapshot: string;
  status: SavedApplicationStatus;
  notes: string;
  savedAt: string;
  appliedAt: string | null;
  updatedAt: string;
}

export type SavedApplicationDoc = HydratedDocument<ISavedApplication>;

const savedApplicationSchema = new Schema<ISavedApplication>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    jobPostingId: {
      type: Schema.Types.ObjectId,
      ref: "JobPosting",
      required: true,
    },
    companyNameSnapshot: { type: String, required: true, trim: true, maxlength: 120 },
    jobTitleSnapshot: { type: String, required: true, trim: true, maxlength: 220 },
    originalApplicationUrlSnapshot: { type: String, required: true, trim: true, maxlength: 600 },
    status: {
      type: String,
      enum: ["saved", "preparing", "applied", "archived"],
      default: "saved",
      required: true,
    },
    notes: { type: String, default: "", trim: true, maxlength: 1000 },
    savedAt: { type: Date, default: () => new Date(), required: true },
    appliedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

savedApplicationSchema.index({ userId: 1, jobPostingId: 1 }, { unique: true });
savedApplicationSchema.index({ userId: 1, updatedAt: -1 });

export function toSavedApplicationDto(doc: SavedApplicationDoc): SavedApplicationDto {
  return {
    id: doc._id.toString(),
    jobPostingId: doc.jobPostingId.toString(),
    companyNameSnapshot: doc.companyNameSnapshot,
    jobTitleSnapshot: doc.jobTitleSnapshot,
    originalApplicationUrlSnapshot: doc.originalApplicationUrlSnapshot,
    status: doc.status,
    notes: doc.notes,
    savedAt: doc.savedAt.toISOString(),
    appliedAt: doc.appliedAt ? doc.appliedAt.toISOString() : null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const SavedApplicationModel: Model<ISavedApplication> = mongoose.models.SavedApplication
  ? mongoose.model<ISavedApplication>("SavedApplication")
  : mongoose.model<ISavedApplication>("SavedApplication", savedApplicationSchema);

