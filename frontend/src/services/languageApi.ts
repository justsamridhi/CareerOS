export type SupportedLanguageCode =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "gu-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "od-IN"
  | "pa-IN"
  | "ta-IN"
  | "te-IN";

export type ScriptPreference = "native" | "roman" | "codemix";

export interface LanguageEntryDto {
  code: SupportedLanguageCode;
  displayName: string;
  nativeName: string;
  nativeScript: string;
  samplePreview: string;
  romanScriptSupported: boolean;
  capabilities: {
    chat: boolean;
    stt: boolean;
    tts: boolean;
    translateConversational: boolean;
    translateFormal: boolean;
    transliterate: boolean;
  };
  voices: Array<{ id: string; label: string }>;
  fallbackLanguage: SupportedLanguageCode;
}

export interface LanguagePreferenceDto {
  uiLanguage: SupportedLanguageCode;
  preferredLanguage: SupportedLanguageCode;
  preferredPracticeLanguage: SupportedLanguageCode;
  preferredInputScript: ScriptPreference;
  preferredOutputScript: ScriptPreference;
  codeMixEnabled: boolean;
  autoDetectEnabled: boolean;
  speechOutputEnabled: boolean;
  preferredVoice: string;
  updatedAt: string | null;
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
  options: { method?: "GET" | "PUT" | "POST"; body?: unknown } = {},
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

export const languageApi = {
  getRegistry() {
    return request<{ languages: LanguageEntryDto[] }>("/api/v1/speakflow/languages");
  },

  getPreferences() {
    return request<{ preferences: LanguagePreferenceDto }>(
      "/api/v1/speakflow/language/preferences",
    );
  },

  updatePreferences(patch: Partial<Omit<LanguagePreferenceDto, "updatedAt">>) {
    return request<{ preferences: LanguagePreferenceDto }>(
      "/api/v1/speakflow/language/preferences",
      {
        method: "PUT",
        body: patch,
      },
    );
  },

  translate(payload: {
    text: string;
    sourceLanguageCode?: SupportedLanguageCode | "auto";
    targetLanguageCode: SupportedLanguageCode;
    mode?: "conversational" | "formal" | "code-mixed";
  }) {
    return request<{ translatedText: string; model: string; detectedSource: string | null }>(
      "/api/v1/speakflow/language/translate",
      {
        method: "POST",
        body: payload,
      },
    );
  },

  transliterate(payload: {
    text: string;
    sourceLanguageCode: SupportedLanguageCode;
    targetLanguageCode: SupportedLanguageCode;
  }) {
    return request<{ transliteratedText: string }>(
      "/api/v1/speakflow/language/transliterate",
      {
        method: "POST",
        body: payload,
      },
    );
  },

  synthesizeSpeech(payload: {
    text: string;
    languageCode: SupportedLanguageCode;
    speaker?: string;
  }) {
    return request<{ audioBase64: string; format: string }>(
      "/api/v1/speakflow/language/text-to-speech",
      {
        method: "POST",
        body: payload,
      },
    );
  },
};

