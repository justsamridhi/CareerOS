import { z } from "zod";

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(300)
  .refine((val) => val === "" || val.startsWith("https://"), {
    message: "URL must start with https://",
  })
  .optional();

export const applicationProfilePatchSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(120).optional(),
  education: z.string().trim().max(160).optional(),
  workExperience: z.string().trim().max(1000).optional(),
  projects: z.string().trim().max(1000).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  certifications: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  linkedinUrl: optionalHttpsUrl,
  portfolioUrl: optionalHttpsUrl,
  githubUrl: optionalHttpsUrl,
});

export const jobPostingIdParamSchema = z.object({
  jobPostingId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid job posting identifier."),
});

export const applicationIdParamSchema = z.object({
  id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid application identifier."),
});

export const createSavedApplicationSchema = z.object({
  jobPostingId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid job posting identifier."),
  status: z.enum(["saved", "preparing", "applied", "archived"]).default("saved"),
  notes: z.string().trim().max(1000).default(""),
});

export const updateSavedApplicationSchema = z.object({
  status: z.enum(["saved", "preparing", "applied", "archived"]).optional(),
  notes: z.string().trim().max(1000).optional(),
});

