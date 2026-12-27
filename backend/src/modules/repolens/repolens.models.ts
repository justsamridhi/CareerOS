import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import { ANALYZER_VERSION, type RepoFacts } from "./repolens.analyze.js";
import type { ArchitectureDiagramData } from "./repolens.architecture.js";
import type { SlideV2 } from "./repolens.slides.js";
import type {
  FolderTreeItem,
  HealthCheckItem,
  StackCategoryGroup,
  StartHereItem,
} from "./repolens.overview.js";

export interface IRepoSlide {
  title: string;
  bullets: string[];
}

export interface IRepoModuleSummary {
  name: string;
  role: string;
}

export interface IRepoUserFeature {
  id: string;
  name: string;
  summary: string;
  howItWorks: string;
  keyFiles: string[];
  routes: string[];
  models: string[];
}

export interface IRepoOverview {
  whatItDoes: string;
  whoItIsFor: string;
  inferredNote: string | null;
  pitch30s: string;
  pitch2m: string;
  startHere: StartHereItem[];
  health: HealthCheckItem[];
  stackGrouped: StackCategoryGroup[];
  folderTree: FolderTreeItem[];
  userFeatures?: IRepoUserFeature[];
}

/* -------------------------------------------------------------------------- */
/* 1. RepoAnalysis (unique per userId+owner+repo+commitSha+lang+version)      */
/* -------------------------------------------------------------------------- */
export interface IRepoAnalysis {
  userId: Types.ObjectId;
  repoUrl: string;
  owner: string;
  repo: string;
  fullName: string;
  commitSha: string;
  language: string;
  analyzerVersion: string;
  truncated: boolean;
  filesRead: number;
  facts: RepoFacts;
  summary: string;
  modules: IRepoModuleSummary[];
  slides: IRepoSlide[];
  questions: string[];
  digestText: string;
  mermaidDiagram: string;
  overview?: IRepoOverview;
  architectureDiagram?: ArchitectureDiagramData;
  slidesV2?: SlideV2[];
  impactCache?: Record<string, string>;
  archContext?: {
    readmeExcerpt: string;
    topFileExcerpts: Array<{ file: string; excerpt: string }>;
  };
  createdAt: Date;
  updatedAt: Date;
}

const repoAnalysisSchema = new Schema<IRepoAnalysis>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    repoUrl: { type: String, required: true, trim: true, maxlength: 300 },
    owner: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    repo: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    fullName: { type: String, required: true, trim: true, lowercase: true, maxlength: 210 },
    commitSha: { type: String, required: true, trim: true, maxlength: 64 },
    language: { type: String, required: true, trim: true, maxlength: 20, default: "en-IN" },
    analyzerVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
      default: ANALYZER_VERSION,
    },
    truncated: { type: Boolean, default: false },
    filesRead: { type: Number, default: 0, min: 0 },
    facts: { type: Schema.Types.Mixed, required: true },
    summary: { type: String, required: true, maxlength: 2000 },
    modules: {
      type: [{ name: String, role: String }],
      default: [],
      _id: false,
    },
    slides: {
      type: [{ title: String, bullets: [String] }],
      default: [],
      _id: false,
    },
    questions: { type: [String], default: [] },
    digestText: { type: String, default: "", maxlength: 400_000 },
    mermaidDiagram: { type: String, default: "", maxlength: 20_000 },
    overview: { type: Schema.Types.Mixed, default: undefined },
    architectureDiagram: { type: Schema.Types.Mixed, default: undefined },
    slidesV2: { type: Schema.Types.Mixed, default: undefined },
    impactCache: { type: Schema.Types.Mixed, default: undefined },
    archContext: { type: Schema.Types.Mixed, default: undefined },
  },
  { collection: "repolens_analyses", timestamps: true },
);

// Required unique index including owner, repo, AND analyzerVersion so analyser updates never serve stale cache!
repoAnalysisSchema.index(
  { userId: 1, owner: 1, repo: 1, commitSha: 1, language: 1, analyzerVersion: 1 },
  { unique: true },
);
repoAnalysisSchema.index({ userId: 1, createdAt: -1 });

