import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";

export type SpeakActivityType = "practice" | "debate";
export type SpeakPurpose = "interview" | "presentation" | "casual";
export type SpeakLanguage = "en-IN" | "hi-IN";
export type DebatePosition = "for" | "against";

export interface ITranscriptWord {
  word: string;
  startSec: number;
  endSec: number;
  chunkIndex: number;
}

export interface ISpeakingMeasures {
  paceWpm: number | null;
  pauseCount: number | null;
  totalPauseDuration: number | null;
  longestPause: number | null;
  fillerWordCount: number | null;
  detectedFillers: Array<{ phrase: string; count: number }>;
  wordCount: number;
  pauseAvailable: boolean;
  fillerAvailable: boolean;
}

export interface IPracticeFeedback {
  grammarCorrections: Array<{
    originalQuote: string;
    suggestedCorrection: string;
    explanation: string;
  }>;
  betterPhrases: Array<{
    originalQuote: string;
    alternative: string;
    reason: string;
  }>;
  structureFeedback: {
    observation: string;
    suggestion: string;
  };
  strength: {
    title: string;
    evidenceQuote: string;
    explanation: string;
  } | null;
  improvement: {
    title: string;
    evidenceQuote: string;
    actionableStep: string;
  } | null;
}

export interface IDebatePrismScorecard {
  claim: { score: number; maxScore: 5; tip: string };
  evidence: { score: number; maxScore: 5; tip: string };
  rebuttal: { score: number; maxScore: 5; tip: string };
  totalScore: number;
  model: "sarvam-prism";
}

export interface IDebateReport {
  mainArgument: string;
  didWell?: string;
  strength: {
    evidenceQuote: string;
    explanation: string;
  };
  weakestClaim?: {
    quote: string;
    missing: "reason" | "example" | "rebuttal";
    explanation: string;
    strongerVersion: string;
    evidenceToFind?: string;
  };
  improvement: string;
  nextPractice?: string;
  prismScorecard?: IDebatePrismScorecard;
}

export interface IDebateMessage {
  sender: "user" | "assistant";
  content: string;
  turnNumber: number;
  timestamp: Date;
}

export interface ISpeakSession {
  userId: Types.ObjectId;
  activityType: SpeakActivityType;
  purpose: SpeakPurpose | null;
  topic: string;
  language: SpeakLanguage;
  status: "created" | "in_progress" | "transcribed" | "summary_pending" | "completed";
  transcript: string;
  transcriptWords: ITranscriptWord[];
  recordingDurationSeconds: number | null;
  measures: ISpeakingMeasures | null;
  feedback: IPracticeFeedback | null;
  attemptGroupId: string;
  previousAttemptId: Types.ObjectId | null;
  attemptNumber: number;
  debatePosition: DebatePosition | null;
  debateMessages: IDebateMessage[];
  debateReport: IDebateReport | null;
  createdAt: Date;
  updatedAt: Date;
}

const speakSessionSchema = new Schema<ISpeakSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    activityType: { type: String, enum: ["practice", "debate"], required: true },
    purpose: {
      type: String,
      enum: ["interview", "presentation", "casual", null],
      default: null,
    },
    topic: { type: String, required: true, trim: true, maxlength: 300 },
    language: { type: String, enum: ["en-IN", "hi-IN"], default: "en-IN", required: true },
    status: {
      type: String,
      enum: ["created", "in_progress", "transcribed", "summary_pending", "completed"],
      default: "created",
      required: true,
    },
    transcript: { type: String, default: "", maxlength: 20_000 },
    transcriptWords: {
      type: [
        {
          word: String,
          startSec: Number,
          endSec: Number,
          chunkIndex: Number,
        },
      ],
      default: [],
      _id: false,
    },
    recordingDurationSeconds: { type: Number, default: null, min: 0, max: 120 },
    measures: { type: Schema.Types.Mixed, default: null },
    feedback: { type: Schema.Types.Mixed, default: null },
    attemptGroupId: { type: String, required: true, index: true },
    previousAttemptId: {
      type: Schema.Types.ObjectId,
      ref: "SpeakSession",
      default: null,
    },
    attemptNumber: { type: Number, default: 1, min: 1 },
    debatePosition: { type: String, enum: ["for", "against", null], default: null },
    debateMessages: {
      type: [
        {
          sender: { type: String, enum: ["user", "assistant"], required: true },
          content: { type: String, required: true, maxlength: 2000 },
          turnNumber: { type: Number, required: true },
          timestamp: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
      _id: false,
    },
    debateReport: { type: Schema.Types.Mixed, default: null },
  },
  { collection: "speak_sessions", timestamps: true },
);

speakSessionSchema.index({ userId: 1, createdAt: -1 });
speakSessionSchema.index({ userId: 1, attemptGroupId: 1, attemptNumber: -1 });

export type SpeakSessionDoc = HydratedDocument<ISpeakSession>;
export const SpeakSessionModel: Model<ISpeakSession> = mongoose.models.SpeakSession
  ? mongoose.model<ISpeakSession>("SpeakSession")
  : mongoose.model<ISpeakSession>("SpeakSession", speakSessionSchema);

