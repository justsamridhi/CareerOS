import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Info,
  Loader2,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { LiquidGlassBackground } from "../components/LiquidGlassBackground";
import {
  EXPERIENCE_LEVELS,
  INDUSTRY_INTERESTS,
  ONBOARDING_GOALS,
  ROLE_AND_COURSE_OPTIONS,
  WORKING_STYLE_OPTIONS,
} from "../data/onboardingOptions";
import { profileApi, type ExperienceLevel } from "../services/profileApi";
import { useCareerStore } from "../store/useCareerStore";
import {
  buildPersonalizedAiPrompt,
  parseImportedProfile,
  type AiPromptMode,
} from "../utils/onboardingParser";

type OnboardingStep = "welcome" | "ai" | "details" | "confirm";

const DRAFT_STORAGE_KEY = "careeros_onboarding_draft_v3";

interface OnboardingDraft {
  step: OnboardingStep;
  careerInterests: string[];
  customInterest: string;
  rolesAndCourses: string[];
  customRoleOrCourse: string;
  education: string;
  experienceLevel: ExperienceLevel;
  skillsInput: string;
  projects: string;
  workExperience: string;
  workingStyle: string[];
  primaryGoal: string;
}

const INITIAL_DRAFT: OnboardingDraft = {
  step: "welcome",
  careerInterests: [],
  customInterest: "",
  rolesAndCourses: [],
  customRoleOrCourse: "",
  education: "",
  experienceLevel: "",
  skillsInput: "",
  projects: "",
  workExperience: "",
  workingStyle: [],
  primaryGoal: "",
};

const GUIDED_STEPS: ReadonlyArray<{ id: Exclude<OnboardingStep, "welcome">; label: string }> = [
  { id: "ai", label: "AI Assist" },
  { id: "details", label: "About you" },
  { id: "confirm", label: "Confirm" },
];

function splitList(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toggleItem(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((i) => i !== value) : [...list, value];
}

function mergeUnique(primary: string[], secondary: string[]): string[] {
  return Array.from(new Set([...primary, ...secondary]));
}

function readDraft(defaultStep: OnboardingStep): OnboardingDraft {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return { ...INITIAL_DRAFT, step: defaultStep };
    const p = JSON.parse(raw) as Partial<OnboardingDraft>;
    const validStep: OnboardingStep =
      p.step === "welcome" || p.step === "ai" || p.step === "details" || p.step === "confirm"
        ? p.step
        : defaultStep;
    return {
      step: validStep,
      careerInterests: Array.isArray(p.careerInterests) ? p.careerInterests : [],
      customInterest: typeof p.customInterest === "string" ? p.customInterest : "",
      rolesAndCourses: Array.isArray(p.rolesAndCourses) ? p.rolesAndCourses : [],
      customRoleOrCourse: typeof p.customRoleOrCourse === "string" ? p.customRoleOrCourse : "",
      education: typeof p.education === "string" ? p.education : "",
      experienceLevel:
        p.experienceLevel === "beginner" ||
        p.experienceLevel === "exploring" ||
        p.experienceLevel === "some_experience" ||
        p.experienceLevel === "experienced"
          ? p.experienceLevel
          : "",
      skillsInput: typeof p.skillsInput === "string" ? p.skillsInput : "",
      projects: typeof p.projects === "string" ? p.projects : "",
      workExperience: typeof p.workExperience === "string" ? p.workExperience : "",
      workingStyle: Array.isArray(p.workingStyle) ? p.workingStyle : [],
      primaryGoal: typeof p.primaryGoal === "string" ? p.primaryGoal : "",
    };
  } catch {
    return { ...INITIAL_DRAFT, step: defaultStep };
  }
}

