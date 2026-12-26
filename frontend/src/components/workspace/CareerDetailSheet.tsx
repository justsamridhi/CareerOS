import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  careersApi,
  type CareerAnalysisResponse,
  type CareerExperienceLevel,
  type CareerRoleDto,
  type LearningResourceType,
  type UserLearningResourceDto,
} from "../../services/careersApi";
import { jobsApi, type JobPostingDto } from "../../services/jobsApi";
import { EasyApplyModal } from "./EasyApplyModal";

interface CareerDetailSheetProps {
  career: CareerRoleDto;
  isSavedInitial: boolean;
  savingSimulator: boolean;
  simulatorError: string | null;
  onClose: () => void;
  onToggleSave: (slug: string, nextSaved: boolean) => Promise<boolean>;
  onTryInSimulator: (career: CareerRoleDto) => Promise<void>;
}

type DetailTab = "overview" | "opportunities" | "skills" | "learning" | "day";

const EXPERIENCE_LABELS: Record<CareerExperienceLevel, string> = {
  entry: "Entry level",
  mid: "Mid level",
  senior: "Senior level",
  all: "All levels",
};

const RESOURCE_TYPE_LABELS: Record<LearningResourceType, string> = {
  course: "Course",
  docs: "Documentation",
  project: "Project",
  mentor: "Mentor",
  gig: "Gig / freelance",
  other: "Other",
};

