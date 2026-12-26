import { Router } from "express";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { JobPostingModel, toJobPostingDto } from "../models/JobPosting.js";
import {
  SavedApplicationModel,
  toSavedApplicationDto,
} from "../models/SavedApplication.js";
import { UserModel, normalizeProfile, type UserDoc } from "../models/User.js";
import { computeSkillMatch } from "../utils/skillMatch.js";
import { normalizeSkillList } from "../utils/skillNormalization.js";
import {
  applicationIdParamSchema,
  applicationProfilePatchSchema,
  createSavedApplicationSchema,
  jobPostingIdParamSchema,
  updateSavedApplicationSchema,
} from "../validators/applications.js";

export const applicationsRouter = Router();

applicationsRouter.use(csrfOriginCheck);
applicationsRouter.use(requireAuth);

function buildApplicationProfileDto(user: UserDoc) {
  const profile = normalizeProfile(user.profile);
  return {
    fullName: user.fullName,
    email: user.email,
    phone: profile.phone,
    location: profile.location,
    education: profile.education,
    workExperience: profile.workExperience,
    projects: profile.projects,
    skills: profile.skills,
    certifications: profile.certifications,
    linkedinUrl: profile.linkedinUrl,
    portfolioUrl: profile.portfolioUrl,
    githubUrl: profile.githubUrl,
  };
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

applicationsRouter.get("/profile", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const user = await UserModel.findById(userId).exec();
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User account not found.");

  res.status(200).json({
    success: true,
    data: { profile: buildApplicationProfileDto(user) },
  });
});

applicationsRouter.patch("/profile", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = applicationProfilePatchSchema.parse(req.body);
  const updateFields: Record<string, unknown> = {};

  if (input.fullName !== undefined) updateFields.fullName = input.fullName;
  if (input.phone !== undefined) updateFields["profile.phone"] = input.phone;
  if (input.location !== undefined) updateFields["profile.location"] = input.location;
  if (input.education !== undefined) updateFields["profile.education"] = input.education;
  if (input.workExperience !== undefined) {
    updateFields["profile.workExperience"] = input.workExperience;
  }
  if (input.projects !== undefined) updateFields["profile.projects"] = input.projects;
  if (input.skills !== undefined) {
    updateFields["profile.skills"] = normalizeSkillList(input.skills);
  }
  if (input.certifications !== undefined) {
    updateFields["profile.certifications"] = input.certifications;
  }
  if (input.linkedinUrl !== undefined) updateFields["profile.linkedinUrl"] = input.linkedinUrl;
  if (input.portfolioUrl !== undefined) updateFields["profile.portfolioUrl"] = input.portfolioUrl;
  if (input.githubUrl !== undefined) updateFields["profile.githubUrl"] = input.githubUrl;

  const updated =
    Object.keys(updateFields).length > 0
      ? await UserModel.findByIdAndUpdate(
          userId,
          { $set: updateFields },
          { new: true, runValidators: true },
        ).exec()
      : await UserModel.findById(userId).exec();

  if (!updated) throw new AppError(404, "USER_NOT_FOUND", "User account not found.");

  res.status(200).json({
    success: true,
    data: { profile: buildApplicationProfileDto(updated) },
  });
});

