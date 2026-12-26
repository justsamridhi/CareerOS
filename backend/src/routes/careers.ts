import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  CareerRecommendationModel,
  toCareerRecommendationDto,
  type IRecommendedRole,
} from "../models/CareerRecommendation.js";
import { CareerRoleModel, toCareerRoleDto } from "../models/CareerRole.js";
import { JobPostingModel, toJobPostingDto } from "../models/JobPosting.js";
import {
  UserLearningResourceModel,
  toLearningResourceDto,
} from "../models/UserLearningResource.js";
import { UserModel, normalizeProfile, type IUserProfile } from "../models/User.js";
import { recommendRolesWithSarvam } from "../services/sarvamGuide.js";
import { runRoleMatch, validateResumeUpload } from "../services/roleMatchService.js";
import { computeSkillMatch } from "../utils/skillMatch.js";
import { normalizeSkillList } from "../utils/skillNormalization.js";
import {
  careerSlugParamSchema,
  createLearningResourceSchema,
  guideAnswersSchema,
  listCareersQuerySchema,
  resourceIdParamSchema,
  roleMatchInputSchema,
  toggleLearningResourceSchema,
} from "../validators/careers.js";

export const careersRouter = Router();

const roleMatchRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many Role Match requests. Please wait a few minutes and try again.",
    },
  },
});

const guideRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) {
      return `user:${authReq.user.id}`;
    }
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "You have reached the career guide limit for now. Please try again in a few minutes.",
    },
  },
});

type MissingQuestionId = "interests" | "primaryGoal" | "skills" | "workPreference";

function getMissingQuestions(profile: IUserProfile): MissingQuestionId[] {
  const missing: MissingQuestionId[] = [];
  if (profile.careerInterests.length === 0 && !profile.customInterest.trim()) {
    missing.push("interests");
  }
  if (!profile.primaryGoal.trim() && !profile.careerGoals.trim()) {
    missing.push("primaryGoal");
  }
  if (profile.skills.length === 0) {
    missing.push("skills");
  }
  if (profile.workingStyle.length === 0 && !profile.experienceLevel) {
    missing.push("workPreference");
  }
  return missing;
}

function splitSkillText(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

careersRouter.get("/skill-suggestions", async (_req, res) => {
  const roles = await CareerRoleModel.find({ isActive: true }).exec();
  const skills = normalizeSkillList(roles.flatMap((r) => r.requiredSkills)).sort((a, b) =>
    a.localeCompare(b),
  );
  res.status(200).json({
    success: true,
    data: { skills },
  });
});

careersRouter.post("/role-match", roleMatchRateLimiter, async (req, res) => {
  const input = roleMatchInputSchema.parse(req.body ?? {});

  if (input.resumeUpload) {
    validateResumeUpload(input.resumeUpload);
  }

  const activeRoles = await CareerRoleModel.find({ isActive: true })
    .select("+embedding")
    .exec();

  if (activeRoles.length === 0) {
    throw new AppError(503, "CATALOGUE_EMPTY", "No active career roles are available right now.");
  }

  const matchResult = await runRoleMatch({
    candidate: {
      skills: input.skills,
      skillEvidence: input.skillEvidence,
      description: input.description,
      experienceLevel: input.experienceLevel,
      yearsExperience: input.yearsExperience,
      education: input.education,
      interests: input.interests,
      preferredWorkMode: input.preferredWorkMode,
      preferredLocation: input.preferredLocation,
    },
    activeRoles,
    useEmbeddings: true,
  });

  // Never persist guest resume contents or guest candidate profiles
  res.status(200).json({
    success: true,
    data: matchResult,
  });
});

careersRouter.post("/role-match/refine", roleMatchRateLimiter, async (req, res) => {
  const input = roleMatchInputSchema.parse(req.body ?? {});

  const activeRoles = await CareerRoleModel.find({ isActive: true })
    .select("+embedding")
    .exec();

  if (activeRoles.length === 0) {
    throw new AppError(503, "CATALOGUE_EMPTY", "No active career roles are available right now.");
  }

  const matchResult = await runRoleMatch({
    candidate: {
      skills: input.skills,
      skillEvidence: input.skillEvidence,
      description: input.description,
      experienceLevel: input.experienceLevel,
      yearsExperience: input.yearsExperience,
      education: input.education,
      interests: input.interests,
      preferredWorkMode: input.preferredWorkMode,
      preferredLocation: input.preferredLocation,
    },
    activeRoles,
    useEmbeddings: true,
  });

  res.status(200).json({
    success: true,
    data: matchResult,
  });
});

careersRouter.get(
  "/guide/latest",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const [user, latestDoc, activeRoles] = await Promise.all([
      UserModel.findById(userId).exec(),
      CareerRecommendationModel.findOne({ userId }).sort({ createdAt: -1 }).exec(),
      CareerRoleModel.find({ isActive: true }).exec(),
    ]);

    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    }

    const profile = normalizeProfile(user.profile);
    const activeSlugs = new Set(activeRoles.map((role) => role.slug));

    res.status(200).json({
      success: true,
      data: {
        latest: latestDoc ? toCareerRecommendationDto(latestDoc, activeSlugs) : null,
        missingQuestions: getMissingQuestions(profile),
        profileSkills: profile.skills,
      },
    });
  },
);

