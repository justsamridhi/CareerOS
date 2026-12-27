import { CareerRoleModel } from "../../models/CareerRole.js";
import { UserModel, normalizeProfile } from "../../models/User.js";
import { RepoAnalysisModel } from "../repolens/repolens.models.js";

/**
 * Strictly allowlisted career-only snapshot passed to Sarvam models.
 * Explicitly excludes email, phone, passwordHash, tokenVersion, fullName,
 * location, and social profile URLs.
 */
export interface CompanionCareerSnapshot {
  experienceLevel: string;
  primaryGoal: string;
  careerGoals: string;
  careerInterests: string[];
  rolesAndCourses: string[];
  workingStyle: string[];
  skills: string[];
  education: string;
  projects: string;
  workExperience: string;
  certifications: string[];
  selectedRole: {
    slug: string;
    title: string;
    requiredSkills: string[];
    competencies: string[];
  } | null;
  recentProjects: Array<{
    fullName: string;
    summary: string;
    whatItDoes: string;
    topFeatures: string[];
  }>;
}

function safeClip(value: string | undefined | null, maxLen: number): string {
  return (value ?? "").trim().replace(/\s+/g, " ").slice(0, maxLen);
}

/**
 * Neutralizes closing tag attempts before wrapping untrusted text in XML boundaries.
 */
export function delimitUntrustedText(tag: string, raw: string): string {
  const safeTag = tag.replace(/[^a-z0-9_]/gi, "");
  const cleaned = raw.replace(new RegExp(`</?${safeTag}>`, "gi"), "[tag-removed]");
  return `<${safeTag}>\n${cleaned}\n</${safeTag}>`;
}

/**
 * Loads only explicitly allowlisted career fields for the authenticated user.
 * Never loads RepoLens digestText or User PII fields.
 */
export async function buildCompanionCareerSnapshot(
  userId: string,
): Promise<CompanionCareerSnapshot | null> {
  const user = await UserModel.findById(userId).select("profile").lean().exec();
  if (!user) return null;

  const profile = normalizeProfile(user.profile);

  let selectedRole: CompanionCareerSnapshot["selectedRole"] = null;
  const slug = safeClip(profile.selectedStartingRole, 100).toLowerCase();
  if (slug && /^[a-z0-9-]+$/.test(slug)) {
    const roleDoc = await CareerRoleModel.findOne({ slug, isActive: true })
      .select("slug title requiredSkills competencies")
      .lean()
      .exec();
    if (roleDoc) {
      selectedRole = {
        slug: roleDoc.slug,
        title: safeClip(roleDoc.title, 120),
        requiredSkills: (roleDoc.requiredSkills ?? []).slice(0, 12),
        competencies: (roleDoc.competencies ?? []).slice(0, 8),
      };
    }
  }

  const repoDocs = await RepoAnalysisModel.find({ userId })
    .sort({ createdAt: -1 })
    .limit(2)
    .select("fullName summary overview.whatItDoes overview.userFeatures")
    .lean()
    .exec();

  const recentProjects = repoDocs.map((doc) => ({
    fullName: safeClip(doc.fullName, 140),
    summary: safeClip(doc.summary, 320),
    whatItDoes: safeClip(doc.overview?.whatItDoes, 240),
    topFeatures: (doc.overview?.userFeatures ?? [])
      .slice(0, 3)
      .map((f) => safeClip(f.name, 80))
      .filter(Boolean),
  }));

  return {
    experienceLevel: safeClip(profile.experienceLevel, 40),
    primaryGoal: safeClip(profile.primaryGoal, 160),
    careerGoals: safeClip(profile.careerGoals, 400),
    careerInterests: (profile.careerInterests ?? []).slice(0, 10).map((s) => safeClip(s, 80)),
    rolesAndCourses: (profile.rolesAndCourses ?? []).slice(0, 10).map((s) => safeClip(s, 80)),
    workingStyle: (profile.workingStyle ?? []).slice(0, 6).map((s) => safeClip(s, 60)),
    skills: (profile.skills ?? []).slice(0, 25).map((s) => safeClip(s, 60)),
    education: safeClip(profile.education, 300),
    projects: safeClip(profile.projects, 400),
    workExperience: safeClip(profile.workExperience, 400),
    certifications: (profile.certifications ?? []).slice(0, 8).map((s) => safeClip(s, 100)),
    selectedRole,
    recentProjects,
  };
}

export function formatSnapshotForPrompt(snapshot: CompanionCareerSnapshot): string {
  const lines: string[] = [];
  if (snapshot.experienceLevel) lines.push(`Experience level: ${snapshot.experienceLevel}`);
  if (snapshot.primaryGoal) lines.push(`Primary goal: ${snapshot.primaryGoal}`);
  if (snapshot.careerGoals) lines.push(`Career goals: ${snapshot.careerGoals}`);
  if (snapshot.careerInterests.length) {
    lines.push(`Interests: ${snapshot.careerInterests.join(", ")}`);
  }
  if (snapshot.rolesAndCourses.length) {
    lines.push(`Roles/courses: ${snapshot.rolesAndCourses.join(", ")}`);
  }
  if (snapshot.skills.length) lines.push(`Skills: ${snapshot.skills.join(", ")}`);
  if (snapshot.education) lines.push(`Education: ${snapshot.education}`);
  if (snapshot.projects) lines.push(`Projects note: ${snapshot.projects}`);
  if (snapshot.workExperience) lines.push(`Work experience: ${snapshot.workExperience}`);
  if (snapshot.certifications.length) {
    lines.push(`Certifications: ${snapshot.certifications.join(", ")}`);
  }
  if (snapshot.selectedRole) {
    lines.push(
      `Target role: ${snapshot.selectedRole.title} (skills: ${snapshot.selectedRole.requiredSkills.join(", ")})`,
    );
  }
  if (snapshot.recentProjects.length) {
    lines.push("Recent RepoLens projects:");
    for (const proj of snapshot.recentProjects) {
      const featText = proj.topFeatures.length ? ` | Features: ${proj.topFeatures.join(", ")}` : "";
      lines.push(`- ${proj.fullName}: ${proj.whatItDoes || proj.summary}${featText}`);
    }
  }
  const raw = lines.length
    ? lines.join("\n")
    : "No saved career profile fields yet. Ask one friendly question to learn what the user is preparing for.";
  return delimitUntrustedText("career_profile", raw);
}

