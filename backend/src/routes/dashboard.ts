import { Router } from "express";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { UserModel, normalizeProfile, type IUserProfile } from "../models/User.js";

export interface DashboardRecommendation {
  id: string;
  title: string;
  detail: string;
  to: string;
}

function buildRecommendations(
  profile: IUserProfile,
  profileCompleted: boolean,
): DashboardRecommendation[] {
  const actions: DashboardRecommendation[] = [];

  if (!profileCompleted) {
    actions.push({
      id: "complete-profile",
      title: "Complete your CareerOS profile",
      detail: "Add interests and goals so recommendations match what you want to explore.",
      to: "/onboarding",
    });
  }

  const firstInterest = profile.careerInterests[0] ?? profile.customInterest;
  if (firstInterest && firstInterest !== "Still exploring") {
    actions.push({
      id: "explore-interest",
      title: `Explore roles in ${firstInterest}`,
      detail: "Compare real responsibilities and try a starter task brief.",
      to: "/workspace?tab=explorer",
    });
  } else {
    actions.push({
      id: "explore-careers",
      title: "Explore your first career path",
      detail: "Browse roles side by side and enrol in one that sparks your curiosity.",
      to: "/workspace?tab=explorer",
    });
  }

  const goalLower = profile.primaryGoal.toLowerCase();
  if (goalLower.includes("interview") || goalLower.includes("communication") || goalLower.includes("placement")) {
    actions.push({
      id: "practice-speakflow",
      title: "Practise an interview prompt in SpeakFlow",
      detail: "Use the timed speaking studio to sharpen clarity and structure.",
      to: "/workspace?tab=speakflow",
    });
  } else if (profile.skills.length > 0) {
    actions.push({
      id: "inspect-repo",
      title: "Review a project in RepoLens",
      detail: "Validate a GitHub repository URL and outline your architecture talking points.",
      to: "/workspace?tab=repolens",
    });
  } else {
    actions.push({
      id: "try-simulator",
      title: "Preview a realistic task in Job Simulator",
      detail: "Inspect acceptance criteria and practise explaining your solution.",
      to: "/workspace?tab=simulator",
    });
  }

  return actions.slice(0, 3);
}

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get("/summary", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }

  const user = await UserModel.findById(userId).exec();
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found.");
  }

  const profile = normalizeProfile(user.profile);
  const recommendedActions = buildRecommendations(profile, user.profileCompleted);

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id.toString(),
        fullName: user.fullName,
        role: user.role,
        profileCompleted: user.profileCompleted,
      },
      profile: {
        careerInterests: profile.careerInterests,
        customInterest: profile.customInterest,
        rolesAndCourses: profile.rolesAndCourses,
        primaryGoal: profile.primaryGoal,
        experienceLevel: profile.experienceLevel,
        skillsCount: profile.skills.length,
        onboardingStatus: profile.onboardingStatus,
        selectedStartingRole: profile.selectedStartingRole,
      },
      metrics: {
        enrolledCareerPaths: 0,
        completedSimulations: 0,
        skillsListed: profile.skills.length,
        communicationSessions: 0,
      },
      activeWork: null,
      recentActivity: [],
      applications: {
        status: "not_implemented" as const,
        activeCount: 0,
        upcomingDeadlines: 0,
        items: [],
      },
      recommendedActions,
    },
  });
});

