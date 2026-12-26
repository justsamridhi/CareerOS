import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import {
  CheckCircle2,
  Code2,
  Compass,
  GitBranch,
  Info,
  Mic,
  RefreshCw,
  Swords,
} from "lucide-react";
import { DashboardShell } from "../components/DashboardShell";
import { CareerExplorerPanel } from "../components/workspace/CareerExplorerPanel";
import { DebateArenaPanel } from "../components/workspace/DebateArenaPanel";
import { LanguageExchangePanel } from "../components/workspace/LanguageExchangePanel";
import { LanguagePreferencesPanel } from "../components/workspace/LanguagePreferencesPanel";
import { SoftSkillsPanel } from "../components/workspace/SoftSkillsPanel";
import { SpeakFlowCorePanel } from "../components/workspace/SpeakFlowCorePanel";
import { VocabularyPanel } from "../components/workspace/VocabularyPanel";
import { CAREER_ROLES } from "../data/roles";
import { careersApi, type CareerRoleDto } from "../services/careersApi";
import { profileApi } from "../services/profileApi";
import { useCareerStore } from "../store/useCareerStore";

const TABS = [
  { id: "explorer", label: "Career Explorer", icon: Compass },
  { id: "simulator", label: "Job Simulator", icon: Code2 },
  { id: "speakflow", label: "SpeakFlow", icon: Mic },
  { id: "repolens", label: "RepoLens", icon: GitBranch },
] as const;

type WorkspaceTab = (typeof TABS)[number]["id"];
type SpeakFlowMode =
  | "softskills"
  | "languages"
  | "speaking"
  | "debate"
  | "arena"
  | "community"
  | "vocabulary";

