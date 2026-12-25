import { Router } from "express";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { UserModel, normalizeProfile } from "../models/User.js";
import { updateProfileSchema } from "../validators/profile.js";

export const profileRouter = Router();

profileRouter.use(csrfOriginCheck);
profileRouter.use(requireAuth);

profileRouter.get("/", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const user = await UserModel.findById(userId).exec();
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
  }

  res.status(200).json({
    success: true,
    data: {
      profile: normalizeProfile(user.profile),
      profileCompleted: user.profileCompleted,
    },
  });
});

profileRouter.put("/", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const input = updateProfileSchema.parse(req.body);
  const updateFields: Record<string, unknown> = {};

  if (input.careerInterests !== undefined) {
    updateFields["profile.careerInterests"] = input.careerInterests;
  }
  if (input.customInterest !== undefined) {
    updateFields["profile.customInterest"] = input.customInterest;
  }
  if (input.rolesAndCourses !== undefined) {
    updateFields["profile.rolesAndCourses"] = input.rolesAndCourses;
  }
  if (input.primaryGoal !== undefined) {
    updateFields["profile.primaryGoal"] = input.primaryGoal;
  }
  if (input.experienceLevel !== undefined) {
    updateFields["profile.experienceLevel"] = input.experienceLevel;
  }
  if (input.workingStyle !== undefined) {
    updateFields["profile.workingStyle"] = input.workingStyle;
  }
  if (input.skills !== undefined) {
    updateFields["profile.skills"] = input.skills;
  }
  if (input.education !== undefined) {
    updateFields["profile.education"] = input.education;
  }
  if (input.projects !== undefined) {
    updateFields["profile.projects"] = input.projects;
  }
  if (input.workExperience !== undefined) {
    updateFields["profile.workExperience"] = input.workExperience;
  }
  if (input.careerGoals !== undefined) {
    updateFields["profile.careerGoals"] = input.careerGoals;
  }
  if (input.selectedStartingRole !== undefined) {
    updateFields["profile.selectedStartingRole"] = input.selectedStartingRole;
  }
  if (input.onboardingStatus !== undefined) {
    updateFields["profile.onboardingStatus"] = input.onboardingStatus;
    if (input.onboardingStatus === "completed") {
      updateFields.profileCompleted = true;
    }
  }

  if (Object.keys(updateFields).length === 0) {
    const current = await UserModel.findById(userId).exec();
    if (!current) {
      throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    }
    res.status(200).json({
      success: true,
      data: {
        profile: normalizeProfile(current.profile),
        profileCompleted: current.profileCompleted,
      },
    });
    return;
  }

  const updated = await UserModel.findByIdAndUpdate(
    userId,
    { $set: updateFields },
    { new: true, runValidators: true },
  ).exec();

  if (!updated) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
  }

  res.status(200).json({
    success: true,
    data: {
      profile: normalizeProfile(updated.profile),
      profileCompleted: updated.profileCompleted,
    },
  });
});

