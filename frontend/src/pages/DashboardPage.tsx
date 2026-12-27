import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Code2,
  Compass,
  FolderLock,
  GitBranch,
  Mic,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { DashboardShell } from "../components/DashboardShell";
import { dashboardApi, type DashboardSummary } from "../services/dashboardApi";
import { useCareerStore } from "../store/useCareerStore";

const WORKSPACE_TILES = [
  {
    id: "explorer",
    title: "Career Explorer",
    description: "Discover career fields and compare real job roles.",
    to: "/workspace?tab=explorer",
    status: "Live",
    icon: Compass,
  },
  {
    id: "simulator",
    title: "Job Simulator",
    description: "Experience realistic role-specific tasks and assignments.",
    to: "/workspace?tab=simulator",
    status: "Preview",
    icon: Code2,
  },
  {
    id: "speakflow",
    title: "SpeakFlow",
    description: "Practise interviews, spontaneous speaking and structured debates.",
    to: "/workspace?tab=speakflow",
    status: "Coming soon",
    icon: Mic,
  },
  {
    id: "repolens",
    title: "RepoLens",
    description: "Understand GitHub repositories, architecture and data flow.",
    to: "/workspace?tab=repolens",
    status: "Preview",
    icon: GitBranch,
  },
] as const;

const COMPANION_CAPABILITIES = [
  "Career exploration and recommendations",
  "Questions about roles, skills and direction",
  "Resume and profile improvement",
  "Interview preparation",
  "Guidance based on your saved profile",
] as const;

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard" className="animate-pulse space-y-10">
      <div className="space-y-3 border-b border-[#0B2545]/8 pb-8">
        <div className="h-10 w-64 max-w-full rounded bg-[#0B2545]/10" />
        <div className="h-4 w-56 max-w-full rounded bg-[#0B2545]/8" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[1, 2, 3, 4].map((k) => (
          <div key={k} className="h-36 rounded-2xl bg-[#0B2545]/8" />
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user, profile, selectedStartingRole } = useCareerStore();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await dashboardApi.getSummary();
    if (result.ok) {
      setSummary(result.data);
    } else {
      setError(result.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const displayName = summary?.user.fullName || user?.fullName || profile.fullName || "";
  const profileCompleted = summary?.user.profileCompleted ?? user?.profileCompleted ?? false;
  const chosenSlug = summary?.profile.selectedStartingRole || selectedStartingRole;
  const hasCareerChosen = Boolean(chosenSlug);
  const skillsCount = summary?.metrics.skillsListed ?? profile.skills.length;
  const hasProgress = hasCareerChosen || skillsCount > 0;

  return (
    <DashboardShell>
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-12">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadSummary()}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {/* A. Welcome section */}
          <section className="hero-enter relative flex flex-wrap items-end justify-between gap-6 border-b border-[#0B2545]/12 pb-10">
            <div className="min-w-0">
              <h1
                className="break-words text-3xl leading-[1.08] font-medium tracking-[-0.02em] text-[#0B2545] sm:text-5xl lg:text-[3.85rem]"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {displayName ? `Welcome back, ${displayName}.` : "Welcome back."}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-[#45515E] sm:text-[1.0625rem]">
                Your next career move starts here.
              </p>

              {!profileCompleted && (
                <p className="mt-3 text-sm text-[#45515E]">
                  Profile setup is incomplete.{" "}
                  <Link
                    to="/onboarding"
                    className="font-semibold text-[#2E6F9E] underline-offset-4 hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                  >
                    Complete profile
                  </Link>
                </p>
              )}
            </div>

            <Link
              to={hasCareerChosen ? "/workspace?tab=simulator" : "/workspace?tab=explorer"}
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#0B2545] px-7 text-sm font-semibold text-[#FAF6F0] shadow-[0_12px_28px_-12px_rgba(11,37,69,0.45)] transition-all duration-250 hover:-translate-y-0.5 hover:bg-[#2E6F9E] hover:shadow-[0_16px_34px_-12px_rgba(46,111,158,0.5)] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:ring-offset-2 focus-visible:outline-none active:translate-y-0"
            >
              <span>{hasCareerChosen ? "Open your simulation" : "Explore careers"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>

          {/* B. Career Workspace — balanced 2x2 grid */}
          <section aria-label="Career Workspace" className="hero-enter-delay-1">
            <div className="mb-7">
              <p className="text-xs font-semibold tracking-[0.16em] text-[#2E6F9E] uppercase">
                Career Workspace
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#0B2545] sm:text-[1.85rem]">
                Choose where to start
              </h2>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {WORKSPACE_TILES.map((tile) => {
                const Icon = tile.icon;
                return (
                  <Link
                    key={tile.id}
                    to={tile.to}
                    className="careeros-glass-card group flex h-full flex-col justify-between rounded-2xl p-6 focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/75 text-[#2E6F9E] transition-all duration-200 group-hover:scale-105 group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="rounded-full border border-[#2E6F9E]/18 bg-white/75 px-2.5 py-0.5 text-xs font-medium text-[#0B2545]/85">
                          {tile.status}
                        </span>
                      </div>
                      <h3 className="mt-5 text-[1.15rem] font-semibold tracking-tight text-[#0B2545] transition-colors group-hover:text-[#2E6F9E]">
                        {tile.title}
                      </h3>
                      <p className="mt-2 text-[15px] leading-relaxed text-[#3D4A57]">
                        {tile.description}
                      </p>
                    </div>

                    <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B2545] transition-colors group-hover:text-[#2E6F9E]">
                      <span>Open</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>

          </section>

          {/* C & D. Distinctive AI Companion + Career Vault */}
          <div className="hero-enter-delay-2 grid gap-6 lg:grid-cols-2">
            {/* C. CareerOS AI Companion */}
            <section
              aria-label="CareerOS AI Companion"
              className="careeros-glass-card group relative flex flex-col justify-between overflow-hidden rounded-2xl p-7"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#2E6F9E] transition-all duration-200 group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-[#2E6F9E]/20 bg-white/75 px-3 py-1 text-xs font-semibold text-[#2E6F9E]">
                    Live
                  </span>
                </div>
                <h2 className="mt-5 text-[1.4rem] font-semibold tracking-tight text-[#0B2545]">
                  Meet your CareerOS AI Companion
                </h2>
                <p className="mt-2 text-[15px] leading-relaxed text-[#3D4A57]">
                  Practise interviews, polish answers and speak naturally in supported Indian languages.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#1E242B]">
                  {COMPANION_CAPABILITIES.map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E6F9E]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#2E6F9E]/18 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/companion"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] transition-colors hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
                  >
                    <span>Open Companion</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/brand-builder"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6F9E]/30 bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#2E6F9E] transition-colors hover:bg-[#DCEBF5]/50"
                  >
                    <span>Brand Builder</span>
                  </Link>
                </div>
                <Link
                  to="/onboarding"
                  className="text-xs font-semibold text-[#2E6F9E] hover:underline"
                >
                  Profile setup
                </Link>
              </div>
            </section>

            {/* D. Career Vault */}
            <section
              id="vault"
              aria-label="Career Vault"
              className="careeros-glass-card group relative flex scroll-mt-24 flex-col justify-between overflow-hidden rounded-2xl p-7"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#0B2545] transition-all duration-200 group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                    <FolderLock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-[#2E6F9E]/18 bg-white/75 px-3 py-1 text-xs font-semibold text-[#3D4A57]">
                    Coming soon
                  </span>
                </div>
                <h2 className="mt-5 text-[1.4rem] font-semibold tracking-tight text-[#0B2545]">
                  Career Vault
                </h2>
                <p className="mt-2 text-[15px] leading-relaxed text-[#3D4A57]">
                  Your career documents, organised in one secure place.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#1E242B]">
                  <li className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E6F9E]/80"
                    />
                    <span>Resumes, certificates and project documents</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E6F9E]/80"
                    />
                    <span>Key detail extraction from uploaded documents</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E6F9E]/80"
                    />
                    <span>Document translation across supported languages</span>
                  </li>
                </ul>
              </div>
            </section>
          </div>

          {/* E. Compact My Progress at the bottom */}
          <section
            id="progress"
            aria-label="My Progress"
            className="scroll-mt-24 border-t border-[#0B2545]/12 pt-9"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-semibold tracking-tight text-[#0B2545]">
                My Progress
              </h2>
              <Link
                to="/workspace"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E6F9E] hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
              >
                <span>Open workspace</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {!hasProgress ? (
              <p className="mt-3 text-[15px] leading-relaxed text-[#45515E]">
                Your career journey starts here. Complete your first experience to see your
                progress.
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-x-10 gap-y-3 text-sm text-[#1E242B]">
                {chosenSlug && (
                  <p>
                    Selected career:{" "}
                    <span className="font-semibold text-[#0B2545]">{chosenSlug}</span>
                  </p>
                )}
                <p>
                  <span className="font-semibold text-[#0B2545]">{skillsCount}</span> skill
                  {skillsCount === 1 ? "" : "s"} saved in profile
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  );
}
