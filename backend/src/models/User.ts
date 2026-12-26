import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";

export type OnboardingStatus = "not_started" | "in_progress" | "skipped" | "completed";
export type ExperienceLevel = "" | "beginner" | "exploring" | "some_experience" | "experienced";
export type ProfileSkillSource =
  | "resume"
  | "project"
  | "education"
  | "certification"
  | "declared";

export interface ISkillEvidence {
  skill: string;
  canonicalSkill: string;
  source: ProfileSkillSource;
  note?: string;
}

export interface IUserProfile {
  careerInterests: string[];
  customInterest: string;
  rolesAndCourses: string[];
  primaryGoal: string;
  experienceLevel: ExperienceLevel;
  workingStyle: string[];
  skills: string[];
  skillEvidence?: ISkillEvidence[];
  education: string;
  projects: string;
  workExperience: string;
  careerGoals: string;
  selectedStartingRole: string;
  savedCareerSlugs: string[];
  phone: string;
  location: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  certifications: string[];
  onboardingStatus: OnboardingStatus;
}

export const DEFAULT_USER_PROFILE: IUserProfile = {
  careerInterests: [],
  customInterest: "",
  rolesAndCourses: [],
  primaryGoal: "",
  experienceLevel: "",
  workingStyle: [],
  skills: [],
  education: "",
  projects: "",
  workExperience: "",
  careerGoals: "",
  selectedStartingRole: "",
  savedCareerSlugs: [],
  phone: "",
  location: "",
  linkedinUrl: "",
  portfolioUrl: "",
  githubUrl: "",
  certifications: [],
  onboardingStatus: "not_started",
};

export interface IUser {
  fullName: string;
  email: string;
  passwordHash: string;
  role: "student" | "admin";
  profileCompleted: boolean;
  tokenVersion: number;
  profile: IUserProfile;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  role: "student" | "admin";
  profileCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UserDoc = HydratedDocument<IUser>;

const userProfileSchema = new Schema<IUserProfile>(
  {
    careerInterests: { type: [String], default: [] },
    customInterest: { type: String, default: "", trim: true, maxlength: 100 },
    rolesAndCourses: { type: [String], default: [] },
    primaryGoal: { type: String, default: "", trim: true, maxlength: 160 },
    experienceLevel: {
      type: String,
      enum: ["", "beginner", "exploring", "some_experience", "experienced"],
      default: "",
    },
    workingStyle: { type: [String], default: [] },
    skills: { type: [String], default: [] },
    skillEvidence: {
      type: [
        new Schema<ISkillEvidence>(
          {
            skill: { type: String, required: true, trim: true, maxlength: 60 },
            canonicalSkill: { type: String, required: true, trim: true, maxlength: 60 },
            source: {
              type: String,
              enum: ["resume", "project", "education", "certification", "declared"],
              default: "declared",
              required: true,
            },
            note: { type: String, trim: true, maxlength: 180 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    education: { type: String, default: "", trim: true, maxlength: 160 },
    projects: { type: String, default: "", trim: true, maxlength: 1000 },
    workExperience: { type: String, default: "", trim: true, maxlength: 1000 },
    careerGoals: { type: String, default: "", trim: true, maxlength: 600 },
    selectedStartingRole: { type: String, default: "", trim: true, maxlength: 100 },
    savedCareerSlugs: { type: [String], default: [] },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    location: { type: String, default: "", trim: true, maxlength: 120 },
    linkedinUrl: { type: String, default: "", trim: true, maxlength: 300 },
    portfolioUrl: { type: String, default: "", trim: true, maxlength: 300 },
    githubUrl: { type: String, default: "", trim: true, maxlength: 300 },
    certifications: { type: [String], default: [] },
    onboardingStatus: {
      type: String,
      enum: ["not_started", "in_progress", "skipped", "completed"],
      default: "not_started",
    },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
      required: true,
    },
    profileCompleted: {
      type: Boolean,
      default: false,
      required: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      required: true,
    },
    profile: {
      type: userProfileSchema,
      default: () => ({ ...DEFAULT_USER_PROFILE }),
    },
  },
  {
    timestamps: true,
  },
);

export function normalizeProfile(profile?: Partial<IUserProfile> | null): IUserProfile {
  return {
    careerInterests: profile?.careerInterests ?? [],
    customInterest: profile?.customInterest ?? "",
    rolesAndCourses: profile?.rolesAndCourses ?? [],
    primaryGoal: profile?.primaryGoal ?? "",
    experienceLevel: profile?.experienceLevel ?? "",
    workingStyle: profile?.workingStyle ?? [],
    skills: profile?.skills ?? [],
    skillEvidence: profile?.skillEvidence ?? [],
    education: profile?.education ?? "",
    projects: profile?.projects ?? "",
    workExperience: profile?.workExperience ?? "",
    careerGoals: profile?.careerGoals ?? "",
    selectedStartingRole: profile?.selectedStartingRole ?? "",
    savedCareerSlugs: profile?.savedCareerSlugs ?? [],
    phone: profile?.phone ?? "",
    location: profile?.location ?? "",
    linkedinUrl: profile?.linkedinUrl ?? "",
    portfolioUrl: profile?.portfolioUrl ?? "",
    githubUrl: profile?.githubUrl ?? "",
    certifications: profile?.certifications ?? [],
    onboardingStatus: profile?.onboardingStatus ?? "not_started",
  };
}

export function toSafeUser(user: UserDoc): SafeUser {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    profileCompleted: user.profileCompleted,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const UserModel: Model<IUser> = mongoose.models.User
  ? mongoose.model<IUser>("User")
  : mongoose.model<IUser>("User", userSchema);
