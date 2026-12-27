import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Copy,
  GitBranch,
  History,
  Loader2,
  Mic,
  Network,
  Presentation,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { RepoLensDigestView } from "./repolens/RepoLensDigestView";
import { RepoLensErrorBoundary } from "./repolens/RepoLensErrorBoundary";
import { RepoLensHeader } from "./repolens/RepoLensHeader";
import { RepoLensOverview } from "./repolens/RepoLensOverview";
import { RepoLensSlidesView } from "./repolens/RepoLensSlidesView";
import { RepoPitchPractice } from "./repolens/RepoPitchPractice";
import {
  repolensApi,
  type DefenceAttemptDto,
  type RepoAnalysisDetailDto,
  type RepoAnalysisSummaryDto,
  type RepoEstimateDto,
  type RepoJobDto,
  type RepoLensLanguage,
  type RepoOverviewDto,
} from "../../services/repolensApi";

const RepoArchitectureView = lazy(() => import("./RepoArchitectureView"));

type LensTab = "overview" | "architecture" | "code" | "slides" | "practise";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => {
      const s = String(r.result ?? "");
      resolve(s.includes(",") ? s.slice(s.indexOf(",") + 1) : s);
    };
    r.onerror = () => reject(new Error("Could not read recording."));
    r.readAsDataURL(blob);
  });
}