applicationsRouter.post(
  "/:jobPostingId/prepare",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const { jobPostingId } = jobPostingIdParamSchema.parse(req.params);

    const [user, posting, existingApp] = await Promise.all([
      UserModel.findById(userId).exec(),
      JobPostingModel.findById(jobPostingId).exec(),
      SavedApplicationModel.findOne({ userId, jobPostingId }).exec(),
    ]);

    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    if (!posting) throw new AppError(404, "JOB_NOT_FOUND", "Job posting not found.");

    const appProfile = buildApplicationProfileDto(user);
    const requiredChecks: Array<{ key: string; label: string; present: boolean }> = [
      { key: "fullName", label: "Full name", present: Boolean(appProfile.fullName.trim()) },
      { key: "email", label: "Email", present: Boolean(appProfile.email.trim()) },
      { key: "phone", label: "Phone number", present: Boolean(appProfile.phone.trim()) },
      { key: "location", label: "Location", present: Boolean(appProfile.location.trim()) },
      { key: "education", label: "Education", present: Boolean(appProfile.education.trim()) },
      { key: "skills", label: "Skills", present: appProfile.skills.length > 0 },
    ];

    const availableFields = requiredChecks.filter((c) => c.present).map((c) => c.label);
    const missingFields = requiredChecks.filter((c) => !c.present).map((c) => c.label);
    const skillMatch = computeSkillMatch(appProfile.skills, posting.extractedSkills);
    const hasValidApplyUrl = isValidHttpUrl(posting.originalUrl);

    res.status(200).json({
      success: true,
      data: {
        job: toJobPostingDto(posting),
        profile: appProfile,
        readiness: {
          availableFields,
          missingFields,
          matchedSkills: skillMatch.youListSkills,
          skillsToReview: skillMatch.toBuildSkills,
          hasValidApplyUrl,
        },
        savedApplication: existingApp ? toSavedApplicationDto(existingApp) : null,
        notice: hasValidApplyUrl
          ? "Your application details are ready. Continue on the company's website to complete and submit your application."
          : "The original employer application link is unavailable or invalid.",
      },
    });
  },
);

applicationsRouter.get("/saved", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const docs = await SavedApplicationModel.find({ userId })
    .sort({ updatedAt: -1 })
    .exec();

  res.status(200).json({
    success: true,
    data: {
      applications: docs.map((doc) => toSavedApplicationDto(doc)),
    },
  });
});

applicationsRouter.post("/saved", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createSavedApplicationSchema.parse(req.body);

  const posting = await JobPostingModel.findById(input.jobPostingId).exec();
  if (!posting) throw new AppError(404, "JOB_NOT_FOUND", "Job posting not found.");

  const existing = await SavedApplicationModel.findOne({
    userId,
    jobPostingId: input.jobPostingId,
  }).exec();

  if (existing) {
    res.status(200).json({
      success: true,
      data: {
        application: toSavedApplicationDto(existing),
        alreadySaved: true,
      },
    });
    return;
  }

  const created = await SavedApplicationModel.create({
    userId,
    jobPostingId: posting._id,
    companyNameSnapshot: posting.companyName,
    jobTitleSnapshot: posting.title,
    originalApplicationUrlSnapshot: posting.originalUrl,
    status: input.status,
    notes: input.notes,
    savedAt: new Date(),
    appliedAt: input.status === "applied" ? new Date() : null,
  });

  res.status(201).json({
    success: true,
    data: {
      application: toSavedApplicationDto(created),
      alreadySaved: false,
    },
  });
});

applicationsRouter.patch("/saved/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = applicationIdParamSchema.parse(req.params);
  const input = updateSavedApplicationSchema.parse(req.body);

  const updateFields: Record<string, unknown> = {};
  if (input.notes !== undefined) updateFields.notes = input.notes;
  if (input.status !== undefined) {
    updateFields.status = input.status;
    if (input.status === "applied") {
      updateFields.appliedAt = new Date();
    } else if (input.status === "saved" || input.status === "preparing") {
      updateFields.appliedAt = null;
    }
  }

  const updated = await SavedApplicationModel.findOneAndUpdate(
    { _id: id, userId },
    { $set: updateFields },
    { new: true, runValidators: true },
  ).exec();

  if (!updated) {
    throw new AppError(404, "APPLICATION_NOT_FOUND", "Saved application not found.");
  }

  res.status(200).json({
    success: true,
    data: { application: toSavedApplicationDto(updated) },
  });
});

applicationsRouter.delete("/saved/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const { id } = applicationIdParamSchema.parse(req.params);
  const deleted = await SavedApplicationModel.findOneAndDelete({
    _id: id,
    userId,
  }).exec();

  if (!deleted) {
    throw new AppError(404, "APPLICATION_NOT_FOUND", "Saved application not found.");
  }

  res.status(200).json({
    success: true,
    data: { deletedId: id },
  });
});

