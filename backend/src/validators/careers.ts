import { z } from "zod";

export const listCareersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  industry: z.string().trim().max(80).optional(),
  skill: z.string().trim().max(80).optional(),
  experienceLevel: z.enum(["entry", "mid", "senior", "all"]).optional(),
  sort: z.enum(["default", "title_asc"]).default("default"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const careerSlugParamSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Invalid career identifier."),
});

export type ListCareersQuery = z.infer<typeof listCareersQuerySchema>;

export const guideAnswersSchema = z.object({
  interests: z.string().trim().max(300, "Keep interests under 300 characters.").optional(),
  primaryGoal: z.string().trim().max(300, "Keep your goal under 300 characters.").optional(),
  skills: z.string().trim().max(400, "Keep skills under 400 characters.").optional(),
  workPreference: z
    .string()
    .trim()
    .max(300, "Keep work preference under 300 characters.")
    .optional(),
});

export type GuideAnswersInput = z.infer<typeof guideAnswersSchema>;

export const createLearningResourceSchema = z.object({
  skill: z.string().trim().min(1, "Skill is required.").max(80),
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(120),
  url: z
    .string()
    .trim()
    .url("Enter a valid URL.")
    .max(500)
    .refine((value) => value.startsWith("https://"), {
      message: "Resource URL must start with https://",
    }),
  resourceType: z.enum(["course", "docs", "project", "mentor", "gig", "other"]).default("course"),
});

export const toggleLearningResourceSchema = z.object({
  completed: z.boolean(),
});

export const resourceIdParamSchema = z.object({
  id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid resource identifier."),
});

const resumeUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024),
  base64Content: z.string().max(8 * 1024 * 1024).optional(),
  externalConsent: z.boolean().optional(),
});

const skillEvidenceItemSchema = z.object({
  skill: z.string().trim().min(1).max(60),
  source: z
    .enum(["resume", "project", "education", "certification", "declared"])
    .default("declared"),
  note: z.string().trim().max(180).optional(),
});

export const roleMatchInputSchema = z.object({
  skills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  skillEvidence: z.array(skillEvidenceItemSchema).max(40).optional(),
  description: z.string().trim().max(2000).optional(),
  experienceLevel: z
    .enum(["unknown", "beginner", "entry", "mid", "senior"])
    .default("unknown"),
  yearsExperience: z.number().min(0).max(40).nullable().default(null),
  education: z.string().trim().max(200).optional(),
  interests: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
  preferredWorkMode: z.enum(["any", "remote", "hybrid", "onsite", "flexible"]).optional(),
  preferredLocation: z.string().trim().max(120).optional(),
  resumeUpload: resumeUploadSchema.optional(),
});

export type RoleMatchInput = z.infer<typeof roleMatchInputSchema>;

