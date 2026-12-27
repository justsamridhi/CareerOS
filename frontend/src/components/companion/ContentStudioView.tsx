import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import {
  companionApi,
  type CompanionLanguageCapability,
  type StudioDubbingJob,
} from "../../services/companionApi";

const MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MB safe browser upload ceiling
const MAX_DURATION_SECONDS = 300; // Matches backend dubbing.model.ts max
const ACCEPTED_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/m4a",
  "audio/ogg",
]);

const STUDIO_PRESETS: ReadonlyArray<{ label: string; titleTemplate: string; hint: string }> = [
  { label: "Personal Intro", titleTemplate: "60-second personal introduction", hint: "Introduce yourself naturally across languages." },
  { label: "Project Walkthrough", titleTemplate: "Portfolio project walkthrough", hint: "Share what you built with a wider audience." },
  { label: "Interview Intro", titleTemplate: "Interview tell-me-about-yourself", hint: "Prepare localized versions of your opener." },
  { label: "Learning Summary", titleTemplate: "Concept explainer clip", hint: "Localize a short educational takeaway." },
];

const PIPELINE_STEPS = ["created", "queued", "in_progress", "completed"] as const;

function stepIndexForStatus(status: string): number {
  if (status === "completed") return 3;
  if (status === "in_progress") return 2;
  if (status === "queued") return 1;
  return 0;
}

interface ContentStudioViewProps {
  languages: CompanionLanguageCapability[];
  defaultLanguageCode: string;
}

function readMediaDuration(file: File): Promise<number | null> {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const isVideo = file.type.startsWith("video/");
    const el = document.createElement(isVideo ? "video" : "audio");
    const objectUrl = URL.createObjectURL(file);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Math.ceil(el.duration) : null;
      URL.revokeObjectURL(objectUrl);
      resolve(dur);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    el.src = objectUrl;
  });
}

function extractDownloadLinks(exportsData: unknown): Array<{ label: string; url: string }> {
  const links: Array<{ label: string; url: string }> = [];
  const visit = (node: unknown, prefix: string) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((item, i) => visit(item, `${prefix} ${i + 1}`.trim()));
      return;
    }
    const obj = node as Record<string, unknown>;
    if (typeof obj.download_url === "string" && obj.download_url.startsWith("http")) {
      const lang = typeof obj.language_code === "string" ? obj.language_code : "";
      const format = typeof obj.format === "string" ? obj.format : typeof obj.type === "string" ? obj.type : "Output";
      links.push({ label: `${lang ? `${lang} ` : ""}${format}`, url: obj.download_url });
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      visit(v, k);
    }
  };
  visit(exportsData, "Export");
  return links;
}

