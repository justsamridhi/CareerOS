import { env } from "../config/env.js";

export const SARVAM_CHAT_ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";
export const SARVAM_EMBEDDINGS_ENDPOINT = "https://api.sarvam.ai/v2/embeddings";
export const SARVAM_DOC_AI_BASE = "https://api.sarvam.ai/doc-ai/v1";

export type SarvamErrorCode =
  | "AI_NOT_CONFIGURED"
  | "QUOTA_EXHAUSTED"
  | "AUTH_ERROR"
  | "BAD_REQUEST"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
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

function computeBackoffMs(attempt: number): number {
  const base = 250 * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 150);
  return Math.min(2000, base + jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

      if (response.status === 402) {
        const rawErr = await response.text().catch(() => "");
        const snippet = rawErr.replace(/[\r\n]+/g, " ").slice(0, 300);
        console.warn("[sarvam] HTTP 402 quota exhausted", { status: 402, errorBody: snippet });
        return { ok: false, code: "QUOTA_EXHAUSTED", status: 402, errorBody: snippet };
      }

      if (response.status === 401 || response.status === 403) {
        const rawErr = await response.text().catch(() => "");
        const snippet = rawErr.replace(/[\r\n]+/g, " ").slice(0, 300);
        console.warn("[sarvam] HTTP auth error", { status: response.status, errorBody: snippet });
        return { ok: false, code: "AUTH_ERROR", status: response.status, errorBody: snippet };
      }

      if (response.status === 400) {
        const rawErr = await response.text().catch(() => "");
        const snippet = rawErr.replace(/[\r\n]+/g, " ").slice(0, 300);
        console.warn("[sarvam] HTTP 400 bad request", { status: 400, errorBody: snippet });
        return { ok: false, code: "BAD_REQUEST", status: 400, errorBody: snippet };
      }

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
          await sleep(computeBackoffMs(attempt));
          continue;
        }
        const code: SarvamErrorCode =
          response.status >= 500 && response.status < 600 ? "UPSTREAM_ERROR" : "HTTP_ERROR";
        console.warn("[sarvam] HTTP error", { status: response.status, code, errorBody: snippet });
        return { ok: false, code, status: response.status, errorBody: snippet };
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
        await sleep(computeBackoffMs(attempt));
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

interface Sarvam105bChatResponse {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export interface CallSarvam105bParams {
  label: string;
  messages: Array<{ role: "system" | "user"; content: string }>;
  maxTokens: number;
  retryMaxTokens?: number;
  jsonMode?: boolean;
  responseFormat?: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}

/**
 * Shared sarvam-105b caller with safe diagnostics (never logs API keys or user text).
 * Automatically sets reasoning_effort: "low" and retries once with a higher max_tokens
 * budget when content is empty or truncated (finish_reason === "length").
 * Never retries permanent HTTP 4xx errors or rate limits.
 */
export async function callSarvam105b(
  params: CallSarvam105bParams,
): Promise<{ ok: true; content: string } | { ok: false; code: string }> {
  const retryBudget = params.retryMaxTokens ?? Math.min(8000, Math.round(params.maxTokens * 1.6));
  const attempts = [params.maxTokens, retryBudget];
  let sawEmptyOrTruncated = false;

  for (let i = 0; i < attempts.length; i++) {
    const budget = attempts[i]!;
    const payload: Record<string, unknown> = {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: budget,
      messages: params.messages,
    };
    if (params.responseFormat) {
      payload.response_format = params.responseFormat;
    } else if (params.jsonMode) {
      payload.response_format = { type: "json_object" };
    }
    if (typeof params.temperature === "number") {
      payload.temperature = params.temperature;
    }

    const res = await postSarvamJson<Sarvam105bChatResponse>(
      SARVAM_CHAT_ENDPOINT,
      payload,
      params.timeoutMs ?? 30_000,
      0,
    );

    if (!res.ok) {
      console.warn(`[sarvam-105b:${params.label}] failed`, {
        attempt: i + 1,
        code: res.code,
        status: res.status,
        errorBody: res.errorBody,
      });
      // Do not retry permanent 4xx errors, quota exhaustion, auth errors, or rate limits.
      if (
        res.code === "AI_NOT_CONFIGURED" ||
        res.code === "QUOTA_EXHAUSTED" ||
        res.code === "AUTH_ERROR" ||
        res.code === "BAD_REQUEST" ||
        res.code === "RATE_LIMITED" ||
        (typeof res.status === "number" && res.status >= 400 && res.status < 500)
      ) {
        return { ok: false, code: res.code };
      }
      if (i === attempts.length - 1) {
        if (sawEmptyOrTruncated && res.code === "INVALID_JSON") {
          return { ok: false, code: "EMPTY_OR_TRUNCATED" };
        }
        return { ok: false, code: res.code };
      }
      await sleep(computeBackoffMs(i));
      continue;
    }

    const choice = res.data.choices?.[0];
    const content = choice?.message?.content?.trim() ?? "";
    const finishReason = choice?.finish_reason ?? null;
    const hasReasoningContent = Boolean(choice?.message?.reasoning_content?.trim());

    console.info(`[sarvam-105b:${params.label}] attempt ${i + 1}`, {
      finish_reason: finishReason,
      usage: res.data.usage ?? null,
      contentEmpty: !content,
      hasReasoningContent,
      maxTokens: budget,
    });

    if (content && finishReason !== "length") {
      return { ok: true, content };
    }

    sawEmptyOrTruncated = true;

    if (i < attempts.length - 1) {
      console.warn(`[sarvam-105b:${params.label}] retrying with higher max_tokens`, {
        reason: finishReason === "length" ? "truncated" : "empty_content",
        nextMaxTokens: attempts[i + 1],
      });
    }
  }

  return { ok: false, code: "EMPTY_OR_TRUNCATED" };
}

export interface ConversationMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CallSarvamConversationParams {
  label: string;
  messages: ConversationMessage[];
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

/**
 * Multi-turn conversational caller for sarvam-105b-conversations (32K context).
 * Omits reasoning_effort because sarvam-105b-conversations runs with reasoning off only.
 * Never logs API keys, messages, or personal user content.
 */
export async function callSarvamConversation(
  params: CallSarvamConversationParams,
): Promise<{ ok: true; content: string; model: string } | { ok: false; code: string }> {
  const model = env.SARVAM_CONVERSATION_MODEL;
  const maxTokens = Math.min(2048, Math.max(64, params.maxTokens ?? 512));
  const payload: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    messages: params.messages,
  };
  if (typeof params.temperature === "number") {
    payload.temperature = params.temperature;
  }

