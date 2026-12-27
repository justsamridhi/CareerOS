import type {
  CompanionLanguageCapability,
  CompanionLimits,
} from "./companionApi";

export interface BrandActivityStep {
  key: string;
  prompt: string;
  example: string;
  tip: string;
  optional?: boolean;
}

export interface BrandActivityDefinition {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  area: "identity" | "brand";
  estimatedMinutes: number;
  sensitive: boolean;
  steps: BrandActivityStep[];
}

export interface BrandActivityFeedback {
  summary: string;
  strengths: string[];
  followUpQuestion: string;
  improvedPhasing: string;
  preservedMeaningNote: string;
  languageCode: string;
  generatedAt: string;
  model: string;
}

export interface BrandProgressDto {
  activityId: string;
  status: "not_started" | "in_progress" | "completed";
  languageCode: string;
  answers: Record<string, string>;
  lastStepIndex: number;
  feedback: BrandActivityFeedback | null;
  updatedAt: string;
}

export interface BrandProfileDto {
  languageCode: string;
  coreStrengths: string[];
  personalValues: string[];
  motivationsAndPurpose: string;
  xFactor: string;
  professionalIdentity: string;
  brandStatement: string;
  elevatorPitch: string;
  professionalBio: string;
  developmentAreas: string[];
  actionPlan: string[];
  userSourceSummary: string;
  aiSuggestionsNote: string;
  generatedAt: string | null;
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

export type BrandResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<BrandResult<T>> {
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

export const brandApi = {
  getActivities() {
    return request<{
      activities: BrandActivityDefinition[];
      languages: CompanionLanguageCapability[];
      limits: CompanionLimits;
    }>("/api/v1/brand/activities");
  },

  getProgress() {
    return request<{
      progress: BrandProgressDto[];
      brandProfile: BrandProfileDto | null;
    }>("/api/v1/brand/progress");
  },

  saveProgress(
    activityId: string,
    payload: {
      answers: Record<string, string>;
      languageCode: string;
      lastStepIndex: number;
      status: "in_progress" | "completed";
    },
  ) {
    return request<{ progress: BrandProgressDto }>(
      `/api/v1/brand/progress/${activityId}`,
      { method: "PUT", body: JSON.stringify(payload) },
    );
  },

  deleteProgress(activityId: string) {
    return request<{ deletedActivityId: string }>(
      `/api/v1/brand/progress/${activityId}`,
      { method: "DELETE" },
    );
  },

  transcribeVoice(
    activityId: string,
    payload: {
      audioBase64: string;
      mimeType: string;
      languageCode?: string;
      durationSeconds?: number;
    },
  ) {
    return request<{ transcript: string; detectedLanguage: string | null }>(
      `/api/v1/brand/progress/${activityId}/voice`,
      { method: "POST", body: JSON.stringify(payload) },
    );
  },

  generateFeedback(
    activityId: string,
    payload: { languageCode: string; answers?: Record<string, string> },
  ) {
    return request<{ progress: BrandProgressDto; feedback: BrandActivityFeedback | null }>(
      `/api/v1/brand/progress/${activityId}/feedback`,
      { method: "POST", body: JSON.stringify(payload) },
    );
  },

  speak(payload: { text: string; languageCode: string }) {
    return request<{
      audioBase64: string;
      contentType: string;
      speaker: string;
      voiceSource: string;
      languageCode: string;
    }>("/api/v1/brand/speak", { method: "POST", body: JSON.stringify(payload) });
  },

  generateProfile(languageCode: string) {
    return request<{ brandProfile: BrandProfileDto }>("/api/v1/brand/profile/generate", {
      method: "POST",
      body: JSON.stringify({ languageCode }),
    });
  },

  saveProfile(profile: Omit<BrandProfileDto, "generatedAt" | "updatedAt">) {
    return request<{ brandProfile: BrandProfileDto }>("/api/v1/brand/profile", {
      method: "PUT",
      body: JSON.stringify(profile),
    });
  },
};

