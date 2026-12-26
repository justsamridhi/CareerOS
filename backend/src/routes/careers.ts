import { Router } from "express";
import { AppError } from "../middleware/errorHandler.js";
import { CareerRoleModel, toCareerRoleDto } from "../models/CareerRole.js";
import { careerSlugParamSchema, listCareersQuerySchema } from "../validators/careers.js";

export const careersRouter = Router();

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

careersRouter.get("/", async (req, res) => {
  const query = listCareersQuerySchema.parse(req.query);

  const filter: Record<string, unknown> = { isActive: true };

  if (query.industry) {
    filter.industry = query.industry;
  }

  if (query.experienceLevel) {
    filter.experienceLevel = query.experienceLevel;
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

  const [docs, total, industries] = await Promise.all([
    CareerRoleModel.find(filter)
      .sort({ industry: 1, title: 1 })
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