export function RepoLensPanel() {
  const [url, setUrl] = useState("");
  const [language, setLanguage] = useState<RepoLensLanguage>("en-IN");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Job polling state
  const [job, setJob] = useState<RepoJobDto | null>(null);
  const [starting, setStarting] = useState(false);
  const [estimate, setEstimate] = useState<RepoEstimateDto | null>(null);
  const [estimating, setEstimating] = useState(false);

  // Data state
  const [history, setHistory] = useState<RepoAnalysisSummaryDto[]>([]);
  const [analysis, setAnalysis] = useState<RepoAnalysisDetailDto | null>(null);
  const [attempts, setAttempts] = useState<DefenceAttemptDto[]>([]);
  const [tab, setTab] = useState<LensTab>("overview");
  const [diagramSearch, setDiagramSearch] = useState("");

  // Interview state
  const [qIdx, setQIdx] = useState(0);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [recording, setRecording] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [followUpQuestion, setFollowUpQuestion] = useState<string | null>(null);

  const pollRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setVoicePlaying(false);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPolling();
      stopAudio();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopAudio, stopPolling]);

  const loadHistory = useCallback(async () => {
    const res = await repolensApi.listAnalyses();
    if (res.ok) setHistory(res.data.analyses);
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const openAnalysis = useCallback(async (id: string) => {
    setError(null);
    const res = await repolensApi.getAnalysis(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setAnalysis(res.data.analysis);
    setAttempts(res.data.attempts);
    setQIdx(0);
    setTab("overview");
  }, []);

  const pollJob = useCallback(
    (jobId: string) => {
      stopPolling();
      pollRef.current = window.setInterval(() => {
        void (async () => {
          const res = await repolensApi.getJob(jobId);
          if (!res.ok) {
            stopPolling();
            setError(res.message);
            return;
          }
          setJob(res.data);
          if (res.data.status === "completed" && res.data.analysisId) {
            stopPolling();
            await openAnalysis(res.data.analysisId);
            await loadHistory();
            setNotice("Repository analysis ready.");
          } else if (res.data.status === "failed") {
            stopPolling();
            setError(res.data.errorMessage ?? "Analysis failed. Please try again.");
          }
        })();
      }, 1500);
    },
    [loadHistory, openAnalysis, stopPolling],
  );

  const handleEstimate = async () => {
    if (estimating || !url.trim()) {
      setError("Paste a public GitHub repository URL.");
      return;
    }
    setError(null);
    setEstimating(true);
    const res = await repolensApi.estimateAnalyze(url.trim(), language);
    setEstimating(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setEstimate(res.data);
  };

  const runAnalyzeRequest = async (targetUrl: string, targetLang: RepoLensLanguage, forceReanalyze = false) => {
    if (starting) return;
    setError(null);
    setNotice(null);
    if (!targetUrl.trim()) {
      setError("Paste a public GitHub repository URL.");
      return;
    }
    setStarting(true);
    const res = await repolensApi.startAnalyze(
      targetUrl.trim(),
      targetLang,
      undefined,
      undefined,
      forceReanalyze,
    );
    setStarting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setJob({
      id: res.data.jobId,
      status: res.data.status,
      progressPercent: res.data.progressPercent,
      stageLabel: res.data.stageLabel,
      analysisId: null,
      errorMessage: null,
    });
    pollJob(res.data.jobId);
  };

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    await runAnalyzeRequest(url, language, false);
  };

  const handleReanalyze = () => {
    if (!analysis) return;
    const lang: RepoLensLanguage = analysis.language === "hi-IN" ? "hi-IN" : "en-IN";
    setUrl(analysis.repoUrl);
    setLanguage(lang);
    void runAnalyzeRequest(analysis.repoUrl, lang, true);
  };

  const downloadReport = () => {
    if (!analysis) return;
    const lines = [
      `# RepoLens Report: ${analysis.fullName}`,
      `- Commit: ${analysis.commitSha}`,
      `- Language: ${analysis.language}`,
      `- Files analysed: ${analysis.filesRead}`,
      `- API routes: ${analysis.facts.routes.length}`,
      `- Database models: ${analysis.facts.models.length}`,
      "",
      "## Summary",
      analysis.summary,
      "",
      "## Tech Stack",
      analysis.facts.stack.join(", ") || "Not detected",
      "",
      "## Modules",
      ...analysis.modules.map((m) => `- **${m.name}**: ${m.role}`),
      "",
      "## Start Here",
      ...(analysis.overview?.startHere ?? []).map((s, i) => `${i + 1}. \`${s.file}\` — ${s.reason}`),
      "",
      "## Project Health",
      ...(analysis.overview?.health ?? []).map((h) => `- [${h.status.toUpperCase()}] ${h.label}: ${h.evidence} (Fix: ${h.fix})`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${analysis.repo}-repolens-report.md`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const handleOverviewUpdated = (overview: RepoOverviewDto) => {
    setAnalysis((prev) => (prev ? { ...prev, overview } : prev));
  };

  const handleDelete = async (id: string) => {
    const res = await repolensApi.deleteAnalysis(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (analysis?.id === id) {
      setAnalysis(null);
      setAttempts([]);
    }
  };

  const handleSpeak = async (text: string) => {
    if (!analysis) return;
    setError(null);
    const lang: RepoLensLanguage = analysis.language === "hi-IN" ? "hi-IN" : "en-IN";
    const res = await repolensApi.speak(text, lang);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    stopAudio();
    const audio = new Audio(`data:audio/wav;base64,${res.data.audioBase64}`);
    audioRef.current = audio;
    setVoicePlaying(true);
    audio.onended = () => setVoicePlaying(false);
    void audio.play().catch(() => setVoicePlaying(false));
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${label} copied to clipboard.`);
    } catch {
      setError(`Could not copy ${label.toLowerCase()}.`);
    }
  };

  const downloadDigest = () => {
    if (!analysis) return;
    const blob = new Blob([analysis.digestText], { type: "text/plain;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${analysis.repo}-digest.txt`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const handleSubmitTypedAnswer = async () => {
    if (!analysis || !typedAnswer.trim() || submittingAnswer) return;
    setError(null);
    setSubmittingAnswer(true);
    const res = await repolensApi.submitAnswer(analysis.id, {
      questionIndex: qIdx,
      transcript: typedAnswer.trim(),
    });
    setSubmittingAnswer(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTypedAnswer("");
    setAttempts((prev) => [res.data.attempt, ...prev]);
    setFollowUpQuestion(res.data.followUpQuestion ?? null);
  };

  const toggleRecord = async () => {
    if (!analysis) return;
    if (recording) {
      recRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      recRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setSubmittingAnswer(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await repolensApi.submitAnswer(analysis.id, {
            questionIndex: qIdx,
            audioBase64,
            mimeType: blob.type.split(";")[0] || "audio/webm",
          });
          setSubmittingAnswer(false);
          if (!res.ok) {
            setError(res.message);
            return;
          }
          setAttempts((prev) => [res.data.attempt, ...prev]);
          setFollowUpQuestion(res.data.followUpQuestion ?? null);
        } catch {
          setSubmittingAnswer(false);
          setError("Could not process your voice answer.");
        }
      };
      rec.start(250);
      setRecording(true);
    } catch {
      setError("Microphone permission denied.");
    }
  };

  const currentQuestion = analysis?.questions[qIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* Input Bar (shrinks once a result is loaded) */}
      <form
        onSubmit={handleAnalyze}
        className={`rounded-3xl border border-[#2E6F9E]/20 bg-white/85 shadow-sm ${
          analysis ? "space-y-2 p-3 sm:px-4" : "space-y-4 p-5 sm:p-6"
        }`}
      >
        {!analysis && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                RepoLens
              </p>
              <h2 className="mt-0.5 text-xl font-semibold text-[#0B2545]">
                Analyse a public GitHub repository
              </h2>
            </div>
            <select
              aria-label="Analysis language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as RepoLensLanguage)}
              className="rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs font-medium"
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">Hindi (हिन्दी)</option>
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repository"
            className={`min-w-[200px] flex-1 rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 focus:border-[#2E6F9E] focus:outline-none ${
              analysis ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm"
            }`}
          />
          {analysis && (
            <select
              aria-label="Analysis language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as RepoLensLanguage)}
              className="rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">Hindi</option>
            </select>
          )}
          <button
            type="button"
            disabled={estimating || starting}
            onClick={() => void handleEstimate()}
            className={`rounded-full border border-[#0B2545]/15 bg-white font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40 disabled:opacity-55 ${
              analysis ? "px-3 py-1.5 text-[11px]" : "px-4 py-2.5 text-xs"
            }`}
          >
            {estimating ? "Estimating…" : "Estimate AI calls"}
          </button>
          <button
            type="submit"
            disabled={starting || job?.status === "running" || job?.status === "queued"}
            className={`inline-flex items-center gap-2 rounded-full bg-[#0B2545] font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-55 ${
              analysis ? "px-4 py-1.5 text-xs" : "px-6 py-2.5 text-sm"
            }`}
          >
            {(starting || job?.status === "running" || job?.status === "queued") && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            <span>Analyse Repo</span>
          </button>
        </div>

        {estimate && (
          <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 px-4 py-2.5 text-xs text-[#0B2545]">
            <strong>{estimate.fullName}</strong>: {estimate.selectedFiles}/{estimate.totalFiles} files
            selected · ~{estimate.estimatedTokens.toLocaleString()} tokens ·{" "}
            <strong>~{estimate.estimatedAiCalls} AI calls</strong> ({estimate.estimatedChunks} chunks).
          </div>
        )}

        {/* Background Job Progress */}
        {job && (job.status === "queued" || job.status === "running") && (
          <div role="status" className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs text-[#0B2545]">
              <span>{job.stageLabel}</span>
              <span className="font-mono font-semibold">{job.progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B2545]/10">
              <div
                className="h-full rounded-full bg-[#2E6F9E] transition-all duration-300"
                style={{ width: `${Math.max(5, job.progressPercent)}%` }}
              />
            </div>
          </div>
        )}
      </form>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/55 p-3 text-xs text-[#0B2545]">
          {notice}
        </p>
      )}

      {/* Active Analysis */}
      {analysis && (
        <div className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-5 shadow-sm sm:p-6">
          <RepoLensHeader
            analysis={analysis}
            reanalyzing={starting || job?.status === "running" || job?.status === "queued"}
            onReanalyze={handleReanalyze}
            onExportCode={() => {
              setTab("code");
              downloadDigest();
            }}
            onDownloadReport={downloadReport}
          />

          {/* Inner tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "overview", label: "Overview", icon: GitBranch },
                { id: "architecture", label: "Architecture", icon: Network },
                { id: "code", label: "Code", icon: Copy },
                { id: "slides", label: "Slides", icon: Presentation },
                { id: "practise", label: "Practise", icon: Mic },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    tab === item.id
                      ? "bg-[#2E6F9E] text-white"
                      : "border border-[#0B2545]/12 bg-white text-[#45515E]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab === "overview" && (
            <RepoLensOverview
              analysis={analysis}
              onSeeInDiagram={(q) => {
                setDiagramSearch(q);
                setTab("architecture");
              }}
            />
          )}

          {tab === "architecture" && (
            <RepoLensErrorBoundary>
              <Suspense
                fallback={
                  <div
                    aria-label="Loading architecture diagram"
                    className="h-[460px] w-full animate-pulse rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/80"
                  />
                }
              >
                <RepoArchitectureView
                  analysis={analysis}
                  initialSearch={diagramSearch}
                  onCopyMermaid={(text) => void copyText(text, "Mermaid diagram")}
                />
              </Suspense>
            </RepoLensErrorBoundary>
          )}

          {tab === "code" && (
            <RepoLensDigestView
              analysis={analysis}
              onCopy={(text, label) => void copyText(text, label)}
            />
          )}

          {tab === "slides" && (
            <RepoLensSlidesView
              analysis={analysis}
              onSpeak={(text) => void handleSpeak(text)}
              onStopAudio={stopAudio}
              voicePlaying={voicePlaying}
            />
          )}

          {tab === "practise" && currentQuestion && (
            <div className="space-y-6">
              <RepoPitchPractice
                analysis={analysis}
                onOverviewUpdated={handleOverviewUpdated}
                onSpeak={(text) => void handleSpeak(text)}
                onStopAudio={stopAudio}
                voicePlaying={voicePlaying}
              />
              <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {analysis.questions.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setQIdx(i)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                      qIdx === i ? "bg-[#0B2545] text-[#FAF6F0]" : "border border-[#0B2545]/15 text-[#45515E]"
                    }`}
                  >
                    Q{i + 1}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/40 p-4">
                <p className="text-sm font-semibold text-[#0B2545]">{currentQuestion}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSpeak(currentQuestion)}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0B2545]"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                  {voicePlaying && (
                    <button
                      type="button"
                      onClick={stopAudio}
                      className="inline-flex items-center gap-1 rounded-full bg-red-700 px-3 py-1 text-xs font-semibold text-white"
                    >
                      <VolumeX className="h-3.5 w-3.5" /> Stop
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submittingAnswer}
                  onClick={() => void toggleRecord()}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                    recording ? "bg-red-700 text-white" : "bg-[#2E6F9E] text-white"
                  }`}
                >
                  {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{recording ? "Stop & submit" : "Record answer (<30s)"}</span>
                </button>
                <input
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  placeholder="Or type your answer..."
                  className="min-w-[200px] flex-1 rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={submittingAnswer || !typedAnswer.trim()}
                  onClick={() => void handleSubmitTypedAnswer()}
                  className="rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] disabled:opacity-50"
                >
                  Submit
                </button>
              </div>

              {followUpQuestion && (
                <div className="rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
                  <p className="text-[10px] font-bold uppercase text-[#2E6F9E]">Follow-up question</p>
                  <p className="mt-1 font-medium">{followUpQuestion}</p>
                </div>
              )}

              {attempts.length > 0 && (
                <div className="space-y-2 border-t border-[#0B2545]/10 pt-3">
                  {attempts.map((a) => (
                    <div key={a.id} className="rounded-xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B2545]">
                          Q{a.questionIndex + 1} · {a.verdict}
                        </span>
                        {(a.clarityScore !== null || a.correctnessScore !== null) && (
                          <span className="text-[11px] text-[#2E6F9E]">
                            Clarity: {a.clarityScore ?? "—"}/5 · Correctness: {a.correctnessScore ?? "—"}/5
                          </span>
                        )}
                      </div>
                      <p className="mt-1 italic text-[#5A6470]">“{a.transcript}”</p>
                      <p className="mt-1 text-[#1E242B]">{a.feedback}</p>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-2 rounded-3xl border border-[#0B2545]/10 bg-white/80 p-5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] uppercase">
            <History className="h-4 w-4 text-[#2E6F9E]" /> Your RepoLens History
          </p>
          <ul className="space-y-2">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B2545]/8 bg-[#FAF6F0]/60 px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => void openAnalysis(item.id)}
                  className="text-left font-semibold text-[#0B2545] hover:text-[#2E6F9E]"
                >
                  {item.fullName} ({item.commitSha}) · {item.language}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.fullName}`}
                  onClick={() => void handleDelete(item.id)}
                  className="rounded-full p-1 text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
