import type { SupportedLanguageCode } from "../language/language.registry.js";

export type VocabularyDifficulty = "beginner" | "intermediate" | "advanced";
export type DeckVisibility = "private" | "public";
export type StudyMode =
  | "recognition"
  | "meaning_recall"
  | "productive_recall"
  | "multiple_choice"
  | "sentence";

export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy
export type FsrsState = 0 | 1 | 2 | 3; // 0=New, 1=Learning, 2=Review, 3=Relearning

export interface VocabularyDeckDto {
  id: string;
  ownerDisplayName: string;
  isOwner: boolean;
  title: string;
  description: string;
  language: SupportedLanguageCode;
  explanationLanguage: SupportedLanguageCode;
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
  deckLanguage: SupportedLanguageCode;
  state: {
    due: string;
    stability: number;
    difficulty: number;
    reps: number;
    lapses: number;
    fsrsState: FsrsState;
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

