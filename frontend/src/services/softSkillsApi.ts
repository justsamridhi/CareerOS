export type SoftSkillCategory =
  | "leadership"
  | "negotiation"
  | "sales"
  | "interview"
  | "public_speaking"
  | "conflict_resolution";

export type SoftSkillDifficulty = "beginner" | "intermediate" | "advanced";

export interface SoftSkillScenarioDto {
  id: string;
  slug: string;
  title: string;
  category: SoftSkillCategory;
  description: string;
  context: string;
  userRole: string;
  aiCharacter: { name: string; role: string };
  objective: string;
  difficulty: SoftSkillDifficulty;
  skillsEvaluated: string[];
  evaluationRubric: Array<{ name: string; weight: number }>;
  completionConditions: string;
}

export interface SimulationSessionDto {
  id: string;
  scenarioId?: string;
  scenarioSlug: string;
  scenarioTitle: string;
  status: "active" | "completed" | "abandoned";
  conversationMode: "text" | "voice";
  practiceLanguage?: string;
  languageCode?: string;
  inputScript?: "native" | "roman" | "codemix";
  outputScript?: "native" | "roman" | "codemix";
  durationSec?: number;
  startedAt: string;
  completedAt?: string | null;
}

export interface SimulationMessageDto {
  id: string;
  sender: "user" | "assistant";
  content: string;
  inputMode: "text" | "voice";
  timestamp: string;
}

export interface SpeechMetricsDto {
  wordCount: number;
  wordsPerMinute: number | null;
  fillerWordCount: number;
  fillerWordsFound: string[];
  repeatedPhrases: string[];
  pauseMetrics: { available: boolean; note: string };
  pitchMetrics: { available: boolean; note: string };
  volumeMetrics: { available: boolean; note: string };
  analysisConfidence: "high" | "limited" | "insufficient_audio";
}

export interface SoftSkillReportDto {
  id: string;
  sessionId: string;
  scenarioTitle: string;
  criterionScores: Array<{ name: string; weight: number; score: number; feedback: string }>;
  overallScore: number;
  strengths: string[];
  improvements: string[];
  evidence: string[];
  suggestedResponses: string[];
  recommendedExercise: string;
  evaluationSource: "sarvam_105b" | "deterministic_fallback";
  speechMetrics: SpeechMetricsDto | null;
  createdAt: string;
}

export interface SoftSkillProgressDto {
  completedSessions: number;
  averageScore: number | null;
  skills: Array<{
    skill: string;
    currentScore: number;
    previousScores: number[];
    completedSessions: number;
  }>;
  recentReports: Array<{
    id: string;
    sessionId: string;
    scenarioTitle: string;
    overallScore: number;
    createdAt: string;
  }>;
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
  options: { method?: "GET" | "POST"; body?: unknown } = {},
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
      message: "Received an unexpected response from the server.",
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

export const softSkillsApi = {
  listScenarios(params: { category?: SoftSkillCategory; difficulty?: SoftSkillDifficulty } = {}) {
    const qs = new URLSearchParams();
    if (params.category) qs.set("category", params.category);
    if (params.difficulty) qs.set("difficulty", params.difficulty);
    const s = qs.toString();
    return request<{ scenarios: SoftSkillScenarioDto[] }>(
      `/api/v1/speakflow/soft-skills/scenarios${s ? `?${s}` : ""}`,
    );
  },

  createSession(scenarioId: string, conversationMode: "text" | "voice") {
    return request<{ session: SimulationSessionDto }>("/api/v1/speakflow/soft-skills/sessions", {
      method: "POST",
      body: { scenarioId, conversationMode },
    });
  },

  listSessions() {
    return request<{ sessions: SimulationSessionDto[] }>("/api/v1/speakflow/soft-skills/sessions");
  },

  sendMessage(sessionId: string, content: string, voiceEnabled: boolean) {
    return request<{
      userMessage: SimulationMessageDto;
      assistantMessage: SimulationMessageDto;
      audioBase64: string | null;
    }>(`/api/v1/speakflow/soft-skills/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: "POST",
      body: { content, voiceEnabled },
    });
  },

  sendAudio(
    sessionId: string,
    payload: {
      audioBase64: string;
      fileName: string;
      mimeType: string;
      durationSec: number | null;
      voiceEnabled: boolean;
    },
  ) {
    return request<{
      transcript: string;
      speechMetrics: SpeechMetricsDto;
      userMessage: SimulationMessageDto;
      assistantMessage: SimulationMessageDto;
      audioBase64: string | null;
    }>(`/api/v1/speakflow/soft-skills/sessions/${encodeURIComponent(sessionId)}/audio`, {
      method: "POST",
      body: payload,
    });
  },

  completeSession(sessionId: string) {
    return request<{ report: SoftSkillReportDto }>(
      `/api/v1/speakflow/soft-skills/sessions/${encodeURIComponent(sessionId)}/complete`,
      { method: "POST" },
    );
  },

  getReport(sessionId: string) {
    return request<{ report: SoftSkillReportDto }>(
      `/api/v1/speakflow/soft-skills/sessions/${encodeURIComponent(sessionId)}/report`,
    );
  },

  getProgress() {
    return request<SoftSkillProgressDto>("/api/v1/speakflow/soft-skills/progress");
  },
};

