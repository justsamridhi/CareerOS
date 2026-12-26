import type { JobPostingDto } from "./jobsApi";

export type SavedApplicationStatus = "saved" | "preparing" | "applied" | "archived";

export interface ApplicationProfileDto {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  education: string;
  workExperience: string;
  projects: string;
  skills: string[];
  certifications: string[];
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
}

export interface SavedApplicationDto {
  id: string;
  jobPostingId: string;
  companyNameSnapshot: string;
  jobTitleSnapshot: string;
  originalApplicationUrlSnapshot: string;
  status: SavedApplicationStatus;
  notes: string;
  savedAt: string;
  appliedAt: string | null;
  updatedAt: string;
}

export interface PrepareApplicationResponse {
  job: JobPostingDto;
  profile: ApplicationProfileDto;
  readiness: {
    availableFields: string[];
    missingFields: string[];
    matchedSkills: string[];
    skillsToReview: string[];
    hasValidApplyUrl: boolean;
  };
  savedApplication: SavedApplicationDto | null;
  notice: string;
}

interface ApiSuccess<T> {
  success: true;
  data: T;
}

interface ApiError {
  success: false;
  error: { code: string; message: string };
}

export type AppApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<AppApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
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
      message: err?.message ?? "Request failed.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export const applicationsApi = {
  getProfile() {
    return request<{ profile: ApplicationProfileDto }>("/api/v1/applications/profile");
  },

  updateProfile(patch: Partial<Omit<ApplicationProfileDto, "email">>) {
    return request<{ profile: ApplicationProfileDto }>("/api/v1/applications/profile", {
      method: "PATCH",
      body: patch,
    });
  },

  prepare(jobPostingId: string) {
    return request<PrepareApplicationResponse>(
      `/api/v1/applications/${encodeURIComponent(jobPostingId)}/prepare`,
      { method: "POST" },
    );
  },

  listSaved() {
    return request<{ applications: SavedApplicationDto[] }>("/api/v1/applications/saved");
  },

  save(jobPostingId: string, status: SavedApplicationStatus = "preparing", notes = "") {
    return request<{ application: SavedApplicationDto; alreadySaved: boolean }>(
      "/api/v1/applications/saved",
      {
        method: "POST",
        body: { jobPostingId, status, notes },
      },
    );
  },

  updateStatus(id: string, status: SavedApplicationStatus, notes?: string) {
    return request<{ application: SavedApplicationDto }>(
      `/api/v1/applications/saved/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: { status, ...(notes !== undefined ? { notes } : {}) },
      },
    );
  },

  remove(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/applications/saved/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },
};

