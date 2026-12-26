export type CareerExperienceLevel = "entry" | "mid" | "senior" | "all";

export interface CareerRoleDto {
  id: string;
  slug: string;
  title: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
  typicalRoles: string[];
  dayInLife: string;
}

export interface CareersListResponse {
  careers: CareerRoleDto[];
  industries: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CareersQueryParams {
  search?: string;
  industry?: string;
  experienceLevel?: CareerExperienceLevel;
  page?: number;
  limit?: number;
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

export type CareersResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string): Promise<CareersResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: "Unable to load careers. Check your connection and try again.",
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
      message: err?.message ?? "Could not load career roles.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export const careersApi = {
  list(params: CareersQueryParams = {}) {
    const search = new URLSearchParams();
    if (params.search?.trim()) search.set("search", params.search.trim());
    if (params.industry) search.set("industry", params.industry);
    if (params.experienceLevel) search.set("experienceLevel", params.experienceLevel);
    if (params.page) search.set("page", String(params.page));
    if (params.limit) search.set("limit", String(params.limit));

    const qs = search.toString();
    return request<CareersListResponse>(`/api/v1/careers${qs ? `?${qs}` : ""}`);
  },

  getBySlug(slug: string) {
    return request<{ career: CareerRoleDto }>(`/api/v1/careers/${encodeURIComponent(slug)}`);
  },
};

