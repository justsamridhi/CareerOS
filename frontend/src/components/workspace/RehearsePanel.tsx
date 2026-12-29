import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Loader2,
  Mic,
  RefreshCw,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import { languageApi, type SupportedLanguageCode } from "../../services/languageApi";
import { profileApi } from "../../services/profileApi";
import {
  rehearseApi,
  type RehearseBriefDto,
  type RehearseComparisonDto,
  type RehearseReportDto,
  type RehearseSessionDto,
} from "../../services/rehearseApi";

interface RehearsePanelProps {
  language: SupportedLanguageCode;
}

type Stage = "prompt" | "brief" | "practise" | "report";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => {
      const s = String(r.result ?? "");
      resolve(s.includes(",") ? s.slice(s.indexOf(",") + 1) : s);
    };
    r.onerror = () => reject(new Error("Could not read audio recording."));
    r.readAsDataURL(blob);
  });
}

export function RehearsePanel({ language }: RehearsePanelProps) {
  const [stage, setStage] = useState<Stage>("prompt");
  const [preparingFor, setPreparingFor] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [brief, setBrief] = useState<RehearseBriefDto>({
    listener: "",
    pushback: "",
    goals: ["", "", ""],
  });
  const [session, setSession] = useState<RehearseSessionDto | null>(null);
  const [report, setReport] = useState<RehearseReportDto | null>(null);
  const [comparison, setComparison] = useState<RehearseComparisonDto | null>(null);
  const [previousAttemptId, setPreviousAttemptId] = useState<string | null>(null);

  const [draftText, setDraftText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startRef = useRef<number>(0);

  // Pull real suggestions strictly from the user's saved profile
  useEffect(() => {
    void (async () => {
      const res = await profileApi.getProfile();
      if (!res.ok) return;
      const p = res.data.profile;
      const items: string[] = [];
      if (p.selectedStartingRole) {
        const label = p.selectedStartingRole.replace(/-/g, " ");
        items.push(`Interview for ${label}`);
      }
      if (p.primaryGoal?.trim()) items.push(p.primaryGoal.trim());
      for (const interest of p.careerInterests ?? []) {
        if (interest.trim() && items.length < 4) {
          items.push(`Pitch an idea about ${interest.trim()}`);
        }
      }
      setSuggestions(items.slice(0, 4));
    })();
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleBuildBrief = async (e: FormEvent) => {
    e.preventDefault();
    if (preparingFor.trim().length < 3 || busy) return;
    setError(null);
    setBusy(true);
    const res = await rehearseApi.generateBrief(preparingFor.trim(), language);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setBrief(res.data.brief);
    setStage("brief");
  };

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (
      !brief.listener.trim() ||
      !brief.pushback.trim() ||
      brief.goals.some((g) => !g.trim())
    ) {
      setError("Complete listener, pushback, and all three goals.");
      return;
    }
    setError(null);
    setBusy(true);
    const res = await rehearseApi.createSession({
      preparingFor: preparingFor.trim(),
      language,
      brief,
      previousAttemptId,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSession(res.data.session);
    setReport(null);
    setComparison(null);
    setStage("practise");
  };

  const sendTurnContent = async (
    content: string,
    mode: "text" | "voice",
    durationSeconds?: number,
  ) => {
    if (!session || busy || !content.trim()) return;
    setError(null);
    setBusy(true);
    const res = await rehearseApi.sendTurn(session._id, {
      content: content.trim(),
      mode,
      durationSeconds: durationSeconds ?? null,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSession(res.data.session);
    setDraftText("");
  };

  const toggleVoice = async () => {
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
      startRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        try {
          setBusy(true);
          const audioBase64 = await blobToBase64(blob);
          const sttRes = await fetch(
            `${(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "")}/api/v1/speakflow/language/speech-to-text`,
            {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audioBase64,
                fileName: "rehearse.webm",
                mimeType: blob.type.split(";")[0] || "audio/webm",
                languageCode: language,
                mode: "verbatim",
              }),
            },
          );
          const json = (await sttRes.json()) as {
            success?: boolean;
            data?: { transcript?: string };
            error?: { message?: string };
          };
          setBusy(false);
          if (!sttRes.ok || !json.success || !json.data?.transcript) {
            setError(json.error?.message ?? "Transcription failed. Try typing your response.");
            return;
          }
          await sendTurnContent(json.data.transcript, "voice", duration);
        } catch {
          setBusy(false);
          setError("Could not transcribe your voice note. Try again or use text.");
        }
      };
      rec.start(250);
      setRecording(true);
    } catch {
      setError("Microphone permission denied.");
    }
  };

  const handleFinish = async () => {
    if (!session || busy) return;
    setError(null);
    setBusy(true);
    const res = await rehearseApi.generateReport(session._id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setReport(res.data.report);
    setComparison(res.data.comparison);
    setStage("report");
  };

  const handleListen = async (text: string) => {
    const res = await languageApi.synthesizeSpeech({ text, languageCode: language });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    const audio = new Audio(`data:audio/wav;base64,${res.data.audioBase64}`);
    void audio.play().catch(() => {});
  };

  const handleTryAgain = () => {
    if (!session) return;
    setPreviousAttemptId(session._id);
    setReport(null);
    setComparison(null);
    setStage("brief");
  };

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800"
        >
          <span>{error}</span>
          {stage === "prompt" && preparingFor.trim().length >= 3 && (
            <button
              type="button"
              disabled={busy}
              onClick={(e) => void handleBuildBrief(e as unknown as FormEvent)}
              className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-3 py-1 font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}

      {stage === "prompt" && (
        <form
          onSubmit={handleBuildBrief}
          className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
        >
          <h2 className="text-xl font-semibold text-[#0B2545]">
            What are you preparing for?
          </h2>
          <textarea
            rows={3}
            value={preparingFor}
            onChange={(e) => setPreparingFor(e.target.value)}
            placeholder="Describe your real conversation, interview, pitch, or talk..."
            className="w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3.5 text-sm focus:border-[#2E6F9E] focus:outline-none"
          />

          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPreparingFor(s)}
                  className="rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs text-[#45515E] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || preparingFor.trim().length < 3}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-55"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Create brief</span>
          </button>
        </form>
      )}

      {stage === "brief" && (
        <form
          onSubmit={handleStartSession}
          className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
        >
          <h2 className="text-lg font-semibold text-[#0B2545]">Edit your rehearsal brief</h2>

          <div>
            <label className="block text-xs font-semibold text-[#0B2545] uppercase">Listener</label>
            <input
              value={brief.listener}
              onChange={(e) => setBrief((b) => ({ ...b, listener: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B2545] uppercase">Pushback</label>
            <input
              value={brief.pushback}
              onChange={(e) => setBrief((b) => ({ ...b, pushback: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#0B2545] uppercase">Three goals</p>
            {brief.goals.map((g, i) => (
              <input
                key={i}
                value={g}
                onChange={(e) =>
                  setBrief((b) => {
                    const next: [string, string, string] = [...b.goals] as [string, string, string];
                    next[i] = e.target.value;
                    return { ...b, goals: next };
                  })
                }
                className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2 text-xs"
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Start rehearsal</span>
            </button>
            <button
              type="button"
              onClick={() => setStage("prompt")}
              className="rounded-full border border-[#0B2545]/15 px-4 py-2 text-xs font-semibold text-[#45515E]"
            >
              Back
            </button>
          </div>
        </form>
      )}

      {stage === "practise" && session && (
        <div className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6">
          <div className="border-b border-[#0B2545]/10 pb-3 text-xs">
            <p className="font-semibold text-[#2E6F9E] uppercase">
              Attempt {session.attemptNumber} · {session.brief.listener}
            </p>
            <p className="mt-0.5 text-[#5A6470]">{session.preparingFor}</p>
          </div>

          <div className="space-y-3">
            {session.messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[88%] rounded-2xl p-3 text-xs ${
                  m.sender === "user"
                    ? "ml-auto bg-[#0B2545] text-[#FAF6F0]"
                    : "mr-auto border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 text-[#1E242B]"
                }`}
              >
                <p className="leading-relaxed">{m.content}</p>
                {m.sender === "listener" && (
                  <button
                    type="button"
                    onClick={() => void handleListen(m.content)}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#2E6F9E]"
                  >
                    <Volume2 className="h-3 w-3" /> Listen
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2 border-t border-[#0B2545]/10 pt-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleVoice()}
              aria-label={recording ? "Stop recording" : "Speak response"}
              className={`rounded-full p-2.5 ${
                recording ? "bg-red-700 text-white" : "border border-[#0B2545]/15 text-[#0B2545]"
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Or type your response..."
              className="flex-1 rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy || !draftText.trim()}
              onClick={() => void sendTurnContent(draftText, "text")}
              aria-label="Send response"
              className="rounded-full bg-[#0B2545] p-2.5 text-[#FAF6F0] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={busy || session.messages.every((m) => m.sender !== "user")}
            onClick={() => void handleFinish()}
            className="inline-flex items-center gap-2 rounded-full bg-[#2E6F9E] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Finish &amp; get report</span>
          </button>
        </div>
      )}

      {stage === "report" && report && (
        <div className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-[#0B2545]">Rehearsal Report</h2>
            <button
              type="button"
              onClick={handleTryAgain}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
          </div>

          {comparison && (
            <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
              <p className="font-semibold">Compared with previous attempt</p>
              <p className="mt-1">
                Goals met: {comparison.previousGoalsMet}/3 → {comparison.currentGoalsMet}/3
                {comparison.paceChange ? ` · Pace: ${comparison.paceChange}` : ""}
                {comparison.fillerChange ? ` · Fillers: ${comparison.fillerChange}` : ""}
              </p>
            </div>
          )}

          <div className="space-y-2.5">
            {report.goalsStatus.map((g, i) => (
              <div
                key={i}
                className="rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-3 text-xs"
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#0B2545]">
                  <CheckCircle2
                    className={`h-4 w-4 ${g.status === "met" ? "text-emerald-600" : "text-amber-600"}`}
                  />
                  <span>{g.status === "met" ? "Met" : "Not yet"}: {g.goal}</span>
                </p>
                {g.quote && <p className="mt-1 italic text-[#45515E]">“{g.quote}”</p>}
                <p className="mt-1 text-[#5A6470]">{g.note}</p>
              </div>
            ))}
          </div>

          {report.oneBetterSentence && (
            <div className="rounded-2xl border border-[#2E6F9E]/20 bg-white p-3.5 text-xs">
              <p className="font-semibold text-[#2E6F9E] uppercase">One better sentence</p>
              <p className="mt-1 text-[#5A6470] line-through">{report.oneBetterSentence.originalQuote}</p>
              <p className="mt-1 font-semibold text-[#0B2545]">{report.oneBetterSentence.improved}</p>
              <p className="mt-1 text-[#45515E]">{report.oneBetterSentence.reason}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-2xl bg-[#FAF6F0] p-3">
              <p className="text-[#5A6470]">Speaking pace</p>
              <p className="mt-0.5 text-lg font-semibold text-[#0B2545]">
                {report.paceWpm !== null ? `${report.paceWpm} WPM` : "Text / unmeasured"}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAF6F0] p-3">
              <p className="text-[#5A6470]">Fillers counted</p>
              <p className="mt-0.5 text-lg font-semibold text-[#0B2545]">
                {report.fillerWordCount !== null ? report.fillerWordCount : "—"}
              </p>
            </div>
          </div>

          {report.wordsToPractise.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#0B2545] uppercase">Words to practise</p>
              {report.wordsToPractise.map((w) => (
                <p key={w.word} className="text-[#45515E]">
                  <strong className="text-[#0B2545]">{w.word}</strong> — {w.meaning}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
