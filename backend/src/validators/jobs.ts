import { z } from "zod";

export const listJobsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  skill: z.string().trim().max(80).optional(),
  location: z.string().trim().max(100).optional(),
  workMode: z.enum(["remote", "hybrid", "onsite", "not_stated"]).optional(),
  opportunityType: z
    .enum([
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
    ])
    .optional(),
  indiaOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  company: z.string().trim().max(100).optional(),
  employmentType: z.string().trim().max(80).optional(),
  industry: z.string().trim().max(80).optional(),
  roleSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  activeOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v !== "false"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const jobIdParamSchema = z.object({
  id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid job posting identifier."),
});

export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;

