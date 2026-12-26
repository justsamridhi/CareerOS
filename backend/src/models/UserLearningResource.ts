import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";

export type LearningResourceType = "course" | "docs" | "project" | "mentor" | "gig" | "other";

export interface IUserLearningResource {
  userId: Types.ObjectId;
  careerSlug: string;
  skill: string;
  title: string;
  url: string;
  resourceType: LearningResourceType;
  completed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserLearningResourceDto {
  id: string;
  careerSlug: string;
  skill: string;
  title: string;
  url: string;
  resourceType: LearningResourceType;
  completed: boolean;
  origin: "user_added";
  createdAt: string;
}

export type UserLearningResourceDoc = HydratedDocument<IUserLearningResource>;

const userLearningResourceSchema = new Schema<IUserLearningResource>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    careerSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 100,
    },
    skill: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    resourceType: {
      type: String,
      enum: ["course", "docs", "project", "mentor", "gig", "other"],
      default: "course",
      required: true,
    },
    completed: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  { timestamps: true },
);

userLearningResourceSchema.index({ userId: 1, careerSlug: 1, createdAt: -1 });

export function toLearningResourceDto(doc: UserLearningResourceDoc): UserLearningResourceDto {
  return {
    id: doc._id.toString(),
    careerSlug: doc.careerSlug,
    skill: doc.skill,
    title: doc.title,
    url: doc.url,
    resourceType: doc.resourceType,
    completed: doc.completed,
    origin: "user_added",
    createdAt: doc.createdAt.toISOString(),
  };
}

export const UserLearningResourceModel: Model<IUserLearningResource> = mongoose.models
  .UserLearningResource
  ? mongoose.model<IUserLearningResource>("UserLearningResource")
  : mongoose.model<IUserLearningResource>("UserLearningResource", userLearningResourceSchema);

