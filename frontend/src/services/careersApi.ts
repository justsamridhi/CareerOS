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

export type MissingQuestionId = "interests" | "primaryGoal" | "skills" | "workPreference";
export type RecommendationFitType = "next_step" | "sideways";

export interface GuideAnswersInput {
  interests?: string;
  primaryGoal?: string;
  skills?: string;
  workPreference?: string;
}

export interface RecommendedRoleDto {
  slug: string;
  title: string;
  industry: string;
  fitType: RecommendationFitType;
  whyItFits: string;
  youListSkills: string[];
  toBuildSkills: string[];
  matchedCount: number;
  totalSkills: number;
  isAvailable: boolean;
}

export interface CareerRecommendationDto {
  id: string;
  status: "matched" | "no_good_match";
  summary: string;
  recommendations: RecommendedRoleDto[];
  answers: GuideAnswersInput;
  createdAt: string;
}

export interface GuideLatestResponse {
  latest: CareerRecommendationDto | null;
  missingQuestions: MissingQuestionId[];
  profileSkills: string[];
}

export type LearningResourceType = "course" | "docs" | "project" | "mentor" | "gig" | "other";

export interface SkillMatchResult {
  youListSkills: string[];
  toBuildSkills: string[];
  matchedCount: number;
  totalSkills: number;
}

export interface UserLearningResourceDto {
  id: string;
  careerSlug: string;
  skill: string;
  title: string;
  url: string;
  resourceType: LearningResourceType;
  completed: boolean;
  origin: "user_added";
  createdAt: string;
}

export interface CareerAnalysisResponse {
  career: CareerRoleDto;
  skillMatch: SkillMatchResult;
  isSaved: boolean;
  compensation: null;
  compensationStatus: "unverified_unavailable";
  sources: {
    roleData: "curated_catalogue";
    skillMatch: "user_profile_deterministic";
  };
  resources: UserLearningResourceDto[];
}

export interface CreateLearningResourceInput {
  skill: string;
  title: string;
  url: string;
  resourceType: LearningResourceType;
}

export interface SavedCareersResponse {
  savedCareerSlugs: string[];
  careers: CareerRoleDto[];
}

export type CareerWorkMode = "remote" | "hybrid" | "onsite" | "flexible";
export type CandidateExperienceLevel = "unknown" | "beginner" | "entry" | "mid" | "senior";
export type FitTier = "Strong Fit" | "Good Fit" | "Stretch / Adjacent Fit";
export type MatchCategory = "strong_match" | "transition" | "exploratory";
export type SkillEvidenceSource =
  | "resume"
  | "project"
  | "certification"
  | "education"
  | "declared";

export interface SkillEvidenceInput {
  skill: string;
  source: SkillEvidenceSource;
  note?: string;
}

export interface MatchedSkillEvidence {
  skill: string;
  source: SkillEvidenceSource;
}

export interface TransferableMatch {
  targetSkill: string;
  viaCandidateSkill: string;
}

export interface CandidateMatchProfile {
  skills: string[];
  skillEvidence?: SkillEvidenceInput[];
  description?: string;
  experienceLevel: CandidateExperienceLevel;
  yearsExperience: number | null;
  education?: string;
  interests?: string[];
  preferredWorkMode?: CareerWorkMode | "any";
  preferredLocation?: string;
}

export interface ResumeUploadPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Content?: string;
  externalConsent?: boolean;
}

export interface RoleMatchRequestPayload extends CandidateMatchProfile {
  resumeUpload?: ResumeUploadPayload;
}

export interface RoleMatchResultItem {
  slug: string;
  title: string;
  industry: string;
  description: string;
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
  workMode?: CareerWorkMode;
  dayInLife: string;
  fitTier: FitTier;
  category?: MatchCategory;
  interestAligned?: boolean;
  oneLineReason: string;
  skillsYouBring: string[];
  skillEvidenceUsed?: MatchedSkillEvidence[];
  transferableSkills: TransferableMatch[];
  importantGaps: string[];
  skillsToGrowInto: string[];
  experienceNote: string;
  nextStepHint?: string;
  semanticMode: "embedding" | "deterministic_fallback";
}

export interface RoleMatchCategories {
  strongMatches: RoleMatchResultItem[];
  transitionOpportunities: RoleMatchResultItem[];
  exploratoryCareers: RoleMatchResultItem[];
}

export interface RoleMatchResponse {
  ephemeralSessionId: string;
  candidateProfile: CandidateMatchProfile;
  results: RoleMatchResultItem[];
  categories?: RoleMatchCategories;
  hasStrongMatches: boolean;
  embeddingUsed: boolean;
  notice: string | null;
}

export interface CareersQueryParams {
  search?: string;
  industry?: string;
  skill?: string;
  experienceLevel?: CareerExperienceLevel;
  sort?: "default" | "title_asc";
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

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<CareersResult<T>> {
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
    if (params.skill?.trim()) search.set("skill", params.skill.trim());
    if (params.experienceLevel) search.set("experienceLevel", params.experienceLevel);
    if (params.sort && params.sort !== "default") search.set("sort", params.sort);
    if (params.page) search.set("page", String(params.page));
    if (params.limit) search.set("limit", String(params.limit));

    const qs = search.toString();
    return request<CareersListResponse>(`/api/v1/careers${qs ? `?${qs}` : ""}`);
  },

  getBySlug(slug: string) {
    return request<{ career: CareerRoleDto }>(`/api/v1/careers/${encodeURIComponent(slug)}`);
  },

  getGuideLatest() {
    return request<GuideLatestResponse>("/api/v1/careers/guide/latest");
  },

  requestGuideRecommendation(answers: GuideAnswersInput) {
    return request<{ recommendation: CareerRecommendationDto }>(
      "/api/v1/careers/guide/recommend",
      {
        method: "POST",
        body: answers,
      },
    );
  },

  getSaved() {
    return request<SavedCareersResponse>("/api/v1/careers/saved");
  },

  saveCareer(slug: string) {
    return request<{ savedCareerSlugs: string[] }>(
      `/api/v1/careers/${encodeURIComponent(slug)}/save`,
      { method: "POST" },
    );
  },

  unsaveCareer(slug: string) {
    return request<{ savedCareerSlugs: string[] }>(
      `/api/v1/careers/${encodeURIComponent(slug)}/save`,
      { method: "DELETE" },
    );
  },

  getAnalysis(slug: string) {
    return request<CareerAnalysisResponse>(
      `/api/v1/careers/${encodeURIComponent(slug)}/analysis`,
    );
  },

  addResource(slug: string, payload: CreateLearningResourceInput) {
    return request<{ resource: UserLearningResourceDto }>(
      `/api/v1/careers/${encodeURIComponent(slug)}/resources`,
      {
        method: "POST",
        body: payload,
      },
    );
  },

  toggleResource(id: string, completed: boolean) {
    return request<{ resource: UserLearningResourceDto }>(
      `/api/v1/careers/resources/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: { completed },
      },
    );
  },

  deleteResource(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/careers/resources/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  getSkillSuggestions() {
    return request<{ skills: string[] }>("/api/v1/careers/skill-suggestions");
  },

  runRoleMatch(payload: RoleMatchRequestPayload) {
    return request<RoleMatchResponse>("/api/v1/careers/role-match", {
      method: "POST",
      body: payload,
    });
  },

  refineRoleMatch(payload: RoleMatchRequestPayload) {
    return request<RoleMatchResponse>("/api/v1/careers/role-match/refine", {
      method: "POST",
      body: payload,
    });
  },
};

