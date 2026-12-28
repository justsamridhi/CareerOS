import type { SupportedLanguageCode } from "./languageApi";

export interface RehearseBriefDto {
  listener: string;
  pushback: string;
  goals: [string, string, string];
}

export interface RehearseMessageDto {
  sender: "user" | "listener";
  content: string;
  mode: "text" | "voice";
  durationSeconds: number | null;
  timestamp: string;
}

export interface RehearseReportDto {
  whatWentWell?: string;
  goalsStatus: Array<{
    goal: string;
    status: "met" | "not_yet";
    quote: string | null;
    note: string;
  }>;
  oneBetterSentence: {
    originalQuote: string;
    improved: string;
    reason: string;
  } | null;
  nextStep?: string;
  paceWpm: number | null;
  fillerWordCount: number | null;
  detectedFillers: Array<{ phrase: string; count: number }>;
  wordCount: number;
  wordsToPractise: Array<{
    word: string;
    meaning: string;
  }>;
}

export interface DictionaryEntryDto {
  word: string;
  meaning: string;
  synonyms: string[];
  antonyms: string[];
  example: string;
  aiGenerated: boolean;
}

export interface RehearseComparisonDto {
  paceChange: string | null;
  fillerChange: string | null;
  previousGoalsMet: number;
  currentGoalsMet: number;
}

export interface RehearseSessionDto {
  _id: string;
  language: SupportedLanguageCode;
  preparingFor: string;
  brief: RehearseBriefDto;
  messages: RehearseMessageDto[];
  report: RehearseReportDto | null;
  attemptNumber: number;
  status: "active" | "completed";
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

export const rehearseApi = {
  generateBrief(preparingFor: string, language: SupportedLanguageCode) {
    return request<{ brief: RehearseBriefDto }>("/api/v1/speakflow/rehearse/brief", {
      method: "POST",
      body: { preparingFor, language },
    });
  },

  createSession(input: {
    preparingFor: string;
    language: SupportedLanguageCode;
    brief: RehearseBriefDto;
    previousAttemptId?: string | null;
  }) {
    return request<{ session: RehearseSessionDto }>("/api/v1/speakflow/rehearse/sessions", {
      method: "POST",
      body: input,
    });
  },

  sendTurn(
    sessionId: string,
    input: {
      content: string;
      mode: "text" | "voice";
      durationSeconds?: number | null;
      voiceEnabled?: boolean;
    },
  ) {
    return request<{
      session: RehearseSessionDto;
      latestReply: string;
      audioBase64: string | null;
    }>(`/api/v1/speakflow/rehearse/sessions/${encodeURIComponent(sessionId)}/turn`, {
      method: "POST",
      body: input,
    });
  },

  generateReport(sessionId: string) {
    return request<{
      session: RehearseSessionDto;
      report: RehearseReportDto;
      comparison: RehearseComparisonDto | null;
    }>(`/api/v1/speakflow/rehearse/sessions/${encodeURIComponent(sessionId)}/report`, {
      method: "POST",
    });
  },

  lookupDictionary(word: string) {
    return request<{ entry: DictionaryEntryDto }>("/api/v1/speakflow/rehearse/dictionary", {
      method: "POST",
      body: { word },
    });
  },
};
