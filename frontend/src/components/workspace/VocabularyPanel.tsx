import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  BarChart3,
  BookOpen,
  Bookmark,
  Check,
  Copy,
  Globe2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import {
  vocabularyApi,
  type DueCardDto,
  type FsrsRating,
  type GeneratedCardSuggestion,
  type StudyMode,
  type VocabularyCardDto,
  type VocabularyDeckDto,
  type VocabularyDifficulty,
  type VocabularyProgressDto,
} from "../../services/vocabularyApi";

type VocabTab = "overview" | "decks" | "study" | "community" | "progress";

const RATING_BUTTONS: Array<{ rating: FsrsRating; label: string; hint: string; cls: string }> = [
  { rating: 1, label: "Again", hint: "Forgot", cls: "border-red-200 bg-red-50 text-red-800 hover:bg-red-100" },
  { rating: 2, label: "Hard", hint: "Difficult", cls: "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100" },
  { rating: 3, label: "Good", hint: "Recalled", cls: "border-[#2E6F9E]/30 bg-[#DCEBF5] text-[#0B2545] hover:bg-[#c5dff0]" },
  { rating: 4, label: "Easy", hint: "Effortless", cls: "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100" },
];

export function VocabularyPanel() {
  const [tab, setTab] = useState<VocabTab>("overview");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Overview & Progress
  const [progress, setProgress] = useState<VocabularyProgressDto | null>(null);
  const [decks, setDecks] = useState<VocabularyDeckDto[]>([]);
  const [communityDecks, setCommunityDecks] = useState<VocabularyDeckDto[]>([]);

  // Deck detail & creation
  const [showCreateDeck, setShowCreateDeck] = useState(false);
  const [deckForm, setDeckForm] = useState({
    title: "",
    description: "",
    language: "en-IN",
    difficulty: "intermediate" as VocabularyDifficulty,
  });
  const [registryLanguages, setRegistryLanguages] = useState<
    Array<{ code: string; displayName: string }>
  >([
    { code: "en-IN", displayName: "English" },
    { code: "hi-IN", displayName: "Hindi" },
  ]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(
          `${(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "")}/api/v1/speakflow/languages`,
          { credentials: "include" },
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          success?: boolean;
          data?: { languages?: Array<{ code: string; displayName: string }> };
        };
        if (json.success && Array.isArray(json.data?.languages) && json.data.languages.length > 0) {
          setRegistryLanguages(json.data.languages);
        }
      } catch {
        // Fallback English/Hindi remains active.
      }
    })();
  }, []);
  const [selectedDeck, setSelectedDeck] = useState<VocabularyDeckDto | null>(null);
  const [deckCards, setDeckCards] = useState<VocabularyCardDto[]>([]);
  const [cardForm, setCardForm] = useState({
    word: "",
    meaning: "",
    exampleSentence: "",
    usageNote: "",
  });

  // AI generation
  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState(5);
  const [aiLoading, setAiLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<GeneratedCardSuggestion[]>([]);

  // CSV import
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState("word,meaning,exampleSentence\n");

  // Study Engine
  const [studyMode, setStudyMode] = useState<StudyMode>("recognition");
  const [dueCards, setDueCards] = useState<DueCardDto[]>([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [sentenceFeedback, setSentenceFeedback] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);

  // Community filters
  const [commSearch, setCommSearch] = useState("");

  const loadDecks = useCallback(async () => {
    const res = await vocabularyApi.listDecks();
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDecks(res.data.decks);
  }, []);

  const loadProgress = useCallback(async () => {
    const res = await vocabularyApi.getProgress();
    if (!res.ok) return;
    setProgress(res.data);
  }, []);

  const loadCommunity = useCallback(async () => {
    const res = await vocabularyApi.listCommunityDecks({
      search: commSearch.trim() || undefined,
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setCommunityDecks(res.data.decks);
  }, [commSearch]);

  const startStudy = useCallback(async (deckId?: string) => {
    setError(null);
    setRevealed(false);
    setTypedAnswer("");
    setSentenceFeedback(null);
    setStudyIndex(0);
    const res = await vocabularyApi.getDueCards(deckId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDueCards(res.data.dueCards);
    setTab("study");
  }, []);

  useEffect(() => {
    if (tab === "overview" || tab === "progress") {
      void loadProgress();
      void loadDecks();
    }
    if (tab === "decks") void loadDecks();
    if (tab === "community") void loadCommunity();
  }, [tab, loadProgress, loadDecks, loadCommunity]);

  const openDeck = async (id: string) => {
    setError(null);
    setSuggestions([]);
    const res = await vocabularyApi.getDeck(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSelectedDeck(res.data.deck);
    setDeckCards(res.data.cards);
  };

  const handleCreateDeck = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await vocabularyApi.createDeck(deckForm);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setShowCreateDeck(false);
    setDeckForm({ title: "", description: "", language: "en-IN", difficulty: "intermediate" });
    setNotice("Vocabulary deck created.");
    await loadDecks();
    await openDeck(res.data.deck.id);
  };

  const handleAddCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDeck) return;
    setError(null);
    const res = await vocabularyApi.addCard(selectedDeck.id, cardForm);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setCardForm({ word: "", meaning: "", exampleSentence: "", usageNote: "" });
    setDeckCards((prev) => [res.data.card, ...prev]);
    setNotice("Card added to deck.");
  };

  const handleGenerate = async () => {
    if (!selectedDeck || aiTopic.trim().length < 2) {
      setError("Enter a topic for AI vocabulary generation.");
      return;
    }
    setError(null);
    setAiLoading(true);
    const res = await vocabularyApi.generateSuggestions({
      topic: aiTopic.trim(),
      targetLanguage: selectedDeck.language,
      explanationLanguage: selectedDeck.explanationLanguage,
      difficulty: selectedDeck.difficulty,
      count: aiCount,
      includeExamples: true,
      existingWords: deckCards.map((c) => c.word),
    });
    setAiLoading(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSuggestions(res.data.suggestions);
  };

  const handleSaveSuggestion = async (s: GeneratedCardSuggestion) => {
    if (!selectedDeck) return;
    const res = await vocabularyApi.addCard(selectedDeck.id, {
      word: s.word,
      meaning: s.meaning,
      nativeScript: s.nativeScript,
      partOfSpeech: s.partOfSpeech,
      exampleSentence: s.exampleSentence,
      exampleTranslation: s.exampleTranslation,
      usageNote: s.usageNote,
      synonyms: s.synonyms,
      difficulty: selectedDeck.difficulty,
      source: "ai_suggested",
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDeckCards((prev) => [res.data.card, ...prev]);
    setSuggestions((prev) => prev.filter((item) => item.word !== s.word));
    setNotice(`Saved "${s.word}" to ${selectedDeck.title}.`);
  };

  const handleCsvImport = async () => {
    if (!selectedDeck) return;
    const res = await vocabularyApi.importCsv(selectedDeck.id, csvText);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice(`Imported ${res.data.importedCount} cards.`);
    setShowCsv(false);
    void openDeck(selectedDeck.id);
  };

  const handlePublish = async (id: string) => {
    const res = await vocabularyApi.publishDeck(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSelectedDeck(res.data.deck);
    setNotice("Deck published to Community Decks.");
    void loadDecks();
  };

  const handleFork = async (id: string) => {
    const res = await vocabularyApi.forkDeck(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Forked a personal copy with your own review schedule.");
    void loadDecks();
  };

  const handleSaveCommunity = async (id: string) => {
    const res = await vocabularyApi.saveCommunityDeck(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Saved community deck to your library.");
    void loadCommunity();
  };

  const handlePronounce = async (cardId: string, mode: "word" | "example" = "word") => {
    const res = await vocabularyApi.pronounceCard(cardId, mode);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    const audio = new Audio(`data:audio/wav;base64,${res.data.audioBase64}`);
    void audio.play().catch(() => {});
  };

  const handleSentenceCheck = async (cardId: string) => {
    if (!typedAnswer.trim()) return;
    const res = await vocabularyApi.evaluateSentence(cardId, typedAnswer.trim());
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSentenceFeedback(
      `${res.data.isCorrectUsage ? "Natural usage." : "Needs adjustment."} ${res.data.feedback}`,
    );
  };

  const handleRateCard = async (rating: FsrsRating) => {
    const current = dueCards[studyIndex];
    if (!current || reviewing) return;
    setReviewing(true);
    const res = await vocabularyApi.submitReview(current.card.id, rating);
    setReviewing(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setRevealed(false);
    setTypedAnswer("");
    setSentenceFeedback(null);
    setStudyIndex((prev) => prev + 1);
  };

  const currentDue = dueCards[studyIndex] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "overview", label: "Overview", icon: Sparkles },
            { id: "decks", label: "My Decks", icon: BookOpen },
            { id: "study", label: "Study", icon: Check },
            { id: "community", label: "Community Decks", icon: Globe2 },
            { id: "progress", label: "Progress", icon: BarChart3 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
                setNotice(null);
                if (item.id === "study" && dueCards.length === 0) {
                  void startStudy();
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? "bg-[#2E6F9E] text-white"
                  : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/55 p-3 text-xs text-[#0B2545]">
          {notice}
        </p>
      )}

      {/* 1. OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: "Words learned", value: progress?.wordsLearned ?? 0 },
              { label: "Due today", value: progress?.cardsDueToday ?? 0 },
              { label: "Reviewed today", value: progress?.cardsReviewedToday ?? 0 },
              { label: "Study streak", value: `${progress?.currentStreakDays ?? 0}d` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4"
              >
                <p className="text-xs text-[#5A6470]">{stat.label}</p>
                <p className="mt-1 text-2xl font-semibold text-[#0B2545]">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void startStudy()}
              className="rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
            >
              Study now
            </button>
            <button
              type="button"
              onClick={() => setTab("community")}
              className="rounded-full border border-[#0B2545]/15 bg-white px-6 py-2.5 text-sm font-semibold text-[#0B2545] hover:bg-[#DCEBF5]"
            >
              Explore decks
            </button>
          </div>

          {decks.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {decks.slice(0, 4).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setTab("decks");
                    void openDeck(d.id);
                  }}
                  className="rounded-2xl border border-[#0B2545]/10 bg-white/80 p-4 text-left hover:border-[#2E6F9E]/40"
                >
                  <p className="text-xs font-semibold text-[#2E6F9E] uppercase">{d.language}</p>
                  <p className="mt-1 text-sm font-semibold text-[#0B2545]">{d.title}</p>
                  <p className="mt-1 text-xs text-[#5A6470]">
                    {d.cardCount} cards · {d.dueCount} due
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. MY DECKS & DETAIL */}
      {tab === "decks" && (
        <div className="space-y-5">
          {!selectedDeck ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-[#0B2545]">Personal &amp; Saved Decks</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateDeck((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
                >
                  <Plus className="h-3.5 w-3.5" /> New deck
                </button>
              </div>

              {showCreateDeck && (
                <form
                  onSubmit={handleCreateDeck}
                  className="grid gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-5 sm:grid-cols-2"
                >
                  <input
                    required
                    placeholder="Deck title"
                    value={deckForm.title}
                    onChange={(e) => setDeckForm((p) => ({ ...p, title: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  />
                  <select
                    aria-label="Deck language"
                    value={deckForm.language}
                    onChange={(e) => setDeckForm((p) => ({ ...p, language: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  >
                    {registryLanguages.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.displayName} ({lang.code})
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Short description"
                    value={deckForm.description}
                    onChange={(e) => setDeckForm((p) => ({ ...p, description: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs sm:col-span-2"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#2E6F9E] px-5 py-2 text-xs font-semibold text-white sm:justify-self-start"
                  >
                    Create deck
                  </button>
                </form>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                {decks.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#2E6F9E] uppercase">
                        {d.language} · {d.visibility}
                      </span>
                      <span className="text-[#5A6470]">{d.dueCount} due</span>
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-[#0B2545]">{d.title}</h4>
                    <p className="mt-1 text-xs text-[#5A6470]">{d.cardCount} cards</p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void openDeck(d.id)}
                        className="rounded-full border border-[#0B2545]/15 px-3.5 py-1 text-xs font-semibold text-[#0B2545]"
                      >
                        Manage
                      </button>
                      <button
                        type="button"
                        onClick={() => void startStudy(d.id)}
                        className="rounded-full bg-[#0B2545] px-3.5 py-1 text-xs font-semibold text-[#FAF6F0]"
                      >
                        Study
                      </button>
                    </div>
                  </div>
                ))}
                {decks.length === 0 && (
                  <p className="text-sm text-[#5A6470]">
                    No decks yet. Create your first deck or fork one from Community Decks.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedDeck(null)}
                    className="text-xs font-semibold text-[#2E6F9E] hover:underline"
                  >
                    ← All decks
                  </button>
                  <h3 className="mt-1 text-xl font-semibold text-[#0B2545]">
                    {selectedDeck.title}
                  </h3>
                  {selectedDeck.sourceAttribution && (
                    <p className="text-xs text-[#5A6470]">
                      Forked from {selectedDeck.sourceAttribution}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void startStudy(selectedDeck.id)}
                    className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                  >
                    Study deck
                  </button>
                  {selectedDeck.isOwner && selectedDeck.visibility === "private" && (
                    <button
                      type="button"
                      onClick={() => void handlePublish(selectedDeck.id)}
                      className="rounded-full border border-[#2E6F9E]/35 px-4 py-1.5 text-xs font-semibold text-[#2E6F9E]"
                    >
                      Publish
                    </button>
                  )}
                </div>
              </div>

              {selectedDeck.isOwner && (
                <>
                  {/* Manual Add */}
                  <form onSubmit={handleAddCard} className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      required
                      placeholder="Word or phrase"
                      value={cardForm.word}
                      onChange={(e) => setCardForm((p) => ({ ...p, word: e.target.value }))}
                      className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="Meaning / translation"
                      value={cardForm.meaning}
                      onChange={(e) => setCardForm((p) => ({ ...p, meaning: e.target.value }))}
                      className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                    />
                    <input
                      placeholder="Example sentence (optional)"
                      value={cardForm.exampleSentence}
                      onChange={(e) =>
                        setCardForm((p) => ({ ...p, exampleSentence: e.target.value }))
                      }
                      className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs sm:col-span-2"
                    />
                    <div className="flex gap-2 sm:col-span-2">
                      <button
                        type="submit"
                        className="rounded-full bg-[#2E6F9E] px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        Add card
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCsv((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
                      >
                        <Upload className="h-3.5 w-3.5" /> Import CSV
                      </button>
                    </div>
                  </form>

                  {showCsv && (
                    <div className="space-y-2 rounded-2xl bg-[#FAF6F0] p-4">
                      <textarea
                        rows={4}
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        className="w-full rounded-xl border border-[#0B2545]/15 bg-white p-2.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCsvImport()}
                        className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                      >
                        Validate &amp; Import
                      </button>
                    </div>
                  )}

                  {/* Sarvam-105B Generator */}
                  <div className="space-y-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/35 p-4">
                    <p className="text-xs font-semibold text-[#0B2545]">
                      AI Vocabulary Generator (Sarvam-105B · suggestions require confirmation)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        placeholder="Topic, e.g. Job interviews"
                        value={aiTopic}
                        onChange={(e) => setAiTopic(e.target.value)}
                        className="min-w-[180px] flex-1 rounded-xl border border-[#0B2545]/15 bg-white px-3 py-2 text-xs"
                      />
                      <select
                        value={aiCount}
                        onChange={(e) => setAiCount(Number(e.target.value))}
                        className="rounded-xl border border-[#0B2545]/15 bg-white px-2.5 py-2 text-xs"
                      >
                        {[3, 5, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} words
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={() => void handleGenerate()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
                      >
                        {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                        <span>Generate</span>
                      </button>
                    </div>

                    {suggestions.map((s) => (
                      <div
                        key={s.word}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E6F9E]/20 bg-white p-3 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#0B2545]">{s.word}</span> —{" "}
                          <span className="text-[#45515E]">{s.meaning}</span>
                          {s.exampleSentence && (
                            <p className="mt-0.5 text-[11px] italic text-[#5A6470]">
                              {s.exampleSentence}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleSaveSuggestion(s)}
                          className="rounded-full bg-[#2E6F9E] px-3 py-1 text-[11px] font-semibold text-white"
                        >
                          Save card
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Card list */}
              <ul className="space-y-2">
                {deckCards.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0B2545]">
                        {c.word}
                        {c.source === "ai_suggested" && (
                          <span className="ml-2 rounded-full bg-[#DCEBF5] px-2 py-0.5 text-[10px] font-medium text-[#2E6F9E]">
                            AI suggestion
                          </span>
                        )}
                      </p>
                      <p className="text-[#45515E]">{c.meaning}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Pronounce ${c.word}`}
                        onClick={() => void handlePronounce(c.id)}
                        className="rounded-full p-1.5 text-[#2E6F9E] hover:bg-[#DCEBF5]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      {selectedDeck.isOwner && (
                        <button
                          type="button"
                          aria-label={`Delete ${c.word}`}
                          onClick={async () => {
                            const res = await vocabularyApi.deleteCard(c.id);
                            if (res.ok) setDeckCards((prev) => prev.filter((x) => x.id !== c.id));
                          }}
                          className="rounded-full p-1.5 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 3. STUDY ENGINE (Active Recall + FSRS) */}
      {tab === "study" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "recognition", label: "Flashcard" },
                { id: "meaning_recall", label: "Meaning recall" },
                { id: "productive_recall", label: "Productive recall" },
                { id: "sentence", label: "Sentence" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setStudyMode(m.id);
                  setRevealed(false);
                  setSentenceFeedback(null);
                }}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                  studyMode === m.id
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "border border-[#0B2545]/12 bg-white text-[#45515E]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {!currentDue ? (
            <div className="rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-8 text-center">
              <h3 className="text-lg font-semibold text-[#0B2545]">All caught up!</h3>
              <p className="mt-1 text-sm text-[#5A6470]">
                No cards are due for review right now. Add new words or explore community decks.
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#2E6F9E]/25 bg-white/90 p-6 shadow-sm sm:p-8">
              <div className="flex items-center justify-between text-xs text-[#5A6470]">
                <span>{currentDue.deckTitle}</span>
                <span>
                  Card {studyIndex + 1} of {dueCards.length}
                </span>
              </div>

              <div className="my-8 text-center">
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  {studyMode === "productive_recall" ? "Recall the word" : currentDue.deckLanguage}
                </p>
                <p className="mt-2 text-3xl font-semibold text-[#0B2545]">
                  {studyMode === "productive_recall"
                    ? currentDue.card.meaning
                    : currentDue.card.word}
                </p>

                {studyMode !== "productive_recall" && (
                  <button
                    type="button"
                    onClick={() => void handlePronounce(currentDue.card.id)}
                    className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#DCEBF5] px-3 py-1 text-xs font-semibold text-[#0B2545]"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                )}

                {(studyMode === "meaning_recall" ||
                  studyMode === "productive_recall" ||
                  studyMode === "sentence") && (
                  <div className="mx-auto mt-5 max-w-md space-y-2">
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder={
                        studyMode === "sentence"
                          ? `Write a sentence using "${currentDue.card.word}"`
                          : "Type your answer before revealing..."
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2.5 text-sm"
                    />
                    {studyMode === "sentence" && (
                      <button
                        type="button"
                        onClick={() => void handleSentenceCheck(currentDue.card.id)}
                        className="rounded-full border border-[#2E6F9E]/35 px-4 py-1 text-xs font-semibold text-[#2E6F9E]"
                      >
                        Check sentence (Sarvam-105B)
                      </button>
                    )}
                    {sentenceFeedback && (
                      <p className="text-xs text-[#0B2545]">{sentenceFeedback}</p>
                    )}
                  </div>
                )}
              </div>

              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full rounded-full bg-[#0B2545] py-3 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  Reveal answer
                </button>
              ) : (
                <div className="space-y-5 border-t border-[#0B2545]/10 pt-5">
                  <div>
                    <p className="text-sm font-semibold text-[#0B2545]">
                      {currentDue.card.word} — {currentDue.card.meaning}
                    </p>
                    {currentDue.card.exampleSentence && (
                      <p className="mt-1 text-xs italic text-[#45515E]">
                        “{currentDue.card.exampleSentence}”
                      </p>
                    )}
                    {currentDue.card.usageNote && (
                      <p className="mt-1 text-xs text-[#5A6470]">{currentDue.card.usageNote}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {RATING_BUTTONS.map((btn) => (
                      <button
                        key={btn.rating}
                        type="button"
                        disabled={reviewing}
                        onClick={() => void handleRateCard(btn.rating)}
                        className={`rounded-2xl border p-3 text-center text-xs font-semibold transition-colors ${btn.cls}`}
                      >
                        <p>{btn.label}</p>
                        <p className="mt-0.5 text-[10px] font-normal opacity-80">{btn.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. COMMUNITY DECKS */}
      {tab === "community" && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="search"
              value={commSearch}
              onChange={(e) => setCommSearch(e.target.value)}
              placeholder="Search public community decks..."
              className="flex-1 rounded-xl border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => void loadCommunity()}
              className="rounded-xl bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
            >
              Search
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {communityDecks.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-5"
              >
                <p className="text-[11px] font-semibold text-[#2E6F9E] uppercase">
                  {d.language} · {d.difficulty}
                </p>
                <h4 className="mt-1 text-sm font-semibold text-[#0B2545]">{d.title}</h4>
                <p className="mt-1 text-xs text-[#5A6470]">
                  By {d.ownerDisplayName} · {d.cardCount} cards
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveCommunity(d.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3 py-1 text-xs font-semibold text-[#0B2545]"
                  >
                    <Bookmark className="h-3 w-3" /> {d.saved ? "Saved" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFork(d.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3 py-1 text-xs font-semibold text-white"
                  >
                    <Copy className="h-3 w-3" /> Fork copy
                  </button>
                </div>
              </div>
            ))}
            {communityDecks.length === 0 && (
              <p className="text-sm text-[#5A6470]">
                No public community decks yet. Publish one of your decks to share it!
              </p>
            )}
          </div>
        </div>
      )}

      {/* 5. PROGRESS */}
      {tab === "progress" && (
        <div className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#FAF6F0] p-4">
              <p className="text-xs text-[#5A6470]">Total reviews</p>
              <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                {progress?.totalReviews ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAF6F0] p-4">
              <p className="text-xs text-[#5A6470]">Review accuracy</p>
              <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                {progress?.reviewAccuracyPercent !== null &&
                progress?.reviewAccuracyPercent !== undefined
                  ? `${progress.reviewAccuracyPercent}%`
                  : "—"}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAF6F0] p-4">
              <p className="text-xs text-[#5A6470]">Overdue cards</p>
              <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                {progress?.overdueCount ?? 0}
              </p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
              Recent reviews
            </h4>
            {progress && progress.recentActivity.length > 0 ? (
              <ul className="mt-2 space-y-2 text-xs">
                {progress.recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-[#0B2545]/10 bg-white px-3 py-2"
                  >
                    <span>
                      <strong>{item.cardWord}</strong> · {item.deckTitle}
                    </span>
                    <span className="text-[#5A6470]">
                      Next due {new Date(item.nextDue).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-[#5A6470]">No reviews recorded yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

