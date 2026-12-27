import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";

export type CompanionDraftType =
  | "intro"
  | "linkedin_post"
  | "bio"
  | "story"
  | "polished_response";

export const COMPANION_DRAFT_TYPES: readonly CompanionDraftType[] = [
  "intro",
  "linkedin_post",
  "bio",
  "story",
  "polished_response",
] as const;

/**
 * Saved, user-approved Content Studio drafts created from Companion exercises or
 * Personal Brand work. Never auto-published; strictly scoped to authenticated userId.
 */
export interface ICompanionDraft {
  userId: Types.ObjectId;
  type: CompanionDraftType;
  title: string;
  content: string;
  languageCode: SupportedLanguageCode;
  sourceLabel: string;
  createdAt: Date;
  updatedAt: Date;
}

const companionDraftSchema = new Schema<ICompanionDraft>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: COMPANION_DRAFT_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    content: { type: String, required: true, trim: true, maxlength: 4000 },
    languageCode: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: "en-IN",
    },
    sourceLabel: { type: String, default: "", trim: true, maxlength: 120 },
  },
  { collection: "companion_drafts", timestamps: true },
);

companionDraftSchema.index({ userId: 1, updatedAt: -1 });

export type CompanionDraftDoc = HydratedDocument<ICompanionDraft>;
export const CompanionDraftModel: Model<ICompanionDraft> = mongoose.models.CompanionDraft
  ? mongoose.model<ICompanionDraft>("CompanionDraft")
  : mongoose.model<ICompanionDraft>("CompanionDraft", companionDraftSchema);

