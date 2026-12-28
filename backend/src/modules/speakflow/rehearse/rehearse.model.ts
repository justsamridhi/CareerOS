import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";

export type RehearseLanguage = "en-IN" | "hi-IN";

export interface IRehearseBrief {
  listener: string;
  pushback: string;
  goals: [string, string, string];
}

export interface IRehearseMessage {
  sender: "user" | "listener";
  content: string;
  mode: "text" | "voice";
  durationSeconds: number | null;
  timestamp: Date;
}

export interface IRehearseReport {
  whatWentWell?: string;
  goalsStatus: Array<{
    goal: string;
    status: "met" | "not_yet";
    quote: string | null;
    note: string;
  }>;
  oneBetterSentence: {
    originalQuote: string;
    improved: string;
    reason: string;
  } | null;
  nextStep?: string;
  paceWpm: number | null;
  fillerWordCount: number | null;
  detectedFillers: Array<{ phrase: string; count: number }>;
  wordCount: number;
  wordsToPractise: Array<{
    word: string;
    meaning: string;
  }>;
}

export interface IRehearseSession {
  userId: Types.ObjectId;
  language: RehearseLanguage;
  preparingFor: string;
  brief: IRehearseBrief;
  messages: IRehearseMessage[];
  report: IRehearseReport | null;
  attemptGroupId: string;
  previousAttemptId: Types.ObjectId | null;
  attemptNumber: number;
  status: "active" | "completed";
  createdAt: Date;
  updatedAt: Date;
}

const rehearseSessionSchema = new Schema<IRehearseSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    language: { type: String, enum: ["en-IN", "hi-IN"], default: "en-IN", required: true },
    preparingFor: { type: String, required: true, trim: true, maxlength: 400 },
    brief: {
      listener: { type: String, required: true, trim: true, maxlength: 240 },
      pushback: { type: String, required: true, trim: true, maxlength: 300 },
      goals: { type: [String], required: true },
    },
    messages: {
      type: [
        {
          sender: { type: String, enum: ["user", "listener"], required: true },
          content: { type: String, required: true, maxlength: 3000 },
          mode: { type: String, enum: ["text", "voice"], default: "text" },
          durationSeconds: { type: Number, default: null },
          timestamp: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
      _id: false,
    },
    report: { type: Schema.Types.Mixed, default: null },
    attemptGroupId: { type: String, required: true, index: true },
    previousAttemptId: { type: Schema.Types.ObjectId, ref: "RehearseSession", default: null },
    attemptNumber: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: ["active", "completed"], default: "active" },
  },
  { collection: "rehearse_sessions", timestamps: true },
);

rehearseSessionSchema.index({ userId: 1, createdAt: -1 });

export type RehearseSessionDoc = HydratedDocument<IRehearseSession>;
export const RehearseSessionModel: Model<IRehearseSession> = mongoose.models.RehearseSession
  ? mongoose.model<IRehearseSession>("RehearseSession")
  : mongoose.model<IRehearseSession>("RehearseSession", rehearseSessionSchema);

