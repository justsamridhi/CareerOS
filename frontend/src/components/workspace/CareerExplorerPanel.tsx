import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import {
  careersApi,
  type CareerExperienceLevel,
  type CareerRoleDto,
} from "../../services/careersApi";
import { profileApi } from "../../services/profileApi";
import { useCareerStore } from "../../store/useCareerStore";
import { CareerDetailSheet } from "./CareerDetailSheet";
import { HelpMeChoosePanel } from "./HelpMeChoosePanel";
import { LiveJobsSection } from "./LiveJobsSection";
import { RoleMatchPanel } from "./RoleMatchPanel";

interface CareerExplorerPanelProps {
  onSelectCareer: (slug: string) => void;
}

type ExplorerFolder = "rolematch" | "catalogue" | "guide" | "saved";

const EXPERIENCE_LABELS: Record<CareerExperienceLevel, string> = {
  entry: "Entry level",
  mid: "Mid level",
  senior: "Senior level",
  all: "All levels",
};

export function CareerExplorerPanel({ onSelectCareer }: CareerExplorerPanelProps) {
  const { user, authStatus, setSelectedStartingRole } = useCareerStore();
  const isAuthenticated = authStatus === "authenticated" && Boolean(user);
  const saveLockRef = useRef(false);
  const catalogueRef = useRef<HTMLDivElement | null>(null);

  const [folder, setFolder] = useState<ExplorerFolder>("rolematch");
  const [roleMatchStartSignal, setRoleMatchStartSignal] = useState(0);
  const roleMatchRef = useRef<HTMLDivElement | null>(null);
  const [savingSlug, setSavingSlug] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [guestPromptMessage, setGuestPromptMessage] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [selectedLevel, setSelectedLevel] = useState<CareerExperienceLevel | "">("");
  const [sortBy, setSortBy] = useState<"default" | "title_asc">("default");
  const [page, setPage] = useState(1);

  const [careers, setCareers] = useState<CareerRoleDto[]>([]);
  const [industries, setIndustries] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);
  const [savedCareers, setSavedCareers] = useState<CareerRoleDto[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);

  const [activeCareer, setActiveCareer] = useState<CareerRoleDto | null>(null);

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
      skill: skillFilter.trim() || undefined,
      experienceLevel: selectedLevel || undefined,
      sort: sortBy,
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
  }, [debouncedSearch, selectedIndustry, skillFilter, selectedLevel, sortBy, page]);

  const loadSaved = useCallback(async () => {
    setSavedLoading(true);
    setSavedError(null);
    const result = await careersApi.getSaved();
    if (result.ok) {
      setSavedSlugs(result.data.savedCareerSlugs);
      setSavedCareers(result.data.careers);
    } else if (result.status !== 401) {
      setSavedError(result.message);
    }
    setSavedLoading(false);
  }, []);

  useEffect(() => {
    void loadCareers();
  }, [loadCareers]);

  useEffect(() => {
    if (isAuthenticated) {
      void loadSaved();
    }
  }, [isAuthenticated, loadSaved]);

  const handleToggleSave = async (slug: string, nextSaved: boolean): Promise<boolean> => {
    if (!isAuthenticated) {
      setGuestPromptMessage("Sign in to save careers and access them from your Saved tab.");
      return false;
    }
    setGuestPromptMessage(null);
    setSavedError(null);
    const result = nextSaved
      ? await careersApi.saveCareer(slug)
      : await careersApi.unsaveCareer(slug);
    if (result.ok) {
      setSavedSlugs(result.data.savedCareerSlugs);
      void loadSaved();
      return true;
    }
    setSavedError(result.message);
    return false;
  };

  const handleTryInSimulator = async (career: CareerRoleDto) => {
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
      setActiveCareer(null);
      onSelectCareer(result.data.profile.selectedStartingRole);
    } finally {
      saveLockRef.current = false;
      setSavingSlug(false);
    }
  };

  const profileStatusText = user?.profileCompleted
    ? "Saved profile ready"
    : "Profile incomplete — you can still explore and guide from here";

  return (
    <div className="space-y-7">
      {/* Section A — Career Explorer Hero */}
      <section className="careeros-glass-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Career Explorer</span>
            </p>
            <h2
              className="mt-2 text-2xl font-medium tracking-tight text-[#0B2545] sm:text-3xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Discover where your skills can take you.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#3D4A57]">
              Compare active roles against your saved profile, spot the skills you already have vs.
              what to build next, and jump straight into Job Simulator when a path feels right.
            </p>
            <p className="mt-3 text-xs font-medium text-[#45515E]">{profileStatusText}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setFolder("rolematch");
                setRoleMatchStartSignal((prev) => prev + 1);
                window.setTimeout(() => {
                  roleMatchRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 40);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Map my career path</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFolder("catalogue");
                catalogueRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[#0B2545]/15 bg-white/85 px-5 py-2.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40 hover:bg-white focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
            >
              <span>Explore careers</span>
            </button>
          </div>
        </div>
      </section>

      {/* Folder-style pathway navigation */}
      <div
        role="tablist"
        aria-label="Career Explorer views"
        className="flex flex-wrap gap-1.5 border-b border-[#0B2545]/12"
      >
        {(
          [
            { id: "rolematch", label: "Role Match" },
            { id: "catalogue", label: "Explore catalogue" },
            { id: "guide", label: "Help me choose" },
            { id: "saved", label: `Saved (${savedSlugs.length})` },
          ] as const
        ).map((item) => {
          const active = folder === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFolder(item.id)}
              className={`rounded-t-2xl border-x border-t px-4 py-2.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                active
                  ? "-mb-px border-[#0B2545]/12 bg-white/90 text-[#0B2545]"
                  : "border-transparent bg-transparent text-[#45515E] hover:text-[#0B2545]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {guestPromptMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2E6F9E]/25 bg-white px-4 py-3 text-xs text-[#0B2545]"
        >
          <span>{guestPromptMessage}</span>
          <a
            href="/auth?mode=signin"
            className="rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
          >
            Sign in
          </a>
        </div>
      )}

      {/* Folder: Role Match */}
      {folder === "rolematch" && (
        <div ref={roleMatchRef}>
          <RoleMatchPanel
            savedSlugs={savedSlugs}
            startSignal={roleMatchStartSignal}
            onExploreSlug={(slug) => {
              const existing = careers.find((c) => c.slug === slug);
              if (existing) {
                setSaveError(null);
                setActiveCareer(existing);
              } else {
                void careersApi.getBySlug(slug).then((res) => {
                  if (res.ok) {
                    setSaveError(null);
                    setActiveCareer(res.data.career);
                  }
                });
              }
            }}
            onToggleSave={handleToggleSave}
            onTryInSimulatorSlug={async (slug) => {
              const result = await profileApi.updateProfile({ selectedStartingRole: slug });
              if (result.ok) {
                setSelectedStartingRole(result.data.profile.selectedStartingRole);
                onSelectCareer(result.data.profile.selectedStartingRole);
              } else {
                setSaveError(result.message);
              }
            }}
          />
        </div>
      )}

      {/* Folder: Help me choose */}
      {folder === "guide" && (
        <HelpMeChoosePanel
          onSelectCareer={onSelectCareer}
          onExploreSlug={(slug) => {
            const existing = careers.find((c) => c.slug === slug);
            if (existing) {
              setSaveError(null);
              setActiveCareer(existing);
            } else {
              void careersApi.getBySlug(slug).then((res) => {
                if (res.ok) {
                  setSaveError(null);
                  setActiveCareer(res.data.career);
                }
              });
            }
          }}
        />
      )}

      {/* Folder: Saved careers */}
      {folder === "saved" && (
        <div className="space-y-4">
          {!isAuthenticated && (
            <div className="rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-8 text-center">
              <p className="text-base font-semibold text-[#0B2545]">
                Sign in to view your saved careers
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[#3D4A57]">
                Saved careers are stored securely in your CareerOS account so you can revisit them
                on any device.
              </p>
              <a
                href="/auth?mode=signin"
                className="mt-4 inline-flex rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Sign in
              </a>
            </div>
          )}
          {isAuthenticated && savedLoading && (
            <p role="status" className="text-sm text-[#45515E]">
              Loading your saved careers…
            </p>
          )}
          {savedError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
            >
              <span>{savedError}</span>
              <button
                type="button"
                onClick={() => void loadSaved()}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}
          {isAuthenticated && !savedLoading && !savedError && savedCareers.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/65 p-8 text-center">
              <p className="text-base font-semibold text-[#0B2545]">No saved careers yet</p>
              <p className="mt-1.5 text-sm text-[#45515E]">
                Open any role in the catalogue and select Save career to keep it here.
              </p>
              <button
                type="button"
                onClick={() => setFolder("catalogue")}
                className="mt-4 rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Browse catalogue
              </button>
            </div>
          )}
          {isAuthenticated && !savedLoading && savedCareers.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {savedCareers.map((career) => (
                <button
                  key={career.id}
                  type="button"
                  onClick={() => {
                    setSaveError(null);
                    setActiveCareer(career);
                  }}
                  className="careeros-glass-card group flex h-full flex-col justify-between rounded-2xl p-5 text-left focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-[#2E6F9E]/20 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F9E]">
                        {career.industry}
                      </span>
                      <Bookmark
                        className="h-3.5 w-3.5 fill-[#2E6F9E] text-[#2E6F9E]"
                        aria-label="Saved"
                      />
                    </div>
                    <h3 className="mt-3 text-lg font-semibold tracking-tight text-[#0B2545] group-hover:text-[#2E6F9E]">
                      {career.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-[#3D4A57]">
                      {career.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#2E6F9E]/15 pt-3 text-xs font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                    <span>Open analysis</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Folder: Live Catalogue */}
      {folder === "catalogue" && (
        <div ref={catalogueRef} className="space-y-6">
          {/* Search & filters */}
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.9fr]">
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
                <label htmlFor="career-skill-filter" className="sr-only">
                  Filter by skill
                </label>
                <input
                  id="career-skill-filter"
                  type="text"
                  value={skillFilter}
                  onChange={(e) => {
                    setSkillFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter by skill (e.g. React)"
                  className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2.5 text-sm text-[#1E242B] placeholder:text-[#5A6470]/70 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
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

              <div>
                <label htmlFor="career-sort" className="sr-only">
                  Sort careers
                </label>
                <select
                  id="career-sort"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as "default" | "title_asc");
                    setPage(1);
                  }}
                  className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2.5 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
                >
                  <option value="default">By industry</option>
                  <option value="title_asc">Name A–Z</option>
                </select>
              </div>
            </div>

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

          {loading && (
            <div aria-label="Loading careers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((key) => (
                <div
                  key={key}
                  className="h-44 animate-pulse rounded-2xl border border-[#0B2545]/8 bg-[#0B2545]/6"
                />
              ))}
            </div>
          )}

          {!loading && !error && careers.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/60 p-8 text-center">
              <p className="text-base font-semibold text-[#0B2545]">No matching career roles found</p>
              <p className="mt-1.5 text-sm text-[#5A6470]">
                Try clearing your search or filters.
              </p>
              {(searchInput || skillFilter || selectedIndustry || selectedLevel || sortBy !== "default") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedSearch("");
                    setSkillFilter("");
                    setSelectedIndustry("");
                    setSelectedLevel("");
                    setSortBy("default");
                    setPage(1);
                  }}
                  className="mt-4 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]/50"
                >
                  Reset filters
                </button>
              )}
            </div>
          )}

          {!loading && careers.length > 0 && (
            <>
              <p className="text-xs text-[#5A6470]">
                Showing {careers.length} of {total} career role{total === 1 ? "" : "s"}
              </p>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {careers.map((career) => {
                  const isSaved = savedSlugs.includes(career.slug);
                  return (
                    <button
                      key={career.id}
                      type="button"
                      onClick={() => {
                        setSaveError(null);
                        setActiveCareer(career);
                      }}
                      className="careeros-glass-card group flex h-full flex-col justify-between rounded-2xl p-5 text-left focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full border border-[#2E6F9E]/20 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F9E]">
                            {career.industry}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isSaved && (
                              <Bookmark
                                className="h-3.5 w-3.5 fill-[#2E6F9E] text-[#2E6F9E]"
                                aria-label="Saved"
                              />
                            )}
                            <span className="text-[11px] text-[#5A6470]">
                              {EXPERIENCE_LABELS[career.experienceLevel]}
                            </span>
                          </div>
                        </div>
                        <h3 className="mt-3.5 text-lg font-semibold tracking-tight text-[#0B2545] group-hover:text-[#2E6F9E]">
                          {career.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#3D4A57]">
                          {career.description}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#2E6F9E]/15 pt-3 text-xs font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                        <span>View skill gap &amp; details</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </div>
                    </button>
                  );
                })}
              </div>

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
          <LiveJobsSection />
        </div>
      )}

      {/* Rich floating Career Detail experience */}
      {activeCareer && (
        <CareerDetailSheet
          career={activeCareer}
          isSavedInitial={savedSlugs.includes(activeCareer.slug)}
          savingSimulator={savingSlug}
          simulatorError={saveError}
          onClose={() => {
            setActiveCareer(null);
            setSaveError(null);
          }}
          onToggleSave={handleToggleSave}
          onTryInSimulator={handleTryInSimulator}
        />
      )}
    </div>
  );
}
