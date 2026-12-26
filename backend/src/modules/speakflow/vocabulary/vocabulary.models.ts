import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../language/language.registry.js";
import type {
  DeckVisibility,
  FsrsRating,
  FsrsState,
  VocabularyDifficulty,
} from "./vocabulary.types.js";

/* -------------------------------------------------------------------------- */
/* A. Vocabulary Decks                                                        */
/* -------------------------------------------------------------------------- */
export interface IVocabularyDeck {
  ownerId: Types.ObjectId;
  ownerDisplayName: string;
  title: string;
  description: string;
  language: SupportedLanguageCode;
  explanationLanguage: SupportedLanguageCode;
  visibility: DeckVisibility;
  sourceDeckId: Types.ObjectId | null;
  sourceAttribution: string | null;
  difficulty: VocabularyDifficulty;
  cardCount: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const vocabularyDeckSchema = new Schema<IVocabularyDeck>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    ownerDisplayName: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, required: true },
    explanationLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: "en-IN",
      required: true,
    },
    visibility: { type: String, enum: ["private", "public"], default: "private", required: true },
    sourceDeckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", default: null },
    sourceAttribution: { type: String, default: null, trim: true, maxlength: 120 },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "intermediate",
    },
    cardCount: { type: Number, default: 0, min: 0 },
    tags: { type: [String], default: [] },
  },
  { collection: "vocabulary_decks", timestamps: true },
);

vocabularyDeckSchema.index({ visibility: 1, language: 1, updatedAt: -1 });
vocabularyDeckSchema.index({ ownerId: 1, updatedAt: -1 });

export type VocabularyDeckDoc = HydratedDocument<IVocabularyDeck>;
export const VocabularyDeckModel: Model<IVocabularyDeck> = mongoose.models.VocabularyDeck
  ? mongoose.model<IVocabularyDeck>("VocabularyDeck")
  : mongoose.model<IVocabularyDeck>("VocabularyDeck", vocabularyDeckSchema);

/* -------------------------------------------------------------------------- */
/* B. Vocabulary Cards                                                        */
/* -------------------------------------------------------------------------- */
export interface IVocabularyCard {
  deckId: Types.ObjectId;
  word: string;
  normalizedWord: string;
  nativeScript: string;
  meaning: string;
  partOfSpeech: string;
  pronunciation: string;
  exampleSentence: string;
  exampleTranslation: string;
  usageNote: string;
  synonyms: string[];
  difficulty: VocabularyDifficulty;
  tags: string[];
  source: "manual" | "ai_suggested" | "csv_import";
  createdAt: Date;
  updatedAt: Date;
}

const vocabularyCardSchema = new Schema<IVocabularyCard>(
  {
    deckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", required: true, index: true },
    word: { type: String, required: true, trim: true, maxlength: 120 },
    normalizedWord: { type: String, required: true, trim: true, maxlength: 120 },
    nativeScript: { type: String, default: "", trim: true, maxlength: 120 },
    meaning: { type: String, required: true, trim: true, maxlength: 300 },
    partOfSpeech: { type: String, default: "", trim: true, maxlength: 40 },
    pronunciation: { type: String, default: "", trim: true, maxlength: 120 },
    exampleSentence: { type: String, default: "", trim: true, maxlength: 400 },
    exampleTranslation: { type: String, default: "", trim: true, maxlength: 400 },
    usageNote: { type: String, default: "", trim: true, maxlength: 300 },
    synonyms: { type: [String], default: [] },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "intermediate",
    },
    tags: { type: [String], default: [] },
    source: {
      type: String,
      enum: ["manual", "ai_suggested", "csv_import"],
      default: "manual",
    },
  },
  { collection: "vocabulary_cards", timestamps: true },
);

vocabularyCardSchema.index({ deckId: 1, normalizedWord: 1 }, { unique: true });

export type VocabularyCardDoc = HydratedDocument<IVocabularyCard>;
export const VocabularyCardModel: Model<IVocabularyCard> = mongoose.models.VocabularyCard
  ? mongoose.model<IVocabularyCard>("VocabularyCard")
  : mongoose.model<IVocabularyCard>("VocabularyCard", vocabularyCardSchema);

/* -------------------------------------------------------------------------- */
/* C. User Vocabulary FSRS States (strictly per user + card)                  */
/* -------------------------------------------------------------------------- */
export interface IUserVocabularyState {
  userId: Types.ObjectId;
  cardId: Types.ObjectId;
  deckId: Types.ObjectId;
  due: Date;
  lastReview: Date | null;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FsrsState;
  learningSteps: number;
  schedulerVersion: string;
  updatedAt: Date;
}

