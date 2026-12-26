import { useRef, useState } from "react";
import { Loader2, Mic, Save, Sparkles, Square, Volume2, VolumeX } from "lucide-react";
import {
  repolensApi,
  type PitchFeedbackDto,
  type RepoAnalysisDetailDto,
  type RepoLensLanguage,
  type RepoOverviewDto,
} from "../../../services/repolensApi";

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

interface RepoPitchPracticeProps {
  analysis: RepoAnalysisDetailDto;
  onOverviewUpdated: (overview: RepoOverviewDto) => void;
  onSpeak: (text: string) => void;
  onStopAudio: () => void;
  voicePlaying: boolean;
}

export function RepoPitchPractice({
  analysis,
  onOverviewUpdated,
  onSpeak,
  onStopAudio,
  voicePlaying,
}: RepoPitchPracticeProps) {
  const [mode, setMode] = useState<"30s" | "2m">("30s");
  const [pitch30s, setPitch30s] = useState(analysis.overview?.pitch30s ?? "");
  const [pitch2m, setPitch2m] = useState(analysis.overview?.pitch2m ?? "");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [typedAttempt, setTypedAttempt] = useState("");
  const [recording, setRecording] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [feedback, setFeedback] = useState<PitchFeedbackDto | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const activePitch = mode === "30s" ? pitch30s : pitch2m;
  const setActivePitch = mode === "30s" ? setPitch30s : setPitch2m;
  const hasGenerated = Boolean(pitch30s.trim() || pitch2m.trim());

  const handleGenerate = async (force = false) => {
    setError(null);
    setSavedMsg(null);
    setGenerating(true);
    const res = await repolensApi.generatePitch(analysis.id, force);
    setGenerating(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPitch30s(res.data.overview.pitch30s);
    setPitch2m(res.data.overview.pitch2m);
    onOverviewUpdated(res.data.overview);
    setSavedMsg("Pitch generated and saved.");
  };

  const handleSave = async () => {
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    const res = await repolensApi.savePitch(analysis.id, { pitch30s, pitch2m });
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    onOverviewUpdated(res.data.overview);
    setSavedMsg("Edits saved.");
  };

  const submitTranscript = async (transcript: string) => {
    setError(null);
    setEvaluating(true);
    const res = await repolensApi.submitPitchFeedback(analysis.id, { mode, transcript });
    setEvaluating(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setFeedback(res.data);
  };

  const toggleRecord = async () => {
    if (recording && recRef.current) {
      recRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording is unavailable in this browser. Type your pitch instead.");
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        void (async () => {
          setEvaluating(true);
          const audioBase64 = await blobToBase64(blob);
          const res = await repolensApi.submitPitchFeedback(analysis.id, {
            mode,
            audioBase64,
            mimeType: blob.type || "audio/webm",
          });
          setEvaluating(false);
          if (!res.ok) {
            setError(res.message);
            return;
          }
          setFeedback(res.data);
        })();
      };
      recRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied. Type your pitch instead.");
    }
  };

  const langLabel: RepoLensLanguage =
    analysis.language === "hi-IN" ? "hi-IN" : "en-IN";
  void langLabel;

  return (
    <section className="space-y-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#FAF6F0]/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#0B2545]">Pitch practice</h3>
          <p className="text-[11px] text-[#5A6470]">
            Generated once and saved. Listen, edit, then practise saying it yourself.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(["30s", "2m"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                mode === m
                  ? "bg-[#0B2545] text-[#FAF6F0]"
                  : "border border-[#0B2545]/15 bg-white text-[#45515E]"
              }`}
            >
              {m === "30s" ? "30-second pitch" : "2-minute pitch"}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
          {error}
        </p>
      )}
      {savedMsg && <p className="text-[11px] font-medium text-emerald-700">{savedMsg}</p>}

      {!hasGenerated ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#0B2545]/20 bg-white/70 p-4">
          <p className="text-xs text-[#45515E]">
            No pitch saved yet. Generate a 30-second and 2-minute explanation once from your analysed code.
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{generating ? "Generating…" : "Generate pitch"}</span>
          </button>
        </div>
      ) : (
        <>
          <textarea
            value={activePitch}
            onChange={(e) => setActivePitch(e.target.value)}
            rows={mode === "30s" ? 4 : 7}
            aria-label={mode === "30s" ? "Editable 30-second pitch" : "Editable 2-minute pitch"}
            className="w-full rounded-xl border border-[#0B2545]/15 bg-white p-3 text-xs leading-relaxed text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSpeak(activePitch)}
              className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <Volume2 className="h-3.5 w-3.5" /> Listen
            </button>
            {voicePlaying && (
              <button
                type="button"
                onClick={onStopAudio}
                className="inline-flex items-center gap-1 rounded-full bg-red-700 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <VolumeX className="h-3.5 w-3.5" /> Stop
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? "Saving…" : "Save edits"}
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate(true)}
              className="rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-[11px] font-medium text-[#5A6470] hover:text-[#0B2545]"
            >
              Regenerate
            </button>
          </div>

          <div className="space-y-2 border-t border-[#0B2545]/10 pt-3">
            <p className="text-[11px] font-semibold uppercase text-[#0B2545]">
              Say it yourself &amp; check missed points
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={evaluating}
                onClick={() => void toggleRecord()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
                  recording ? "bg-red-700 text-white" : "bg-[#0B2545] text-[#FAF6F0]"
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{recording ? "Stop & check" : "Record (<30s)"}</span>
              </button>
              <input
                value={typedAttempt}
                onChange={(e) => setTypedAttempt(e.target.value)}
                placeholder="Or type your pitch attempt…"
                className="min-w-[180px] flex-1 rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={evaluating || !typedAttempt.trim()}
                onClick={() => void submitTranscript(typedAttempt.trim())}
                className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B2545] disabled:opacity-50"
              >
                {evaluating ? "Checking…" : "Check pitch"}
              </button>
            </div>
          </div>

          {feedback && (
            <div className="space-y-2 rounded-xl border border-[#2E6F9E]/20 bg-white p-3 text-xs">
              <p className="italic text-[#5A6470]">“{feedback.transcript}”</p>
              {feedback.coveredPoints.length > 0 && (
                <div>
                  <p className="font-semibold text-emerald-800">Covered</p>
                  <ul className="mt-0.5 space-y-0.5 text-[#1E242B]">
                    {feedback.coveredPoints.map((pt, i) => (
                      <li key={i}>• {pt}</li>
                    ))}
                  </ul>
                </div>
              )}
              {feedback.missedPoints.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-800">Missed points</p>
                  <ul className="mt-0.5 space-y-0.5 text-[#1E242B]">
                    {feedback.missedPoints.map((pt, i) => (
                      <li key={i}>• {pt}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="font-medium text-[#0B2545]">Next try: {feedback.tip}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
