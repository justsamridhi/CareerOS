import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  careersApi,
  type CandidateExperienceLevel,
  type CareerWorkMode,
  type FitTier,
  type ResumeUploadPayload,
  type RoleMatchResponse,
  type RoleMatchResultItem,
  type SkillEvidenceSource,
} from "../../services/careersApi";

const EVIDENCE_LABELS: Record<SkillEvidenceSource, string> = {
  resume: "Resume",
  project: "Project",
  certification: "Certification",
  education: "Education",
  declared: "Declared",
};
import { useCareerStore } from "../../store/useCareerStore";

interface RoleMatchPanelProps {
  savedSlugs: string[];
  startSignal?: number;
  onExploreSlug: (slug: string) => void;
  onToggleSave: (slug: string, nextSaved: boolean) => Promise<boolean>;
  onTryInSimulatorSlug: (slug: string) => Promise<void>;
}

type MatchStep = "discover" | "input" | "confirm" | "results";
type InputMethod = "skills" | "describe" | "resume";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = [".pdf", ".docx"];

const FIT_BADGE_STYLES: Record<FitTier, string> = {
  "Strong Fit": "border-[#2E6F9E]/35 bg-[#DCEBF5] text-[#0B2545]",
  "Good Fit": "border-[#0B2545]/18 bg-white text-[#0B2545]",
  "Stretch / Adjacent Fit": "border-amber-200 bg-amber-50 text-amber-900",
};

