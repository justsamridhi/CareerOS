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
export type TranscriptionMode =
  | "transcribe"
  | "verbatim"
  | "translit"
  | "codemix"
  | "translate";

export interface LanguageVoiceOption {
  id: string;
  label: string;
}

export interface LanguageEntry {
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
  voices: LanguageVoiceOption[];
  fallbackLanguage: SupportedLanguageCode;
}

/**
 * Single source of truth for SpeakFlow language support and model capability metadata.
 * Extensible: add a new language entry here without rewriting application services.
 */
export const LANGUAGE_REGISTRY: readonly LanguageEntry[] = [
  {
    code: "en-IN",
    displayName: "English",
    nativeName: "English",
    nativeScript: "Latin",
    samplePreview: "Hello, let's practise.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: false,
    },
    voices: [{ id: "simran_en_customer", label: "Simran (Indian English)" }],
    fallbackLanguage: "en-IN",
  },
  {
    code: "hi-IN",
    displayName: "Hindi",
    nativeName: "हिन्दी",
    nativeScript: "Devanagari",
    samplePreview: "नमस्ते, आइए अभ्यास करें।",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [{ id: "kavya_hi_conversational", label: "Kavya (Conversational Hindi)" }],
    fallbackLanguage: "en-IN",
  },
  {
    code: "bn-IN",
    displayName: "Bengali",
    nativeName: "বাংলা",
    nativeScript: "Bengali",
    samplePreview: "নমস্কার, চলুন অনুশীলন করি।",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "gu-IN",
    displayName: "Gujarati",
    nativeName: "ગુજરાતી",
    nativeScript: "Gujarati",
    samplePreview: "નમસ્તે, ચાલો અભ્યાસ કરીએ.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "kn-IN",
    displayName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    nativeScript: "Kannada",
    samplePreview: "ನಮಸ್ಕಾರ, ಅಭ್ಯಾಸ ಮಾಡೋಣ.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "ml-IN",
    displayName: "Malayalam",
    nativeName: "മലയാളം",
    nativeScript: "Malayalam",
    samplePreview: "നമസ്കാരം, പരിശീലിക്കാം.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "mr-IN",
    displayName: "Marathi",
    nativeName: "मराठी",
    nativeScript: "Devanagari",
    samplePreview: "नमस्कार, सराव करूया.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "od-IN",
    displayName: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    nativeScript: "Odia",
    samplePreview: "ନମସ୍କାର, ଅଭ୍ୟାସ କରିବା।",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "pa-IN",
    displayName: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    nativeScript: "Gurmukhi",
    samplePreview: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਅਭਿਆਸ ਕਰੀਏ।",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "ta-IN",
    displayName: "Tamil",
    nativeName: "தமிழ்",
    nativeScript: "Tamil",
    samplePreview: "வணக்கம், பயிற்சி செய்வோம்.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
  {
    code: "te-IN",
    displayName: "Telugu",
    nativeName: "తెలుగు",
    nativeScript: "Telugu",
    samplePreview: "నమస్కారం, సాధన చేద్దాం.",
    romanScriptSupported: true,
    capabilities: {
      chat: true,
      stt: true,
      tts: true,
      translateConversational: true,
      translateFormal: true,
      transliterate: true,
    },
    voices: [],
    fallbackLanguage: "en-IN",
  },
] as const;

export const SUPPORTED_LANGUAGE_CODES = LANGUAGE_REGISTRY.map((l) => l.code) as [
  SupportedLanguageCode,
  ...SupportedLanguageCode[],
];

export function getLanguageEntry(code: string): LanguageEntry | undefined {
  return LANGUAGE_REGISTRY.find((entry) => entry.code === code);
}

export function isCapabilitySupported(
  code: string,
  capability: keyof LanguageEntry["capabilities"],
): boolean {
  const entry = getLanguageEntry(code);
  return Boolean(entry?.capabilities[capability]);
}

