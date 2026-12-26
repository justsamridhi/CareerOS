export type RepoLensLanguage = "en-IN" | "hi-IN";

export interface RepoSkipReportDto {
  totalInTree: number;
  selectedCount: number;
  ignoredDir: number;
  secret: number;
  binary: number;
  lockfile: number;
  oversized: number;
  nonCode: number;
  overBudget: number;
}

export interface RepoFactsDto {
  fileCount: number;
  languages: Array<{ name: string; files: number }>;
  dependencies: string[];
  stack: string[];
  routes: string[];
  models: Array<{ name: string; file: string; kind: string }>;
  calls: string[];
  graph: {
    nodes: Array<{ id: string; files: number }>;
    edges: Array<{ from: string; to: string; count: number }>;
  };
  keyFiles: string[];
  approxTokens: number;
  skipReport: RepoSkipReportDto;
}

export interface RepoAnalysisSummaryDto {
  id: string;
  repoUrl: string;
  fullName: string;
  commitSha: string;
  language: string;
  filesRead: number;
  summary: string;
  createdAt: string;
}

export interface RepoAnalysisDetailDto {
  id: string;
  repoUrl: string;
  owner: string;
  repo: string;
  fullName: string;
  commitSha: string;
  language: string;
  truncated: boolean;
  filesRead: number;
  facts: RepoFactsDto;
  summary: string;
  modules: Array<{ name: string; role: string }>;
  slides: Array<{ title: string; bullets: string[] }>;
  questions: string[];
  digestText: string;
  mermaidDiagram: string;
  createdAt: string;
}

export interface DefenceAttemptDto {
  id: string;
  questionIndex: number;
  question: string;
  transcript: string;
  verdict: "Clear" | "Needs practice";
  feedback: string;
  clarityScore: number | null;
  correctnessScore: number | null;
  createdAt: string;
}

export interface RepoJobDto {
  id: string;
  status: "queued" | "running" | "completed" | "failed";
  progressPercent: number;
  stageLabel: string;
  analysisId: string | null;
  errorMessage: string | null;
}

type ApiEnvelope<T> =
  | { success: true; data: T }
  | { success: false; error?: { code?: string; message?: string } };

type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST" | "DELETE"; body?: unknown } = {},
): Promise<ApiResult<T>> {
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
      message: "Unable to reach the server. Check your connection.",
      status: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Unexpected response from server.",
      status: response.status,
    };
  }

  const body = parsed as ApiEnvelope<T> | null;
  if (!response.ok || !body || !body.success) {
    const err = body && body.success === false ? body.error : undefined;
    return {
      ok: false,
      code: err?.code ?? "REQUEST_FAILED",
      message: err?.message ?? "Request failed.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export const repolensApi = {
  startAnalyze(url: string, language: RepoLensLanguage) {
    return request<{
      jobId: string;
      status: RepoJobDto["status"];
      progressPercent: number;
      stageLabel: string;
    }>("/api/v1/repolens/analyze", {
      method: "POST",
      body: { url, language },
    });
  },

  getJob(jobId: string) {
    return request<RepoJobDto>(`/api/v1/repolens/jobs/${encodeURIComponent(jobId)}`);
  },

  listAnalyses() {
    return request<{ analyses: RepoAnalysisSummaryDto[] }>("/api/v1/repolens/analyses");
  },

  getAnalysis(id: string) {
    return request<{
      analysis: RepoAnalysisDetailDto;
      attempts: DefenceAttemptDto[];
    }>(`/api/v1/repolens/analyses/${encodeURIComponent(id)}`);
  },

  deleteAnalysis(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  speak(text: string, language: RepoLensLanguage) {
    return request<{ audioBase64: string; format: string }>("/api/v1/repolens/speak", {
      method: "POST",
      body: { text, language },
    });
  },

  submitAnswer(
    analysisId: string,
    input: {
      questionIndex: number;
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
    },
  ) {
    return request<{ attempt: DefenceAttemptDto }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/answer`,
      { method: "POST", body: input },
    );
  },
};
