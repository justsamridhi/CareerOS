import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, Loader2, RefreshCw, Search, Sparkles } from "lucide-react";
import { rehearseApi, type DictionaryEntryDto } from "../../services/rehearseApi";

interface DictionaryPanelProps {
  initialWord?: string;
}

export function DictionaryPanel({ initialWord = "" }: DictionaryPanelProps) {
  const [query, setQuery] = useState(initialWord);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<DictionaryEntryDto | null>(null);

  const lookup = useCallback(async (word: string) => {
    const cleaned = word.trim();
    if (!cleaned) {
      setError("Enter a word to look up.");
      return;
    }
    setLoading(true);
    setError(null);
    const res = await rehearseApi.lookupDictionary(cleaned);
    setLoading(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setEntry(res.data.entry);
  }, []);

  useEffect(() => {
    if (initialWord.trim()) {
      setQuery(initialWord.trim());
      void lookup(initialWord.trim());
    }
  }, [initialWord, lookup]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    void lookup(query);
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[#0B2545]">
              <BookOpen className="h-5 w-5 text-[#2E6F9E]" aria-hidden="true" />
              <span>Dictionary</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6470]">
              Look up any English word for meaning, synonyms, antonyms, and an example.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEBF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#2E6F9E]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI-generated
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A6470]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              maxLength={60}
              onChange={(e) => {
                setQuery(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Search an English word (e.g. articulate)"
              aria-label="Word to look up"
              className="w-full rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 py-2.5 pr-4 pl-10 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-55"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>Look up</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-800"
        >
          <span>{error}</span>
          {query.trim() && (
            <button
              type="button"
              onClick={() => void lookup(query)}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}

      {!loading && !entry && !error && (
        <p className="rounded-2xl border border-dashed border-[#0B2545]/15 bg-white/60 p-6 text-center text-xs text-[#5A6470]">
          Enter a word above to see its concise meaning, synonyms, antonyms, and an example.
        </p>
      )}

      {entry && (
        <section className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0B2545]/10 pb-3">
            <h3 className="text-xl font-semibold text-[#0B2545]">{entry.word}</h3>
            <span className="rounded-full bg-[#DCEBF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#2E6F9E]">
              AI-generated
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-semibold tracking-wide text-[#5A6470] uppercase">
              Meaning
            </p>
            <p className="text-sm leading-relaxed text-[#1E242B]">{entry.meaning}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#5A6470] uppercase">
                Synonyms
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {entry.synonyms.length > 0 ? (
                  entry.synonyms.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setQuery(s);
                        void lookup(s);
                      }}
                      className="rounded-full border border-[#0B2545]/12 bg-[#FAF6F0] px-2.5 py-1 text-xs text-[#0B2545] hover:border-[#2E6F9E]"
                    >
                      {s}
                    </button>
                  ))
                ) : (
                  <span className="text-xs text-[#5A6470]">None listed.</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#5A6470] uppercase">
                Antonyms
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {entry.antonyms.length > 0 ? (
                  entry.antonyms.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setQuery(a);
                        void lookup(a);
                      }}
                      className="rounded-full border border-[#0B2545]/12 bg-[#FAF6F0] px-2.5 py-1 text-xs text-[#0B2545] hover:border-[#2E6F9E]"
                    >
                      {a}
                    </button>
                  ))
                ) : (
                  <span className="text-xs text-[#5A6470]">None listed.</span>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF6F0] p-3.5 text-xs">
            <p className="font-semibold tracking-wide text-[#5A6470] uppercase">Example</p>
            <p className="mt-1 italic text-[#1E242B]">“{entry.example}”</p>
          </div>
        </section>
      )}
    </div>
  );
}