export type RepoAnalysisDoc = HydratedDocument<IRepoAnalysis>;
export const RepoAnalysisModel: Model<IRepoAnalysis> = mongoose.models.RepoAnalysis
  ? mongoose.model<IRepoAnalysis>("RepoAnalysis")
  : mongoose.model<IRepoAnalysis>("RepoAnalysis", repoAnalysisSchema);

/* -------------------------------------------------------------------------- */
/* 2. DefenceAttempt (no audio stored)                                        */
/* -------------------------------------------------------------------------- */
export interface IDefenceAttempt {
  userId: Types.ObjectId;
  analysisId: Types.ObjectId;
  questionIndex: number;
  question: string;
  transcript: string;
  verdict: "Clear" | "Needs practice";
  feedback: string;
  clarityScore: number | null;
  correctnessScore: number | null;
  createdAt: Date;
}

const defenceAttemptSchema = new Schema<IDefenceAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: "RepoAnalysis", required: true, index: true },
    questionIndex: { type: Number, required: true, min: 0, max: 10 },
    question: { type: String, required: true, maxlength: 600 },
    transcript: { type: String, required: true, maxlength: 4000 },
    verdict: { type: String, enum: ["Clear", "Needs practice"], required: true },
    feedback: { type: String, required: true, maxlength: 1000 },
    clarityScore: { type: Number, default: null, min: 1, max: 5 },
    correctnessScore: { type: Number, default: null, min: 1, max: 5 },
  },
  { collection: "repolens_defences", timestamps: { createdAt: true, updatedAt: false } },
);

export const DefenceAttemptModel: Model<IDefenceAttempt> = mongoose.models.DefenceAttempt
  ? mongoose.model<IDefenceAttempt>("DefenceAttempt")
  : mongoose.model<IDefenceAttempt>("DefenceAttempt", defenceAttemptSchema);

/* -------------------------------------------------------------------------- */
/* 3. Chunk summary cache by content hash (14-day TTL protects credits)       */
/* -------------------------------------------------------------------------- */
export interface IRepoChunkCache {
  contentHash: string;
  summary: string;
  createdAt: Date;
}

const repoChunkCacheSchema = new Schema<IRepoChunkCache>(
  {
    contentHash: { type: String, required: true, unique: true, maxlength: 64 },
    summary: { type: String, required: true, maxlength: 2000 },
  },
  { collection: "repolens_chunk_cache", timestamps: { createdAt: true, updatedAt: false } },
);

repoChunkCacheSchema.index({ createdAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 });

export const RepoChunkCacheModel: Model<IRepoChunkCache> = mongoose.models.RepoChunkCache
  ? mongoose.model<IRepoChunkCache>("RepoChunkCache")
  : mongoose.model<IRepoChunkCache>("RepoChunkCache", repoChunkCacheSchema);

/* -------------------------------------------------------------------------- */
/* 4. Background analysis job tracker (24-hour TTL)                           */
/* -------------------------------------------------------------------------- */
export interface IRepoJob {
  userId: Types.ObjectId;
  owner: string;
  repo: string;
  repoUrl: string;
  language: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  progressPercent: number;
  stageLabel: string;
  analysisId: Types.ObjectId | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const repoJobSchema = new Schema<IRepoJob>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    owner: { type: String, required: true },
    repo: { type: String, required: true },
    repoUrl: { type: String, required: true },
    language: { type: String, required: true, default: "en-IN" },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed", "cancelled"],
      default: "queued",
    },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    stageLabel: { type: String, default: "Queued" },
    analysisId: { type: Schema.Types.ObjectId, ref: "RepoAnalysis", default: null },
    errorMessage: { type: String, default: null, maxlength: 400 },
  },
  { collection: "repolens_jobs", timestamps: true },
);

repoJobSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const RepoJobModel: Model<IRepoJob> = mongoose.models.RepoJob
  ? mongoose.model<IRepoJob>("RepoJob")
  : mongoose.model<IRepoJob>("RepoJob", repoJobSchema);

