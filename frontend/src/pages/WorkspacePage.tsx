import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import {
  CheckCircle2,
  Code2,
  Compass,
  GitBranch,
  Info,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Swords,
} from "lucide-react";
import { AppShell } from "../components/AppShell";
import { CAREER_ROLES, DEBATE_PROMPTS, SPEAKING_TOPICS } from "../data/roles";
import { useCareerStore } from "../store/useCareerStore";

const TABS = [
  { id: "explorer", label: "Career Explorer", icon: Compass },
  { id: "simulator", label: "Job Simulator", icon: Code2 },
  { id: "speakflow", label: "SpeakFlow", icon: Mic },
  { id: "debate", label: "Debate Arena", icon: Swords },
  { id: "repolens", label: "RepoLens", icon: GitBranch },
] as const;

type WorkspaceTab = (typeof TABS)[number]["id"];

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { enrolledRoleIds, toggleEnrollment, addActivity } = useCareerStore();

  const paramTab = searchParams.get("tab") as WorkspaceTab | null;
  const initialTab: WorkspaceTab = TABS.some((t) => t.id === paramTab)
    ? (paramTab as WorkspaceTab)
    : "explorer";

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(CAREER_ROLES[0]!.id);

  // Simulator state
  const [submissionText, setSubmissionText] = useState("");
  const [simulatorNotice, setSimulatorNotice] = useState<string | null>(null);

  // SpeakFlow state
  const [topicIndex, setTopicIndex] = useState(0);
  const [durationSec, setDurationSec] = useState(120);
  const [tone, setTone] = useState<"formal" | "informal">("formal");
  const [remainingSec, setRemainingSec] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);

  // Debate Arena state
  const [debateId, setDebateId] = useState<string>(DEBATE_PROMPTS[0].id);
  const [stance, setStance] = useState<"for" | "against">("for");
  const [argumentText, setArgumentText] = useState("");
  const [debateNotice, setDebateNotice] = useState<string | null>(null);

  // RepoLens state
  const [repoUrl, setRepoUrl] = useState("");
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoNotice, setRepoNotice] = useState<string | null>(null);

  useEffect(() => {
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab);
    }
  }, [paramTab]);

  useEffect(() => {
    if (!timerRunning) return;
    if (remainingSec <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, remainingSec]);

  const switchTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const selectedRole =
    CAREER_ROLES.find((r) => r.id === selectedRoleId) ?? CAREER_ROLES[0]!;
  const simulatorRole =
    CAREER_ROLES.find((r) => enrolledRoleIds.includes(r.id)) ?? selectedRole;
  const activeDebate =
    DEBATE_PROMPTS.find((d) => d.id === debateId) ?? DEBATE_PROMPTS[0];

  const handleSimulatorSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!submissionText.trim()) {
      setSimulatorNotice("Add your solution summary or repository link before submitting.");
      return;
    }
    addActivity("Drafted simulator submission", simulatorRole.sampleTask.title);
    setSimulatorNotice(
      "Draft captured locally. Automated rubric evaluation connects to the backend and Sarvam 105B in the next phase.",
    );
  };

  const handleDebateSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!argumentText.trim()) {
      setDebateNotice("Write your opening argument before requesting a rebuttal.");
      return;
    }
    addActivity("Drafted debate argument", `${stance.toUpperCase()} · ${activeDebate.category}`);
    setDebateNotice(
      "Argument captured locally. Live AI counter-arguments connect to the backend in the next phase.",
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
      "URL validated. Live file-tree inspection and evidence-backed architecture diagrams connect to the backend GitHub + Sarvam service next.",
    );
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  return (
    <AppShell activeSection="workspace">
      <div className="border-b border-[#0B2545]/10 pb-6">
        <p className="text-xs font-semibold tracking-widest text-[#2E6F9E] uppercase">
          Career Workspace
        </p>
        <h1
          className="mt-2 text-4xl font-medium tracking-tight text-[#0B2545]"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Practice, speak, debate, and understand your code.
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
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                  active
                    ? "bg-[#0B2545] text-[#FAF6F0] shadow-sm"
                    : "border border-[#0B2545]/10 bg-white/70 text-[#5A6470] hover:border-[#2E6F9E]/35 hover:text-[#0B2545]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab panels */}
      <div className="pt-8">
        {activeTab === "explorer" && (
          <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr]">
            <ul className="divide-y divide-[#0B2545]/10 border-y border-[#0B2545]/10">
              {CAREER_ROLES.map((role) => {
                const isSelected = role.id === selectedRole.id;
                const isEnrolled = enrolledRoleIds.includes(role.id);
                return (
                  <li key={role.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedRoleId(role.id)}
                      className={`flex w-full items-center justify-between gap-4 px-3 py-4 text-left ${
                        isSelected ? "bg-[#DCEBF5]/55" : "hover:bg-white/60"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-[#0B2545]">{role.title}</p>
                        <p className="text-xs text-[#5A6470]">{role.track}</p>
                      </div>
                      {isEnrolled && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-2.5 py-1 text-[11px] font-medium text-[#FAF6F0]">
                          <CheckCircle2 className="h-3 w-3" />
                          Enrolled
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8">
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {selectedRole.track}
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold text-[#0B2545]">
                {selectedRole.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5A6470]">
                {selectedRole.summary}
              </p>

              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Typical responsibilities
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[#5A6470]">
                    {selectedRole.responsibilities.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Core skills
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {selectedRole.coreSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-[#DCEBF5]/75 px-3 py-1 text-xs font-medium text-[#0B2545]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/10 pt-5">
                <button
                  type="button"
                  onClick={() => toggleEnrollment(selectedRole.id, selectedRole.title)}
                  className={`rounded-full px-6 py-2.5 text-sm font-semibold ${
                    enrolledRoleIds.includes(selectedRole.id)
                      ? "border border-[#0B2545]/20 bg-white text-[#0B2545] hover:bg-[#F3EDE2]"
                      : "bg-[#0B2545] text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  }`}
                >
                  {enrolledRoleIds.includes(selectedRole.id)
                    ? "Remove from Enrolled"
                    : "Enrol in This Role"}
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("simulator")}
                  className="text-sm font-semibold text-[#2E6F9E] hover:text-[#0B2545]"
                >
                  Preview role task →
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "simulator" && (
          <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
            <div className="rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8">
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {simulatorRole.title} · {simulatorRole.sampleTask.duration}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-[#0B2545]">
                {simulatorRole.sampleTask.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5A6470]">
                {simulatorRole.sampleTask.brief}
              </p>

              <h3 className="mt-6 text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                Acceptance criteria
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-[#1E242B]">
                {simulatorRole.sampleTask.criteria.map((criterion) => (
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

        {activeTab === "speakflow" && (
          <div className="mx-auto max-w-3xl rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  SpeakFlow Practice
                </p>
                <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">
                  Timed Speaking Prompt
                </h2>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-[#F3EDE2] p-1">
                {(["formal", "informal"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setTone(option)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                      tone === option ? "bg-white text-[#0B2545] shadow-sm" : "text-[#5A6470]"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <blockquote className="mt-6 rounded-2xl border border-[#0B2545]/8 bg-[#FAF6F0] p-5 text-lg font-medium text-[#0B2545]">
              “{SPEAKING_TOPICS[topicIndex]}”
            </blockquote>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {[60, 120, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setDurationSec(sec);
                      setRemainingSec(sec);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      durationSec === sec
                        ? "bg-[#DCEBF5] text-[#0B2545]"
                        : "border border-[#0B2545]/10 text-[#5A6470]"
                    }`}
                  >
                    {sec / 60} min
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setTopicIndex((prev) => (prev + 1) % SPEAKING_TOPICS.length)}
                className="text-xs font-semibold text-[#2E6F9E] hover:underline"
              >
                Next prompt
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#0B2545]/10 pt-6">
              <span className="font-mono text-4xl font-semibold text-[#0B2545]">
                {formatTimer(remainingSec)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{timerRunning ? "Pause" : "Start Timer"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setRemainingSec(durationSec);
                  }}
                  aria-label="Reset timer"
                  className="rounded-full border border-[#0B2545]/15 p-2.5 text-[#0B2545] hover:bg-[#F3EDE2]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mt-5 flex items-start gap-2 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/40 p-3 text-xs text-[#0B2545]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
              <span>
                Microphone capture, Saaras speech-to-text, and Bulbul voice playback connect via
                the backend in the next phase.
              </span>
            </p>
          </div>
        )}

        {activeTab === "debate" && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex flex-wrap gap-2">
              {DEBATE_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDebateId(item.id);
                    setDebateNotice(null);
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                    debateId === item.id
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "border border-[#0B2545]/12 bg-white text-[#5A6470]"
                  }`}
                >
                  {item.category}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleDebateSubmit}
              className="rounded-3xl border border-[#0B2545]/10 bg-white/85 p-6 shadow-sm sm:p-8"
            >
              <h2 className="text-xl font-semibold text-[#0B2545]">{activeDebate.topic}</h2>
              <div className="mt-4 flex gap-2">
                {(["for", "against"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setStance(side)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                      stance === side
                        ? "bg-[#2E6F9E] text-white"
                        : "border border-[#0B2545]/12 text-[#5A6470]"
                    }`}
                  >
                    Argue {side}
                  </button>
                ))}
              </div>

              <textarea
                rows={5}
                value={argumentText}
                onChange={(e) => setArgumentText(e.target.value)}
                placeholder="State your claim, one piece of reasoning, and a concrete example..."
                className="mt-4 w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-4 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
              <button
                type="submit"
                className="mt-4 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Save Opening Argument
              </button>

              {debateNotice && (
                <p
                  role="status"
                  className="mt-4 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]"
                >
                  {debateNotice}
                </p>
              )}
            </form>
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
    </AppShell>
  );
}

