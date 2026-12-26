import { useCallback, useEffect, useRef, useState } from "react";
import { Briefcase, ExternalLink, MapPin, RefreshCw, Search } from "lucide-react";
import {
  jobsApi,
  type JobPostingDto,
  type JobWorkMode,
  type OpportunityType,
} from "../../services/jobsApi";
import { EasyApplyModal } from "./EasyApplyModal";

const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  internship: "Internship",
  research_internship: "Research internship",
  research_assistant: "Research assistant",
  research_opportunity: "Research opportunity",
  hackathon: "Hackathon",
  fellowship: "Fellowship",
  entry_level: "Entry-level",
  graduate_program: "Graduate program",
  other: "Other",
};

const APPLY_COMPATIBLE_TYPES = new Set<OpportunityType>([
  "full_time",
  "part_time",
  "internship",
  "entry_level",
  "graduate_program",
]);

export function LiveJobsSection() {
  const requestSeqRef = useRef(0);

  const [queryInput, setQueryInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [workMode, setWorkMode] = useState<JobWorkMode | "">("");
  const [opportunityType, setOpportunityType] = useState<OpportunityType | "">("");
  const [indiaOnly, setIndiaOnly] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [jobs, setJobs] = useState<JobPostingDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [applyJob, setApplyJob] = useState<JobPostingDto | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
    }, 260);
    return () => window.clearTimeout(id);
  }, [queryInput]);

  const loadJobs = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);

    const res = await jobsApi.list({
      q: debouncedQuery || undefined,
      location: locationFilter.trim() || undefined,
      workMode: workMode || undefined,
      opportunityType: opportunityType || undefined,
      indiaOnly: indiaOnly || undefined,
      activeOnly: true,
      limit: 6,
    });

    if (seq !== requestSeqRef.current) return;

    if (res.ok) {
      setJobs(res.data.jobs);
      setTotal(res.data.pagination.total);
    } else {
      setJobs([]);
      setError(res.message);
    }
    setLoading(false);
  }, [debouncedQuery, locationFilter, workMode, opportunityType, indiaOnly]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const resetFilters = () => {
    setQueryInput("");
    setDebouncedQuery("");
    setLocationFilter("");
    setWorkMode("");
    setOpportunityType("");
    setIndiaOnly(false);
    setGeoNotice(null);
  };

  const handleUseCurrentLocation = () => {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setGeoNotice("Location access is unavailable in this browser. Enter your city manually.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        // Never persist or expose precise GPS coordinates — switch to India-wide discovery safely.
        setIndiaOnly(true);
        setGeoNotice(
          "Location confirmed. Showing India-eligible opportunities (enter a city name to narrow further; coordinates are never stored).",
        );
      },
      () => {
        setGeoNotice(
          "Location permission denied. You can still search by city, state, PIN code, or Anywhere in India.",
        );
      },
      { timeout: 8000 },
    );
  };

  const hasFilters = Boolean(
    queryInput || locationFilter || workMode || opportunityType || indiaOnly,
  );

  return (
    <section
      aria-label="Live Job Openings"
      className="space-y-4 border-t border-[#0B2545]/12 pt-8"
    >
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Live Opportunities</span>
        </p>
        <h3 className="mt-1 text-xl font-semibold tracking-tight text-[#0B2545]">
          Real opportunities from configured public boards
        </h3>
        <p className="mt-1 text-xs text-[#45515E]">
          Refreshed automatically every 12 hours when the backend is running. Original descriptions
          are rendered as safe plain text.
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A6470]"
            />
            <label htmlFor="live-jobs-search" className="sr-only">
              Search live opportunities
            </label>
            <input
              id="live-jobs-search"
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Title, company, domain, or skill…"
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 py-2 pr-4 pl-10 text-sm focus:border-[#2E6F9E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="live-jobs-type" className="sr-only">
              Filter by opportunity type
            </label>
            <select
              id="live-jobs-type"
              value={opportunityType}
              onChange={(e) => setOpportunityType(e.target.value as OpportunityType | "")}
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
            >
              <option value="">All opportunity types</option>
              <option value="full_time">Full-time</option>
              <option value="internship">Internship</option>
              <option value="research_internship">Research internship</option>
              <option value="research_assistant">Research assistant</option>
              <option value="hackathon">Hackathon</option>
              <option value="fellowship">Fellowship</option>
              <option value="entry_level">Entry-level</option>
              <option value="graduate_program">Graduate program</option>
            </select>
          </div>

          <div>
            <label htmlFor="live-jobs-location" className="sr-only">
              Filter by city, state, or PIN code
            </label>
            <input
              id="live-jobs-location"
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="City, state, or PIN (e.g. Jaipur)"
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="live-jobs-workmode" className="sr-only">
              Filter by work mode
            </label>
            <select
              id="live-jobs-workmode"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as JobWorkMode | "")}
              className="w-full rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
            >
              <option value="">All work modes</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="not_stated">Not stated</option>
            </select>
          </div>
        </div>

        {/* India-first location quick actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={indiaOnly}
            onClick={() => setIndiaOnly((prev) => !prev)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              indiaOnly
                ? "bg-[#0B2545] text-[#FAF6F0]"
                : "border border-[#0B2545]/15 bg-white/85 text-[#0B2545]"
            }`}
          >
            Anywhere in India
          </button>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#0B2545] hover:border-[#2E6F9E]/40"
          >
            <MapPin className="h-3.5 w-3.5 text-[#2E6F9E]" aria-hidden="true" />
            <span>Use my current location</span>
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#2E6F9E] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {geoNotice && (
          <p role="status" className="text-xs text-[#3D4A57]">
            {geoNotice}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadJobs()}
            className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-3 py-1 font-semibold text-red-800"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {loading && (
        <p role="status" className="text-xs text-[#45515E]">
          Loading live opportunities…
        </p>
      )}

      {!loading && !error && jobs.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#0B2545]/18 bg-white/60 p-6 text-center">
          <p className="text-sm font-semibold text-[#0B2545]">
            {hasFilters
              ? "No opportunities match your selected filters."
              : "No live opportunities are cached from configured providers yet."}
          </p>
          <p className="mt-1 text-xs text-[#45515E]">
            You can still explore any career above while provider feeds sync.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLocationFilter("");
                setIndiaOnly(true);
              }}
              className="rounded-full border border-[#2E6F9E]/30 bg-[#DCEBF5]/60 px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
            >
              Search Anywhere in India
            </button>
            <button
              type="button"
              onClick={() => setWorkMode("remote")}
              className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
            >
              Try remote opportunities
            </button>
          </div>
        </div>
      )}

      {!loading && jobs.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-[#5A6470]">
            Showing {jobs.length} of {total} active opportunit{total === 1 ? "y" : "ies"}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => {
              const isOpen = expandedId === job.id;
              const typeKey = job.opportunityType ?? "full_time";
              const canPrepareApply = APPLY_COMPATIBLE_TYPES.has(typeKey);
              return (
                <article
                  key={job.id}
                  className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#DCEBF5]/80 px-2 py-0.5 text-[10px] font-semibold text-[#0B2545]">
                          {OPPORTUNITY_TYPE_LABELS[typeKey]}
                        </span>
                        {job.verificationStatus && (
                          <span className="rounded-full border border-[#0B2545]/12 bg-white px-2 py-0.5 text-[10px] font-medium capitalize text-[#45515E]">
                            {job.verificationStatus}
                          </span>
                        )}
                      </div>
                      <h4 className="mt-2 text-sm font-semibold text-[#0B2545]">{job.title}</h4>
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
                    {canPrepareApply && (
                      <button
                        type="button"
                        onClick={() => setApplyJob(job)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0B2545] px-3 py-1 text-[11px] font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                      >
                        <span>Prepare to Apply</span>
                      </button>
                    )}
                  </div>

                  {job.extractedSkills.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {job.extractedSkills.slice(0, 6).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full bg-[#DCEBF5]/70 px-2 py-0.5 text-[11px] font-medium text-[#0B2545]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedId(isOpen ? null : job.id)}
                      className="text-xs font-semibold text-[#2E6F9E] hover:underline"
                    >
                      {isOpen ? "Hide job description" : "View job description"}
                    </button>
                    <a
                      href={job.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#45515E] hover:text-[#0B2545] hover:underline"
                    >
                      <span>Original source</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {isOpen && (
                    <div className="mt-2.5 max-h-60 overflow-y-auto rounded-xl border border-[#0B2545]/10 bg-[#FAF6F0]/75 p-3 text-xs leading-relaxed whitespace-pre-wrap text-[#1E242B]">
                      {job.descriptionText || "No live job description found."}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {applyJob && <EasyApplyModal job={applyJob} onClose={() => setApplyJob(null)} />}
    </section>
  );
}
