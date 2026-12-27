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

export interface RepoEdgeProofDto {
  fromModule: string;
  toModule: string;
  fromFile: string;
  fromLine: number;
  toFile: string;
  kind: "import" | "api";
  label: string;
}

export interface RepoFlowChainDto {
  from: string;
  fromLine?: number;
  url: string;
  to: string;
  toLine?: number;
  model: string | null;
}

export interface RepoUserFeatureDto {
  id: string;
  name: string;
  summary: string;
  howItWorks: string;
  keyFiles: string[];
  routes: string[];
  models: string[];
}

export interface RepoOverviewDto {
  whatItDoes: string;
  whoItIsFor: string;
  inferredNote: string | null;
  pitch30s: string;
  pitch2m: string;
  startHere: Array<{ file: string; reason: string }>;
  health: Array<{
    id: string;
    label: string;
    status: "pass" | "warn" | "info";
    evidence: string;
    fix: string;
  }>;
  stackGrouped: Array<{
    category: "Frontend" | "Backend" | "Database" | "AI" | "Testing";
    items: Array<{ name: string; file: string }>;
  }>;
  folderTree: Array<{ path: string; files: number }>;
  userFeatures?: RepoUserFeatureDto[];
}

export interface PitchFeedbackDto {
  transcript: string;
  coveredPoints: string[];
  missedPoints: string[];
  tip: string;
}

export interface RepoFactsDto {
  fileCount: number;
  languages: Array<{ name: string; files: number }>;
  dependencies: string[];
  stack: string[];
  routes: string[];
  models: Array<{ name: string; file: string; kind: string }>;
  calls: string[];
  flowChains?: RepoFlowChainDto[];
  graph: {
    nodes: Array<{ id: string; files: number }>;
    edges: Array<{ from: string; to: string; count: number }>;
  };
  edgeProofs?: RepoEdgeProofDto[];
  features?: Array<{ id: string; files: string[]; fileCount: number }>;
  mounts?: Array<{
    prefix: string;
    routerSymbol: string;
    routerFile: string | null;
    mountFile: string;
    mountLine: number;
  }>;
  keyFiles: string[];
  approxTokens: number;
  skipReport: RepoSkipReportDto;
  omittedChunks?: Array<{
    id: string;
    feature: string;
    files: string[];
    approxTokens: number;
    reason: "max_chunks" | "max_tokens";
  }>;
}

export interface RepoEstimateDto {
  fullName: string;
  totalFiles: number;
  selectedFiles: number;
  estimatedChunks: number;
  estimatedTokens: number;
  estimatedAiCalls: number;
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

export type ArchGroupIdDto =
  | "people"
  | "experience"
  | "api"
  | "intelligence"
  | "data"
  | "other";

export type RelationTypeDto =
  | "IMPORTS"
  | "CALLS"
  | "USES_SERVICE"
  | "READS_FROM"
  | "WRITES_TO"
  | "ROUTES_TO"
  | "CONNECTS_TO";

export interface DirectoryFileNodeDto {
  id: string;
  name: string;
  path: string;
  size: number;
  language: string | null;
  inDegree: number;
  outDegree: number;
}

export interface DirectoryNodeDto {
  id: string;
  name: string;
  path: string;
  fileCount: number;
  totalSize: number;
  inDegree: number;
  outDegree: number;
  languages: Record<string, number>;
  folders: DirectoryNodeDto[];
  files: DirectoryFileNodeDto[];
}

export interface TypedDependencyEdgeDto {
  id: string;
  from: string;
  to: string;
  type: RelationTypeDto;
  label: string;
  verified: boolean;
  evidence: string;
}

export interface RepoArchitectureDiagramDto {
  source: "ai_validated" | "fallback";
  notice: string | null;
  groups: Array<{ id: ArchGroupIdDto; label: string }>;
  nodes: Array<{
    id: string;
    group: ArchGroupIdDto;
    name: string;
    file: string;
    description?: string;
    isActor?: boolean;
    confidence?: "high" | "medium" | "low";
  }>;
  edges: Array<{
    id?: string;
    from: string;
    to: string;
    verb: string;
    relationType?: RelationTypeDto;
    inferred?: boolean;
    proof?: string;
    verbVerified?: boolean;
  }>;
}

export type SlideVisualDto =
  | { kind: "metrics"; items: Array<{ label: string; value: string }> }
  | { kind: "layers"; groups: Array<{ label: string; count: number }> }
  | { kind: "stack_groups"; groups: Array<{ category: string; items: string[] }> }
  | { kind: "workflow"; steps: Array<{ label: string; detail: string }> }
  | { kind: "folders"; items: Array<{ path: string; files: number }> };

export interface SlideV2Dto {
  id: string;
  section: string;
  title: string;
  subtitle?: string;
  layout: "hero" | "problem" | "architecture" | "stack" | "structure";
  bullets: string[];
  speakerNotes: string;
  visual?: SlideVisualDto;
  evidence: string[];
}

export interface RepoAnalysisDetailDto {
  id: string;
  repoUrl: string;
  owner: string;
  repo: string;
  fullName: string;
  commitSha: string;
  language: string;
  analyzerVersion?: string;
  truncated: boolean;
  filesRead: number;
  facts: RepoFactsDto;
  summary: string;
  modules: Array<{ name: string; role: string }>;
  slides: Array<{ title: string; bullets: string[] }>;
  slidesV2?: SlideV2Dto[] | null;
  questions: string[];
  digestText: string;
  mermaidDiagram: string;
  overview?: RepoOverviewDto | null;
  architectureDiagram?: RepoArchitectureDiagramDto | null;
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
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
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
  estimateAnalyze(url: string, language: RepoLensLanguage, maxChunks?: number, maxTokens?: number) {
    return request<RepoEstimateDto>("/api/v1/repolens/estimate", {
      method: "POST",
      body: { url, language, maxChunks, maxTokens },
    });
  },