export function ContentStudioView({
  languages,
  defaultLanguageCode,
}: ContentStudioViewProps) {
  const [jobs, setJobs] = useState<StudioDubbingJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLangs, setTargetLangs] = useState<string[]>(() =>
    defaultLanguageCode === "en-IN" ? ["hi-IN"] : ["en-IN"],
  );
  const [durationSeconds, setDurationSeconds] = useState(60);
  const [consentChecked, setConsentChecked] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [exportsByJob, setExportsByJob] = useState<Record<string, Array<{ label: string; url: string }>>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!file || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      setPreviewUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl(nextUrl);
    return () => {
      if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(nextUrl);
    };
  }, [file]);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await companionApi.listDubbingJobs();
    if (!res.ok) {
      setError(res.message);
      setLoading(false);
      return;
    }
    setJobs(res.data.jobs);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  // Light polling while any job is queued or in progress
  useEffect(() => {
    const activeJobs = jobs.filter((j) => j.status === "queued" || j.status === "in_progress");
    if (activeJobs.length === 0) return;

    const timer = window.setInterval(async () => {
      for (const job of activeJobs) {
        const res = await companionApi.getDubbingStatus(job.id);
        if (res.ok) {
          setJobs((prev) => prev.map((j) => (j.id === job.id ? res.data.job : j)));
        }
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [jobs]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setNotice(null);
    const picked = event.target.files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.has(picked.type)) {
      setError("Unsupported file type. Upload MP4, WebM, MOV, MP3, WAV, M4A, or OGG.");
      setFile(null);
      return;
    }
    if (picked.size > MAX_FILE_BYTES) {
      setError("File exceeds the 250 MB upload limit.");
      setFile(null);
      return;
    }
    setFile(picked);
    if (!title.trim()) {
      setTitle(picked.name.replace(/\.[^/.]+$/, "").slice(0, 100));
    }
    const detected = await readMediaDuration(picked);
    if (detected !== null && detected > 0) {
      if (detected > MAX_DURATION_SECONDS) {
        setError(`Media is ${detected}s long. Keep clips under ${MAX_DURATION_SECONDS} seconds (5 minutes).`);
        setFile(null);
        return;
      }
      setDurationSeconds(detected);
    }
  };

  const toggleTargetLang = (code: string) => {
    setTargetLangs((prev) => {
      if (prev.includes(code)) return prev.filter((c) => c !== code);
      if (prev.length >= 3) return prev;
      return [...prev, code];
    });
  };

  const handleCreateAndStart = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setNotice(null);

    if (!file) {
      setError("Please select an audio or video file first.");
      return;
    }
    if (!title.trim() || title.trim().length < 2) {
      setError("Please enter a short title for this job.");
      return;
    }
    if (targetLangs.length === 0) {
      setError("Select at least one target language.");
      return;
    }
    if (!consentChecked) {
      setError("Please confirm explicit consent before starting a billable dubbing job.");
      return;
    }

    setSubmitting(true);
    setStageLabel("Creating dubbing job...");
    const createRes = await companionApi.createDubbingJob({
      title: title.trim(),
      sourceLanguageCode: sourceLang,
      targetLanguageCodes: targetLangs,
      estimatedDurationSeconds: durationSeconds,
      consentConfirmed: true,
    });
    if (!createRes.ok) {
      setSubmitting(false);
      setStageLabel(null);
      setError(createRes.message);
      return;
    }

    const { job, uploadUrl } = createRes.data;
    setJobs((prev) => [job, ...prev]);

    // Step 2: Upload directly to Sarvam's signed upload_url (never proxies bytes through Node)
    setStageLabel("Uploading media directly to Sarvam...");
    let uploadOk = false;
    try {
      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      uploadOk = putRes.ok;
    } catch {
      uploadOk = false;
    }

    if (!uploadOk) {
      setSubmitting(false);
      setStageLabel(null);
      setError(
        "Direct media upload failed. Processing was NOT started. You can remove the draft entry below and retry.",
      );
      return;
    }

    // Step 3: Start processing ONLY after upload succeeds
    setStageLabel("Starting dubbing job...");
    const startRes = await companionApi.startDubbingJob(job.id);
    setSubmitting(false);
    setStageLabel(null);
    if (!startRes.ok) {
      setError(startRes.message);
      return;
    }

    setJobs((prev) => prev.map((j) => (j.id === job.id ? startRes.data.job : j)));
    setFile(null);
    setTitle("");
    setConsentChecked(false);
    setNotice("Upload complete and dubbing job started. Status will update automatically.");
  };

  const handleRefreshStatus = async (id: string) => {
    setError(null);
    const res = await companionApi.getDubbingStatus(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === id ? res.data.job : j)));
  };

  const handleFetchExports = async (id: string) => {
    setError(null);
    const res = await companionApi.getDubbingExports(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    const links = extractDownloadLinks(res.data.exports);
    if (links.length === 0) {
      setNotice("No downloadable outputs are ready yet. Check back once processing completes.");
      return;
    }
    setExportsByJob((prev) => ({ ...prev, [id]: links }));
  };

  const handleDelete = async (id: string) => {
    setError(null);
    const res = await companionApi.deleteDubbingJob(id);
    setConfirmDeleteId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setJobs((prev) => prev.filter((j) => j.id !== id));
    setNotice("Job record deleted from CareerOS. Note: provider-side files are not deleted by this action.");
  };

  const filteredJobs = jobs.filter((j) => statusFilter === "all" || j.status === statusFilter);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div className="border-b border-[#0B2545]/10 pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[#0B2545]">
          Multilingual Intro Studio
        </h1>
        <p className="mt-0.5 text-sm text-[#45515E]">
          Translate a short self-introduction video or audio clip into another Indian language.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#B42318]/25 bg-white px-4 py-3 text-xs text-[#B42318]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 px-4 py-3 text-xs text-[#0B2545]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
          <span>{notice}</span>
        </div>
      )}

      {/* New dubbing job form */}
      <form
        onSubmit={(e) => void handleCreateAndStart(e)}
        className="space-y-4 rounded-3xl border border-[#0B2545]/10 bg-white/90 p-6 shadow-sm backdrop-blur-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0B2545]">Create Localized Intro</h2>
          <span className="text-xs text-[#45515E]">
            Max 250 MB • Max 5 min • MP4, WebM, MOV, MP3, WAV, M4A, OGG
          </span>
        </div>

        {/* Use-case presets to start a project quickly */}
        <div className="flex flex-wrap items-center gap-1.5">
          {STUDIO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={submitting}
              title={preset.hint}
              onClick={() => setTitle(preset.titleTemplate)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                title === preset.titleTemplate
                  ? "border-[#2E6F9E] bg-[#DCEBF5]/70 text-[#0B2545]"
                  : "border-[#0B2545]/12 bg-[#FAF6F0]/70 text-[#45515E] hover:border-[#2E6F9E]/45 hover:text-[#0B2545]"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
            <span>Job title</span>
            <input
              type="text"
              value={title}
              maxLength={140}
              disabled={submitting}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 60-second intro video"
              className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-sm font-normal text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
            <span>Source language</span>
            <select
              value={sourceLang}
              disabled={submitting}
              onChange={(e) => setSourceLang(e.target.value)}
              className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-sm font-normal text-[#1E242B]"
            >
              <option value="auto">Auto-detect</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.displayName} ({l.nativeName})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#0B2545]">
            Target languages (select 1 to 3)
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {languages.map((l) => {
              const active = targetLangs.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  disabled={submitting}
                  onClick={() => toggleTargetLang(l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "border border-[#0B2545]/15 bg-white text-[#45515E] hover:border-[#2E6F9E]"
                  }`}
                >
                  {l.displayName}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#2E6F9E]/40 bg-[#FAF6F0]/60 p-5 text-center text-xs text-[#45515E] hover:bg-[#DCEBF5]/30">
          <Upload className="h-5 w-5 text-[#2E6F9E]" />
          <span className="font-semibold text-[#0B2545]">
            {file ? `${file.name} (${Math.round(file.size / 1024)} KB • ~${durationSeconds}s)` : "Choose an audio or video file"}
          </span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/mp4,audio/ogg"
            disabled={submitting}
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>

        {file && previewUrl && (
          <div className="overflow-hidden rounded-2xl border border-[#0B2545]/10 bg-[#0B2545]/5 p-3">
            <p className="mb-2 text-[11px] font-semibold text-[#0B2545]">
              Source Preview (local only — nothing uploaded yet)
            </p>
            {file.type.startsWith("video/") ? (
              <video src={previewUrl} controls className="max-h-56 w-full rounded-xl bg-black/90" />
            ) : (
              <audio src={previewUrl} controls className="w-full" />
            )}
          </div>
        )}

        {/* Explicit consent notice (no pricing/billing language in dev stage) */}
        <div className="space-y-2 rounded-2xl bg-[#FAF6F0] p-4 text-xs text-[#1E242B]">
          <p className="text-[#45515E]">
            Your file is uploaded directly for processing and is never stored in CareerOS. Only start processing when you explicitly approve.
          </p>
          <label className="flex items-start gap-2 pt-1 font-medium text-[#0B2545]">
            <input
              type="checkbox"
              checked={consentChecked}
              disabled={submitting}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 rounded border-[#0B2545]/30"
            />
            <span>
              I consent to sending this clip to Sarvam AI for processing in {targetLangs.length} target language{targetLangs.length === 1 ? "" : "s"}.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-3">
          {stageLabel && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#2E6F9E]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {stageLabel}
            </span>
          )}
          <button
            type="submit"
            disabled={submitting || !consentChecked || !file || targetLangs.length === 0}
            className="rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Create Localized Intro
          </button>
        </div>
      </form>

      {/* Job history */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
            <Film className="h-4 w-4 text-[#2E6F9E]" />
            <span>Your Dubbing Jobs ({filteredJobs.length})</span>
          </h2>
          <select
            aria-label="Filter dubbing jobs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-[#0B2545]/15 bg-white px-3 py-1 text-xs text-[#0B2545]"
          >
            <option value="all">All statuses</option>
            <option value="created">Created</option>
            <option value="queued">Queued</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[#45515E]">Loading dubbing jobs...</p>
        ) : filteredJobs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white/70 p-6 text-center text-xs text-[#45515E]">
            No dubbing jobs yet.
          </p>
        ) : (
          filteredJobs.map((job) => {
            const activeStep = stepIndexForStatus(job.status);
            const isFailed = job.status === "failed";
            return (
            <div key={job.id} className="space-y-3 rounded-2xl border border-[#0B2545]/10 bg-white/95 p-4 text-xs shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0B2545]">{job.title}</p>
                  <p className="text-[#45515E]">
                    {job.sourceLanguageCode} → {job.targetLanguageCodes.join(", ")} • {job.status} ({job.progressPercent}%)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRefreshStatus(job.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3 py-1 font-semibold text-[#0B2545] hover:bg-[#FAF6F0]"
                  >
                    <RefreshCw className="h-3 w-3" /> Status
                  </button>
                  {job.status === "completed" && (
                    <button
                      type="button"
                      onClick={() => void handleFetchExports(job.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3 py-1 font-semibold text-white hover:bg-[#0B2545]"
                    >
                      <Download className="h-3 w-3" /> Downloads
                    </button>
                  )}
                  {confirmDeleteId === job.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(job.id)}
                        className="rounded-full bg-[#B42318] px-3 py-1 font-semibold text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-[#45515E]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${job.title}`}
                      onClick={() => setConfirmDeleteId(job.id)}
                      className="rounded-lg p-1.5 text-[#5A6470] hover:text-[#B42318]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Pipeline stage indicator */}
              {isFailed ? (
                <p className="rounded-xl border border-[#B42318]/20 bg-[#B42318]/5 px-3 py-2 text-[11px] text-[#B42318]">
                  Processing failed on this job. Remove this record and retry with a supported clip (under 5 min / 250 MB).
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {PIPELINE_STEPS.map((st, idx) => (
                    <div key={st} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          idx <= activeStep ? "bg-[#2E6F9E]" : "bg-[#0B2545]/10"
                        }`}
                      />
                      <span
                        className={`block text-[10px] capitalize ${
                          idx <= activeStep ? "font-semibold text-[#0B2545]" : "text-[#5A6470]"
                        }`}
                      >
                        {st === "in_progress" ? "Processing" : st === "completed" ? "Ready" : st}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {exportsByJob[job.id] && exportsByJob[job.id]!.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-[#0B2545]/8 pt-2">
                  {exportsByJob[job.id]!.map((lnk, idx) => (
                    <a
                      key={idx}
                      href={lnk.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#2E6F9E]/30 px-3 py-1 font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/45"
                    >
                      <Download className="h-3 w-3" /> {lnk.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
            );
          })
        )}
      </section>
    </div>
  );
}
