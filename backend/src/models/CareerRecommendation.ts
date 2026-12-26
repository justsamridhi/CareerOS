import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";

export type RecommendationFitType = "next_step" | "sideways";

export interface IRecommendedRole {
  slug: string;
  title: string;
  industry: string;
  fitType: RecommendationFitType;
  whyItFits: string;
  youListSkills: string[];
  toBuildSkills: string[];
  matchedCount: number;
  totalSkills: number;
}

export interface IGuideAnswers {
  interests?: string;
  primaryGoal?: string;
  skills?: string;
  workPreference?: string;
}

export interface ICareerRecommendation {
  userId: Types.ObjectId;
  status: "matched" | "no_good_match";
  summary: string;
  recommendations: IRecommendedRole[];
  answers: IGuideAnswers;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecommendedRoleDto extends IRecommendedRole {
  isAvailable: boolean;
}

export interface CareerRecommendationDto {
  id: string;
  status: "matched" | "no_good_match";
  summary: string;
  recommendations: RecommendedRoleDto[];
  answers: IGuideAnswers;
  createdAt: string;
}

export type CareerRecommendationDoc = HydratedDocument<ICareerRecommendation>;

const recommendedRoleSchema = new Schema<IRecommendedRole>(
  {
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    industry: { type: String, required: true, trim: true, maxlength: 80 },
    fitType: { type: String, enum: ["next_step", "sideways"], required: true },
    whyItFits: { type: String, required: true, trim: true, maxlength: 400 },
    youListSkills: { type: [String], default: [] },
    toBuildSkills: { type: [String], default: [] },
    matchedCount: { type: Number, required: true, min: 0 },
    totalSkills: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const guideAnswersSchema = new Schema<IGuideAnswers>(
  {
    interests: { type: String, trim: true, maxlength: 300 },
    primaryGoal: { type: String, trim: true, maxlength: 300 },
    skills: { type: String, trim: true, maxlength: 400 },
    workPreference: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const careerRecommendationSchema = new Schema<ICareerRecommendation>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["matched", "no_good_match"],
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    recommendations: {
      type: [recommendedRoleSchema],
      default: [],
    },
    answers: {
      type: guideAnswersSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  },
);

careerRecommendationSchema.index({ userId: 1, createdAt: -1 });

export function toCareerRecommendationDto(
  doc: CareerRecommendationDoc,
  activeSlugs: ReadonlySet<string>,
): CareerRecommendationDto {
  return {
    id: doc._id.toString(),
    status: doc.status,
    summary: doc.summary,
    recommendations: doc.recommendations.map((rec) => ({
      slug: rec.slug,
      title: rec.title,
      industry: rec.industry,
      fitType: rec.fitType,
      whyItFits: rec.whyItFits,
      youListSkills: rec.youListSkills,
      toBuildSkills: rec.toBuildSkills,
      matchedCount: rec.matchedCount,
      totalSkills: rec.totalSkills,
      isAvailable: activeSlugs.has(rec.slug),
    })),
    answers: {
      interests: doc.answers?.interests ?? "",
      primaryGoal: doc.answers?.primaryGoal ?? "",
      skills: doc.answers?.skills ?? "",
      workPreference: doc.answers?.workPreference ?? "",
    },
    createdAt: doc.createdAt.toISOString(),
  };
}

export const CareerRecommendationModel: Model<ICareerRecommendation> = mongoose.models
  .CareerRecommendation
  ? mongoose.model<ICareerRecommendation>("CareerRecommendation")
  : mongoose.model<ICareerRecommendation>("CareerRecommendation", careerRecommendationSchema);

