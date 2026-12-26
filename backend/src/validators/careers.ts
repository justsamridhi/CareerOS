import { z } from "zod";

export const listCareersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  industry: z.string().trim().max(80).optional(),
  experienceLevel: z.enum(["entry", "mid", "senior", "all"]).optional(),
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

