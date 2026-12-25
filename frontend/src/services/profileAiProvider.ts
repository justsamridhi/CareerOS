import type { ProfileDraft } from "../utils/onboardingParser";

export type SupportedAiProviderId = "sarvam" | "external_copy_paste";

export interface ModelCatalogueEntry {
  id: string;
  label: string;
  provider: SupportedAiProviderId;
  endpoint: string;
}

/**
 * Provider-agnostic interface for future direct server-side LLM integration.
 * Sarvam AI Token Factory (/v2/chat/completions) is our preferred initial backend provider.
 * No API keys live in frontend code, and no mock calls are executed here.
 */
export interface ProfileAiProvider {
  readonly id: SupportedAiProviderId;
  readonly isAvailable: boolean;
  readonly preferredModelId?: string;
  buildPrompt: (context: Partial<ProfileDraft>) => string;
}

export const PLANNED_SPEAKFLOW_LANGUAGES = [
  "Hindi",
  "Bengali",
  "Gujarati",
  "Kannada",
  "Malayalam",
  "Marathi",
  "Odia",
  "Punjabi",
  "Tamil",
  "Telugu",
  "Indian English",
] as const;
