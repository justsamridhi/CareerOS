export type OnboardingStatus = "not_started" | "in_progress" | "skipped" | "completed";
export type ExperienceLevel = "" | "beginner" | "exploring" | "some_experience" | "experienced";

export interface UserProfile {
  careerInterests: string[];
  customInterest: string;
  rolesAndCourses: string[];
  primaryGoal: string;
  experienceLevel: ExperienceLevel;
  workingStyle: string[];
  skills: string[];
  education: string;
  projects: string;
  workExperience: string;
  careerGoals: string;
  selectedStartingRole: string;
  savedCareerSlugs?: string[];
  onboardingStatus: OnboardingStatus;
}

export type ProfileUpdatePayload = Partial<UserProfile>;

export interface ProfilePayloadResponse {
  profile: UserProfile;
  profileCompleted: boolean;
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

export type ProfileResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<ProfileResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: "Unable to reach the server. Check your connection and try again.",
      status: 0,
    };
  }

  let body: ApiSuccess<T> | ApiError | null = null;
  try {
    body = (await response.json()) as ApiSuccess<T> | ApiError;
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
      message: err?.message ?? "Could not save your preferences right now.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export interface ExtractedProfileDto {
  education: string;
  skills: string[];
  projects: string;
  workExperience: string;
  careerGoals: string;
  careerInterests: string[];
  rolesAndCourses: string[];
  workingStyle: string[];
  experienceLevel: ExperienceLevel;
}

export const profileApi = {
  getProfile() {
    return request<ProfilePayloadResponse>("/api/v1/profile", {
      method: "GET",
    });
  },

  updateProfile(payload: ProfileUpdatePayload) {
    return request<ProfilePayloadResponse>("/api/v1/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  importProfileWithAi(rawText: string) {
    return request<{ profile: ExtractedProfileDto; model: string }>("/api/v1/profile/import-ai", {
      method: "POST",
      body: JSON.stringify({ rawText }),
    });
  },
};

