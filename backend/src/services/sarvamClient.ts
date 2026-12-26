import { env } from "../config/env.js";

export const SARVAM_CHAT_ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";
export const SARVAM_EMBEDDINGS_ENDPOINT = "https://api.sarvam.ai/v2/embeddings";
export const SARVAM_DOC_AI_BASE = "https://api.sarvam.ai/doc-ai/v1";

export type SarvamErrorCode =
  | "AI_NOT_CONFIGURED"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "HTTP_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_JSON";

export interface SarvamRequestResult<T> {
  ok: true;
  data: T;
  status: number;
}

export interface SarvamRequestFailure {
  ok: false;
  code: SarvamErrorCode;
  status?: number;
  errorBody?: string;
}

export type SarvamResponse<T> = SarvamRequestResult<T> | SarvamRequestFailure;

function isTransientStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function executeSarvamFetch<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  maxRetries = 1,
): Promise<SarvamResponse<T>> {
  const apiKey = env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, code: "AI_NOT_CONFIGURED" };
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers = new Headers(init.headers);
      headers.set("api-subscription-key", apiKey);

      const response = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });

      if (response.status === 429) {
        const rawErr = await response.text().catch(() => "");
        const snippet = rawErr.replace(/[\r\n]+/g, " ").slice(0, 300);
        console.warn("[sarvam] HTTP 429 rate limited", { status: 429, errorBody: snippet });
        return { ok: false, code: "RATE_LIMITED", status: 429, errorBody: snippet };
      }

      if (!response.ok) {
        const rawErr = await response.text().catch(() => "");
        const snippet = rawErr.replace(/[\r\n]+/g, " ").slice(0, 300);
        if (attempt < maxRetries && isTransientStatus(response.status)) {
          continue;
        }
        console.warn("[sarvam] HTTP error", { status: response.status, errorBody: snippet });
        return { ok: false, code: "HTTP_ERROR", status: response.status, errorBody: snippet };
      }

      try {
        const data = (await response.json()) as T;
        return { ok: true, data, status: response.status };
      } catch {
        return { ok: false, code: "INVALID_JSON", status: response.status };
      }
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      if (isAbort) {
        return { ok: false, code: "TIMEOUT" };
      }
      if (attempt < maxRetries) {
        continue;
      }
      return { ok: false, code: "NETWORK_ERROR" };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, code: "NETWORK_ERROR" };
}

/**
 * Centralized backend-only Sarvam JSON POST helper.
 * Never logs API keys, request payloads, or personal/resume data.
 */
export async function postSarvamJson<T>(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs = 25_000,
  maxRetries = 1,
): Promise<SarvamResponse<T>> {
  return executeSarvamFetch<T>(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    timeoutMs,
    maxRetries,
  );
}

/**
 * Centralized backend-only Sarvam JSON GET helper (e.g. Document AI polling).
 */
export async function getSarvamJson<T>(
  endpoint: string,
  timeoutMs = 15_000,
  maxRetries = 1,
): Promise<SarvamResponse<T>> {
  return executeSarvamFetch<T>(
    endpoint,
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
    timeoutMs,
    maxRetries,
  );
}

/**
 * Centralized backend-only Sarvam multipart POST helper (Document AI file upload).
 */
export async function postSarvamMultipart<T>(
  endpoint: string,
  formData: FormData,
  timeoutMs = 30_000,
): Promise<SarvamResponse<T>> {
  // Do NOT set Content-Type manually so fetch adds the multipart boundary.
  return executeSarvamFetch<T>(
    endpoint,
    {
      method: "POST",
      body: formData,
    },
    timeoutMs,
    0,
  );
}
