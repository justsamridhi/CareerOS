import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  GitBranch,
  History,
  Loader2,
  Mic,
  Network,
  Presentation,
  Printer,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  repolensApi,
  type DefenceAttemptDto,
  type RepoAnalysisDetailDto,
  type RepoAnalysisSummaryDto,
  type RepoJobDto,
  type RepoLensLanguage,
} from "../../services/repolensApi";

type LensTab = "overview" | "graph" | "diagram" | "digest" | "slides" | "interview";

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

  // Data state
  const [history, setHistory] = useState<RepoAnalysisSummaryDto[]>([]);
  const [analysis, setAnalysis] = useState<RepoAnalysisDetailDto | null>(null);
  const [attempts, setAttempts] = useState<DefenceAttemptDto[]>([]);
  const [tab, setTab] = useState<LensTab>("overview");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);

  // Interview state
  const [qIdx, setQIdx] = useState(0);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [recording, setRecording] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);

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
    setSelectedNodeId(res.data.analysis.facts.graph.nodes[0]?.id ?? null);
    setSlideIdx(0);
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

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (starting) return;
    setError(null);
    setNotice(null);
    if (!url.trim()) {
      setError("Paste a public GitHub repository URL.");
      return;
    }
    setStarting(true);
    const res = await repolensApi.startAnalyze(url.trim(), language);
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

  const selectedNode = analysis?.facts.graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const nodeEdges = analysis
    ? analysis.facts.graph.edges.filter(
        (e) => e.from === selectedNodeId || e.to === selectedNodeId,
      )
    : [];
  const currentSlide = analysis?.slides[slideIdx] ?? null;
  const currentQuestion = analysis?.questions[qIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* Input Bar */}
      <form
        onSubmit={handleAnalyze}
        className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
      >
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

        <div className="flex flex-wrap gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repository"
            className="min-w-[220px] flex-1 rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2.5 text-sm focus:border-[#2E6F9E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={starting || job?.status === "running" || job?.status === "queued"}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-55"
          >
            {(starting || job?.status === "running" || job?.status === "queued") && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            <span>Analyse Repo</span>
          </button>
        </div>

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
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#0B2545]/10 pb-4">
            <div>
              <p className="text-xs font-semibold text-[#2E6F9E] uppercase">
                {analysis.fullName} · {analysis.commitSha.slice(0, 7)} · {analysis.language}
              </p>
              <p className="mt-1 text-sm text-[#1E242B]">{analysis.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSpeak(analysis.summary)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#DCEBF5] px-3.5 py-1.5 text-xs font-semibold text-[#0B2545]"
            >
              <Volume2 className="h-3.5 w-3.5" /> Listen
            </button>
          </div>

          {/* Inner tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "overview", label: "Overview", icon: GitBranch },
                { id: "graph", label: "Graph", icon: Network },
                { id: "diagram", label: "Mermaid Diagram", icon: FileCode2 },
                { id: "digest", label: "Digest", icon: Copy },
                { id: "slides", label: "Slides", icon: Presentation },
                { id: "interview", label: "Interview", icon: Mic },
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
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-[#FAF6F0] p-3">
                  <p className="text-[#5A6470]">Files read / total</p>
                  <p className="mt-1 text-lg font-semibold text-[#0B2545]">
                    {analysis.filesRead} / {analysis.facts.skipReport.totalInTree}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FAF6F0] p-3">
                  <p className="text-[#5A6470]">Approx tokens</p>
                  <p className="mt-1 text-lg font-semibold text-[#0B2545]">
                    {analysis.facts.approxTokens.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FAF6F0] p-3">
                  <p className="text-[#5A6470]">Skipped (secrets / ignored)</p>
                  <p className="mt-1 text-lg font-semibold text-[#0B2545]">
                    {analysis.facts.skipReport.secret} / {analysis.facts.skipReport.ignoredDir}
                  </p>
                </div>
              </div>

              {analysis.facts.stack.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0B2545] uppercase">Tech stack</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {analysis.facts.stack.map((s) => (
                      <span key={s} className="rounded-full bg-[#DCEBF5] px-2.5 py-0.5 font-medium text-[#0B2545]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.facts.calls.length > 0 && (
                <div>
                  <p className="font-semibold text-[#0B2545] uppercase">Frontend → API → Database flow</p>
                  <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[#45515E]">
                    {analysis.facts.calls.map((c) => (
                      <li key={c}>• {c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {tab === "graph" && (
            <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
              <div className="flex flex-wrap gap-2">
                {analysis.facts.graph.nodes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSelectedNodeId(n.id)}
                    className={`rounded-2xl border px-3.5 py-2 text-xs font-semibold ${
                      selectedNodeId === n.id
                        ? "border-[#2E6F9E] bg-[#DCEBF5] text-[#0B2545]"
                        : "border-[#0B2545]/12 bg-[#FAF6F0]/60 text-[#45515E]"
                    }`}
                  >
                    {n.id} ({n.files})
                  </button>
                ))}
              </div>
              {selectedNode && (
                <div className="space-y-2 rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-4 text-xs">
                  <p className="text-sm font-semibold text-[#0B2545]">{selectedNode.id}</p>
                  <p className="text-[#5A6470]">{selectedNode.files} files in this module.</p>
                  {nodeEdges.length > 0 ? (
                    <ul className="space-y-1 font-mono text-[11px] text-[#1E242B]">
                      {nodeEdges.map((e, i) => (
                        <li key={i}>
                          {e.from} → {e.to} ({e.count})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#5A6470]">No cross-module links detected.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "diagram" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0B2545]">
                  Validated Mermaid Architecture Diagram (real edges from code only)
                </p>
                <button
                  type="button"
                  onClick={() => void copyText(analysis.mermaidDiagram, "Mermaid diagram")}
                  className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3 py-1 text-xs font-semibold text-[#0B2545]"
                >
                  <Copy className="h-3 w-3" /> Copy Mermaid
                </button>
              </div>
              <pre className="overflow-x-auto rounded-2xl border border-[#0B2545]/10 bg-[#0B2545] p-4 font-mono text-xs text-[#DCEBF5]">
                {analysis.mermaidDiagram}
              </pre>
            </div>
          )}

          {tab === "digest" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(analysis.digestText, "Digest")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy digest
                </button>
                <button
                  type="button"
                  onClick={downloadDigest}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
                >
                  <Download className="h-3.5 w-3.5" /> Download .txt
                </button>
              </div>
              <pre className="max-h-96 overflow-auto rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0] p-4 font-mono text-[11px] text-[#1E242B]">
                {analysis.digestText}
              </pre>
            </div>
          )}

          {tab === "slides" && currentSlide && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-[#2E6F9E]/25 bg-gradient-to-br from-[#FAF6F0] to-[#DCEBF5]/50 p-6">
                <p className="text-xs font-semibold text-[#2E6F9E] uppercase">
                  Slide {slideIdx + 1} of {analysis.slides.length}
                </p>
                <h3 className="mt-1 text-xl font-semibold text-[#0B2545]">{currentSlide.title}</h3>
                <ul className="mt-3 space-y-2 text-sm text-[#1E242B]">
                  {currentSlide.bullets.map((b, i) => (
                    <li key={i}>• {b}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={slideIdx === 0}
                    onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Back
                  </button>
                  <button
                    type="button"
                    disabled={slideIdx >= analysis.slides.length - 1}
                    onClick={() => setSlideIdx((p) => Math.min(analysis.slides.length - 1, p + 1))}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSpeak(`${currentSlide.title}. ${currentSlide.bullets.join(". ")}`)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Narrate
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Save PDF
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "interview" && currentQuestion && (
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