const userVocabularyStateSchema = new Schema<IUserVocabularyState>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    cardId: { type: Schema.Types.ObjectId, ref: "VocabularyCard", required: true },
    deckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", required: true, index: true },
    due: { type: Date, required: true, index: true },
    lastReview: { type: Date, default: null },
    stability: { type: Number, required: true, default: 0, min: 0 },
    difficulty: { type: Number, required: true, default: 0, min: 0, max: 10 },
    elapsedDays: { type: Number, required: true, default: 0, min: 0 },
    scheduledDays: { type: Number, required: true, default: 0, min: 0 },
    reps: { type: Number, required: true, default: 0, min: 0 },
    lapses: { type: Number, required: true, default: 0, min: 0 },
    state: { type: Number, enum: [0, 1, 2, 3], required: true, default: 0 },
    learningSteps: { type: Number, required: true, default: 0, min: 0 },
    schedulerVersion: { type: String, required: true, default: "fsrs-4.5-spec" },
  },
  { collection: "user_vocabulary_states", timestamps: { createdAt: false, updatedAt: true } },
);

userVocabularyStateSchema.index({ userId: 1, cardId: 1 }, { unique: true });
userVocabularyStateSchema.index({ userId: 1, due: 1 });

export type UserVocabularyStateDoc = HydratedDocument<IUserVocabularyState>;
export const UserVocabularyStateModel: Model<IUserVocabularyState> = mongoose.models
  .UserVocabularyState
  ? mongoose.model<IUserVocabularyState>("UserVocabularyState")
  : mongoose.model<IUserVocabularyState>("UserVocabularyState", userVocabularyStateSchema);

/* -------------------------------------------------------------------------- */
/* D. Append-only Review Logs                                                 */
/* -------------------------------------------------------------------------- */
export interface IVocabularyReviewLog {
  userId: Types.ObjectId;
  cardId: Types.ObjectId;
  deckId: Types.ObjectId;
  rating: FsrsRating;
  reviewedAt: Date;
  previousDue: Date;
  nextDue: Date;
  elapsedDays: number;
  scheduledDays: number;
  schedulerVersion: string;
}

const vocabularyReviewLogSchema = new Schema<IVocabularyReviewLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    cardId: { type: Schema.Types.ObjectId, ref: "VocabularyCard", required: true },
    deckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", required: true },
    rating: { type: Number, enum: [1, 2, 3, 4], required: true },
    reviewedAt: { type: Date, required: true, default: () => new Date() },
    previousDue: { type: Date, required: true },
    nextDue: { type: Date, required: true },
    elapsedDays: { type: Number, required: true, default: 0 },
    scheduledDays: { type: Number, required: true, default: 0 },
    schedulerVersion: { type: String, required: true, default: "fsrs-4.5-spec" },
  },
  { collection: "vocabulary_review_logs", timestamps: false },
);

vocabularyReviewLogSchema.index({ userId: 1, reviewedAt: -1 });

export const VocabularyReviewLogModel: Model<IVocabularyReviewLog> = mongoose.models
  .VocabularyReviewLog
  ? mongoose.model<IVocabularyReviewLog>("VocabularyReviewLog")
  : mongoose.model<IVocabularyReviewLog>("VocabularyReviewLog", vocabularyReviewLogSchema);

/* -------------------------------------------------------------------------- */
/* E. Community Deck Memberships (saved/bookmarked decks)                     */
/* -------------------------------------------------------------------------- */
export interface IVocabularyDeckMembership {
  userId: Types.ObjectId;
  deckId: Types.ObjectId;
  status: "saved";
  sourceDeckId: Types.ObjectId | null;
  savedAt: Date;
}

const vocabularyDeckMembershipSchema = new Schema<IVocabularyDeckMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    deckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", required: true },
    status: { type: String, enum: ["saved"], default: "saved" },
    sourceDeckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", default: null },
    savedAt: { type: Date, default: () => new Date() },
  },
  { collection: "vocabulary_deck_memberships", timestamps: false },
);

vocabularyDeckMembershipSchema.index({ userId: 1, deckId: 1 }, { unique: true });

export const VocabularyDeckMembershipModel: Model<IVocabularyDeckMembership> = mongoose.models
  .VocabularyDeckMembership
  ? mongoose.model<IVocabularyDeckMembership>("VocabularyDeckMembership")
  : mongoose.model<IVocabularyDeckMembership>(
      "VocabularyDeckMembership",
      vocabularyDeckMembershipSchema,
    );

/* -------------------------------------------------------------------------- */
/* F. Deck Reports                                                            */
/* -------------------------------------------------------------------------- */
export interface IVocabularyDeckReport {
  reporterId: Types.ObjectId;
  deckId: Types.ObjectId;
  reason: string;
  details: string;
  status: "open" | "reviewed" | "resolved";
  createdAt: Date;
}

const vocabularyDeckReportSchema = new Schema<IVocabularyDeckReport>(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    deckId: { type: Schema.Types.ObjectId, ref: "VocabularyDeck", required: true },
    reason: { type: String, required: true, trim: true, maxlength: 100 },
    details: { type: String, default: "", trim: true, maxlength: 1000 },
    status: { type: String, enum: ["open", "reviewed", "resolved"], default: "open" },
  },
  { collection: "vocabulary_deck_reports", timestamps: { createdAt: true, updatedAt: false } },
);

export const VocabularyDeckReportModel: Model<IVocabularyDeckReport> = mongoose.models
  .VocabularyDeckReport
  ? mongoose.model<IVocabularyDeckReport>("VocabularyDeckReport")
  : mongoose.model<IVocabularyDeckReport>("VocabularyDeckReport", vocabularyDeckReportSchema);

