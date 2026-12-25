import { z } from "zod";

export const updateProfileSchema = z.object({
  careerInterests: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
  customInterest: z.string().trim().max(100).optional(),
  rolesAndCourses: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  primaryGoal: z.string().trim().max(160).optional(),
  experienceLevel: z
    .enum(["", "beginner", "exploring", "some_experience", "experienced"])
    .optional(),
  workingStyle: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  education: z.string().trim().max(160).optional(),
  projects: z.string().trim().max(1000).optional(),
  workExperience: z.string().trim().max(1000).optional(),
  careerGoals: z.string().trim().max(600).optional(),
  selectedStartingRole: z.string().trim().max(100).optional(),
  onboardingStatus: z.enum(["not_started", "in_progress", "skipped", "completed"]).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
