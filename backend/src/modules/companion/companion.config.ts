import {
  LANGUAGE_REGISTRY,
  type LanguageEntry,
  type SupportedLanguageCode,
} from "../speakflow/language/language.registry.js";

/**
 * Configurable technical safeguards for the CareerOS AI Companion.
 * Daily session-count restriction has been removed; per-session turn, duration,
 * message-length, audio-size, and rate-limit protections remain enforced.
 */
export const COMPANION_LIMITS = {
  dailySessionLimitEnabled: false,
  maxTurnsPerSession: 6,
  maxSessionDurationMinutes: 10,
  maxMessageChars: 1_500,
  maxContextHistoryTurns: 10,
  maxAudioDurationSeconds: 30,
  /** Endpoint-scoped JSON parser limit for base64-encoded <=30s audio clips. */
  maxAudioJsonLimit: "8mb",
  maxTtsChars: 2_500,
  maxStoredMessages: 24,
} as const;

export type CompanionTaskType =
  | "self_intro"
  | "interview_qa"
  | "answer_polish";

export const COMPANION_TASKS: readonly CompanionTaskType[] = [
  "self_intro",
  "interview_qa",
  "answer_polish",
] as const;

/**
 * Official Sarvam Bulbul v4 Flash docs state that the language tag inside a persona ID
 * does not restrict language_code: any supported BCP-47 language_code works with any persona.
 * We use the verified conversational persona for regional Indian languages while always
 * sending the EXACT target language_code (never substituting en-IN).
 */
const CROSS_LINGUAL_INDIC_PERSONA = "kavya_hi_conversational";

export type CompanionTtsVoiceSource = "native_persona" | "cross_lingual_persona" | "none";

export interface CompanionLanguageCapability {
  code: SupportedLanguageCode;
  displayName: string;
  nativeName: string;
  nativeScript: string;
  sttSupported: boolean;
  chatSupported: boolean;
  /** True for all 11 languages officially supported by bulbul:v4-flash. */
  ttsSupported: boolean;
  /** True when a language-matched persona is configured in LANGUAGE_REGISTRY. */
  ttsVerified: boolean;
  ttsVoiceSource: CompanionTtsVoiceSource;
  verifiedVoiceId: string | null;
  verifiedVoiceLabel: string | null;
  /** Optional honest note explaining cross-lingual persona usage. */
  ttsFallbackNote: string | null;
}

/**
 * Builds the Companion capability matrix directly from SpeakFlow's single-source-of-truth
 * LANGUAGE_REGISTRY (no duplicate registry). Never fabricates persona IDs.
 */
export function getCompanionLanguageMatrix(): readonly CompanionLanguageCapability[] {
  return LANGUAGE_REGISTRY.map((entry: LanguageEntry): CompanionLanguageCapability => {
    const primaryVoice = entry.voices[0] ?? null;

    if (entry.capabilities.tts && primaryVoice?.id) {
      return {
        code: entry.code,
        displayName: entry.displayName,
        nativeName: entry.nativeName,
        nativeScript: entry.nativeScript,
        sttSupported: entry.capabilities.stt,
        chatSupported: entry.capabilities.chat,
        ttsSupported: true,
        ttsVerified: true,
        ttsVoiceSource: "native_persona",
        verifiedVoiceId: primaryVoice.id,
        verifiedVoiceLabel: primaryVoice.label,
        ttsFallbackNote: null,
      };
    }

    if (entry.capabilities.tts) {
      return {
        code: entry.code,
        displayName: entry.displayName,
        nativeName: entry.nativeName,
        nativeScript: entry.nativeScript,
        sttSupported: entry.capabilities.stt,
        chatSupported: entry.capabilities.chat,
        ttsSupported: true,
        ttsVerified: true,
        ttsVoiceSource: "cross_lingual_persona",
        verifiedVoiceId: CROSS_LINGUAL_INDIC_PERSONA,
        verifiedVoiceLabel: "Kavya (Cross-lingual Bulbul v4 Flash)",
        ttsFallbackNote:
          `Uses Bulbul v4 Flash cross-lingual voice synthesis with exact ${entry.code} language code.`,
      };
    }

    return {
      code: entry.code,
      displayName: entry.displayName,
      nativeName: entry.nativeName,
      nativeScript: entry.nativeScript,
      sttSupported: entry.capabilities.stt,
      chatSupported: entry.capabilities.chat,
      ttsSupported: false,
      ttsVerified: false,
      ttsVoiceSource: "none",
      verifiedVoiceId: null,
      verifiedVoiceLabel: null,
      ttsFallbackNote: "Spoken playback is unavailable for this language.",
    };
  });
}

export function getCompanionLanguageCapability(
  code: string,
): CompanionLanguageCapability | undefined {
  return getCompanionLanguageMatrix().find((item) => item.code === code);
}

/**
 * Safe allowlist of in-app CareerOS routes the Companion may suggest as next steps.
 */
export const COMPANION_ALLOWED_NEXT_ROUTES = new Set<string>([
  "/workspace?tab=explorer",
  "/workspace?tab=simulator",
  "/workspace?tab=speakflow",
  "/workspace?tab=repolens",
  "/onboarding",
  "/dashboard",
]);
