export type JobProviderName = "greenhouse" | "lever" | "ashby";
export type JobWorkMode = "remote" | "hybrid" | "onsite" | "not_stated";
export type JobExtractionStatus = "pending" | "completed" | "failed" | "skipped";
export type OpportunityType =
  | "full_time"
  | "part_time"
  | "internship"
  | "research_internship"
  | "research_assistant"
  | "research_opportunity"
  | "hackathon"
  | "fellowship"
  | "entry_level"
  | "graduate_program"
  | "other";
export type VerificationStatus =
  | "verified"
  | "unverified"
  | "stale"
  | "expired"
  | "unavailable";

export interface JobPostingDto {
  id: string;
  provider: JobProviderName;
  externalId: string;
  companyName: string;
  title: string;
  opportunityType?: OpportunityType;
  descriptionText: string;
  location: string;
  isIndiaEligible?: boolean;
  workMode: JobWorkMode;
  employmentType: string;
  department: string;
  industry: string;
  experienceRequirements: string;
  eligibility?: string;
  deadline?: string | null;
  salary: string | null;
  originalUrl: string;
  publishedAt: string | null;
  fetchedAt: string;
  lastVerifiedAt?: string | null;
  verificationStatus?: VerificationStatus;
  isActive: boolean;
  linkedCareerRoleSlugs: string[];
  extractedSkills: string[];
  extractedPreferredSkills: string[];
  extractedResponsibilities: string[];
  extractedExperience: string;
  extractedEducation: string;
  extractionStatus: JobExtractionStatus;
}

export interface JobsListResponse {
  jobs: JobPostingDto[];
  facets: {
    companies: string[];
    locations: string[];
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CareerJobsResponse {
  roleSlug: string;
  roleTitle: string;
  total: number;
  jobs: JobPostingDto[];
  emptyMessage: string | null;
}

export interface JobsQueryParams {
  q?: string;
  skill?: string;
  location?: string;
  workMode?: JobWorkMode;
  opportunityType?: OpportunityType;
  indiaOnly?: boolean;
  company?: string;
  industry?: string;
  roleSlug?: string;
  activeOnly?: boolean;
  page?: number;
  limit?: number;
}

interface ApiSuccess<T> {
  success: true;
  data: T;
}

interface ApiError {
  success: false;
  error: { code: string; message: string };
}

export type JobsResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string): Promise<JobsResult<T>> {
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
      message: "Unable to load live job postings. Check your connection and try again.",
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
      message: err?.message ?? "Could not load job postings.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export const jobsApi = {
  list(params: JobsQueryParams = {}) {
    const search = new URLSearchParams();
    if (params.q?.trim()) search.set("q", params.q.trim());
    if (params.skill?.trim()) search.set("skill", params.skill.trim());
    if (params.location?.trim()) search.set("location", params.location.trim());
    if (params.workMode) search.set("workMode", params.workMode);
    if (params.opportunityType) search.set("opportunityType", params.opportunityType);
    if (params.indiaOnly) search.set("indiaOnly", "true");
    if (params.company) search.set("company", params.company);
    if (params.industry) search.set("industry", params.industry);
    if (params.roleSlug) search.set("roleSlug", params.roleSlug);
    if (params.activeOnly === false) search.set("activeOnly", "false");
    if (params.page) search.set("page", String(params.page));
    if (params.limit) search.set("limit", String(params.limit));

    const qs = search.toString();
    return request<JobsListResponse>(`/api/v1/jobs${qs ? `?${qs}` : ""}`);
  },

  getById(id: string) {
    return request<{ job: JobPostingDto }>(`/api/v1/jobs/${encodeURIComponent(id)}`);
  },

  getForCareer(slug: string) {
    return request<CareerJobsResponse>(`/api/v1/careers/${encodeURIComponent(slug)}/jobs`);
  },
};

