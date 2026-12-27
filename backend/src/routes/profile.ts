import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { CareerRoleModel } from "../models/CareerRole.js";
import { UserModel, normalizeProfile } from "../models/User.js";
import { extractProfileWithSarvam } from "../services/profileImportSarvam.js";
import { updateProfileSchema } from "../validators/profile.js";

export const profileRouter = Router();

const profileImportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many AI profile import requests. Please wait a few minutes.",
    },
  },
});

const importAiBodySchema = z.object({
  rawText: z.string().trim().min(5, "Paste your career details first.").max(12_000),
});

profileRouter.use(csrfOriginCheck);
profileRouter.use(requireAuth);

profileRouter.post("/import-ai", profileImportLimiter, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const input = importAiBodySchema.parse(req.body);
  const extracted = await extractProfileWithSarvam(input.rawText);
  if (!extracted.ok) {
    throw new AppError(
      502,
      extracted.code,
      "Sarvam AI could not extract your profile right now. Please try again or continue manually.",
    );
  }

  res.status(200).json({
    success: true,
    data: {
      profile: extracted.profile,
      model: "sarvam-105b",
    },
  });
});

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
    const normalizedSlug = input.selectedStartingRole.trim().toLowerCase();
    if (normalizedSlug) {
      if (!/^[a-z0-9-]+$/.test(normalizedSlug)) {
        throw new AppError(
          400,
          "INVALID_CAREER_ROLE",
          "Selected career role slug is invalid.",
        );
      }
      const existingRole = await CareerRoleModel.findOne({
        slug: normalizedSlug,
        isActive: true,
      }).exec();
      if (!existingRole) {
        throw new AppError(
          400,
          "INVALID_CAREER_ROLE",
          "Selected career role was not found or is no longer active.",
        );
      }
    }
    updateFields["profile.selectedStartingRole"] = normalizedSlug;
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

