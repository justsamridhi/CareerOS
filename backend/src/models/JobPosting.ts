import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";
import type { JobProviderName } from "../config/jobBoards.js";
import type { NormalizedWorkMode } from "../services/jobProviders/types.js";
import type {
  OpportunityType,
  VerificationStatus,
} from "../services/opportunityClassifier.js";

export type ExtractionStatus = "pending" | "completed" | "failed" | "skipped";

export interface IJobPosting {
  provider: JobProviderName;
  externalId: string;
  companyName: string;
  boardId: string;
  title: string;
  opportunityType: OpportunityType;
  descriptionText: string;
  originalDescription: string;
  descriptionHash: string;
  location: string;
  isIndiaEligible: boolean;
  workMode: NormalizedWorkMode;
  employmentType: string;
  department: string;
  industry: string;
  experienceRequirements: string;
  eligibility: string;
  deadline: Date | null;
  salary: string | null;
  originalUrl: string;
  publishedAt: Date | null;
  fetchedAt: Date;
  lastSeenAt: Date;
  lastVerifiedAt: Date | null;
  verificationStatus: VerificationStatus;
  isActive: boolean;
  linkedCareerRoleSlugs: string[];
  linkRationale: string[];
  extractedSkills: string[];
  extractedPreferredSkills: string[];
  extractedResponsibilities: string[];
  extractedExperience: string;
  extractedEducation: string;
  extractionStatus: ExtractionStatus;
  extractionModel: string | null;
  extractionVersion: string;
  extractedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobPostingDto {
  id: string;
  provider: JobProviderName;
  externalId: string;
  companyName: string;
  title: string;
  opportunityType: OpportunityType;
  descriptionText: string;
  location: string;
  isIndiaEligible: boolean;
  workMode: NormalizedWorkMode;
  employmentType: string;
  department: string;
  industry: string;
  experienceRequirements: string;
  eligibility: string;
  deadline: string | null;
  salary: string | null;
  originalUrl: string;
  publishedAt: string | null;
  fetchedAt: string;
  lastVerifiedAt: string | null;
  verificationStatus: VerificationStatus;
  isActive: boolean;
  linkedCareerRoleSlugs: string[];
  extractedSkills: string[];
  extractedPreferredSkills: string[];
  extractedResponsibilities: string[];
  extractedExperience: string;
  extractedEducation: string;
  extractionStatus: ExtractionStatus;
}

export type JobPostingDoc = HydratedDocument<IJobPosting>;

const jobPostingSchema = new Schema<IJobPosting>(
  {
    provider: {
      type: String,
      enum: ["greenhouse", "lever", "ashby"],
      required: true,
    },
    externalId: { type: String, required: true, trim: true, maxlength: 160 },
    companyName: { type: String, required: true, trim: true, maxlength: 120 },
    boardId: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    opportunityType: {
      type: String,
      enum: [
        "full_time",
        "part_time",
        "internship",
        "research_internship",
        "research_assistant",
        "research_opportunity",
        "hackathon",
        "fellowship",
        "entry_level",
        "graduate_program",
        "other",
      ],
      default: "full_time",
      required: true,
    },
    descriptionText: { type: String, default: "", maxlength: 40_000 },
    originalDescription: { type: String, default: "", maxlength: 60_000 },
    descriptionHash: { type: String, required: true, maxlength: 64 },
    location: { type: String, default: "", trim: true, maxlength: 200 },
    isIndiaEligible: { type: Boolean, default: false, required: true },
    workMode: {
      type: String,
      enum: ["remote", "hybrid", "onsite", "not_stated"],
      default: "not_stated",
      required: true,
    },
    employmentType: { type: String, default: "", trim: true, maxlength: 100 },
    department: { type: String, default: "", trim: true, maxlength: 120 },
    industry: { type: String, default: "", trim: true, maxlength: 80 },
    experienceRequirements: { type: String, default: "", trim: true, maxlength: 400 },
    eligibility: { type: String, default: "", trim: true, maxlength: 400 },
    deadline: { type: Date, default: null },
    salary: { type: String, default: null, maxlength: 160 },
    originalUrl: { type: String, required: true, trim: true, maxlength: 600 },
    publishedAt: { type: Date, default: null },
    fetchedAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    lastVerifiedAt: { type: Date, default: null },
    verificationStatus: {
      type: String,
      enum: ["verified", "unverified", "stale", "expired", "unavailable"],
      default: "verified",
      required: true,
    },
    isActive: { type: Boolean, default: true, required: true },
    linkedCareerRoleSlugs: { type: [String], default: [] },
    linkRationale: { type: [String], default: [] },
    extractedSkills: { type: [String], default: [] },
    extractedPreferredSkills: { type: [String], default: [] },
    extractedResponsibilities: { type: [String], default: [] },
    extractedExperience: { type: String, default: "", maxlength: 400 },
    extractedEducation: { type: String, default: "", maxlength: 300 },
    extractionStatus: {
      type: String,
      enum: ["pending", "completed", "failed", "skipped"],
      default: "pending",
      required: true,
    },
    extractionModel: { type: String, default: null },
    extractionVersion: { type: String, default: "1.0" },
    extractedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

jobPostingSchema.index({ provider: 1, externalId: 1 }, { unique: true });
jobPostingSchema.index({ isActive: 1, fetchedAt: -1 });
jobPostingSchema.index({ companyName: 1, location: 1 });
jobPostingSchema.index({ linkedCareerRoleSlugs: 1, isActive: 1 });
jobPostingSchema.index({ workMode: 1, isActive: 1 });
jobPostingSchema.index({ opportunityType: 1, isActive: 1 });
jobPostingSchema.index({ verificationStatus: 1, isActive: 1 });
jobPostingSchema.index({ isIndiaEligible: 1, isActive: 1 });

export function toJobPostingDto(doc: JobPostingDoc): JobPostingDto {
  return {
    id: doc._id.toString(),
    provider: doc.provider,
    externalId: doc.externalId,
    companyName: doc.companyName,
    title: doc.title,
    opportunityType: doc.opportunityType ?? "full_time",
    descriptionText: doc.descriptionText,
    location: doc.location,
    isIndiaEligible: Boolean(doc.isIndiaEligible),
    workMode: doc.workMode,
    employmentType: doc.employmentType,
    department: doc.department,
    industry: doc.industry,
    experienceRequirements: doc.experienceRequirements,
    eligibility: doc.eligibility ?? "",
    deadline: doc.deadline ? doc.deadline.toISOString() : null,
    salary: doc.salary,
    originalUrl: doc.originalUrl,
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    fetchedAt: doc.fetchedAt.toISOString(),
    lastVerifiedAt: doc.lastVerifiedAt ? doc.lastVerifiedAt.toISOString() : null,
    verificationStatus: doc.verificationStatus ?? "unverified",
    isActive: doc.isActive,
    linkedCareerRoleSlugs: doc.linkedCareerRoleSlugs,
    extractedSkills: doc.extractedSkills,
    extractedPreferredSkills: doc.extractedPreferredSkills,
    extractedResponsibilities: doc.extractedResponsibilities,
    extractedExperience: doc.extractedExperience,
    extractedEducation: doc.extractedEducation,
    extractionStatus: doc.extractionStatus,
  };
}

export const JobPostingModel: Model<IJobPosting> = mongoose.models.JobPosting
  ? mongoose.model<IJobPosting>("JobPosting")
  : mongoose.model<IJobPosting>("JobPosting", jobPostingSchema);