function normalizeLocalSkill(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function RoleMatchPanel({
  savedSlugs,
  startSignal = 0,
  onExploreSlug,
  onToggleSave,
  onTryInSimulatorSlug,
}: RoleMatchPanelProps) {
  const { user, authStatus, profile } = useCareerStore();
  const isAuthenticated = authStatus === "authenticated" && Boolean(user);
  const submitLockRef = useRef(false);
  const lastStartSignalRef = useRef(startSignal);

  const [step, setStep] = useState<MatchStep>("discover");
  const [inputMethod, setInputMethod] = useState<InputMethod>("skills");

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [experienceLevel, setExperienceLevel] = useState<CandidateExperienceLevel>("unknown");
  const [yearsText, setYearsText] = useState("");
  const [education, setEducation] = useState("");
  const [interestsText, setInterestsText] = useState("");
  const [preferredWorkMode, setPreferredWorkMode] = useState<CareerWorkMode | "any">("any");
  const [preferredLocation, setPreferredLocation] = useState("");

  // Resume upload state (ephemeral, never persisted)
  const [resumeFileMeta, setResumeFileMeta] = useState<ResumeUploadPayload | null>(null);
  const [resumeConsent, setResumeConsent] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchResponse, setMatchResponse] = useState<RoleMatchResponse | null>(null);
  const [guestSavePrompt, setGuestSavePrompt] = useState(false);
  const [busySimSlug, setBusySimSlug] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void careersApi.getSkillSuggestions().then((res) => {
      if (active && res.ok) {
        setSuggestions(res.data.skills);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Respond when the hero "Map my career path" button is clicked
  useEffect(() => {
    if (startSignal === lastStartSignalRef.current) return;
    lastStartSignalRef.current = startSignal;

    if (isAuthenticated && profile.skills.length > 0 && skills.length === 0) {
      setSkills(profile.skills);
      if (profile.education && !education) setEducation(profile.education);
      if (profile.interests.length > 0 && !interestsText) {
        setInterestsText(profile.interests.join(", "));
      }
      setStep("confirm");
      return;
    }

    setStep((prev) => (prev === "discover" ? "input" : prev));
  }, [startSignal, isAuthenticated, profile, skills.length, education, interestsText]);

  const addSkill = (raw: string) => {
    const cleaned = normalizeLocalSkill(raw);
    if (!cleaned) return;
    const lower = cleaned.toLowerCase();
    setSkills((prev) =>
      prev.some((s) => s.toLowerCase() === lower) ? prev : [...prev, cleaned],
    );
    setSkillDraft("");
  };

  const removeSkill = (target: string) => {
    const lower = target.toLowerCase();
    setSkills((prev) => prev.filter((s) => s.toLowerCase() !== lower));
  };

  const handleResumeChange = (event: ChangeEvent<HTMLInputElement>) => {
    setResumeError(null);
    setResumeFileMeta(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lowerName.endsWith(ext))) {
      setResumeError("Only PDF and DOCX files are supported.");
      return;
    }
    if (file.size === 0) {
      setResumeError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setResumeError("Resume file must be 5 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : "";
      setResumeFileMeta({
        fileName: file.name,
        mimeType:
          file.type ||
          (lowerName.endsWith(".pdf")
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        sizeBytes: file.size,
        base64Content: base64,
        externalConsent: resumeConsent,
      });
    };
    reader.onerror = () => {
      setResumeError("Could not read the selected file. Please try again or enter skills manually.");
    };
    reader.readAsDataURL(file);
  };

  const buildPayload = (overrideSkills?: string[]) => {
    const trimmedYears = yearsText.trim();
    const parsedYears =
      trimmedYears !== "" && !Number.isNaN(Number(trimmedYears))
        ? Math.max(0, Math.min(40, Number(trimmedYears)))
        : null;
    const interests = interestsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      skills: overrideSkills ?? skills,
      description: description.trim() || undefined,
      experienceLevel,
      yearsExperience: parsedYears,
      education: education.trim() || undefined,
      interests: interests.length > 0 ? interests : undefined,
      preferredWorkMode,
      preferredLocation: preferredLocation.trim() || undefined,
    };
  };

  const executeMatch = async (mode: "initial" | "refine", overrideSkills?: string[]) => {
    if (submitLockRef.current) return;
    if (mode === "initial" && resumeFileMeta && !resumeConsent) {
      setResumeError("Please confirm consent before processing your resume.");
      return;
    }

    submitLockRef.current = true;
    setMatching(true);
    setMatchError(null);

    try {
      const basePayload = buildPayload(overrideSkills);
      const result =
        mode === "refine"
          ? await careersApi.refineRoleMatch(basePayload)
          : await careersApi.runRoleMatch({
              ...basePayload,
              resumeUpload:
                resumeFileMeta && resumeConsent
                  ? { ...resumeFileMeta, externalConsent: true }
                  : undefined,
            });

      if (!result.ok) {
        setMatchError(result.message);
        return;
      }

      setMatchResponse(result.data);
      setSkills(result.data.candidateProfile.skills);
      setStep("results");
    } finally {
      submitLockRef.current = false;
      setMatching(false);
    }
  };

  const handleSkillRemoveOnResults = async (skill: string) => {
    const nextSkills = skills.filter((s) => s.toLowerCase() !== skill.toLowerCase());
    setSkills(nextSkills);
    await executeMatch("refine", nextSkills);
  };

  const handleSaveClick = async (role: RoleMatchResultItem) => {
    if (!isAuthenticated) {
      setGuestSavePrompt(true);
      return;
    }
    const isSaved = savedSlugs.includes(role.slug);
    await onToggleSave(role.slug, !isSaved);
  };

  const handleSimulatorClick = async (slug: string) => {
    if (!isAuthenticated) {
      setGuestSavePrompt(true);
      return;
    }
    setBusySimSlug(slug);
    try {
      await onTryInSimulatorSlug(slug);
    } finally {
      setBusySimSlug(null);
    }
  };

  const filteredSuggestions = suggestions
    .filter((s) => !skills.some((existing) => existing.toLowerCase() === s.toLowerCase()))
    .filter((s) =>
      skillDraft.trim() ? s.toLowerCase().includes(skillDraft.trim().toLowerCase()) : true,
    )
    .slice(0, 8);

  const stepIndex = ["discover", "input", "confirm", "results"].indexOf(step);

  return (
    <section aria-label="Role Match" className="space-y-6">
      {/* Visible step progress indicator */}
      {step !== "discover" && (
        <ol className="flex flex-wrap items-center gap-2 text-xs text-[#45515E]">
          {[
            { id: "discover", label: "1. Start" },
            { id: "input", label: "2. Input" },
            { id: "confirm", label: "3. Confirm profile" },
            { id: "results", label: "4. Matches" },
          ].map((item, idx) => (
            <li
              key={item.id}
              className={`rounded-full px-3 py-1 font-medium ${
                idx === stepIndex
                  ? "bg-[#0B2545] text-[#FAF6F0]"
                  : idx < stepIndex
                    ? "bg-[#DCEBF5] text-[#0B2545]"
                    : "bg-white/70 text-[#5A6470]"
              }`}
            >
              {item.label}
            </li>
          ))}
        </ol>
      )}

      {/* Step 1: Discover */}
      {step === "discover" && (
        <div className="rounded-3xl border border-[#2E6F9E]/28 bg-gradient-to-br from-white/95 via-[#F4F9FD]/90 to-[#DCEBF5]/55 p-6 shadow-xs sm:p-8">
          <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Role Match</span>
          </p>
          <h2
            className="mt-2 max-w-2xl text-2xl font-medium tracking-tight text-[#0B2545] sm:text-3xl"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Discover careers that fit the way you think, build and work.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3D4A57]">
            Explore career paths using your skills, experience and interests—not just job titles.
            No account is required to try Role Match.
          </p>
          <button
            type="button"
            onClick={() => setStep("input")}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-3 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
          >
            <span>Find My Career Match</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Step 2: Choose input method */}
      {step === "input" && (
        <div className="careeros-glass-card space-y-6 rounded-3xl p-5 sm:p-8">
          <div>
            <h2 className="text-xl font-semibold text-[#0B2545]">
              How would you like to share your background?
            </h2>
            <p className="mt-1 text-sm text-[#45515E]">
              You can combine methods—we will let you review and edit everything before matching.
            </p>
          </div>

          <div role="tablist" aria-label="Input methods" className="flex flex-wrap gap-2">
            {(
              [
                { id: "skills", label: "Enter Skills", icon: Plus },
                { id: "describe", label: "Describe Yourself", icon: FileText },
                { id: "resume", label: "Upload Resume", icon: Upload },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = inputMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setInputMethod(opt.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
                    active
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "border border-[#0B2545]/12 bg-white/85 text-[#45515E] hover:text-[#0B2545]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {inputMethod === "skills" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <label htmlFor="rm-skill-input" className="sr-only">
                  Add a skill
                </label>
                <input
                  id="rm-skill-input"
                  type="text"
                  value={skillDraft}
                  onChange={(e) => setSkillDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill(skillDraft);
                    }
                  }}
                  placeholder="Type a skill (e.g. React, SQL, Triage) and press Enter"
                  className="min-w-0 flex-1 rounded-full border border-[#0B2545]/15 bg-white/90 px-4 py-2.5 text-sm focus:border-[#2E6F9E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addSkill(skillDraft)}
                  className="rounded-full bg-[#0B2545] px-4 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  Add
                </button>
              </div>

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-2" aria-label="Selected skills">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6F9E]/30 bg-[#DCEBF5] px-3 py-1 text-xs font-medium text-[#0B2545]"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${skill}`}
                        onClick={() => removeSkill(skill)}
                        className="rounded-full hover:bg-[#0B2545]/10"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {filteredSuggestions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold tracking-wide text-[#5A6470] uppercase">
                    Suggested from active roles
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {filteredSuggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSkill(s)}
                        className="rounded-full border border-[#0B2545]/12 bg-white/80 px-3 py-1 text-xs text-[#3D4A57] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {inputMethod === "describe" && (
            <div className="space-y-2">
              <label htmlFor="rm-description" className="block text-xs font-semibold text-[#0B2545]">
                Tell us about your background, projects, education, and interests
              </label>
              <textarea
                id="rm-description"
                rows={5}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Example: Final-year student who built a REST API with Node.js and MongoDB and enjoys solving user-facing bugs."
                className="w-full rounded-2xl border border-[#0B2545]/15 bg-white/90 p-4 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
              <p className="text-right text-[11px] text-[#5A6470]">
                {description.length} / 2000 characters
              </p>
            </div>
          )}

          {inputMethod === "resume" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/40 p-4 text-xs leading-relaxed text-[#0B2545]">
                <p className="font-semibold">Privacy &amp; external AI processing notice</p>
                <p className="mt-1">
                  CareerOS never saves your original resume or extracted resume text. If a file
                  must be parsed using Sarvam Document AI, Sarvam&apos;s published documentation
                  currently specifies an eight-day retention window. You can always skip uploading
                  and enter your skills manually.
                </p>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#0B2545]/25 bg-white/75 p-6 text-center hover:border-[#2E6F9E]">
                <Upload className="h-6 w-6 text-[#2E6F9E]" aria-hidden="true" />
                <span className="mt-2 text-sm font-semibold text-[#0B2545]">
                  Choose PDF or DOCX (max 5 MB)
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleResumeChange}
                  className="sr-only"
                />
                {resumeFileMeta && (
                  <span className="mt-2 text-xs text-[#2E6F9E]">
                    Selected: {resumeFileMeta.fileName} ({Math.ceil(resumeFileMeta.sizeBytes / 1024)} KB)
                  </span>
                )}
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#3D4A57]">
                <input
                  type="checkbox"
                  checked={resumeConsent}
                  onChange={(e) => {
                    setResumeConsent(e.target.checked);
                    if (e.target.checked) setResumeError(null);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[#0B2545]"
                />
                <span>
                  I understand this file may be processed by Sarvam Document AI under its published
                  retention policy, and I consent to proceed.
                </span>
              </label>

              {resumeFileMeta && (
                <p className="text-[11px] text-[#45515E]">
                  File validation runs on submit. Automated PDF/DOCX text extraction via Sarvam
                  Document AI is not yet connected to this button—review or enter your skills on
                  the next screen.
                </p>
              )}

              {resumeError && (
                <p role="alert" className="text-xs text-red-700">
                  {resumeError}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/10 pt-4">
            <button
              type="button"
              onClick={() => setStep("discover")}
              className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep("confirm")}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
            >
              <span>Review profile</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Confirm Candidate Profile */}
      {step === "confirm" && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void executeMatch("initial");
          }}
          className="careeros-glass-card space-y-5 rounded-3xl p-5 sm:p-8"
        >
          <div>
            <h2 className="text-xl font-semibold text-[#0B2545]">Confirm your candidate profile</h2>
            <p className="mt-1 text-sm text-[#45515E]">
              Edit your skills or preferences before matching. Unknown experience is never treated
              as zero years.
            </p>
          </div>

          {/* Editable skills */}
          <div className="space-y-2.5">
            <label htmlFor="confirm-skill-input" className="block text-xs font-semibold text-[#0B2545]">
              Confirmed skills
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="confirm-skill-input"
                type="text"
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill(skillDraft);
                  }
                }}
                placeholder="Add another skill"
                className="min-w-0 flex-1 rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addSkill(skillDraft)}
                className="rounded-xl border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545]"
              >
                Add
              </button>
            </div>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-full bg-[#DCEBF5] px-3 py-1 text-xs font-medium text-[#0B2545]"
                  >
                    {skill}
                    <button
                      type="button"
                      aria-label={`Remove ${skill}`}
                      onClick={() => removeSkill(skill)}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rm-exp-level" className="block text-xs font-semibold text-[#0B2545]">
                Experience level
              </label>
              <select
                id="rm-exp-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as CandidateExperienceLevel)}
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              >
                <option value="unknown">Not sure / prefer not to say</option>
                <option value="beginner">Student / Beginner</option>
                <option value="entry">Entry level</option>
                <option value="mid">Mid level</option>
                <option value="senior">Senior level</option>
              </select>
            </div>

            <div>
              <label htmlFor="rm-years" className="block text-xs font-semibold text-[#0B2545]">
                Years of experience (optional)
              </label>
              <input
                id="rm-years"
                type="number"
                min={0}
                max={40}
                step="0.5"
                value={yearsText}
                onChange={(e) => setYearsText(e.target.value)}
                placeholder="Leave blank if unknown"
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rm-education" className="block text-xs font-semibold text-[#0B2545]">
                Education / background
              </label>
              <input
                id="rm-education"
                type="text"
                maxLength={200}
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="e.g. B.Tech Computer Science"
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rm-interests" className="block text-xs font-semibold text-[#0B2545]">
                Interests (comma-separated)
              </label>
              <input
                id="rm-interests"
                type="text"
                value={interestsText}
                onChange={(e) => setInterestsText(e.target.value)}
                placeholder="e.g. Frontend, Healthcare, Design"
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rm-work-mode" className="block text-xs font-semibold text-[#0B2545]">
                Preferred work mode
              </label>
              <select
                id="rm-work-mode"
                value={preferredWorkMode}
                onChange={(e) => setPreferredWorkMode(e.target.value as CareerWorkMode | "any")}
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              >
                <option value="any">Any work mode</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>

            <div>
              <label htmlFor="rm-location" className="block text-xs font-semibold text-[#0B2545]">
                Preferred location (optional)
              </label>
              <input
                id="rm-location"
                type="text"
                maxLength={120}
                value={preferredLocation}
                onChange={(e) => setPreferredLocation(e.target.value)}
                placeholder="e.g. Bengaluru, Remote"
                className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
              />
            </div>
          </div>

          {matchError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800"
            >
              <span>{matchError}</span>
              <button
                type="button"
                onClick={() => void executeMatch("initial")}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2545]/10 pt-4">
            <button
              type="button"
              onClick={() => setStep("input")}
              className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545]"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={matching}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
            >
              {matching && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{matching ? "Matching roles…" : "Find Matching Careers"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Step 5: Ranked Results */}
      {step === "results" && matchResponse && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[#0B2545]">Your ranked career matches</h2>
              <p className="text-xs text-[#45515E]">
                Click any skill chip below to remove it and recalculate matches instantly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep("confirm")}
              className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
            >
              Edit profile
            </button>
          </div>

          {skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Active skills filter">
              {skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  disabled={matching}
                  onClick={() => void handleSkillRemoveOnResults(skill)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#2E6F9E]/25 bg-[#DCEBF5]/75 px-3 py-1 text-xs font-medium text-[#0B2545] hover:bg-[#DCEBF5]"
                >
                  <span>{skill}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {matchResponse.notice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 px-4 py-3 text-xs text-[#0B2545]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" aria-hidden="true" />
              <span>{matchResponse.notice}</span>
            </div>
          )}

          {guestSavePrompt && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2E6F9E]/25 bg-white px-4 py-3 text-xs text-[#0B2545]"
            >
              <span>Sign in to save careers and revisit your recommendations anytime.</span>
              <Link
                to="/auth?mode=signin"
                className="rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Sign in
              </Link>
            </div>
          )}

          {(() => {
            const strong =
              matchResponse.categories?.strongMatches ??
              matchResponse.results.filter((r) => r.fitTier === "Strong Fit");
            const transitions =
              matchResponse.categories?.transitionOpportunities ??
              matchResponse.results.filter((r) => r.fitTier === "Good Fit");
            const exploratory =
              matchResponse.categories?.exploratoryCareers ??
              matchResponse.results.filter((r) => r.fitTier === "Stretch / Adjacent Fit");

            const sections = [
              {
                key: "strong",
                title: "Strong Career Matches",
                subtitle: "Supported by your demonstrated skills and compatible experience.",
                items: strong,
              },
              {
                key: "transition",
                title: "Career Transition Opportunities",
                subtitle: "Transferable skills bridge part of the path; build the listed gaps next.",
                items: transitions,
              },
              {
                key: "exploratory",
                title: "Exploratory Careers",
                subtitle: "Aligned with your interests, with limited demonstrated evidence yet.",
                items: exploratory,
              },
            ].filter((section) => section.items.length > 0);

            const renderRoleCard = (role: RoleMatchResultItem) => {
              const isSaved = savedSlugs.includes(role.slug);
              const evidenceBySkill = new Map(
                (role.skillEvidenceUsed ?? []).map((e) => [e.skill.toLowerCase(), e.source]),
              );
              return (
                <article
                  key={role.slug}
                  className="careeros-glass-card flex h-full flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${FIT_BADGE_STYLES[role.fitTier]}`}
                      >
                        {role.fitTier}
                      </span>
                      <span className="text-[11px] text-[#45515E]">{role.industry}</span>
                    </div>

                    <h4 className="mt-3 text-lg font-semibold text-[#0B2545]">{role.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#3D4A57]">
                      {role.oneLineReason}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5A6470]">{role.experienceNote}</p>

                    <div className="mt-4 grid gap-3 border-t border-[#0B2545]/8 pt-3 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#0B2545]">Skills You Bring</p>
                        {role.skillsYouBring.length > 0 ? (
                          <ul className="mt-1 space-y-1 text-xs text-[#1E242B]">
                            {role.skillsYouBring.map((s) => {
                              const source = evidenceBySkill.get(s.toLowerCase());
                              return (
                                <li key={s} className="flex flex-wrap items-center gap-1.5">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0 text-[#2E6F9E]"
                                    aria-hidden="true"
                                  />
                                  <span>{s}</span>
                                  {source && (
                                    <span className="rounded bg-[#DCEBF5]/80 px-1.5 py-0.5 text-[10px] font-medium text-[#0B2545]">
                                      {EVIDENCE_LABELS[source]}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="mt-1 text-xs text-[#5A6470]">None demonstrated yet</p>
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold text-[#0B2545]">Important Gap</p>
                        {role.importantGaps.length > 0 ? (
                          <ul className="mt-1 space-y-1 text-xs text-[#45515E]">
                            {role.importantGaps.map((s) => (
                              <li key={s}>• {s}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-xs text-[#5A6470]">No critical gaps listed</p>
                        )}
                      </div>
                    </div>

                    {(role.transferableSkills.length > 0 || role.skillsToGrowInto.length > 0) && (
                      <div className="mt-3 grid gap-3 border-t border-[#0B2545]/8 pt-3 sm:grid-cols-2">
                        {role.transferableSkills.length > 0 && (
                          <div>
                            <p className="text-[11px] font-semibold text-[#0B2545]">
                              Transferable Skills
                            </p>
                            <ul className="mt-1 space-y-1 text-xs text-[#3D4A57]">
                              {role.transferableSkills.map((t) => (
                                <li key={`${t.targetSkill}-${t.viaCandidateSkill}`}>
                                  {t.viaCandidateSkill} → {t.targetSkill}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {role.skillsToGrowInto.length > 0 && (
                          <div>
                            <p className="text-[11px] font-semibold text-[#0B2545]">
                              Skills You&apos;ll Grow Into
                            </p>
                            <ul className="mt-1 space-y-1 text-xs text-[#45515E]">
                              {role.skillsToGrowInto.map((s) => (
                                <li key={s}>• {s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {role.nextStepHint && (
                      <p className="mt-3 border-t border-[#0B2545]/8 pt-2.5 text-[11px] text-[#2E6F9E]">
                        <span className="font-semibold">Next step:</span> {role.nextStepHint}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#0B2545]/8 pt-3">
                    <button
                      type="button"
                      onClick={() => onExploreSlug(role.slug)}
                      className="rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
                    >
                      Explore This Career
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveClick(role)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                        isSaved
                          ? "border-[#2E6F9E]/40 bg-[#DCEBF5] text-[#0B2545]"
                          : "border-[#0B2545]/15 bg-white text-[#0B2545]"
                      }`}
                    >
                      <Bookmark className={`h-3 w-3 ${isSaved ? "fill-current" : ""}`} />
                      <span>{isSaved ? "Saved" : "Save Career"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busySimSlug === role.slug}
                      onClick={() => void handleSimulatorClick(role.slug)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
                    >
                      <span>{busySimSlug === role.slug ? "Opening…" : "Try in Job Simulator"}</span>
                    </button>
                  </div>
                </article>
              );
            };

            return (
              <div className="space-y-7">
                {sections.map((section) => (
                  <div key={section.key} className="space-y-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#0B2545]">{section.title}</h3>
                      <p className="text-xs text-[#45515E]">{section.subtitle}</p>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {section.items.map(renderRoleCard)}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
    </section>
  );
}

