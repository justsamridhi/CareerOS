import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  careersApi,
  type CareerExperienceLevel,
  type CareerRoleDto,
} from "../../services/careersApi";
import { profileApi } from "../../services/profileApi";
import { useCareerStore } from "../../store/useCareerStore";

interface CareerExplorerPanelProps {
  onSelectCareer: (slug: string) => void;
}

const EXPERIENCE_LABELS: Record<CareerExperienceLevel, string> = {
  entry: "Entry level",
  mid: "Mid level",
  senior: "Senior level",
  all: "All levels",
};

export function CareerExplorerPanel({ onSelectCareer }: CareerExplorerPanelProps) {
  const setSelectedStartingRole = useCareerStore((s) => s.setSelectedStartingRole);
  const saveLockRef = useRef(false);
  const [savingSlug, setSavingSlug] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<CareerExperienceLevel | "">("");
  const [page, setPage] = useState(1);

  const [careers, setCareers] = useState<CareerRoleDto[]>([]);
  const [industries, setIndustries] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [activeDetail, setActiveDetail] = useState<CareerRoleDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const loadCareers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await careersApi.list({
      search: debouncedSearch || undefined,
      industry: selectedIndustry || undefined,
      experienceLevel: selectedLevel || undefined,
      page,
      limit: 6,
    });

    if (result.ok) {
      setCareers(result.data.careers);
      setIndustries(result.data.industries);
      setTotal(result.data.pagination.total);
      setTotalPages(result.data.pagination.totalPages);
    } else {
      setError(result.message);
      setCareers([]);
    }
    setLoading(false);
  }, [debouncedSearch, selectedIndustry, selectedLevel, page]);

  useEffect(() => {
    void loadCareers();
  }, [loadCareers]);

  const openCareer = async (career: CareerRoleDto) => {
    setActiveSlug(career.slug);
    setActiveDetail(career);
    setSaveError(null);
    setDetailLoading(true);
    const result = await careersApi.getBySlug(career.slug);
    if (result.ok) {
      setActiveDetail(result.data.career);
    }
    setDetailLoading(false);
  };

  const handleChooseCareer = async (career: CareerRoleDto) => {
    if (saveLockRef.current) return;
    saveLockRef.current = true;
    setSavingSlug(true);
    setSaveError(null);

    try {
      const result = await profileApi.updateProfile({
        selectedStartingRole: career.slug,
      });

      if (!result.ok) {
        setSaveError(result.message);
        return;
      }

      setSelectedStartingRole(result.data.profile.selectedStartingRole);
      setActiveSlug(null);
      setActiveDetail(null);
      onSelectCareer(result.data.profile.selectedStartingRole);
    } finally {
      saveLockRef.current = false;
      setSavingSlug(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search & filters */}
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A6470]"
            />
            <label htmlFor="career-search" className="sr-only">
              Search career roles
            </label>
            <input
              id="career-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by role, industry, or skill…"
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-[#1E242B] placeholder:text-[#5A6470]/70 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="career-level" className="sr-only">
              Filter by experience level
            </label>
            <select
              id="career-level"
              value={selectedLevel}
              onChange={(e) => {
                setSelectedLevel(e.target.value as CareerExperienceLevel | "");
                setPage(1);
              }}
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2.5 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
            >
              <option value="">All experience levels</option>
              <option value="entry">Entry level</option>
              <option value="mid">Mid level</option>
              <option value="senior">Senior level</option>
              <option value="all">Open to all levels</option>
            </select>
          </div>
        </div>

        {/* Industry filter pills */}
        {industries.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by industry">
            <button
              type="button"
              aria-pressed={selectedIndustry === ""}
              onClick={() => {
                setSelectedIndustry("");
                setPage(1);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                selectedIndustry === ""
                  ? "bg-[#0B2545] text-[#FAF6F0]"
                  : "border border-[#0B2545]/12 bg-white/80 text-[#5A6470] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
              }`}
            >
              All industries
            </button>
            {industries.map((industry) => (
              <button
                key={industry}
                type="button"
                aria-pressed={selectedIndustry === industry}
                onClick={() => {
                  setSelectedIndustry(industry);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  selectedIndustry === industry
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "border border-[#0B2545]/12 bg-white/80 text-[#5A6470] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
                }`}
              >
                {industry}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadCareers()}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div
          aria-label="Loading careers"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3, 4, 5, 6].map((key) => (
            <div
              key={key}
              className="h-44 animate-pulse rounded-2xl border border-[#0B2545]/8 bg-[#0B2545]/6"
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && careers.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/60 p-8 text-center">
          <p className="text-base font-semibold text-[#0B2545]">No matching career roles found</p>
          <p className="mt-1.5 text-sm text-[#5A6470]">
            Try clearing your search or filters. If the database is empty, run the backend career
            seed script first.
          </p>
          {(searchInput || selectedIndustry || selectedLevel) && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setSelectedIndustry("");
                setSelectedLevel("");
                setPage(1);
              }}
              className="mt-4 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]/50"
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Career cards grid */}
      {!loading && careers.length > 0 && (
        <>
          <p className="text-xs text-[#5A6470]">
            Showing {careers.length} of {total} career role{total === 1 ? "" : "s"}
          </p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {careers.map((career) => (
              <button
                key={career.id}
                type="button"
                onClick={() => void openCareer(career)}
                className="careeros-glass-card group flex h-full flex-col justify-between rounded-2xl p-5 text-left focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#2E6F9E]/20 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F9E]">
                      {career.industry}
                    </span>
                    <span className="text-[11px] text-[#5A6470]">
                      {EXPERIENCE_LABELS[career.experienceLevel]}
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-lg font-semibold tracking-tight text-[#0B2545] group-hover:text-[#2E6F9E]">
                    {career.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#3D4A57]">
                    {career.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#2E6F9E]/15 pt-3 text-xs font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                  <span>View details</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white/80 px-4 py-2 text-xs font-semibold text-[#0B2545] disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="text-xs text-[#5A6470]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white/80 px-4 py-2 text-xs font-semibold text-[#0B2545] disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Career detail panel (modal) */}
      {activeSlug && activeDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="career-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/35 p-4 backdrop-blur-[2px]"
          onClick={() => {
            setActiveSlug(null);
            setActiveDetail(null);
          }}
        >
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#2E6F9E]/25 bg-[#FAF6F0] p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  {activeDetail.industry} · {EXPERIENCE_LABELS[activeDetail.experienceLevel]}
                </p>
                <h2
                  id="career-detail-title"
                  className="mt-1 text-3xl font-medium tracking-tight text-[#0B2545]"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {activeDetail.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close career details"
                onClick={() => {
                  setActiveSlug(null);
                  setActiveDetail(null);
                }}
                className="rounded-full p-2 text-[#5A6470] hover:bg-[#0B2545]/8 hover:text-[#0B2545]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading && (
              <p className="mt-2 text-xs text-[#5A6470]">Refreshing career details…</p>
            )}

            <p className="mt-4 text-sm leading-relaxed text-[#3D4A57]">
              {activeDetail.description}
            </p>

            <div className="mt-6 grid gap-6 border-t border-[#0B2545]/10 pt-5 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                  Responsibilities
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-sm text-[#3D4A57]">
                  {activeDetail.responsibilities.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                  Core competencies
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-sm text-[#3D4A57]">
                  {activeDetail.competencies.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                Required skills
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activeDetail.requiredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-[#2E6F9E]/20 bg-[#DCEBF5]/75 px-3 py-1 text-xs font-medium text-[#0B2545]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-6 grid gap-4 rounded-2xl border border-[#0B2545]/10 bg-white/75 p-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-[#0B2545]">Work environment</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5A6470]">
                  {activeDetail.workEnvironment}
                </p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[#0B2545]">A typical day</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5A6470]">
                  {activeDetail.dayInLife}
                </p>
              </div>
            </div>

            {saveError && (
              <div
                role="alert"
                className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800"
              >
                <span>{saveError}</span>
                <button
                  type="button"
                  disabled={savingSlug}
                  onClick={() => void handleChooseCareer(activeDetail)}
                  className="font-semibold underline hover:text-red-950"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/10 pt-5">
              <p className="text-xs text-[#5A6470]">
                Related roles: {activeDetail.typicalRoles.join(", ")}
              </p>
              <button
                type="button"
                disabled={savingSlug}
                onClick={() => void handleChooseCareer(activeDetail)}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
              >
                {savingSlug && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{savingSlug ? "Saving…" : "Open in Job Simulator"}</span>
                {!savingSlug && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

