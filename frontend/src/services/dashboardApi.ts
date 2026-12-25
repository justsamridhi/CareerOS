import type { ExperienceLevel, OnboardingStatus } from "./profileApi";

export interface DashboardRecommendation {
  id: string;
  title: string;
  detail: string;
  to: string;
}

export interface DashboardSummary {
  user: {
    id: string;
    fullName: string;
    role: "student" | "admin";
    profileCompleted: boolean;
  };
  profile: {
    careerInterests: string[];
    customInterest: string;
    rolesAndCourses: string[];
    primaryGoal: string;
    experienceLevel: ExperienceLevel;
    skillsCount: number;
    onboardingStatus: OnboardingStatus;
    selectedStartingRole: string;
  };
  metrics: {
    enrolledCareerPaths: number;
    completedSimulations: number;
    skillsListed: number;
    communicationSessions: number;
  };
  activeWork: null | {
    roleTitle: string;
    taskTitle: string;
    to: string;
  };
  recentActivity: Array<{
    id: string;
    label: string;
    detail: string;
    timestamp: string;
  }>;
  applications: {
    status: "not_implemented" | "ready";
    activeCount: number;
    upcomingDeadlines: number;
    items: Array<{
      id: string;
      company: string;
      role: string;
      stage: string;
      deadline?: string;
    }>;
  };
  recommendedActions: DashboardRecommendation[];
}

interface ApiSuccess<T> {
  success: true;
  data: T;
}

interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type DashboardResult =
  | { ok: true; data: DashboardSummary }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export const dashboardApi = {
  async getSummary(): Promise<DashboardResult> {
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/api/v1/dashboard/summary`, {
        method: "GET",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });
    } catch {
      return {
        ok: false,
        code: "NETWORK_ERROR",
        message: "Unable to load your dashboard right now. Check your connection.",
        status: 0,
      };
    }

    let body: ApiSuccess<DashboardSummary> | ApiError | null = null;
    try {
      body = (await response.json()) as ApiSuccess<DashboardSummary> | ApiError;
    } catch {
      if (response.status === 502 || response.status === 503 || response.status === 504) {
        return {
          ok: false,
          code: "BACKEND_UNAVAILABLE",
          message: `Backend server is unreachable (HTTP ${response.status}). Make sure the backend is running on port 5000.`,
          status: response.status,
        };
      }
      return {
        ok: false,
        code: "INVALID_RESPONSE",
        message: "Received an unexpected response from the server.",
        status: response.status,
      };
    }

    if (!response.ok || !body.success) {
      const err = !body.success ? body.error : undefined;
      return {
        ok: false,
        code: err?.code ?? "REQUEST_FAILED",
        message: err?.message ?? "Could not load dashboard summary.",
        status: response.status,
      };
    }

    return { ok: true, data: body.data };
  },
};

