import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { JobPostingModel, toJobPostingDto } from "../models/JobPosting.js";
import { refreshConfiguredJobBoards } from "../services/jobSyncService.js";
import { jobIdParamSchema, listJobsQuerySchema } from "../validators/jobs.js";

export const jobsRouter = Router();

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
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
      message: "Job board refresh was triggered recently. Please wait before refreshing again.",
    },
  },
});

jobsRouter.get("/", async (req, res) => {
  const query = listJobsQuerySchema.parse(req.query);
  const filter: Record<string, unknown> = {};

  if (query.activeOnly) filter.isActive = true;
  if (query.workMode) filter.workMode = query.workMode;
  if (query.opportunityType) filter.opportunityType = query.opportunityType;
  if (query.indiaOnly) filter.isIndiaEligible = true;
  if (query.company) filter.companyName = new RegExp(`^${escapeRegex(query.company)}$`, "i");
  if (query.industry) filter.industry = new RegExp(`^${escapeRegex(query.industry)}$`, "i");
  if (query.employmentType) {
    filter.employmentType = new RegExp(escapeRegex(query.employmentType), "i");
  }
  if (query.location) filter.location = new RegExp(escapeRegex(query.location), "i");
  if (query.roleSlug) filter.linkedCareerRoleSlugs = query.roleSlug;
  if (query.skill) {
    const skillPat = new RegExp(escapeRegex(query.skill), "i");
    filter.$and = [
      ...((filter.$and as unknown[]) ?? []),
      { $or: [{ extractedSkills: skillPat }, { descriptionText: skillPat }] },
    ];
  }
  if (query.q) {
    const qPat = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [
      { title: qPat },
      { companyName: qPat },
      { location: qPat },
      { industry: qPat },
      { extractedSkills: qPat },
      { descriptionText: qPat },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total, companies, locations] = await Promise.all([
    JobPostingModel.find(filter)
      .sort({ publishedAt: -1, fetchedAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    JobPostingModel.countDocuments(filter).exec(),
    JobPostingModel.distinct("companyName", { isActive: true }).exec(),
    JobPostingModel.distinct("location", { isActive: true }).exec(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      jobs: docs.map((doc) => toJobPostingDto(doc)),
      facets: {
        companies: companies
          .filter((v): v is string => typeof v === "string" && v.length > 0)
          .sort((a, b) => a.localeCompare(b)),
        locations: locations
          .filter((v): v is string => typeof v === "string" && v.length > 0)
          .sort((a, b) => a.localeCompare(b))
          .slice(0, 50),
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 1 : Math.ceil(total / query.limit),
      },
    },
  });
});

jobsRouter.post(
  "/refresh",
  csrfOriginCheck,
  requireAuth,
  refreshLimiter,
  async (_req: AuthenticatedRequest, res) => {
    const summaries = await refreshConfiguredJobBoards({ force: false });
    res.status(200).json({
      success: true,
      data: { summaries },
    });
  },
);

jobsRouter.get("/:id", async (req, res) => {
  const { id } = jobIdParamSchema.parse(req.params);
  const doc = await JobPostingModel.findById(id).exec();
  if (!doc) {
    throw new AppError(404, "JOB_NOT_FOUND", "Job posting not found.");
  }

  res.status(200).json({
    success: true,
    data: { job: toJobPostingDto(doc) },
  });
});

