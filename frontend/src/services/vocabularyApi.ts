export type VocabularyDifficulty = "beginner" | "intermediate" | "advanced";
export type DeckVisibility = "private" | "public";
export type FsrsRating = 1 | 2 | 3 | 4;
export type StudyMode =
  | "recognition"
  | "meaning_recall"
  | "productive_recall"
  | "multiple_choice"
  | "sentence";

export interface VocabularyDeckDto {
  id: string;
  ownerDisplayName: string;
  isOwner: boolean;
  title: string;
  description: string;
  language: string;
  explanationLanguage: string;
  visibility: DeckVisibility;
  sourceDeckId: string | null;
  sourceAttribution: string | null;
  cardCount: number;
  dueCount: number;
  learnedCount: number;
  tags: string[];
  difficulty: VocabularyDifficulty;
  saved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VocabularyCardDto {
  id: string;
  deckId: string;
  word: string;
  nativeScript: string;
  meaning: string;
  partOfSpeech: string;
  pronunciation: string;
  exampleSentence: string;
  exampleTranslation: string;
  usageNote: string;
  synonyms: string[];
  difficulty: VocabularyDifficulty;
  tags: string[];
  source: "manual" | "ai_suggested" | "csv_import";
  createdAt: string;
  updatedAt: string;
}

export interface DueCardDto {
  card: VocabularyCardDto;
  deckTitle: string;
  deckLanguage: string;
  state: {
    due: string;
    stability: number;
    difficulty: number;
    reps: number;
    lapses: number;
    fsrsState: 0 | 1 | 2 | 3;
    lastReview: string | null;
    retrievability: number | null;
  };
  distractors: string[];
}

export interface GeneratedCardSuggestion {
  word: string;
  nativeScript?: string;
  meaning: string;
  partOfSpeech?: string;
  exampleSentence?: string;
  exampleTranslation?: string;
  usageNote?: string;
  synonyms?: string[];
  source: "ai_suggested";
}

export interface VocabularyProgressDto {
  wordsLearned: number;
  cardsDueToday: number;
  overdueCount: number;
  cardsReviewedToday: number;
  newCardsAvailable: number;
  totalReviews: number;
  reviewAccuracyPercent: number | null;
  currentStreakDays: number;
  recentActivity: Array<{
    id: string;
    cardWord: string;
    deckTitle: string;
    rating: FsrsRating;
    reviewedAt: string;
    nextDue: string;
  }>;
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
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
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

export const vocabularyApi = {
  listDecks() {
    return request<{ decks: VocabularyDeckDto[] }>("/api/v1/speakflow/vocabulary/decks");
  },

  createDeck(input: {
    title: string;
    description?: string;
    language: string;
    explanationLanguage?: string;
    difficulty?: VocabularyDifficulty;
    tags?: string[];
  }) {
    return request<{ deck: VocabularyDeckDto }>("/api/v1/speakflow/vocabulary/decks", {
      method: "POST",
      body: input,
    });
  },

  getDeck(id: string) {
    return request<{ deck: VocabularyDeckDto; cards: VocabularyCardDto[] }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}`,
    );
  },

  deleteDeck(id: string) {
    return request<{ deletedId: string }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  addCard(
    deckId: string,
    input: {
      word: string;
      meaning: string;
      nativeScript?: string;
      partOfSpeech?: string;
      exampleSentence?: string;
      exampleTranslation?: string;
      usageNote?: string;
      synonyms?: string[];
      difficulty?: VocabularyDifficulty;
      source?: "manual" | "ai_suggested" | "csv_import";
    },
  ) {
    return request<{ card: VocabularyCardDto }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(deckId)}/cards`,
      { method: "POST", body: input },
    );
  },

  deleteCard(cardId: string) {
    return request<{ deletedId: string }>(
      `/api/v1/speakflow/vocabulary/cards/${encodeURIComponent(cardId)}`,
      { method: "DELETE" },
    );
  },

  importCsv(deckId: string, csv: string) {
    return request<{ importedCount: number; skippedErrors: string[] }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(deckId)}/import-csv`,
      { method: "POST", body: { csv } },
    );
  },

  generateSuggestions(input: {
    topic: string;
    targetLanguage: string;
    explanationLanguage: string;
    difficulty: VocabularyDifficulty;
    count: number;
    includeExamples: boolean;
    existingWords: string[];
  }) {
    return request<{ suggestions: GeneratedCardSuggestion[] }>(
      "/api/v1/speakflow/vocabulary/generate",
      { method: "POST", body: input },
    );
  },

  evaluateSentence(cardId: string, sentence: string) {
    return request<{
      isCorrectUsage: boolean;
      feedback: string;
      suggestedSentence?: string;
    }>("/api/v1/speakflow/vocabulary/sentence-feedback", {
      method: "POST",
      body: { cardId, sentence },
    });
  },

  pronounceCard(cardId: string, mode: "word" | "example" = "word") {
    return request<{ audioBase64: string; format: string }>(
      `/api/v1/speakflow/vocabulary/cards/${encodeURIComponent(cardId)}/pronounce`,
      { method: "POST", body: { mode } },
    );
  },

  getDueCards(deckId?: string) {
    const suffix = deckId ? `?deckId=${encodeURIComponent(deckId)}` : "";
    return request<{ dueCards: DueCardDto[] }>(
      `/api/v1/speakflow/vocabulary/study/due${suffix}`,
    );
  },

  submitReview(cardId: string, rating: FsrsRating) {
    return request<{
      cardId: string;
      nextDue: string;
      scheduledDays: number;
      stability: number;
      difficulty: number;
      reps: number;
      lapses: number;
      state: 0 | 1 | 2 | 3;
      schedulerVersion: string;
    }>("/api/v1/speakflow/vocabulary/reviews", {
      method: "POST",
      body: { cardId, rating, timezoneOffsetMinutes: -new Date().getTimezoneOffset() },
    });
  },

  listCommunityDecks(params: { language?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.language) qs.set("language", params.language);
    if (params.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ decks: VocabularyDeckDto[] }>(
      `/api/v1/speakflow/vocabulary/community${suffix}`,
    );
  },

  publishDeck(id: string) {
    return request<{ deck: VocabularyDeckDto }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}/publish`,
      { method: "POST" },
    );
  },

  saveCommunityDeck(id: string) {
    return request<{ savedDeckId: string }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}/save`,
      { method: "POST" },
    );
  },

  forkDeck(id: string) {
    return request<{ deck: VocabularyDeckDto }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}/fork`,
      { method: "POST" },
    );
  },

  reportDeck(id: string, reason: string, details = "") {
    return request<{ reportId: string }>(
      `/api/v1/speakflow/vocabulary/decks/${encodeURIComponent(id)}/report`,
      { method: "POST", body: { reason, details } },
    );
  },

  getProgress() {
    const tz = -new Date().getTimezoneOffset();
    return request<VocabularyProgressDto>(
      `/api/v1/speakflow/vocabulary/progress?tzOffsetMinutes=${tz}`,
    );
  },
};