  const res = await postSarvamJson<Sarvam105bChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    payload,
    params.timeoutMs ?? 25_000,
    1,
  );

  if (!res.ok) {
    console.warn(`[sarvam-conv:${params.label}] failed`, {
      code: res.code,
      status: res.status,
    });
    return { ok: false, code: res.code };
  }

  const choice = res.data.choices?.[0];
  const content = choice?.message?.content?.trim() ?? "";
  const finishReason = choice?.finish_reason ?? null;

  console.info(`[sarvam-conv:${params.label}] ok`, {
    model,
    finish_reason: finishReason,
    usage: res.data.usage ?? null,
    contentEmpty: !content,
  });

  if (!content) {
    return { ok: false, code: "EMPTY_CONTENT" };
  }

  return { ok: true, content, model };
}

/**
 * Shared safe JSON parser for LLM responses.
 * Handles raw JSON objects/arrays, Markdown code fences, and brief surrounding text.
 * Never turns empty or malformed output into a successful result.
 */
export function parseSarvamJsonClean(
  raw: string,
): { ok: true; data: unknown } | { ok: false; code: "EMPTY_CONTENT" | "INVALID_AI_OUTPUT" } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, code: "EMPTY_CONTENT" };

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return { ok: true, data: JSON.parse(unfenced) };
  } catch {
    // Try extracting the outermost JSON object or array if wrapped in prose.
    const firstObj = unfenced.indexOf("{");
    const lastObj = unfenced.lastIndexOf("}");
    const firstArr = unfenced.indexOf("[");
    const lastArr = unfenced.lastIndexOf("]");

    const objCandidate =
      firstObj !== -1 && lastObj > firstObj ? unfenced.slice(firstObj, lastObj + 1) : null;
    const arrCandidate =
      firstArr !== -1 && lastArr > firstArr ? unfenced.slice(firstArr, lastArr + 1) : null;

    const candidates =
      objCandidate && arrCandidate
        ? firstObj < firstArr
          ? [objCandidate, arrCandidate]
          : [arrCandidate, objCandidate]
        : [objCandidate, arrCandidate].filter((c): c is string => Boolean(c));

    for (const candidate of candidates) {
      try {
        return { ok: true, data: JSON.parse(candidate) };
      } catch {
        // continue checking next candidate
      }
    }

    return { ok: false, code: "INVALID_AI_OUTPUT" };
  }
}

/**
 * Consistent safe HTTP status & user-facing message mapping for Sarvam failures.
 * Never exposes API keys, request headers, or sensitive provider payloads.
 */
export function mapSarvamErrorToHttp(code: string): { status: number; message: string } {
  switch (code) {
    case "AI_NOT_CONFIGURED":
      return {
        status: 503,
        message: "AI service is not configured on the server right now.",
      };
    case "QUOTA_EXHAUSTED":
      return {
        status: 402,
        message: "Sarvam AI credits are currently exhausted. Please try again later.",
      };
    case "AUTH_ERROR":
      return {
        status: 502,
        message: "AI service credentials could not be verified on the server.",
      };
    case "BAD_REQUEST":
      return {
        status: 400,
        message: "The request could not be processed with the selected options.",
      };
    case "RATE_LIMITED":
      return {
        status: 429,
        message: "Sarvam AI rate limit reached. Please try again shortly.",
      };
    case "TIMEOUT":
      return {
        status: 504,
        message: "The AI service took too long to respond. Please try again.",
      };
    case "UPSTREAM_ERROR":
    case "NETWORK_ERROR":
      return {
        status: 502,
        message: "Sarvam AI is temporarily unavailable. Please try again in a moment.",
      };
    case "INVALID_AI_OUTPUT":
    case "INVALID_JSON":
    case "EMPTY_CONTENT":
    case "EMPTY_OR_TRUNCATED":
    case "EMPTY_AUDIO":
      return {
        status: 502,
        message: "The AI service returned an incomplete response. Please try again.",
      };
    default:
      return {
        status: 502,
        message: "Could not reach the AI service right now. Please try again.",
      };
  }
}
