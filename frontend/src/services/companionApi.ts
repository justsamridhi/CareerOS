export type CompanionTaskType = "self_intro" | "interview_qa" | "answer_polish";
export type CompanionSessionStatus = "active" | "completed";
export type CompanionMessageRole = "user" | "assistant";

export interface CompanionLanguageCapability {
  code: string;
  displayName: string;
  nativeName: string;
  nativeScript: string;
  sttSupported: boolean;
  chatSupported: boolean;
  ttsSupported: boolean;
  ttsVerified: boolean;
  ttsVoiceSource: "native_persona" | "cross_lingual_persona" | "none";
  verifiedVoiceId: string | null;
  verifiedVoiceLabel: string | null;
  ttsFallbackNote: string | null;
}

export interface CompanionLimits {
  dailySessionLimitEnabled: boolean;
  maxTurnsPerSession: number;
  maxSessionDurationMinutes: number;
  maxMessageChars: number;
  maxContextHistoryTurns: number;
  maxAudioDurationSeconds: number;
  maxAudioJsonLimit: string;
  maxTtsChars: number;
  maxStoredMessages: number;
}

export interface CompanionUsageSummary {
  dailyLimitEnforced: boolean;
  sessionsUsedToday: number;
  maxTurnsPerSession: number;
  maxSessionDurationMinutes: number;
  maxAudioDurationSeconds: number;
}

export interface CompanionMessage {
  role: CompanionMessageRole;
  content: string;
  inputMode: "text" | "voice";
  detectedLanguage: string | null;
  createdAt: string;
}

export interface CompanionFeedback {
  strengths: Array<{ point: string; quote: string }>;
  improvedAnswer: string;
  nextSteps: Array<{ label: string; route: string }>;
  generatedAt: string;
  model: string;
}