export function CareerDetailSheet({
  career,
  isSavedInitial,
  savingSimulator,
  simulatorError,
  onClose,
  onToggleSave,
  onTryInSimulator,
}: CareerDetailSheetProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [analysis, setAnalysis] = useState<CareerAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(isSavedInitial);
  const [saveBusy, setSaveBusy] = useState(false);

  const [resources, setResources] = useState<UserLearningResourceDto[]>([]);
  const [liveJobs, setLiveJobs] = useState<JobPostingDto[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [applyJob, setApplyJob] = useState<JobPostingDto | null>(null);
  const [selectedSkill, setSelectedSkill] = useState("");
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [resourceType, setResourceType] = useState<LearningResourceType>("course");
  const [resourceError, setResourceError] = useState<string | null>(null);
  const [addingResource, setAddingResource] = useState(false);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await careersApi.getAnalysis(career.slug);
    if (result.ok) {
      setAnalysis(result.data);
      setIsSaved(result.data.isSaved);
      setResources(result.data.resources);
      const firstMissing = result.data.skillMatch.toBuildSkills[0] ?? career.requiredSkills[0] ?? "";
      setSelectedSkill((prev) => prev || firstMissing);
    } else if (result.status !== 401) {
      setError(result.message);
    }
    setLoading(false);
  }, [career.slug, career.requiredSkills]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  useEffect(() => {
    let active = true;
    setJobsLoading(true);
    setJobsError(null);
    void jobsApi.getForCareer(career.slug).then((res) => {
      if (!active) return;
      if (res.ok) {
        setLiveJobs(res.data.jobs);
      } else {
        setJobsError(res.message);
      }
      setJobsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [career.slug]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSaveClick = async () => {
    if (saveBusy) return;
    setSaveBusy(true);
    try {
      const next = !isSaved;
      const savedOk = await onToggleSave(career.slug, next);
      if (savedOk) {
        setIsSaved(next);
      }
    } finally {
      setSaveBusy(false);
    }
  };

  const handleAddResource = async (event: FormEvent) => {
    event.preventDefault();
    setResourceError(null);

    if (!selectedSkill.trim() || !resourceTitle.trim() || !resourceUrl.trim()) {
      setResourceError("Select a skill and enter both a title and an https:// link.");
      return;
    }
    if (!resourceUrl.trim().startsWith("https://")) {
      setResourceError("Resource URL must start with https://");
      return;
    }

    setAddingResource(true);
    const result = await careersApi.addResource(career.slug, {
      skill: selectedSkill.trim(),
      title: resourceTitle.trim(),
      url: resourceUrl.trim(),
      resourceType,
    });
    setAddingResource(false);

    if (!result.ok) {
      setResourceError(result.message);
      return;
    }

    setResources((prev) => [result.data.resource, ...prev]);
    setResourceTitle("");
    setResourceUrl("");
  };

  const handleToggleResource = async (resource: UserLearningResourceDto) => {
    setResourceError(null);
    const result = await careersApi.toggleResource(resource.id, !resource.completed);
    if (result.ok) {
      setResources((prev) =>
        prev.map((item) => (item.id === resource.id ? result.data.resource : item)),
      );
    } else {
      setResourceError(result.message);
    }
  };

  const handleDeleteResource = async (id: string) => {
    setResourceError(null);
    const result = await careersApi.deleteResource(id);
    if (result.ok) {
      setResources((prev) => prev.filter((item) => item.id !== id));
    } else {
      setResourceError(result.message);
    }
  };

  const detail = analysis?.career ?? career;
  const skillMatch = analysis?.skillMatch ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="career-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/38 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#2E6F9E]/25 bg-[#FAF6F0] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#0B2545]/10 bg-white/70 px-5 pt-5 pb-0 sm:px-7 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {detail.industry} · {EXPERIENCE_LABELS[detail.experienceLevel]}
              </p>
              <h2
                id="career-detail-title"
                className="mt-1 break-words text-2xl font-medium tracking-tight text-[#0B2545] sm:text-3xl"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {detail.title}
              </h2>
            </div>

            <button
              type="button"
              aria-label="Close career details"
              onClick={onClose}
              className="shrink-0 rounded-full p-2 text-[#5A6470] hover:bg-[#0B2545]/8 hover:text-[#0B2545] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Folder-style detail tabs — horizontally scrollable on small mobile widths */}
          <div
            role="tablist"
            aria-label="Career detail sections"
            className="mt-5 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
          >
            {(
              [
                { id: "overview", label: "Overview & Reality" },
                { id: "opportunities", label: `Live Opportunities (${liveJobs.length})` },
                { id: "skills", label: "Skill Gap" },
                { id: "learning", label: "Learning Links" },
                { id: "day", label: "Day in the Life" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-t-xl border-x border-t px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                    active
                      ? "-mb-px border-[#0B2545]/12 bg-[#FAF6F0] text-[#0B2545]"
                      : "border-transparent bg-transparent text-[#45515E] hover:text-[#0B2545]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {loading && (
            <p role="status" className="mb-4 text-xs text-[#45515E]">
              Loading skill comparison and saved resources…
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadAnalysis()}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}

          {activeTab === "overview" && (
            <div className="space-y-5">
              <p className="text-sm leading-relaxed text-[#3D4A57]">{detail.description}</p>

              <div className="grid gap-5 border-t border-[#0B2545]/10 pt-5 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Typical responsibilities
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[#3D4A57]">
                    {detail.responsibilities.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Core competencies
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[#3D4A57]">
                    {detail.competencies.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid gap-4 rounded-2xl border border-[#0B2545]/10 bg-white/80 p-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-[#0B2545]">Work environment</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#45515E]">
                    {detail.workEnvironment}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#0B2545]">Related roles</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#45515E]">
                    {detail.typicalRoles.join(", ")}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/65 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Compensation &amp; market data
                  </h3>
                  <span className="rounded-full border border-[#0B2545]/12 bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-medium text-[#45515E]">
                    Not yet verified
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#45515E]">
                  No verified compensation range is available for this role yet. CareerOS only
                  displays salary data backed by traceable sources.
                </p>
              </div>

              <p className="text-[11px] text-[#5A6470]">
                Source: Curated CareerOS catalogue data.
              </p>
            </div>
          )}

          {activeTab === "opportunities" && (
            <div className="space-y-4">
              {jobsLoading && (
                <p role="status" className="text-sm text-[#45515E]">
                  Loading live job descriptions…
                </p>
              )}
              {!jobsLoading && jobsError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-800"
                >
                  {jobsError}
                </div>
              )}
              {!jobsLoading && !jobsError && liveJobs.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/65 p-6 text-center">
                  <p className="text-sm font-semibold text-[#0B2545]">
                    No live job description found.
                  </p>
                  <p className="mt-1 text-xs text-[#45515E]">
                    You can still explore this career and practise skills in Job Simulator while no
                    current posting is linked from our configured boards.
                  </p>
                </div>
              )}
              {!jobsLoading && liveJobs.length > 0 && (
                <div className="space-y-3">
                  {liveJobs.map((job) => {
                    const isExpanded = expandedJobId === job.id;
                    return (
                      <article
                        key={job.id}
                        className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-[#0B2545]">{job.title}</h3>
                            <p className="text-xs text-[#45515E]">
                              {job.companyName}
                              {job.location ? ` · ${job.location}` : ""}
                              {job.workMode !== "not_stated" ? ` · ${job.workMode}` : ""}
                            </p>
                            <p className="mt-1 text-[11px] text-[#5A6470]">
                              Fetched {new Date(job.fetchedAt).toLocaleDateString()} · Source:{" "}
                              {job.provider}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setApplyJob(job)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0B2545] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                            >
                              <span>Prepare to Apply</span>
                            </button>
                            <a
                              href={job.originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
                            >
                              <span>Original</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>

                        {job.extractedSkills.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {job.extractedSkills.map((skill) => (
                              <span
                                key={skill}
                                className="rounded-full bg-[#DCEBF5]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#0B2545]"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedJobId(isExpanded ? null : job.id)}
                          className="mt-3 text-xs font-semibold text-[#2E6F9E] hover:underline"
                        >
                          {isExpanded ? "Hide original job description" : "View job description"}
                        </button>

                        {isExpanded && (
                          <div className="mt-3 max-h-72 overflow-y-auto rounded-xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-3.5 text-xs leading-relaxed whitespace-pre-wrap text-[#1E242B]">
                            {job.descriptionText || "No live job description found."}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "skills" && (
            <div className="space-y-5">
              {skillMatch ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0B2545]">
                        {skillMatch.matchedCount} of {skillMatch.totalSkills} required skills
                        matched
                      </p>
                      <p className="mt-0.5 text-xs text-[#3D4A57]">
                        Direct match against the skills listed in your saved profile. This is not
                        a hiring probability.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4">
                      <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        Skills you already have
                      </h3>
                      {skillMatch.youListSkills.length > 0 ? (
                        <ul className="mt-3 space-y-2 text-sm text-[#1E242B]">
                          {skillMatch.youListSkills.map((skill) => (
                            <li key={skill} className="flex items-start gap-2">
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]"
                                aria-hidden="true"
                              />
                              <span>{skill}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2.5 text-xs text-[#5A6470]">
                          None of the required skills match your saved profile yet. Update your
                          skills in Profile setup to refine this comparison.
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#0B2545]/12 bg-white/85 p-4">
                      <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        Skills to build
                      </h3>
                      {skillMatch.toBuildSkills.length > 0 ? (
                        <ul className="mt-3 space-y-2 text-sm text-[#3D4A57]">
                          {skillMatch.toBuildSkills.map((skill) => (
                            <li key={skill} className="flex items-start justify-between gap-2">
                              <span>• {skill}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSkill(skill);
                                  setActiveTab("learning");
                                }}
                                className="shrink-0 text-[11px] font-semibold text-[#2E6F9E] hover:underline"
                              >
                                Find Resources
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2.5 text-xs text-[#45515E]">
                          All listed catalogue skills are present in your saved profile.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#45515E]">
                    Required skills listed in the curated CareerOS catalogue:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detail.requiredSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-[#2E6F9E]/20 bg-[#DCEBF5]/75 px-3 py-1 text-xs font-medium text-[#0B2545]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "learning" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/65 p-4 text-xs text-[#45515E]">
                No verified external course, mentor, or gig links have been added to this role yet.
                You can attach your own <code className="font-mono">https://</code> resources below
                to track progress per skill.
              </div>

              <form
                onSubmit={(e) => void handleAddResource(e)}
                className="space-y-3 rounded-2xl border border-[#0B2545]/12 bg-white/85 p-4"
              >
                <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                  Add your own learning resource
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="res-skill" className="block text-[11px] font-semibold text-[#0B2545]">
                      Skill
                    </label>
                    <select
                      id="res-skill"
                      value={selectedSkill}
                      onChange={(e) => setSelectedSkill(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                    >
                      {(skillMatch?.toBuildSkills.length
                        ? skillMatch.toBuildSkills
                        : detail.requiredSkills
                      ).map((skill) => (
                        <option key={skill} value={skill}>
                          {skill}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="res-type" className="block text-[11px] font-semibold text-[#0B2545]">
                      Type
                    </label>
                    <select
                      id="res-type"
                      value={resourceType}
                      onChange={(e) => setResourceType(e.target.value as LearningResourceType)}
                      className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                    >
                      {Object.entries(RESOURCE_TYPE_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="res-title" className="block text-[11px] font-semibold text-[#0B2545]">
                      Title
                    </label>
                    <input
                      id="res-title"
                      type="text"
                      value={resourceTitle}
                      onChange={(e) => setResourceTitle(e.target.value)}
                      placeholder="e.g. Official TypeScript Handbook"
                      className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="res-url" className="block text-[11px] font-semibold text-[#0B2545]">
                      URL (https://)
                    </label>
                    <input
                      id="res-url"
                      type="url"
                      value={resourceUrl}
                      onChange={(e) => setResourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                    />
                  </div>
                </div>

                {resourceError && (
                  <p role="alert" className="text-xs text-red-700">
                    {resourceError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={addingResource}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
                >
                  {addingResource ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>{addingResource ? "Adding…" : "Save resource"}</span>
                </button>
              </form>

              {resources.length > 0 && (
                <div className="space-y-4">
                  {Array.from(
                    resources.reduce((map, res) => {
                      const group = map.get(res.skill) ?? [];
                      group.push(res);
                      map.set(res.skill, group);
                      return map;
                    }, new Map<string, UserLearningResourceDto[]>()),
                  ).map(([skillName, items]) => (
                    <div key={skillName} className="space-y-2">
                      <h4 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        {skillName}
                      </h4>
                      <ul className="space-y-2">
                        {items.map((res) => (
                          <li
                            key={res.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-white/85 px-4 py-3"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={res.completed}
                                onChange={() => void handleToggleResource(res)}
                                aria-label={`Mark ${res.title} as complete`}
                                className="mt-1 h-4 w-4 accent-[#0B2545]"
                              />
                              <div className="min-w-0">
                                <a
                                  href={res.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`inline-flex items-center gap-1 text-sm font-semibold text-[#0B2545] hover:text-[#2E6F9E] ${
                                    res.completed ? "line-through opacity-70" : ""
                                  }`}
                                >
                                  <span className="break-words">{res.title}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                                <p className="text-[11px] text-[#5A6470]">
                                  {RESOURCE_TYPE_LABELS[res.resourceType]} · Added by you
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`Delete ${res.title}`}
                              onClick={() => void handleDeleteResource(res.id)}
                              className="rounded-full p-1.5 text-[#5A6470] hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "day" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-5">
                <p className="text-[11px] font-semibold tracking-wide text-[#2E6F9E] uppercase">
                  Illustrative workday snapshot
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#3D4A57]">{detail.dayInLife}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4">
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Core work activities
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-[#3D4A57]">
                    {detail.responsibilities.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4">
                  <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                    Skills &amp; collaboration used
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-[#3D4A57]">
                    {detail.competencies.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-[#0B2545]/8 pt-2 text-[11px] text-[#5A6470]">
                    Work environment: {detail.workEnvironment}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#45515E]">
                Illustrative overview from curated CareerOS catalogue data. Schedules vary by team
                and employer. Ready to practise? Select{" "}
                <span className="font-semibold text-[#0B2545]">Try in Job Simulator</span> below.
              </p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t border-[#0B2545]/10 bg-white/75 px-5 py-4 sm:px-7">
          {simulatorError && (
            <p role="alert" className="mb-3 text-xs text-red-700">
              {simulatorError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={saveBusy}
              onClick={() => void handleSaveClick()}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none ${
                isSaved
                  ? "border-[#2E6F9E]/40 bg-[#DCEBF5] text-[#0B2545]"
                  : "border-[#0B2545]/15 bg-white text-[#0B2545] hover:border-[#2E6F9E]/40"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-current" : ""}`} />
              <span>{isSaved ? "Saved career" : "Save career"}</span>
            </button>

            <button
              type="button"
              disabled={savingSimulator}
              onClick={() => void onTryInSimulator(detail)}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none disabled:opacity-60"
            >
              {savingSimulator && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{savingSimulator ? "Saving…" : "Try in Job Simulator"}</span>
              {!savingSimulator && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {applyJob && <EasyApplyModal job={applyJob} onClose={() => setApplyJob(null)} />}
    </div>
  );
}

