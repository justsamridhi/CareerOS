import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type ScriptPreference,
  type SupportedLanguageCode,
} from "./language.registry.js";

export interface ILanguagePreference {
  userId: Types.ObjectId;
  uiLanguage: SupportedLanguageCode;
  preferredLanguage: SupportedLanguageCode;
  preferredPracticeLanguage: SupportedLanguageCode;
  preferredInputScript: ScriptPreference;
  preferredOutputScript: ScriptPreference;
  codeMixEnabled: boolean;
  autoDetectEnabled: boolean;
  speechOutputEnabled: boolean;
  preferredVoice: string;
  updatedAt: Date;
}

export interface LanguagePreferenceDto {
  uiLanguage: SupportedLanguageCode;
  preferredLanguage: SupportedLanguageCode;
  preferredPracticeLanguage: SupportedLanguageCode;
  preferredInputScript: ScriptPreference;
  preferredOutputScript: ScriptPreference;
  codeMixEnabled: boolean;
  autoDetectEnabled: boolean;
  speechOutputEnabled: boolean;
  preferredVoice: string;
  updatedAt: string | null;
}

export const DEFAULT_LANGUAGE_PREFERENCES: LanguagePreferenceDto = {
  uiLanguage: "en-IN",
  preferredLanguage: "en-IN",
  preferredPracticeLanguage: "en-IN",
  preferredInputScript: "native",
  preferredOutputScript: "native",
  codeMixEnabled: true,
  autoDetectEnabled: false,
  speechOutputEnabled: false,
  preferredVoice: "simran_en_customer",
  updatedAt: null,
};

const languagePreferenceSchema = new Schema<ILanguagePreference>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    uiLanguage: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: "en-IN" },
    preferredLanguage: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: "en-IN" },
    preferredPracticeLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: "en-IN",
    },
    preferredInputScript: {
      type: String,
      enum: ["native", "roman", "codemix"],
      default: "native",
    },
    preferredOutputScript: {
      type: String,
      enum: ["native", "roman", "codemix"],
      default: "native",
    },
    codeMixEnabled: { type: Boolean, default: true },
    autoDetectEnabled: { type: Boolean, default: false },
    speechOutputEnabled: { type: Boolean, default: false },
    preferredVoice: { type: String, default: "simran_en_customer", trim: true, maxlength: 80 },
  },
  { collection: "language_preferences", timestamps: true },
);

export type LanguagePreferenceDoc = HydratedDocument<ILanguagePreference>;
export const LanguagePreferenceModel: Model<ILanguagePreference> = mongoose.models
  .LanguagePreference
  ? mongoose.model<ILanguagePreference>("LanguagePreference")
  : mongoose.model<ILanguagePreference>("LanguagePreference", languagePreferenceSchema);

export function toLanguagePreferenceDto(
  doc: LanguagePreferenceDoc | null,
): LanguagePreferenceDto {
  if (!doc) return { ...DEFAULT_LANGUAGE_PREFERENCES };
  return {
    uiLanguage: doc.uiLanguage,
    preferredLanguage: doc.preferredLanguage,
    preferredPracticeLanguage: doc.preferredPracticeLanguage,
    preferredInputScript: doc.preferredInputScript,
    preferredOutputScript: doc.preferredOutputScript,
    codeMixEnabled: doc.codeMixEnabled,
    autoDetectEnabled: doc.autoDetectEnabled,
    speechOutputEnabled: doc.speechOutputEnabled,
    preferredVoice: doc.preferredVoice,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