careersRouter.post(
  "/guide/recommend",
  csrfOriginCheck,
  requireAuth,
  guideRateLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const answers = guideAnswersSchema.parse(req.body ?? {});

    const [user, activeRoles] = await Promise.all([
      UserModel.findById(userId).exec(),
      CareerRoleModel.find({ isActive: true }).exec(),
    ]);

    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    }

    if (activeRoles.length === 0) {
      throw new AppError(
        503,
        "CATALOGUE_EMPTY",
        "No active career roles are available right now.",
      );
    }

    const profile = normalizeProfile(user.profile);
    const aiOutput = await recommendRolesWithSarvam({
      profile,
      answers,
      activeRoles,
    });

    const roleBySlug = new Map(activeRoles.map((role) => [role.slug, role]));
    const activeSlugs = new Set(activeRoles.map((role) => role.slug));
    const combinedSkills = [...profile.skills, ...splitSkillText(answers.skills)];

    const recommendations: IRecommendedRole[] = aiOutput.recommendations.map((item) => {
      const role = roleBySlug.get(item.slug);
      if (!role) {
        throw new AppError(
          502,
          "AI_UNKNOWN_ROLE",
          "The career guide suggested a role that is not in the active catalogue.",
        );
      }
      const match = computeSkillMatch(combinedSkills, role.requiredSkills);
      return {
        slug: role.slug,
        title: role.title,
        industry: role.industry,
        fitType: item.fitType,
        whyItFits: item.whyItFits,
        youListSkills: match.youListSkills,
        toBuildSkills: match.toBuildSkills,
        matchedCount: match.matchedCount,
        totalSkills: match.totalSkills,
      };
    });

    const saved = await CareerRecommendationModel.create({
      userId,
      status: aiOutput.hasGoodMatch && recommendations.length > 0 ? "matched" : "no_good_match",
      summary: aiOutput.summary,
      recommendations,
      answers: {
        interests: answers.interests ?? "",
        primaryGoal: answers.primaryGoal ?? "",
        skills: answers.skills ?? "",
        workPreference: answers.workPreference ?? "",
      },
    });

    res.status(201).json({
      success: true,
      data: {
        recommendation: toCareerRecommendationDto(saved, activeSlugs),
      },
    });
  },
);

careersRouter.get("/", async (req, res) => {
  const query = listCareersQuerySchema.parse(req.query);

  const filter: Record<string, unknown> = { isActive: true };

  if (query.industry) {
    filter.industry = query.industry;
  }

  if (query.experienceLevel) {
    filter.experienceLevel = query.experienceLevel;
  }

  if (query.skill) {
    filter.requiredSkills = new RegExp(escapeRegex(query.skill), "i");
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { title: pattern },
      { industry: pattern },
      { description: pattern },
      { requiredSkills: pattern },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const sortSpec: Record<string, 1 | -1> =
    query.sort === "title_asc" ? { title: 1 } : { industry: 1, title: 1 };

  const [docs, total, industries] = await Promise.all([
    CareerRoleModel.find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(query.limit)
      .exec(),
    CareerRoleModel.countDocuments(filter).exec(),
    CareerRoleModel.distinct("industry", { isActive: true }).exec(),
  ]);

  const sortedIndustries = industries
    .filter((item): item is string => typeof item === "string")
    .sort((a, b) => a.localeCompare(b));

  const totalPages = total === 0 ? 1 : Math.ceil(total / query.limit);

  res.status(200).json({
    success: true,
    data: {
      careers: docs.map((doc) => toCareerRoleDto(doc)),
      industries: sortedIndustries,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
    },
  });
});

careersRouter.get("/saved", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const user = await UserModel.findById(userId).exec();
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
  }

  const savedSlugs = normalizeProfile(user.profile).savedCareerSlugs;
  if (savedSlugs.length === 0) {
    res.status(200).json({
      success: true,
      data: { savedCareerSlugs: [], careers: [] },
    });
    return;
  }

  const roles = await CareerRoleModel.find({
    slug: { $in: savedSlugs },
    isActive: true,
  })
    .sort({ title: 1 })
    .exec();

  res.status(200).json({
    success: true,
    data: {
      savedCareerSlugs: savedSlugs,
      careers: roles.map((doc) => toCareerRoleDto(doc)),
    },
  });
});

careersRouter.patch(
  "/resources/:id",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { id } = resourceIdParamSchema.parse(req.params);
    const { completed } = toggleLearningResourceSchema.parse(req.body);

    const updated = await UserLearningResourceModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: { completed } },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "RESOURCE_NOT_FOUND", "Learning resource not found.");
    }

    res.status(200).json({
      success: true,
      data: { resource: toLearningResourceDto(updated) },
    });
  },
);

