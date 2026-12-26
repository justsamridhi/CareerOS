import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import {
  applicationsApi,
  type ApplicationProfileDto,
  type PrepareApplicationResponse,
  type SavedApplicationDto,
} from "../../services/applicationsApi";
import type { JobPostingDto } from "../../services/jobsApi";
import { useCareerStore } from "../../store/useCareerStore";

interface EasyApplyModalProps {
  job: JobPostingDto;
  onClose: () => void;
}

export function EasyApplyModal({ job, onClose }: EasyApplyModalProps) {
  const { user, authStatus } = useCareerStore();
  const isAuthenticated = authStatus === "authenticated" && Boolean(user);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prep, setPrep] = useState<PrepareApplicationResponse | null>(null);
  const [draft, setDraft] = useState<ApplicationProfileDto | null>(null);
  const [skillsDraft, setSkillsDraft] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [savedApp, setSavedApp] = useState<SavedApplicationDto | null>(null);
  const [confirmApplied, setConfirmApplied] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const loadPreparation = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await applicationsApi.prepare(job.id);
    if (res.ok) {
      setPrep(res.data);
      setDraft(res.data.profile);
      setSkillsDraft(res.data.profile.skills.join(", "));
      setSavedApp(res.data.savedApplication);
    } else {
      setError(res.message);
    }
    setLoading(false);
  }, [isAuthenticated, job.id]);

  useEffect(() => {
    void loadPreparation();
  }, [loadPreparation]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleCopy = async (key: string, value: string) => {
    setCopyError(null);
    if (!value.trim()) return;
    if (!navigator.clipboard?.writeText) {
      setCopyError("Clipboard access is unavailable in this browser. Copy the text manually.");
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setCopyError("Could not copy automatically. Select and copy the text manually.");
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setSavingProfile(true);
    setProfileNotice(null);
    setError(null);

    const parsedSkills = skillsDraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await applicationsApi.updateProfile({
      fullName: draft.fullName,
      phone: draft.phone,
      location: draft.location,
      education: draft.education,
      workExperience: draft.workExperience,
      projects: draft.projects,
      skills: parsedSkills,
      linkedinUrl: draft.linkedinUrl,
      portfolioUrl: draft.portfolioUrl,
      githubUrl: draft.githubUrl,
    });

    setSavingProfile(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDraft(res.data.profile);
    setSkillsDraft(res.data.profile.skills.join(", "));
    setProfileNotice("Your confirmed application profile has been saved.");
    void loadPreparation();
  };

  const handleSaveApplication = async (nextStatus: "preparing" | "applied" | "saved") => {
    if (statusBusy) return;
    setStatusBusy(true);
    setError(null);
    try {
      if (!savedApp) {
        const res = await applicationsApi.save(job.id, nextStatus);
        if (!res.ok) {
          setError(res.message);
          return;
        }
        setSavedApp(res.data.application);
      } else {
        const res = await applicationsApi.updateStatus(savedApp.id, nextStatus);
        if (!res.ok) {
          setError(res.message);
          return;
        }
        setSavedApp(res.data.application);
      }
      setConfirmApplied(false);
    } finally {
      setStatusBusy(false);
    }
  };

  const applyUrlValid = prep ? prep.readiness.hasValidApplyUrl : job.originalUrl.startsWith("https://");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="easy-apply-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/40 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#2E6F9E]/25 bg-[#FAF6F0] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#0B2545]/10 bg-white/80 px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              Prepare to Apply
            </p>
            <h2
              id="easy-apply-title"
              className="mt-1 break-words text-xl font-semibold text-[#0B2545] sm:text-2xl"
            >
              {job.title}
            </h2>
            <p className="text-xs text-[#45515E]">
              {job.companyName}
              {job.location ? ` · ${job.location}` : ""}
              {job.workMode !== "not_stated" ? ` · ${job.workMode}` : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close application preparation"
            onClick={onClose}
            className="shrink-0 rounded-full p-2 text-[#5A6470] hover:bg-[#0B2545]/8"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
          {!isAuthenticated ? (
            <div className="rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-6 text-center">
              <p className="text-base font-semibold text-[#0B2545]">
                Sign in to prepare and track your application
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#3D4A57]">
                Signing in lets you save your copy-ready profile and track applications you submit
                on the employer&apos;s website.
              </p>
              <a
                href="/auth?mode=signin"
                className="mt-4 inline-flex rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Sign in
              </a>
            </div>
          ) : loading ? (
            <p role="status" className="text-sm text-[#45515E]">
              Loading your profile and job readiness…
            </p>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-4 py-2.5 text-xs text-red-800"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => void loadPreparation()}
                    className="inline-flex items-center gap-1 font-semibold underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              )}

              {prep && (
                <div className="grid gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0B2545]">Profile readiness</p>
                    <p className="mt-1 text-xs text-[#3D4A57]">
                      {prep.readiness.availableFields.length} of{" "}
                      {prep.readiness.availableFields.length +
                        prep.readiness.missingFields.length}{" "}
                      common fields ready
                    </p>
                    {prep.readiness.missingFields.length > 0 && (
                      <p className="mt-1 text-[11px] text-amber-800">
                        Missing: {prep.readiness.missingFields.join(", ")}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#0B2545]">Skills comparison</p>
                    <p className="mt-1 text-xs text-[#3D4A57]">
                      Matched: {prep.readiness.matchedSkills.join(", ") || "None listed"}
                    </p>
                    {prep.readiness.skillsToReview.length > 0 && (
                      <p className="mt-1 text-[11px] text-[#5A6470]">
                        To review: {prep.readiness.skillsToReview.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {copyError && (
                <p role="alert" className="text-xs text-red-700">
                  {copyError}
                </p>
              )}

              {draft && (
                <form
                  onSubmit={(e) => void handleSaveProfile(e)}
                  className="space-y-4 rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                      Your copy-ready profile (edit &amp; confirm to save)
                    </h3>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        { key: "fullName", label: "Full name", value: draft.fullName },
                        { key: "email", label: "Email (read-only)", value: draft.email, readOnly: true },
                        { key: "phone", label: "Phone number", value: draft.phone },
                        { key: "location", label: "Location", value: draft.location },
                        { key: "education", label: "Education", value: draft.education },
                        { key: "linkedinUrl", label: "LinkedIn URL (https://)", value: draft.linkedinUrl },
                        { key: "githubUrl", label: "GitHub URL (https://)", value: draft.githubUrl },
                        { key: "portfolioUrl", label: "Portfolio URL (https://)", value: draft.portfolioUrl },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`ea-${field.key}`}
                            className="text-[11px] font-semibold text-[#0B2545]"
                          >
                            {field.label}
                          </label>
                          {field.value.trim() && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(field.key, field.value)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E6F9E] hover:underline"
                            >
                              {copiedKey === field.key ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <input
                          id={`ea-${field.key}`}
                          type="text"
                          readOnly={"readOnly" in field && field.readOnly}
                          value={field.value}
                          onChange={(e) => {
                            if ("readOnly" in field && field.readOnly) return;
                            setDraft((prev) =>
                              prev ? { ...prev, [field.key]: e.target.value } : prev,
                            );
                          }}
                          className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none read-only:opacity-75"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="ea-skills" className="text-[11px] font-semibold text-[#0B2545]">
                        Skills (comma-separated)
                      </label>
                      {skillsDraft.trim() && (
                        <button
                          type="button"
                          onClick={() => void handleCopy("skills", skillsDraft)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E6F9E] hover:underline"
                        >
                          {copiedKey === "skills" ? "Copied" : "Copy"}
                        </button>
                      )}
                    </div>
                    <input
                      id="ea-skills"
                      type="text"
                      value={skillsDraft}
                      onChange={(e) => setSkillsDraft(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                    />
                  </div>

                  {profileNotice && (
                    <p
                      role="status"
                      className="flex items-center gap-1.5 text-xs font-medium text-[#2E6F9E]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {profileNotice}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40 disabled:opacity-60"
                  >
                    {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{savingProfile ? "Saving…" : "Confirm & save profile"}</span>
                  </button>
                </form>
              )}

              <p className="rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 px-4 py-3 text-xs text-[#0B2545]">
                Your application details are ready. Continue on the company&apos;s website to
                complete and submit your application. CareerOS never submits applications
                automatically.
              </p>

              {confirmApplied && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <p className="font-semibold">Confirm external submission</p>
                  <p className="mt-1">
                    Only mark this as Applied if you have already completed and submitted the form
                    on {job.companyName}&apos;s website.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleSaveApplication("applied")}
                      className="rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0]"
                    >
                      Yes, I applied externally
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmApplied(false)}
                      className="rounded-full border border-amber-300 bg-white px-4 py-1.5 font-semibold text-amber-900"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/10 bg-white/80 px-5 py-4 sm:px-7">
          {isAuthenticated ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={statusBusy}
                onClick={() =>
                  void handleSaveApplication(savedApp?.status === "applied" ? "saved" : "preparing")
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545]"
              >
                <Bookmark className={`h-3.5 w-3.5 ${savedApp ? "fill-current text-[#2E6F9E]" : ""}`} />
                <span>
                  {savedApp?.status === "applied"
                    ? "Revert to Saved"
                    : savedApp
                      ? "Saved to tracker"
                      : "Save application"}
                </span>
              </button>
              {savedApp?.status !== "applied" && (
                <button
                  type="button"
                  onClick={() => setConfirmApplied(true)}
                  className="rounded-full border border-[#2E6F9E]/35 bg-[#DCEBF5]/70 px-4 py-2 text-xs font-semibold text-[#0B2545]"
                >
                  Mark as Applied
                </button>
              )}
            </div>
          ) : (
            <span />
          )}

          {applyUrlValid ? (
            <a
              href={job.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
            >
              <span>Continue to Company Application</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="rounded-full bg-[#0B2545]/40 px-5 py-2.5 text-xs font-semibold text-[#FAF6F0]"
            >
              Application link unavailable
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