const TAB_HEADLINES: Record<WorkspaceTab, string> = {
  explorer: "Explore roles that fit your strengths.",
  simulator: "Try realistic tasks before you commit.",
  speakflow: "Practise speaking and structured debate.",
  repolens: "Understand your GitHub projects clearly.",
};

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { setSelectedStartingRole, addActivity } = useCareerStore();

  const paramTab = searchParams.get("tab");
  const isLegacyDebate = paramTab === "debate";
  const initialTab: WorkspaceTab = isLegacyDebate
    ? "speakflow"
    : TABS.some((t) => t.id === paramTab)
      ? (paramTab as WorkspaceTab)
      : "explorer";

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [speakFlowMode, setSpeakFlowMode] = useState<SpeakFlowMode>(
    isLegacyDebate ? "debate" : "softskills",
  );

  // Simulator state (loaded strictly from server profile)
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simCareer, setSimCareer] = useState<CareerRoleDto | null>(null);
  const [simStatus, setSimStatus] = useState<"idle" | "empty" | "unavailable" | "ready">("idle");
  const [simStatusMessage, setSimStatusMessage] = useState<string>("");
  const [submissionText, setSubmissionText] = useState("");
  const [simulatorNotice, setSimulatorNotice] = useState<string | null>(null);

  // RepoLens state
  const [repoUrl, setRepoUrl] = useState("");
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoNotice, setRepoNotice] = useState<string | null>(null);

  useEffect(() => {
    if (paramTab === "debate") {
      setActiveTab("speakflow");
      setSpeakFlowMode("debate");
      return;
    }
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab as WorkspaceTab);
    }
  }, [paramTab]);

  const loadSimulatorCareer = useCallback(async () => {
    setSimLoading(true);
    setSimError(null);
    setSimCareer(null);

    const profileResult = await profileApi.getProfile();
    if (!profileResult.ok) {
      setSimError(profileResult.message);
      setSimLoading(false);
      return;
    }

    const slug = (profileResult.data.profile.selectedStartingRole ?? "").trim().toLowerCase();
    setSelectedStartingRole(slug);

    if (!slug) {
      setSimStatus("empty");
      setSimStatusMessage("Choose a career in Career Explorer to open its simulator.");
      setSimLoading(false);
      return;
    }

    if (!/^[a-z0-9-]+$/.test(slug)) {
      setSimStatus("unavailable");
      setSimStatusMessage(
        "Your previously saved career value is no longer compatible. Please pick a career again in Career Explorer.",
      );
      setSimLoading(false);
      return;
    }

    const careerResult = await careersApi.getBySlug(slug);
    if (!careerResult.ok) {
      if (careerResult.status === 404) {
        setSimStatus("unavailable");
        setSimStatusMessage(
          "Your previously selected career is no longer available. Please pick a new career in Career Explorer.",
        );
      } else {
        setSimError(careerResult.message);
      }
      setSimLoading(false);
      return;
    }

    setSimCareer(careerResult.data.career);
    setSimStatus("ready");
    setSimLoading(false);
  }, [setSelectedStartingRole]);

  useEffect(() => {
    if (activeTab === "simulator") {
      void loadSimulatorCareer();
    }
  }, [activeTab, loadSimulatorCareer]);

  const switchTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const matchedTaskRole = simCareer
    ? CAREER_ROLES.find((r) => r.id === simCareer.slug) ?? null
    : null;

  const handleSimulatorSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!matchedTaskRole) return;
    if (!submissionText.trim()) {
      setSimulatorNotice("Add your solution summary or repository link before submitting.");
      return;
    }
    addActivity("Drafted simulator submission", matchedTaskRole.sampleTask.title);
    setSimulatorNotice(
      "Draft saved for this session. Automated feedback isn't available yet.",
    );
  };

  const handleRepoSubmit = (event: FormEvent) => {
    event.preventDefault();
    setRepoError(null);
    setRepoNotice(null);

    const trimmed = repoUrl.trim();
    const valid = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(trimmed);
    if (!valid) {
      setRepoError("Enter a valid public GitHub URL, e.g. https://github.com/owner/repository");
      return;
    }

    addActivity("Queued RepoLens URL", trimmed);
    setRepoNotice(
      "URL format looks valid. Full repository walkthroughs aren't available yet.",
    );
  };

  return (
    <DashboardShell>
      <div className="border-b border-[#0B2545]/10 pb-6">
        <p className="text-xs font-semibold tracking-widest text-[#2E6F9E] uppercase">
          Career Workspace
        </p>
        <h1
          className="mt-2 text-3xl font-medium tracking-tight text-[#0B2545] sm:text-4xl"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {TAB_HEADLINES[activeTab]}
        </h1>

        {/* Internal workspace tabs */}
        <div
          role="tablist"
          aria-label="Career Workspace tools"
          className="mt-6 flex flex-wrap gap-2"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  active
                    ? "bg-[#0B2545] text-[#FAF6F0] shadow-sm"
                    : "border border-[#0B2545]/10 bg-white/75 text-[#45515E] hover:border-[#2E6F9E]/35 hover:text-[#0B2545]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab panels */}
      <div className="pt-8">
        {activeTab === "explorer" && (
          <CareerExplorerPanel onSelectCareer={() => switchTab("simulator")} />
        )}

        {activeTab === "simulator" && (
          <div>
            {simLoading && (
              <div
                role="status"
                aria-label="Loading simulator career"
                className="rounded-3xl border border-[#0B2545]/10 bg-white/75 p-8 text-sm text-[#5A6470]"
              >
                Loading your selected career…
              </div>
            )}

            {!simLoading && simError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/90 p-5 text-sm text-red-800"
              >
                <span>{simError}</span>
                <button
                  type="button"
                  onClick={() => void loadSimulatorCareer()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-4 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            )}

            {!simLoading && !simError && (simStatus === "empty" || simStatus === "unavailable") && (
              <div className="rounded-3xl border border-dashed border-[#0B2545]/20 bg-white/70 p-8 text-center">
                <h2 className="text-xl font-semibold text-[#0B2545]">
                  {simStatus === "empty" ? "No career selected yet" : "Career unavailable"}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#5A6470]">{simStatusMessage}</p>
                <button
                  type="button"
                  onClick={() => switchTab("explorer")}
                  className="mt-5 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  Pick a career in Explorer
                </button>
              </div>
            )}

            {!simLoading && !simError && simStatus === "ready" && simCareer && !matchedTaskRole && (
              <div className="rounded-3xl border border-[#0B2545]/10 bg-white/80 p-8">
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  {simCareer.industry}
                </p>
                <h2 className="mt-1.5 text-2xl font-semibold text-[#0B2545]">{simCareer.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-[#5A6470]">
                  No simulation tasks are available for {simCareer.title} yet. Pick another career
                  in Career Explorer to preview a starter task.
                </p>
                <button
                  type="button"
                  onClick={() => switchTab("explorer")}
                  className="mt-5 rounded-full border border-[#0B2545]/15 bg-white px-5 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]/50"
                >
                  Change career
                </button>
              </div>
            )}

            {!simLoading && !simError && simStatus === "ready" && simCareer && matchedTaskRole && (
              <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
                <div className="rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8">
                  <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                    {simCareer.title} · {matchedTaskRole.sampleTask.duration}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-[#0B2545]">
                    {matchedTaskRole.sampleTask.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#5A6470]">
                    {matchedTaskRole.sampleTask.brief}
                  </p>

                  <h3 className="mt-6 text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Acceptance criteria
                  </h3>
                  <ul className="mt-3 space-y-2 text-sm text-[#1E242B]">
                    {matchedTaskRole.sampleTask.criteria.map((criterion) => (
                      <li key={criterion} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
                        <span>{criterion}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <form
                  onSubmit={handleSimulatorSubmit}
                  className="rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8"
                >
                  <label htmlFor="sim-submission" className="block text-lg font-semibold text-[#0B2545]">
                    Submit your evidence
                  </label>
                  <p className="mt-1 text-sm text-[#5A6470]">
                    Paste your solution approach, snippet, or public GitHub PR link.
                  </p>
                  <textarea
                    id="sim-submission"
                    rows={8}
                    value={submissionText}
                    onChange={(e) => setSubmissionText(e.target.value)}
                    placeholder="Outline your approach, edge cases handled, and test results..."
                    className="mt-4 w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-4 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="mt-4 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  >
                    Save Draft Submission
                  </button>
                  {simulatorNotice && (
                    <div
                      role="status"
                      className="mt-4 flex items-start gap-2 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]"
                    >
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
                      <span>{simulatorNotice}</span>
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>
        )}

        {activeTab === "speakflow" && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div
              role="tablist"
              aria-label="SpeakFlow modes"
              className="inline-flex flex-wrap gap-1 rounded-full border border-[#0B2545]/10 bg-white/75 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "softskills"}
                onClick={() => setSpeakFlowMode("softskills")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "softskills"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <span>Soft Skills Simulator</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "languages"}
                onClick={() => setSpeakFlowMode("languages")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "languages"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <span>Languages</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "speaking"}
                onClick={() => setSpeakFlowMode("speaking")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "speaking"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Speaking prompt</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "debate"}
                onClick={() => setSpeakFlowMode("debate")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "debate"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Debate practice</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "arena"}
                onClick={() => setSpeakFlowMode("arena")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "arena"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <span>Debate Arena</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "community"}
                onClick={() => setSpeakFlowMode("community")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "community"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <span>Community</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={speakFlowMode === "vocabulary"}
                onClick={() => setSpeakFlowMode("vocabulary")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                  speakFlowMode === "vocabulary"
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "text-[#45515E] hover:text-[#0B2545]"
                }`}
              >
                <span>Vocabulary</span>
              </button>
            </div>

            {speakFlowMode === "softskills" && <SoftSkillsPanel />}

            {speakFlowMode === "languages" && <LanguagePreferencesPanel />}

            {speakFlowMode === "speaking" && <SpeakFlowCorePanel initialMode="practice" />}

            {speakFlowMode === "debate" && <SpeakFlowCorePanel initialMode="debate" />}

            {speakFlowMode === "arena" && <DebateArenaPanel />}

            {speakFlowMode === "community" && <LanguageExchangePanel />}

            {speakFlowMode === "vocabulary" && <VocabularyPanel />}
          </div>
        )}

        {activeTab === "repolens" && (
          <div className="mx-auto max-w-3xl rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8">
            <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              RepoLens
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">
              Understand your GitHub project from actual files
            </h2>
            <p className="mt-2 text-sm text-[#5A6470]">
              Enter a public repository URL to prepare an evidence-backed architecture walkthrough
              and 5-slide placement presentation.
            </p>

            <form onSubmit={handleRepoSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="repo-url" className="block text-sm font-medium text-[#0B2545]">
                  GitHub repository URL
                </label>
                <input
                  id="repo-url"
                  type="url"
                  value={repoUrl}
                  onChange={(e) => {
                    setRepoUrl(e.target.value);
                    if (repoError) setRepoError(null);
                  }}
                  placeholder="https://github.com/username/project"
                  className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-3 text-sm focus:border-[#2E6F9E] focus:outline-none"
                />
                {repoError && (
                  <p role="alert" className="mt-1.5 text-xs text-red-700">
                    {repoError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Validate Repository URL
              </button>
            </form>

            {repoNotice && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3.5 text-xs text-[#0B2545]"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
                <span>{repoNotice}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

