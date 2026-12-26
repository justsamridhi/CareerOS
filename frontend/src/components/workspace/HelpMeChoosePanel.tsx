import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Compass, Loader2, RefreshCw, Sparkles } from "lucide-react";
import {
  careersApi,
  type CareerRecommendationDto,
  type GuideAnswersInput,
  type MissingQuestionId,
  type RecommendedRoleDto,
} from "../../services/careersApi";
import { profileApi } from "../../services/profileApi";
import { useCareerStore } from "../../store/useCareerStore";

interface HelpMeChoosePanelProps {
  onSelectCareer: (slug: string) => void;
  onExploreSlug?: (slug: string) => void;
}

const QUESTION_META: Record<
  MissingQuestionId,
  { label: string; placeholder: string; maxLength: number }
> = {
  interests: {
    label: "Which fields or topics interest you most?",
    placeholder: "e.g. Web apps, patient care, teaching, finance",
    maxLength: 300,
  },
  primaryGoal: {
    label: "What do you want to achieve right now?",
    placeholder: "e.g. Switch into a practical entry-level role",
    maxLength: 300,
  },
  skills: {
    label: "Which skills do you already have? (comma-separated)",
    placeholder: "e.g. Excel, Python, Communication, Triage",
    maxLength: 400,
  },
  workPreference: {
    label: "How do you prefer to work?",
    placeholder: "e.g. Hands-on teamwork, independent research, remote",
    maxLength: 300,
  },
};