careersRouter.delete(
  "/resources/:id",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { id } = resourceIdParamSchema.parse(req.params);
    const deleted = await UserLearningResourceModel.findOneAndDelete({
      _id: id,
      userId,
    }).exec();

    if (!deleted) {
      throw new AppError(404, "RESOURCE_NOT_FOUND", "Learning resource not found.");
    }

    res.status(200).json({
      success: true,
      data: { deletedId: id },
    });
  },
);

careersRouter.get("/:slug/analysis", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const { slug } = careerSlugParamSchema.parse(req.params);

  const [user, role, resources] = await Promise.all([
    UserModel.findById(userId).exec(),
    CareerRoleModel.findOne({ slug, isActive: true }).exec(),
    UserLearningResourceModel.find({ userId, careerSlug: slug })
      .sort({ createdAt: -1 })
      .exec(),
  ]);

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
  }
  if (!role) {
    throw new AppError(404, "CAREER_NOT_FOUND", "Career role not found.");
  }

  const profile = normalizeProfile(user.profile);
  const skillMatch = computeSkillMatch(profile.skills, role.requiredSkills);

  res.status(200).json({
    success: true,
    data: {
      career: toCareerRoleDto(role),
      skillMatch,
      isSaved: profile.savedCareerSlugs.includes(slug),
      compensation: null,
      compensationStatus: "unverified_unavailable",
      sources: {
        roleData: "curated_catalogue",
        skillMatch: "user_profile_deterministic",
      },
      resources: resources.map((doc) => toLearningResourceDto(doc)),
    },
  });
});

careersRouter.post(
  "/:slug/save",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { slug } = careerSlugParamSchema.parse(req.params);
    const role = await CareerRoleModel.findOne({ slug, isActive: true }).exec();
    if (!role) {
      throw new AppError(404, "CAREER_NOT_FOUND", "Career role not found or inactive.");
    }

    const updated = await UserModel.findByIdAndUpdate(
      userId,
      { $addToSet: { "profile.savedCareerSlugs": slug } },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    }

    res.status(200).json({
      success: true,
      data: {
        savedCareerSlugs: normalizeProfile(updated.profile).savedCareerSlugs,
      },
    });
  },
);

careersRouter.delete(
  "/:slug/save",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { slug } = careerSlugParamSchema.parse(req.params);

    const updated = await UserModel.findByIdAndUpdate(
      userId,
      { $pull: { "profile.savedCareerSlugs": slug } },
      { new: true },
    ).exec();

    if (!updated) {
      throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
    }

    res.status(200).json({
      success: true,
      data: {
        savedCareerSlugs: normalizeProfile(updated.profile).savedCareerSlugs,
      },
    });
  },
);

careersRouter.post(
  "/:slug/resources",
  csrfOriginCheck,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
    }

    const { slug } = careerSlugParamSchema.parse(req.params);
    const input = createLearningResourceSchema.parse(req.body);

    const role = await CareerRoleModel.findOne({ slug, isActive: true }).exec();
    if (!role) {
      throw new AppError(404, "CAREER_NOT_FOUND", "Career role not found.");
    }

    const created = await UserLearningResourceModel.create({
      userId,
      careerSlug: slug,
      skill: input.skill,
      title: input.title,
      url: input.url,
      resourceType: input.resourceType,
      completed: false,
    });

    res.status(201).json({
      success: true,
      data: { resource: toLearningResourceDto(created) },
    });
  },
);

careersRouter.get("/:slug/jobs", async (req, res) => {
  const { slug } = careerSlugParamSchema.parse(req.params);
  const role = await CareerRoleModel.findOne({ slug, isActive: true }).exec();
  if (!role) {
    throw new AppError(404, "CAREER_NOT_FOUND", "Career role not found.");
  }

  const docs = await JobPostingModel.find({
    linkedCareerRoleSlugs: slug,
    isActive: true,
  })
    .sort({ publishedAt: -1, fetchedAt: -1 })
    .limit(20)
    .exec();

  res.status(200).json({
    success: true,
    data: {
      roleSlug: slug,
      roleTitle: role.title,
      total: docs.length,
      jobs: docs.map((doc) => toJobPostingDto(doc)),
      emptyMessage: docs.length === 0 ? "No live job description found." : null,
    },
  });
});

careersRouter.get("/:slug", async (req, res) => {
  const { slug } = careerSlugParamSchema.parse(req.params);

  const doc = await CareerRoleModel.findOne({ slug, isActive: true }).exec();
  if (!doc) {
    throw new AppError(404, "CAREER_NOT_FOUND", "Career role not found.");
  }

  res.status(200).json({
    success: true,
    data: {
      career: toCareerRoleDto(doc),
    },
  });
});
