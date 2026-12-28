export type SpeakActivityType = "practice" | "debate";
export type SpeakPurpose = "interview" | "presentation" | "casual";
export type SpeakLanguage = "en-IN" | "hi-IN";
export type DebatePosition = "for" | "against";

export interface TranscriptWordDto {
  word: string;
  startSec: number;
  endSec: number;
  chunkIndex: number;
}

export interface SpeakingMeasuresDto {
  paceWpm: number | null;
  pauseCount: number | null;
  totalPauseDuration: number | null;
  longestPause: number | null;
  fillerWordCount: number | null;
  detectedFillers: Array<{ phrase: string; count: number }>;
  wordCount: number;
  pauseAvailable: boolean;
  fillerAvailable: boolean;
}

export interface PracticeFeedbackDto {
  grammarCorrections: Array<{
    originalQuote: string;
    suggestedCorrection: string;
    explanation: string;
  }>;
  betterPhrases: Array<{
    originalQuote: string;
    alternative: string;
    reason: string;
  }>;
  structureFeedback: {
    observation: string;
    suggestion: string;
  };
  strength: {
    title: string;
    evidenceQuote: string;
    explanation: string;
  } | null;
  improvement: {
    title: string;
    evidenceQuote: string;
    actionableStep: string;
  } | null;
}

export interface DebateMessageDto {
  sender: "user" | "assistant";
  content: string;
  turnNumber: number;
  timestamp: string;
}

export interface DebatePrismScorecardDto {
  claim: { score: number; maxScore: 5; tip: string };
  evidence: { score: number; maxScore: 5; tip: string };
  rebuttal: { score: number; maxScore: 5; tip: string };
  totalScore: number;
  model: "sarvam-prism";
}

export interface DebateReportDto {
  mainArgument: string;
  didWell?: string;
  strength: {
    evidenceQuote: string;
    explanation: string;
  };
  weakestClaim?: {
    quote: string;
    missing: "reason" | "example" | "rebuttal";
    explanation: string;
    strongerVersion: string;
    evidenceToFind?: string;
  };
  improvement: string;
  nextPractice?: string;
  prismScorecard?: DebatePrismScorecardDto;
}

export interface SpeakSessionDto {
  id: string;
  activityType: SpeakActivityType;
  purpose: SpeakPurpose | null;
  topic: string;
  language: SpeakLanguage;
  status: "created" | "in_progress" | "transcribed" | "summary_pending" | "completed";
  transcript: string;
  transcriptWords: TranscriptWordDto[];
  recordingDurationSeconds: number | null;
  measures: SpeakingMeasuresDto | null;
  feedback: PracticeFeedbackDto | null;
  attemptGroupId: string;
  previousAttemptId: string | null;
  attemptNumber: number;
  debatePosition: DebatePosition | null;
  debateMessages: DebateMessageDto[];
  debateReport: DebateReportDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttemptComparisonDto {
  paceChange: { previous: number; current: number; delta: number } | null;
  fillerChange: { previous: number; current: number; delta: number } | null;
  pauseDurationChange: { previous: number; current: number; delta: number } | null;
  pauseCountChange: { previous: number; current: number; delta: number } | null;
  summaryNotes: string[];
}

export interface AudioChunkPayload {
  audioBase64: string;
  fileName: string;
  mimeType: string;
  offsetSeconds: number;
}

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
      message: "Unable to reach the server. Check your connection and try again.",
      status: 0,
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Received an unexpected response from the server.",
      status: response.status,
    };
  }

  if (
    typeof payload === "object" &&
    payload !== null &&
    "success" in payload &&
    (payload as { success: unknown }).success === true &&
    "data" in payload
  ) {
    return { ok: true, data: (payload as { data: T }).data };
  }

  const errObj =
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as { error: unknown }).error === "object" &&
    (payload as { error: unknown }).error !== null
      ? (payload as { error: { code?: string; message?: string } }).error
      : null;

  return {
    ok: false,
    code: errObj?.code ?? "REQUEST_FAILED",
    message: errObj?.message ?? "Request failed. Please try again.",
    status: response.status,
  };
}

export const speakFlowCoreApi = {
  createSession(input: {
    activityType: SpeakActivityType;
    purpose?: SpeakPurpose | null;
    topic: string;
    language: SpeakLanguage;
    debatePosition?: DebatePosition | null;
  }) {
    return request<{ session: SpeakSessionDto }>("/api/v1/speakflow/sessions", {
      method: "POST",
      body: input,
    });
  },

  listSessions() {
    return request<{ sessions: SpeakSessionDto[] }>("/api/v1/speakflow/sessions");
  },

  getSession(id: string) {
    return request<{
      session: SpeakSessionDto;
      comparison: AttemptComparisonDto | null;
    }>(`/api/v1/speakflow/sessions/${encodeURIComponent(id)}`);
  },

  deleteSession(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/speakflow/sessions/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  transcribeChunks(
    id: string,
    input: {
      durationSeconds: number;
      consentGiven: true;
      chunks: AudioChunkPayload[];
    },
  ) {
    return request<{ session: SpeakSessionDto }>(
      `/api/v1/speakflow/sessions/${encodeURIComponent(id)}/transcribe`,
      { method: "POST", body: input },
    );
  },

  analyzeSession(id: string) {
    return request<{
      session: SpeakSessionDto;
      comparison: AttemptComparisonDto | null;
    }>(`/api/v1/speakflow/sessions/${encodeURIComponent(id)}/analyze`, {
      method: "POST",
    });
  },

  retrySession(id: string) {
    return request<{ session: SpeakSessionDto }>(
      `/api/v1/speakflow/sessions/${encodeURIComponent(id)}/retry`,
      { method: "POST" },
    );
  },

  submitDebateTurn(id: string, input: { argument: string; voiceEnabled: boolean }) {
    return request<{
      session: SpeakSessionDto;
      latestReply: string;
      audioBase64: string | null;
      completedExchanges: number;
    }>(`/api/v1/speakflow/debates/${encodeURIComponent(id)}/turns`, {
      method: "POST",
      body: input,
    });
  },

  completeDebate(id: string) {
    return request<{ session: SpeakSessionDto }>(
      `/api/v1/speakflow/debates/${encodeURIComponent(id)}/complete`,
      { method: "POST" },
    );
  },

  synthesizeTts(input: { text: string; language: SpeakLanguage }) {
    return request<{ audioBase64: string; format: string }>("/api/v1/speakflow/tts", {
      method: "POST",
      body: input,
    });
  },
};