export interface CompanionSession {
  id: string;
  task: CompanionTaskType;
  languageCode: string;
  detectedLanguages: string[];
  status: CompanionSessionStatus;
  turnCount: number;
  maxTurns: number;
  startedAt: string;
  endsAt: string;
  ttsSupported: boolean;
  ttsVerified: boolean;
  ttsVoiceSource: "native_persona" | "cross_lingual_persona" | "none";
  ttsFallbackNote: string | null;
  messages: CompanionMessage[];
  feedback: CompanionFeedback | null;
  createdAt: string;
  updatedAt: string;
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

export type CompanionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<CompanionResult<T>> {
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
        message: "The server is temporarily unavailable. Please try again in a moment.",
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

  if (!response.ok || !body || !body.success) {
    const err = body && !body.success ? body.error : undefined;
    return {
      ok: false,
      code: err?.code ?? "REQUEST_FAILED",
      message: err?.message ?? "Something went wrong. Please try again.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export type CurriculumAreaId =
  | "know_yourself"
  | "personal_brand"
  | "communication"
  | "emotional_intelligence"
  | "real_world_practice";

export interface CurriculumArea {
  id: CurriculumAreaId;
  order: number;
  title: string;
  description: string;
}

export interface CurriculumExercise {
  id: string;
  areaId: CurriculumAreaId;
  title: string;
  description: string;
  learningObjective: string;
  difficulty: "starter" | "intermediate" | "applied";
  estimatedMinutes: number;
  sensitive: boolean;
  explanation: string;
  example: string;
  reflectionPrompts: string[];
  practiceInstructions: string;
  feedbackCriteria: string[];
  retryActivity: string;
}

export interface CompanionExerciseFeedback {
  summary: string;
  strengths: string[];
  improvedPhrasing: string;
  followUpQuestion: string;
  languageCode: string;
  generatedAt: string;
}

export interface CompanionExerciseProgress {
  exerciseId: string;
  areaId: CurriculumAreaId;
  status: "not_started" | "in_progress" | "completed";
  languageCode: string;
  responses: Record<string, string>;
  privateReflection: string;
  attemptCount: number;
  lastFeedback: CompanionExerciseFeedback | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanionAreaCount {
  completed: number;
  inProgress: number;
  total: number;
}

export interface CompanionOverview {
  personalBrand: CompanionAreaCount;
  communication: CompanionAreaCount;
  emotionalIntelligence: CompanionAreaCount;
  realWorldPractice: CompanionAreaCount;
  voiceSessionsCount: number;
  completedTotal: number;
  inProgressTotal: number;
  exercisesTotal: number;
}

export interface CompanionPreferences {
  preferredPracticeLanguage: string;
  preferredVoice: string;
  codeMixEnabled: boolean;
  autoDetectEnabled: boolean;
  speechOutputEnabled: boolean;
}

export interface CompanionHistoryItem {
  id: string;
  category: "voice" | "brand" | "communication" | "eq" | "practice";
  title: string;
  languageCode: string;
  status: string;
  detail: string;
  updatedAt: string;
}

export type CompanionDraftType =
  | "intro"
  | "linkedin_post"
  | "bio"
  | "story"
  | "polished_response";

export interface CompanionDraft {
  id: string;
  type: CompanionDraftType;
  title: string;
  content: string;
  languageCode: string;
  sourceLabel: string;
  createdAt: string;
  updatedAt: string;
}

export type StudioDubbingStatus =
  | "created"
  | "queued"
  | "in_progress"
  | "completed"
  | "partial_failure"
  | "failed";

export interface StudioDubbingJob {
  id: string;
  sarvamJobId: string;
  title: string;
  sourceLanguageCode: string;
  targetLanguageCodes: string[];
  estimatedDurationSeconds: number;
  estimatedCostInr: number;
  status: StudioDubbingStatus;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export const companionApi = {
  listDubbingJobs() {
    return request<{ jobs: StudioDubbingJob[] }>("/api/v1/companion/studio/dubbing/jobs");
  },

  createDubbingJob(payload: {
    title: string;
    sourceLanguageCode: string;
    targetLanguageCodes: string[];
    estimatedDurationSeconds: number;
    consentConfirmed: true;
  }) {
    return request<{ job: StudioDubbingJob; uploadUrl: string }>(
      "/api/v1/companion/studio/dubbing/jobs",
      { method: "POST", body: JSON.stringify(payload) },
    );
  },

  startDubbingJob(id: string) {
    return request<{ job: StudioDubbingJob }>(
      `/api/v1/companion/studio/dubbing/jobs/${id}/start`,
      { method: "POST" },
    );
  },

  getDubbingStatus(id: string) {
    return request<{ job: StudioDubbingJob; currentStep: string }>(
      `/api/v1/companion/studio/dubbing/jobs/${id}/status`,
    );
  },

  getDubbingExports(id: string) {
    return request<{ jobId: string; exports: unknown }>(
      `/api/v1/companion/studio/dubbing/jobs/${id}/exports`,
    );
  },

  deleteDubbingJob(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/companion/studio/dubbing/jobs/${id}`,
      { method: "DELETE" },
    );
  },

  getHistory() {
    return request<{ items: CompanionHistoryItem[] }>("/api/v1/companion/history");
  },

  exportHistory() {
    return request<Record<string, unknown>>("/api/v1/companion/history/export");
  },

  clearHistory(category: "voice" | "brand" | "communication" | "eq" | "practice" | "drafts" | "all") {
    return request<{ category: string; deletedCount: number }>(
      `/api/v1/companion/history/${category}`,
      { method: "DELETE" },
    );
  },

  listDrafts() {
    return request<{ drafts: CompanionDraft[] }>("/api/v1/companion/drafts");
  },

  createDraft(payload: {
    type: CompanionDraftType;
    title: string;
    content: string;
    languageCode: string;
    sourceLabel?: string;
  }) {
    return request<{ draft: CompanionDraft }>("/api/v1/companion/drafts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteDraft(id: string) {
    return request<{ deletedId: string }>(`/api/v1/companion/drafts/${id}`, {
      method: "DELETE",
    });
  },

  getOverview() {
    return request<{ overview: CompanionOverview; preferences: CompanionPreferences }>(
      "/api/v1/companion/overview",
    );
  },

  getPreferences() {
    return request<{ preferences: CompanionPreferences }>("/api/v1/companion/preferences");
  },

  savePreferences(payload: Partial<CompanionPreferences>) {
    return request<{ preferences: CompanionPreferences }>("/api/v1/companion/preferences", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  getCurriculum() {
    return request<{
      areas: CurriculumArea[];
      exercises: CurriculumExercise[];
      languages: CompanionLanguageCapability[];
    }>("/api/v1/companion/curriculum");
  },

  getProgress() {
    return request<{ progress: CompanionExerciseProgress[] }>(
      "/api/v1/companion/progress",
    );
  },

  getExerciseProgress(exerciseId: string) {
    return request<{ progress: CompanionExerciseProgress | null }>(
      `/api/v1/companion/progress/${exerciseId}`,
    );
  },

  saveExerciseProgress(
    exerciseId: string,
    payload: {
      status: "not_started" | "in_progress" | "completed";
      languageCode: string;
      responses: Record<string, string>;
      privateReflection: string;
      incrementAttempt?: boolean;
    },
  ) {
    return request<{ progress: CompanionExerciseProgress }>(
      `/api/v1/companion/progress/${exerciseId}`,
      { method: "PUT", body: JSON.stringify(payload) },
    );
  },

  transcribeExerciseVoice(
    exerciseId: string,
    payload: {
      audioBase64: string;
      mimeType: string;
      languageCode?: string;
      durationSeconds?: number;
    },
  ) {
    return request<{ transcript: string; detectedLanguage: string | null }>(
      `/api/v1/companion/progress/${exerciseId}/voice`,
      { method: "POST", body: JSON.stringify(payload) },
    );
  },

  speakExerciseText(
    exerciseId: string,
    payload: { text: string; languageCode: string },
  ) {
    return request<{
      audioBase64: string;
      contentType: string;
      speaker: string;
      voiceSource: string;
      languageCode: string;
    }>(`/api/v1/companion/progress/${exerciseId}/speak`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  generateExerciseFeedback(
    exerciseId: string,
    payload: {
      languageCode: string;
      responses: Record<string, string>;
      privateReflection: string;
    },
  ) {
    return request<{
      progress: CompanionExerciseProgress;
      feedback: CompanionExerciseFeedback | null;
      model: string;
    }>(`/api/v1/companion/progress/${exerciseId}/feedback`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteExerciseProgress(exerciseId: string) {
    return request<{ deletedExerciseId: string }>(
      `/api/v1/companion/progress/${exerciseId}`,
      { method: "DELETE" },
    );
  },

  translateText(payload: {
    text: string;
    sourceLanguageCode?: string;
    targetLanguageCode: string;
    mode?: "conversational" | "formal" | "code-mixed";
  }) {
    return request<{
      originalText: string;
      translatedText: string;
      sourceLanguageCode: string;
      targetLanguageCode: string;
      detectedSource: string | null;
      model: string;
    }>("/api/v1/companion/translate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getLanguages() {
    return request<{ languages: CompanionLanguageCapability[]; limits: CompanionLimits }>(
      "/api/v1/companion/languages",
    );
  },

  getUsage() {
    return request<{ usage: CompanionUsageSummary }>("/api/v1/companion/usage");
  },

  listSessions() {
    return request<{ sessions: CompanionSession[] }>("/api/v1/companion/sessions");
  },

  getSession(id: string) {
    return request<{ session: CompanionSession }>(`/api/v1/companion/sessions/${id}`);
  },

  createSession(payload: { task: CompanionTaskType; languageCode?: string }) {
    return request<{ session: CompanionSession; usage: CompanionUsageSummary }>(
      "/api/v1/companion/sessions",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  sendMessage(id: string, content: string) {
    return request<{
      session: CompanionSession;
      reply: string;
      model: string;
      usage: CompanionUsageSummary;
    }>(`/api/v1/companion/sessions/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  },

  sendVoice(
    id: string,
    payload: {
      audioBase64: string;
      mimeType: string;
      languageCode?: string;
      durationSeconds?: number;
    },
  ) {
    return request<{
      session: CompanionSession;
      transcript: string;
      detectedLanguage: string | null;
      reply: string;
      model: string;
      usage: CompanionUsageSummary;
    }>(`/api/v1/companion/sessions/${id}/voice`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  speak(id: string, payload: { text?: string; languageCode?: string }) {
    return request<{
      audioBase64: string;
      contentType: string;
      speaker: string;
      languageCode: string;
    }>(`/api/v1/companion/sessions/${id}/speak`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  endSession(id: string) {
    return request<{ session: CompanionSession }>(`/api/v1/companion/sessions/${id}/end`, {
      method: "POST",
    });
  },

  generateFeedback(id: string) {
    return request<{
      session: CompanionSession;
      feedback: CompanionFeedback;
      cached: boolean;
    }>(`/api/v1/companion/sessions/${id}/feedback`, {
      method: "POST",
    });
  },

  deleteSession(id: string) {
    return request<{ deletedId: string }>(`/api/v1/companion/sessions/${id}`, {
      method: "DELETE",
    });
  },
};

