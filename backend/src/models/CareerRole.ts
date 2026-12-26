import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";

export type CareerExperienceLevel = "entry" | "mid" | "senior" | "all";

export interface ICareerRole {
  slug: string;
  title: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
  typicalRoles: string[];
  dayInLife: string;
  isActive: boolean;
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
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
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
    workEnvironment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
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
    competencies: doc.competencies,
    experienceLevel: doc.experienceLevel,
    workEnvironment: doc.workEnvironment,
    typicalRoles: doc.typicalRoles,
    dayInLife: doc.dayInLife,
  };
}

export const CareerRoleModel: Model<ICareerRole> = mongoose.models.CareerRole
  ? mongoose.model<ICareerRole>("CareerRole")
  : mongoose.model<ICareerRole>("CareerRole", careerRoleSchema);