export function HelpMeChoosePanel({ onSelectCareer, onExploreSlug }: HelpMeChoosePanelProps) {
  const setSelectedStartingRole = useCareerStore((s) => s.setSelectedStartingRole);
  const submitLockRef = useRef(false);
  const chooseLockRef = useRef(false);

  const [expanded, setExpanded] = useState(false);
  const [loadingLatest, setLoadingLatest] = useState(true);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missingQuestions, setMissingQuestions] = useState<MissingQuestionId[]>([]);
  const [latest, setLatest] = useState<CareerRecommendationDto | null>(null);

  const [answers, setAnswers] = useState<GuideAnswersInput>({
    interests: "",
    primaryGoal: "",
    skills: "",
    workPreference: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [choosingSlug, setChoosingSlug] = useState<string | null>(null);
  const [chooseError, setChooseError] = useState<string | null>(null);

  const loadLatest = useCallback(async () => {
    setLoadingLatest(true);
    setLoadError(null);
    setRequiresAuth(false);
    const result = await careersApi.getGuideLatest();
    if (result.ok) {
      setLatest(result.data.latest);
      setMissingQuestions(result.data.missingQuestions);
      if (result.data.latest) {
        setExpanded(true);
        setAnswers({
          interests: result.data.latest.answers.interests ?? "",
          primaryGoal: result.data.latest.answers.primaryGoal ?? "",
          skills: result.data.latest.answers.skills ?? "",
          workPreference: result.data.latest.answers.workPreference ?? "",
        });
      }
    } else if (result.status === 401) {
      setRequiresAuth(true);
      setMissingQuestions(["interests", "primaryGoal", "skills", "workPreference"]);
    } else {
      setLoadError(result.message);
    }
    setLoadingLatest(false);
  }, []);

  useEffect(() => {
    void loadLatest();
  }, [loadLatest]);

  const handleRecommend = async (event?: FormEvent) => {
    event?.preventDefault();
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload: GuideAnswersInput = {};
      for (const qId of missingQuestions) {
        const value = answers[qId]?.trim();
        if (value) payload[qId] = value;
      }

      const result = await careersApi.requestGuideRecommendation(payload);
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }

      setLatest(result.data.recommendation);
      setExpanded(true);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleChooseRole = async (role: RecommendedRoleDto) => {
    if (!role.isAvailable || chooseLockRef.current) return;
    chooseLockRef.current = true;
    setChoosingSlug(role.slug);
    setChooseError(null);

    try {
      const result = await profileApi.updateProfile({
        selectedStartingRole: role.slug,
      });
      if (!result.ok) {
        setChooseError(result.message);
        return;
      }
      setSelectedStartingRole(result.data.profile.selectedStartingRole);
      onSelectCareer(result.data.profile.selectedStartingRole);
    } finally {
      chooseLockRef.current = false;
      setChoosingSlug(null);
    }
  };

  return (
    <section
      aria-label="Help me choose a career"
      className="careeros-glass-card rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Help me choose</span>
          </div>
          <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[#0B2545]">
            Get three role suggestions from your profile
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#3D4A57]">
            We start from your saved profile, ask only for what&apos;s missing, and compare your
            skills with active roles in our catalogue.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="shrink-0 rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40 hover:bg-white focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
        >
          {expanded ? "Hide guide" : latest ? "View suggestions" : "Start guide"}
        </button>
      </div>

      {expanded && (
        <div className="mt-5 space-y-5 border-t border-[#2E6F9E]/18 pt-5">
          {loadingLatest && (
            <p role="status" className="text-sm text-[#45515E]">
              Loading your saved guide state…
            </p>
          )}

          {!loadingLatest && loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadLatest()}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-800 hover:bg-red-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!loadingLatest && requiresAuth && (
            <div className="rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-5 text-sm text-[#0B2545]">
              <p className="font-semibold">Sign in to use Help me choose</p>
              <p className="mt-1 text-xs leading-relaxed text-[#3D4A57]">
                Help me choose saves your guided answers and recommendations to your CareerOS
                account. You can also try Role Match right now without signing in.
              </p>
              <a
                href="/auth?mode=signin"
                className="mt-3 inline-flex rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Sign in to continue
              </a>
            </div>
          )}

          {!loadingLatest && !requiresAuth && (
            <form onSubmit={(e) => void handleRecommend(e)} className="space-y-4">
              {missingQuestions.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {missingQuestions.map((qId) => {
                    const meta = QUESTION_META[qId];
                    return (
                      <div key={qId} className="min-w-0">
                        <label
                          htmlFor={`guide-${qId}`}
                          className="block text-xs font-semibold text-[#0B2545]"
                        >
                          {meta.label}
                        </label>
                        <input
                          id={`guide-${qId}`}
                          type="text"
                          maxLength={meta.maxLength}
                          value={answers[qId] ?? ""}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [qId]: e.target.value }))
                          }
                          placeholder={meta.placeholder}
                          className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/85 px-3.5 py-2.5 text-sm text-[#1E242B] placeholder:text-[#5A6470]/70 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[#3D4A57]">
                  Your profile already has what we need. Click below to find matching roles.
                </p>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <span>{submitError}</span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRecommend()}
                    className="font-semibold underline hover:text-red-950"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>
                    {submitting
                      ? "Finding matches…"
                      : latest
                        ? "Refresh suggestions"
                        : "Find matching roles"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {chooseError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800"
            >
              {chooseError}
            </div>
          )}

          {latest && latest.status === "no_good_match" && (
            <div className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white/75 p-5">
              <div className="flex items-start gap-2.5">
                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0B2545]">
                    No strong match in the current catalogue
                  </h3>
                  <p className="mt-1 text-sm text-[#45515E]">{latest.summary}</p>
                </div>
              </div>
            </div>
          )}

          {latest && latest.status === "matched" && latest.recommendations.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm text-[#3D4A57]">{latest.summary}</p>

              <div className="grid gap-4 lg:grid-cols-3">
                {latest.recommendations.map((role) => (
                  <article
                    key={role.slug}
                    className="flex h-full min-w-0 flex-col justify-between rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full border border-[#2E6F9E]/20 bg-[#DCEBF5]/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B2545]">
                          {role.fitType === "next_step" ? "Next step" : "Sideways"}
                        </span>
                        <span className="text-xs font-semibold text-[#2E6F9E]">
                          {role.matchedCount} of {role.totalSkills} skills
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-semibold text-[#0B2545]">{role.title}</h3>
                      <p className="text-xs text-[#45515E]">{role.industry}</p>
                      <p className="mt-2 text-xs leading-relaxed text-[#3D4A57]">
                        {role.whyItFits}
                      </p>

                      <div className="mt-4 grid gap-3 border-t border-[#0B2545]/8 pt-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold tracking-wide text-[#0B2545] uppercase">
                            You list
                          </p>
                          {role.youListSkills.length > 0 ? (
                            <ul className="mt-1.5 space-y-1 text-xs text-[#1E242B]">
                              {role.youListSkills.map((skill) => (
                                <li key={skill} className="flex items-start gap-1.5">
                                  <CheckCircle2
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2E6F9E]"
                                    aria-hidden="true"
                                  />
                                  <span className="break-words">{skill}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs text-[#5A6470]">None listed yet</p>
                          )}
                        </div>

                        <div>
                          <p className="text-[11px] font-semibold tracking-wide text-[#0B2545] uppercase">
                            To build
                          </p>
                          {role.toBuildSkills.length > 0 ? (
                            <ul className="mt-1.5 space-y-1 text-xs text-[#3D4A57]">
                              {role.toBuildSkills.map((skill) => (
                                <li key={skill} className="break-words">
                                  • {skill}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs text-[#5A6470]">All listed skills match</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-[#0B2545]/8 pt-3">
                      {onExploreSlug && role.isAvailable && (
                        <button
                          type="button"
                          onClick={() => onExploreSlug(role.slug)}
                          className="w-full rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
                        >
                          View details
                        </button>
                      )}
                      {role.isAvailable ? (
                        <button
                          type="button"
                          disabled={choosingSlug !== null}
                          onClick={() => void handleChooseRole(role)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none disabled:opacity-60"
                        >
                          {choosingSlug === role.slug && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>
                            {choosingSlug === role.slug ? "Opening…" : "Open in Simulator"}
                          </span>
                          {choosingSlug !== role.slug && (
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <p className="text-center text-xs font-medium text-[#5A6470]">
                          This role is no longer available in the catalogue.
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

