import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";

export type CareerExperienceLevel = "entry" | "mid" | "senior" | "all";
export type CareerWorkMode = "remote" | "hybrid" | "onsite" | "flexible";

export interface ICareerRole {
  slug: string;
  title: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  mustHaveSkills?: string[];
  niceToHaveSkills?: string[];
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  minYearsExperience?: number | null;
  workEnvironment: string;
  workMode?: CareerWorkMode;
  typicalRoles: string[];
  dayInLife: string;
  isActive: boolean;
  embedding?: number[];
  embeddingModel?: string;
  embeddingContentHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CareerRoleDto {
  id: string;
  slug: string;
  title: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  minYearsExperience: number | null;
  workEnvironment: string;
  workMode?: CareerWorkMode;
  typicalRoles: string[];
  dayInLife: string;
}

export type CareerRoleDoc = HydratedDocument<ICareerRole>;

const careerRoleSchema = new Schema<ICareerRole>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 100,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    industry: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    responsibilities: {
      type: [String],
      default: [],
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    mustHaveSkills: {
      type: [String],
      default: [],
    },
    niceToHaveSkills: {
      type: [String],
      default: [],
    },
    competencies: {
      type: [String],
      default: [],
    },
    experienceLevel: {
      type: String,
      enum: ["entry", "mid", "senior", "all"],
      default: "entry",
      required: true,
    },
    minYearsExperience: {
      type: Number,
      default: null,
      min: 0,
      max: 40,
    },
    workEnvironment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    workMode: {
      type: String,
      enum: ["remote", "hybrid", "onsite", "flexible"],
    },
    typicalRoles: {
      type: [String],
      default: [],
    },
    dayInLife: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    embedding: {
      type: [Number],
      default: undefined,
      select: false,
    },
    embeddingModel: {
      type: String,
      default: undefined,
    },
    embeddingContentHash: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
  },
);

careerRoleSchema.index({ industry: 1, experienceLevel: 1 });

export function toCareerRoleDto(doc: CareerRoleDoc): CareerRoleDto {
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    title: doc.title,
    industry: doc.industry,
    description: doc.description,
    responsibilities: doc.responsibilities,
    requiredSkills: doc.requiredSkills,
    mustHaveSkills: doc.mustHaveSkills ?? [],
    niceToHaveSkills: doc.niceToHaveSkills ?? [],
    competencies: doc.competencies,
    experienceLevel: doc.experienceLevel,
    minYearsExperience: doc.minYearsExperience ?? null,
    workEnvironment: doc.workEnvironment,
    workMode: doc.workMode,
    typicalRoles: doc.typicalRoles,
    dayInLife: doc.dayInLife,
  };
}

export const CareerRoleModel: Model<ICareerRole> = mongoose.models.CareerRole
  ? mongoose.model<ICareerRole>("CareerRole")
  : mongoose.model<ICareerRole>("CareerRole", careerRoleSchema);

