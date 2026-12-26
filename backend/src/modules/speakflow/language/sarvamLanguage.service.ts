import { env } from "../../../config/env.js";
import { postSarvamJson, postSarvamMultipart } from "../../../services/sarvamClient.js";
import type { SupportedLanguageCode, TranscriptionMode } from "./language.registry.js";

const SARVAM_TRANSLATE_ENDPOINT = "https://api.sarvam.ai/translate";
const SARVAM_TRANSLITERATE_ENDPOINT = "https://api.sarvam.ai/transliterate";
const SARVAM_STT_ENDPOINT = "https://api.sarvam.ai/speech-to-text";

interface TranslateApiResponse {
  translated_text?: string;
  source_language_code?: string;
}

interface TransliterateApiResponse {
  transliterated_text?: string;
}

interface SttApiResponse {
  transcript?: string;
  language_code?: string;
}

/**
 * Translates text using Mayura v1 (conversational/code-mixed) or Sarvam-Translate v1 (formal).
 * Separate operation from transliteration.
 */
export async function translateWithSarvam(params: {
  text: string;
  sourceLanguageCode: SupportedLanguageCode | "auto";
  targetLanguageCode: SupportedLanguageCode;
  mode: "conversational" | "formal" | "code-mixed";
}): Promise<
  | { ok: true; translatedText: string; model: string; detectedSource?: string }
  | { ok: false; code: string }
> {
  const model = params.mode === "formal" ? "sarvam-translate:v1" : "mayura:v1";
  const sarvamMode =
    params.mode === "formal"
      ? "formal"
      : params.mode === "code-mixed"
        ? "code-mixed"
        : "modern-colloquial";

  const res = await postSarvamJson<TranslateApiResponse>(
    SARVAM_TRANSLATE_ENDPOINT,
    {
      input: params.text,
      source_language_code: params.sourceLanguageCode,
      target_language_code: params.targetLanguageCode,
      model,
      mode: sarvamMode,
      enable_preprocessing: true,
    },
    20_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const translatedText = res.data.translated_text?.trim();
  if (!translatedText) return { ok: false, code: "EMPTY_OUTPUT" };

  return {
    ok: true,
    translatedText,
    model,
    detectedSource: res.data.source_language_code,
  };
}

/**
 * Converts script without translating meaning (e.g. Devanagari Hindi -> Roman Hindi).
 */
export async function transliterateWithSarvam(params: {
  text: string;
  sourceLanguageCode: SupportedLanguageCode;
  targetLanguageCode: SupportedLanguageCode;
}): Promise<{ ok: true; transliteratedText: string } | { ok: false; code: string }> {
  const res = await postSarvamJson<TransliterateApiResponse>(
    SARVAM_TRANSLITERATE_ENDPOINT,
    {
      input: params.text,
      source_language_code: params.sourceLanguageCode,
      target_language_code: params.targetLanguageCode,
      spoken_form: true,
    },
    20_000,
    1,
  );

  if (!res.ok) return { ok: false, code: res.code };
  const transliteratedText = res.data.transliterated_text?.trim();
  if (!transliteratedText) return { ok: false, code: "EMPTY_OUTPUT" };

  return { ok: true, transliteratedText };
}

/**
 * Multilingual speech-to-text using Saaras v4 with mode support and auto-detection.
 */
export async function transcribeMultilingualWithSarvam(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  languageCode: SupportedLanguageCode | "unknown";
  mode: TranscriptionMode;
}): Promise<
  { ok: true; transcript: string; detectedLanguage?: string } | { ok: false; code: string }
> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  form.append("file", blob, params.fileName);
  form.append("model", env.SARVAM_STT_MODEL);
  form.append("mode", params.mode);
  if (params.languageCode !== "unknown") {
    form.append("language_code", params.languageCode);
  }

  const res = await postSarvamMultipart<SttApiResponse>(SARVAM_STT_ENDPOINT, form, 30_000);
  if (!res.ok) return { ok: false, code: res.code };
  const transcript = res.data.transcript?.trim() ?? "";
  if (!transcript) return { ok: false, code: "EMPTY_TRANSCRIPT" };

  return {
    ok: true,
    transcript,
    detectedLanguage: res.data.language_code,
  };
}

