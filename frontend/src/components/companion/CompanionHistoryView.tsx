import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { brandApi } from "../../services/brandApi";
import {
  companionApi,
  type CompanionDraft,
  type CompanionHistoryItem,
} from "../../services/companionApi";

type FilterCategory = "all" | "voice" | "brand" | "communication" | "eq" | "practice";

const CATEGORY_LABELS: Record<FilterCategory, string> = {
  all: "All",
  voice: "Voice",
  brand: "Personal Brand",
  communication: "Communication",
  eq: "Emotional IQ",
  practice: "Practice",
};

interface CompanionHistoryViewProps {
  onOpenTab: (tab: "voice" | "brand" | "communication" | "eq" | "practice") => void;
}

export function CompanionHistoryView({ onOpenTab }: CompanionHistoryViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<CompanionHistoryItem[]>([]);
  const [drafts, setDrafts] = useState<CompanionDraft[]>([]);
  const [filter, setFilter] = useState<FilterCategory>("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [histRes, draftRes] = await Promise.all([
      companionApi.getHistory(),
      companionApi.listDrafts(),
    ]);
    if (!histRes.ok) {
      setError(histRes.message);
      setLoading(false);
      return;
    }
    if (!draftRes.ok) {
      setError(draftRes.message);
      setLoading(false);
      return;
    }
    setItems(histRes.data.items);
    setDrafts(draftRes.data.drafts);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleDeleteItem = async (item: CompanionHistoryItem) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const res =
      item.category === "voice"
        ? await companionApi.deleteSession(item.id)
        : item.category === "brand"
          ? await brandApi.deleteProgress(item.id)
          : await companionApi.deleteExerciseProgress(item.id);

    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setItems((prev) => prev.filter((x) => !(x.id === item.id && x.category === item.category)));
    setNotice(`Deleted "${item.title}".`);
  };

  const handleDeleteDraft = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await companionApi.deleteDraft(id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    setNotice("Draft deleted.");
  };

  const handleClearCategory = async (category: FilterCategory) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await companionApi.clearHistory(category);
    setBusy(false);
    setConfirmClearAll(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice(
      category === "all"
        ? "All Companion history, progress, and drafts were permanently deleted."
        : `Cleared ${CATEGORY_LABELS[category]} history.`,
    );
    void loadAll();
  };

  const handleExport = async () => {
    const res = await companionApi.exportHistory();
    if (!res.ok) {
      setError(res.message);
      return;
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `careeros-companion-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const visibleItems = items.filter((item) => {
    const matchesCat = filter === "all" || item.category === filter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q || item.title.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0B2545] sm:text-2xl">
            History, Drafts &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-[#45515E]">
            Review, export, or permanently delete your Companion records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]/45"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          {confirmClearAll ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClearCategory("all")}
                className="rounded-full bg-[#B42318] px-3.5 py-2 text-xs font-semibold text-white"
              >
                Confirm Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-full px-3 py-2 text-xs text-[#45515E]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B42318]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete All Companion Data</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#B42318]/25 bg-white px-4 py-3 text-xs text-[#B42318]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="ml-auto inline-flex items-center gap-1 font-semibold underline"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}
      {notice && (
        <p className="rounded-xl bg-[#DCEBF5]/50 px-4 py-2.5 text-xs font-medium text-[#0B2545]">
          {notice}
        </p>
      )}

      {/* Search & filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CATEGORY_LABELS) as FilterCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === cat
                  ? "bg-[#0B2545] text-[#FAF6F0]"
                  : "border border-[#0B2545]/12 bg-white text-[#45515E] hover:text-[#0B2545]"
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#5A6470]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history..."
            aria-label="Search history"
            className="w-full rounded-full border border-[#0B2545]/15 bg-white py-2 pr-3.5 pl-8 text-xs text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#45515E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#2E6F9E]" />
          <span>Loading your saved records...</span>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Saved history */}
          <section className="space-y-2.5">
            {visibleItems.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white/70 p-6 text-center text-sm text-[#45515E]">
                No saved items match this filter yet.
              </p>
            ) : (
              visibleItems.map((item) => (
                <div
                  key={`${item.category}-${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-white p-4"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTab(item.category)}
                    className="flex-1 text-left"
                  >
                    <p className="text-sm font-semibold text-[#0B2545]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-[#45515E]">
                      {CATEGORY_LABELS[item.category]} • {item.languageCode} • {item.detail} •{" "}
                      {item.status} • {new Date(item.updatedAt).toLocaleDateString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete ${item.title}`}
                    onClick={() => void handleDeleteItem(item)}
                    className="rounded-lg p-2 text-[#5A6470] hover:bg-[#FAF6F0] hover:text-[#B42318]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </section>

          {/* Saved Content Studio Drafts */}
          <section className="space-y-3 border-t border-[#0B2545]/10 pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
              <FileText className="h-4 w-4 text-[#2E6F9E]" />
              <span>Saved Content Drafts ({drafts.length})</span>
            </div>
            {drafts.length === 0 ? (
              <p className="text-xs text-[#5A6470]">
                Save improved phrasing or stories from any practice exercise to revisit here.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {drafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="rounded-2xl border border-[#0B2545]/10 bg-white p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0B2545]">{draft.title}</p>
                        <p className="mt-0.5 text-[#5A6470]">
                          {draft.languageCode} • {draft.type.replace(/_/g, " ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete draft ${draft.title}`}
                        onClick={() => void handleDeleteDraft(draft.id)}
                        className="rounded-lg p-1 text-[#5A6470] hover:text-[#B42318]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#1E242B]">
                      {draft.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