  startAnalyze(
    url: string,
    language: RepoLensLanguage,
    maxChunks?: number,
    maxTokens?: number,
    forceReanalyze?: boolean,
  ) {
    return request<{
      jobId: string;
      status: RepoJobDto["status"];
      progressPercent: number;
      stageLabel: string;
    }>("/api/v1/repolens/analyze", {
      method: "POST",
      body: { url, language, maxChunks, maxTokens, forceReanalyze },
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
    return request<{ attempt: DefenceAttemptDto; followUpQuestion?: string | null }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/answer`,
      { method: "POST", body: input },
    );
  },

  getFileImpact(analysisId: string, file: string) {
    return request<{
      file: string;
      dependents: string[];
      explanation: string | null;
      suggestedQuestion: string;
    }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/impact`,
      { method: "POST", body: { file } },
    );
  },

  generatePitch(analysisId: string, force = false) {
    return request<{ overview: RepoOverviewDto }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/pitch`,
      { method: "POST", body: { force } },
    );
  },

  savePitch(analysisId: string, input: { pitch30s?: string; pitch2m?: string }) {
    return request<{ overview: RepoOverviewDto }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/pitch`,
      { method: "PATCH", body: input },
    );
  },

  submitPitchFeedback(
    analysisId: string,
    input: {
      mode: "30s" | "2m";
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
    },
  ) {
    return request<PitchFeedbackDto>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/pitch-feedback`,
      { method: "POST", body: input },
    );
  },

  generateArchitecture(analysisId: string, force = false) {
    return request<{
      architecture: RepoArchitectureDiagramDto;
      mermaidLayered?: string;
      mermaidDirectories?: string;
      directoryTree?: DirectoryNodeDto | null;
      typedEdges?: TypedDependencyEdgeDto[];
    }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/architecture`,
      { method: "POST", body: { force } },
    );
  },

  generateUserFeatures(analysisId: string, force = false) {
    return request<{ userFeatures: RepoUserFeatureDto[] }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/features`,
      { method: "POST", body: { force } },
    );
  },

  generateSlidesV2(analysisId: string, force = false) {
    return request<{
      slidesV2: SlideV2Dto[];
      archetype?: string;
      source: "cached" | "ai_enriched" | "deterministic_fallback";
    }>(
      `/api/v1/repolens/analyses/${encodeURIComponent(analysisId)}/slides`,
      { method: "POST", body: { force } },
    );
  },
};