export function OnboardingPage() {
  const navigate = useNavigate();
  const { user, setAuthenticatedUser, saveProfile, skipOnboarding, resetSession } =
    useCareerStore();

  const defaultStep: OnboardingStep = user?.profileCompleted ? "confirm" : "welcome";
  const [draft, setDraft] = useState<OnboardingDraft>(() => readDraft(defaultStep));
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // AI-assisted import state
  const [aiMode, setAiMode] = useState<AiPromptMode>("existing_context");
  const [promptGenerated, setPromptGenerated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [rawPaste, setRawPaste] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [importedReviewOpen, setImportedReviewOpen] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage failures.
    }
  }, [draft]);

  // Hydrate existing saved profile without overwriting user-entered draft values
  useEffect(() => {
    let active = true;
    void profileApi.getProfile().then((result) => {
      if (!active || !result.ok) return;
      const p = result.data.profile;
      setDraft((prev) => ({
        ...prev,
        step:
          result.data.profileCompleted && prev.step === "welcome" ? "confirm" : prev.step,
        careerInterests: prev.careerInterests.length ? prev.careerInterests : p.careerInterests,
        customInterest: prev.customInterest || p.customInterest,
        rolesAndCourses: prev.rolesAndCourses.length ? prev.rolesAndCourses : p.rolesAndCourses,
        education: prev.education || p.education,
        experienceLevel: prev.experienceLevel || p.experienceLevel,
        skillsInput: prev.skillsInput || p.skills.join(", "),
        projects: prev.projects || p.projects,
        workExperience: prev.workExperience || p.workExperience,
        workingStyle: prev.workingStyle.length ? prev.workingStyle : p.workingStyle,
        primaryGoal: prev.primaryGoal || p.primaryGoal,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  const personalizedPrompt = useMemo(
    () =>
      buildPersonalizedAiPrompt(
        {
          careerInterests: [
            ...draft.careerInterests,
            ...(draft.customInterest.trim() ? [draft.customInterest.trim()] : []),
          ],
          rolesAndCourses: [
            ...draft.rolesAndCourses,
            ...(draft.customRoleOrCourse.trim() ? [draft.customRoleOrCourse.trim()] : []),
          ],
          education: draft.education,
          experienceLevel: draft.experienceLevel,
          skills: splitList(draft.skillsInput),
          projects: draft.projects,
          workExperience: draft.workExperience,
          workingStyle: draft.workingStyle,
          primaryGoal: draft.primaryGoal,
        },
        aiMode,
      ),
    [draft, aiMode],
  );

  const clearDraft = () => {
    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  };

  const handlePostpone = async () => {
    setSaving(true);
    setApiError(null);
    const result = await profileApi.updateProfile({ onboardingStatus: "skipped" });

    if (!result.ok) {
      if (result.status === 401) {
        resetSession();
        navigate("/auth?mode=signin", { replace: true });
        return;
      }
      setApiError(`${result.message} You can try again shortly.`);
      setSaving(false);
      return;
    }

    clearDraft();
    skipOnboarding();
    setSaving(false);
    navigate("/dashboard");
  };

  const handleCopyPrompt = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(personalizedPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError("Clipboard blocked by browser. Select and copy the prompt manually.");
    }
  };

  const handleParsePaste = () => {
    setParseError(null);
    setReviewNotice(null);
    const result = parseImportedProfile(rawPaste);
    if (!result.ok) {
      setParseError(result.error);
      return;
    }

    // Explicitly entered draft values take priority over imported values on conflict
    setDraft((prev) => ({
      ...prev,
      education: prev.education || result.data.education,
      skillsInput: prev.skillsInput || result.data.skills.join(", "),
      careerInterests: mergeUnique(prev.careerInterests, result.data.interests),
      rolesAndCourses: mergeUnique(prev.rolesAndCourses, result.data.preferredPaths),
      workingStyle: mergeUnique(prev.workingStyle, result.data.workingStyle),
      experienceLevel: prev.experienceLevel || result.data.experienceLevel,
      projects: prev.projects || result.data.projects,
      workExperience: prev.workExperience || result.data.experience,
      primaryGoal: prev.primaryGoal || result.data.goals,
    }));

    const notes: string[] = [];
    if (result.ignoredKeys.length > 0) {
      notes.push(`Ignored unrecognized keys: ${result.ignoredKeys.join(", ")}.`);
    }
    if (result.invalidExperienceIgnored) {
      notes.push("Unsupported experienceLevel value was ignored.");
    }
    setReviewNotice(
      `Imported ${result.detectedFields} fields. Edit anything below — nothing is saved until you confirm.${
        notes.length > 0 ? ` ${notes.join(" ")}` : ""
      }`,
    );
    setImportedReviewOpen(true);
  };

  const combinedInterests = [
    ...draft.careerInterests,
    ...(draft.customInterest.trim() ? [draft.customInterest.trim()] : []),
  ];
  const combinedRoles = [
    ...draft.rolesAndCourses,
    ...(draft.customRoleOrCourse.trim() ? [draft.customRoleOrCourse.trim()] : []),
  ];

  const handleSaveProfile = async () => {
    setSaving(true);
    setApiError(null);

    const skills = splitList(draft.skillsInput);
    const result = await profileApi.updateProfile({
      careerInterests: draft.careerInterests,
      customInterest: draft.customInterest.trim(),
      rolesAndCourses: combinedRoles,
      primaryGoal: draft.primaryGoal,
      experienceLevel: draft.experienceLevel,
      workingStyle: draft.workingStyle,
      skills,
      education: draft.education.trim(),
      projects: draft.projects.trim(),
      workExperience: draft.workExperience.trim(),
      onboardingStatus: "completed",
    });

    if (!result.ok) {
      if (result.status === 401) {
        resetSession();
        navigate("/auth?mode=signin", { replace: true });
        return;
      }
      setApiError(`${result.message} Your answers are preserved—please try again.`);
      setSaving(false);
      return;
    }

    if (user) {
      setAuthenticatedUser({ ...user, profileCompleted: result.data.profileCompleted });
    }
    saveProfile({
      fullName: user?.fullName ?? "",
      education: draft.education.trim(),
      skills,
      interests: combinedInterests,
      goals: draft.primaryGoal,
      experience: draft.workExperience.trim(),
      projects: draft.projects.trim(),
      preferredPaths: combinedRoles,
      workingStyle: draft.workingStyle,
      experienceLevel: draft.experienceLevel,
    });

    clearDraft();
    setSaving(false);
    navigate("/dashboard");
  };

  const currentGuidedIndex = GUIDED_STEPS.findIndex((s) => s.id === draft.step);

  const chipClass = (selected: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
      selected
        ? "bg-[#0B2545] text-[#FAF6F0] shadow-xs"
        : "border border-[#0B2545]/12 bg-white/80 text-[#1E242B] hover:border-[#2E6F9E]/40 hover:bg-white"
    }`;

  const inputClass =
    "mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/85 px-3.5 py-2 text-sm text-[#1E242B] placeholder:text-[#5A6470]/60 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-[#FAF6F0] px-4 py-8 text-[#1E242B] sm:px-6">
      <LiquidGlassBackground />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className={`glass-panel relative z-10 w-full rounded-3xl p-6 shadow-[0_28px_70px_-28px_rgba(11,37,69,0.28)] sm:p-8 ${
          draft.step === "details" ? "max-w-3xl" : "max-w-2xl"
        }`}
      >
        {/* Minimal brand header */}
        <div className="flex items-center justify-between pb-5">
          <Link to="/" aria-label="CareerOS home">
            <BrandLogo size="sm" />
          </Link>

          {draft.step !== "welcome" && (
            <nav aria-label="Profile setup steps" className="flex items-center gap-2">
              {GUIDED_STEPS.map((item, idx) => {
                const active = item.id === draft.step;
                const done = currentGuidedIndex > idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    aria-current={active ? "step" : undefined}
                    onClick={() => setDraft((prev) => ({ ...prev, step: item.id }))}
                    className={`h-2 rounded-full transition-all ${
                      active
                        ? "w-7 bg-[#0B2545]"
                        : done
                          ? "w-2 bg-[#2E6F9E]"
                          : "w-2 bg-[#0B2545]/18 hover:bg-[#0B2545]/35"
                    }`}
                  />
                );
              })}
            </nav>
          )}
        </div>

        {apiError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{apiError}</span>
          </div>
        )}

        {/* Welcome modal — preserved */}
        {draft.step === "welcome" && (
          <div className="hero-enter py-6 text-center sm:py-8">
            <h1
              id="onboarding-title"
              className="text-4xl font-medium tracking-tight text-[#0B2545] sm:text-5xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Let&apos;s make CareerOS yours.
            </h1>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-[#5A6470] sm:text-base">
              A few details will help us find experiences that fit your interests.
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, step: "ai" }))}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] px-7 py-3 text-sm font-semibold text-[#FAF6F0] shadow-xs hover:bg-[#2E6F9E] sm:w-auto"
              >
                <span>Set up my profile</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePostpone()}
                className="inline-flex w-full items-center justify-center rounded-full border border-[#0B2545]/15 bg-white/80 px-7 py-3 text-sm font-medium text-[#5A6470] hover:border-[#0B2545]/30 hover:text-[#0B2545] disabled:opacity-50 sm:w-auto"
              >
                {saving ? "Saving…" : "Do this later"}
              </button>
            </div>
          </div>
        )}

        {/* Step 1 — AI-assisted profile setup FIRST */}
        {draft.step === "ai" && (
          <div className="hero-enter space-y-5">
            <div>
              <h1 id="onboarding-title" className="text-2xl font-semibold tracking-tight text-[#0B2545]">
                Already have a profile? Let AI organize it.
              </h1>
              <p className="mt-1.5 text-sm text-[#5A6470]">
                Use ChatGPT or Claude to turn your background into a CareerOS profile.
              </p>
            </div>

            {/* Two minimal AI setup modes */}
            <div
              role="tablist"
              aria-label="AI profile prompt mode"
              className="grid gap-2 sm:grid-cols-2"
            >
              <button
                role="tab"
                type="button"
                aria-selected={aiMode === "existing_context"}
                onClick={() => setAiMode("existing_context")}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  aiMode === "existing_context"
                    ? "border-[#2E6F9E] bg-[#DCEBF5]/55 text-[#0B2545]"
                    : "border-[#0B2545]/10 bg-white/75 text-[#5A6470] hover:border-[#2E6F9E]/35"
                }`}
              >
                <p className="text-xs font-semibold text-[#0B2545]">
                  Use my existing information
                </p>
                <p className="mt-0.5 text-[11px] text-[#5A6470]">
                  Draws from available chat history, memory, or notes.
                </p>
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={aiMode === "interview"}
                onClick={() => setAiMode("interview")}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  aiMode === "interview"
                    ? "border-[#2E6F9E] bg-[#DCEBF5]/55 text-[#0B2545]"
                    : "border-[#0B2545]/10 bg-white/75 text-[#5A6470] hover:border-[#2E6F9E]/35"
                }`}
              >
                <p className="text-xs font-semibold text-[#0B2545]">Ask me a few questions</p>
                <p className="mt-0.5 text-[11px] text-[#5A6470]">
                  Up to 3 quick questions, one at a time.
                </p>
              </button>
            </div>

            {!promptGenerated ? (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPromptGenerated(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Generate my AI profile prompt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, step: "details" }))}
                  className="rounded-full border border-[#0B2545]/15 bg-white/80 px-5 py-2.5 text-sm font-medium text-[#0B2545] hover:bg-white"
                >
                  Continue without AI
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#5A6470]">
                    Copy into ChatGPT or Claude, then paste the JSON below.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copied" : "Copy prompt"}</span>
                  </button>
                </div>

                <pre className="max-h-40 overflow-auto rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0] p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#1E242B]">
                  {personalizedPrompt}
                </pre>
                {copyError && <p className="text-xs text-amber-700">{copyError}</p>}

                <div>
                  <label htmlFor="ai-json-paste" className="block text-xs font-medium text-[#0B2545]">
                    Paste generated JSON
                  </label>
                  <textarea
                    id="ai-json-paste"
                    rows={4}
                    value={rawPaste}
                    onChange={(e) => {
                      setRawPaste(e.target.value);
                      if (parseError) setParseError(null);
                    }}
                    placeholder='{"education": "", "skills": [], "interests": [], ...}'
                    className={`${inputClass} font-mono text-xs`}
                  />
                  {parseError && (
                    <p role="alert" className="mt-1.5 text-xs text-red-700">
                      {parseError}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleParsePaste}
                    className="rounded-full bg-[#2E6F9E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B2545]"
                  >
                    Import and review
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, step: "details" }))}
                    className="text-xs font-medium text-[#5A6470] hover:text-[#0B2545]"
                  >
                    Continue without AI
                  </button>
                </div>

                {importedReviewOpen && (
                  <div className="space-y-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/35 p-4">
                    {reviewNotice && <p className="text-xs text-[#0B2545]">{reviewNotice}</p>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="ai-rev-edu" className="block text-[11px] font-medium text-[#0B2545]">
                          Education
                        </label>
                        <input
                          id="ai-rev-edu"
                          type="text"
                          value={draft.education}
                          onChange={(e) => setDraft((prev) => ({ ...prev, education: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="ai-rev-skills" className="block text-[11px] font-medium text-[#0B2545]">
                          Skills
                        </label>
                        <input
                          id="ai-rev-skills"
                          type="text"
                          value={draft.skillsInput}
                          onChange={(e) => setDraft((prev) => ({ ...prev, skillsInput: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#0B2545]/8 pt-5">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, step: "welcome" }))}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6470] hover:text-[#0B2545]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, step: "details" }))}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2 — ONE merged compact screen */}
        {draft.step === "details" && (
          <div className="hero-enter space-y-5">
            <h1 id="onboarding-title" className="text-2xl font-semibold tracking-tight text-[#0B2545]">
              Tell us what interests you.
            </h1>

            {/* 1. Fields and industries */}
            <div>
              <p className="text-xs font-semibold text-[#0B2545]">1. Fields and industries</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {INDUSTRY_INTERESTS.map((interest) => (
                  <button
                    key={interest}
                    type="button"
                    aria-pressed={draft.careerInterests.includes(interest)}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        careerInterests: toggleItem(prev.careerInterests, interest),
                      }))
                    }
                    className={chipClass(draft.careerInterests.includes(interest))}
                  >
                    {interest}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label="Custom field or industry"
                value={draft.customInterest}
                onChange={(e) => setDraft((prev) => ({ ...prev, customInterest: e.target.value }))}
                placeholder="Custom interest (optional)"
                className={`${inputClass} max-w-xs`}
              />
            </div>

            {/* 2. Roles and courses */}
            <div className="border-t border-[#0B2545]/8 pt-4">
              <p className="text-xs font-semibold text-[#0B2545]">2. Roles and courses</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ROLE_AND_COURSE_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={draft.rolesAndCourses.includes(option)}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        rolesAndCourses: toggleItem(prev.rolesAndCourses, option),
                      }))
                    }
                    className={chipClass(draft.rolesAndCourses.includes(option))}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label="Custom role or course"
                value={draft.customRoleOrCourse}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, customRoleOrCourse: e.target.value }))
                }
                placeholder="Other role or course (optional)"
                className={`${inputClass} max-w-xs`}
              />
            </div>

            {/* 3. Background */}
            <div className="border-t border-[#0B2545]/8 pt-4">
              <p className="text-xs font-semibold text-[#0B2545]">3. Background</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ob-edu" className="block text-[11px] font-medium text-[#5A6470]">
                    Education or qualification
                  </label>
                  <input
                    id="ob-edu"
                    type="text"
                    value={draft.education}
                    onChange={(e) => setDraft((prev) => ({ ...prev, education: e.target.value }))}
                    placeholder="e.g. B.Sc, B.Tech, MBA"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ob-skills" className="block text-[11px] font-medium text-[#5A6470]">
                    Existing skills
                  </label>
                  <input
                    id="ob-skills"
                    type="text"
                    value={draft.skillsInput}
                    onChange={(e) => setDraft((prev) => ({ ...prev, skillsInput: e.target.value }))}
                    placeholder="Comma-separated"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    aria-pressed={draft.experienceLevel === lvl.id}
                    onClick={() => setDraft((prev) => ({ ...prev, experienceLevel: lvl.id }))}
                    className={chipClass(draft.experienceLevel === lvl.id)}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label="Projects or work experience"
                value={draft.projects}
                onChange={(e) => setDraft((prev) => ({ ...prev, projects: e.target.value }))}
                placeholder="Projects or work experience (optional)"
                className={inputClass}
              />
            </div>

            {/* 4. Working preferences */}
            <div className="border-t border-[#0B2545]/8 pt-4">
              <p className="text-xs font-semibold text-[#0B2545]">4. Working preferences</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {WORKING_STYLE_OPTIONS.map((style) => (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={draft.workingStyle.includes(style)}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        workingStyle: toggleItem(prev.workingStyle, style),
                      }))
                    }
                    className={chipClass(draft.workingStyle.includes(style))}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            {/* 5. Current goal */}
            <div className="border-t border-[#0B2545]/8 pt-4">
              <p className="text-xs font-semibold text-[#0B2545]">5. Current goal</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ONBOARDING_GOALS.map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    aria-pressed={draft.primaryGoal === goal}
                    onClick={() => setDraft((prev) => ({ ...prev, primaryGoal: goal }))}
                    className={chipClass(draft.primaryGoal === goal)}
                  >
                    {goal}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#0B2545]/8 pt-5">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, step: "ai" }))}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6470] hover:text-[#0B2545]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, step: "confirm" }))}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Review profile
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3 — Confirm profile */}
        {draft.step === "confirm" && (
          <div className="hero-enter space-y-5">
            <h1 id="onboarding-title" className="text-2xl font-semibold tracking-tight text-[#0B2545]">
              Confirm your CareerOS profile
            </h1>

            <dl className="divide-y divide-[#0B2545]/8 rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/65 px-5">
              {[
                { label: "Interests", value: combinedInterests.join(", "), step: "details" as const },
                { label: "Roles or courses", value: combinedRoles.join(", "), step: "details" as const },
                { label: "Education", value: draft.education, step: "details" as const },
                {
                  label: "Experience level",
                  value: draft.experienceLevel.replace("_", " "),
                  step: "details" as const,
                },
                { label: "Skills", value: splitList(draft.skillsInput).join(", "), step: "details" as const },
                { label: "Working preferences", value: draft.workingStyle.join(", "), step: "details" as const },
                { label: "Current goal", value: draft.primaryGoal, step: "details" as const },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-[#5A6470]">{row.label}</dt>
                    <dd className="mt-0.5 capitalize text-[#0B2545]">
                      {row.value || <span className="normal-case text-[#5A6470]/65">Not added yet</span>}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, step: row.step }))}
                    className="shrink-0 text-xs font-semibold text-[#2E6F9E] hover:underline"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/8 pt-5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDraft((prev) => ({ ...prev, step: "details" }))}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6470] hover:text-[#0B2545]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveProfile()}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-7 py-3 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{saving ? "Saving…" : "Create my CareerOS profile"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
