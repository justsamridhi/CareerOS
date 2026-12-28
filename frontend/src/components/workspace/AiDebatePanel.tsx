import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  HelpCircle,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { SupportedLanguageCode } from "../../services/languageApi";
import {
  speakFlowCoreApi,
  type DebatePosition,
  type SpeakSessionDto,
} from "../../services/speakFlowCoreApi";

interface AiDebatePanelProps {
  language: SupportedLanguageCode;
}

const TOPIC_SUGGESTIONS = [
  "Should AI-generated code require human review before production?",
  "Is remote work better than office work for early-career growth?",
  "Should universities prioritise practical projects over written exams?",
];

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

export function AiDebatePanel({ language }: AiDebatePanelProps) {
  const [topic, setTopic] = useState("");
  const [position, setPosition] = useState<DebatePosition>("for");
  const [session, setSession] = useState<SpeakSessionDto | null>(null);
  const [argumentDraft, setArgumentDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Voice recording & TTS playback
  const [recording, setRecording] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopVoice = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setVoicePlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopVoice();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopVoice]);

  const playAudio = useCallback(
    (audioBase64: string) => {
      stopVoice();
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
      audioRef.current = audio;
      setVoicePlaying(true);
      audio.onended = () => setVoicePlaying(false);
      audio.onerror = () => {
        setVoicePlaying(false);
        setTtsNotice("Voice playback failed; the written reply is shown above.");
      };
      void audio.play().catch(() => {
        setVoicePlaying(false);
        setTtsNotice("Tap Listen to play this reply.");
      });
    },
    [stopVoice],
  );

  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || topic.trim().length < 3) {
      setError("Enter a debate topic to begin.");
      return;
    }
    setError(null);
    setTtsNotice(null);
    setBusy(true);
    const res = await speakFlowCoreApi.createSession({
      activityType: "debate",
      topic: topic.trim(),
      language: language === "hi-IN" ? "hi-IN" : "en-IN",
      debatePosition: position,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSession(res.data.session);
    setArgumentDraft("");
  };

  const submitArgument = async (text: string) => {
    if (!session || busy || text.trim().length < 2) return;
    setError(null);
    setTtsNotice(null);
    setBusy(true);
    const res = await speakFlowCoreApi.submitDebateTurn(session.id, {
      argument: text.trim(),
      voiceEnabled: true,
    });
    if (!res.ok) {
      setBusy(false);
      setError(res.message);
      return;
    }

    setSession(res.data.session);
    setArgumentDraft("");
    if (res.data.audioBase64) {
      playAudio(res.data.audioBase64);
    }

    if (res.data.completedExchanges >= 3) {
      const done = await speakFlowCoreApi.completeDebate(session.id);
      if (done.ok) {
        setSession(done.data.session);
      } else {
        setError(done.message);
      }
    }
    setBusy(false);
  };

  const handleRetrySummary = async () => {
    if (!session || busy) return;
    setError(null);
    setBusy(true);
    const done = await speakFlowCoreApi.completeDebate(session.id);
    if (done.ok) {
      setSession(done.data.session);
    } else {
      setError(done.message);
    }
    setBusy(false);
  };

  const handleListen = async (text: string) => {
    setTtsNotice(null);
    const res = await speakFlowCoreApi.synthesizeTts({
      text,
      language: language === "hi-IN" ? "hi-IN" : "en-IN",
    });
    if (!res.ok) {
      setTtsNotice("Voice reply unavailable right now.");
      return;
    }
    playAudio(res.data.audioBase64);
  };

  const toggleRecord = async () => {
    if (recording) {
      recRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording is not supported in this browser.");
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
                fileName: "debate-turn.webm",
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
            setError(json.error?.message ?? "Transcription failed. Please type your argument.");
            return;
          }
          await submitArgument(json.data.transcript);
        } catch {
          setBusy(false);
          setError("Could not transcribe recording. Please type your argument.");
        }
      };
      rec.start(250);
      setRecording(true);
    } catch {
      setError("Microphone permission denied.");
    }
  };

  const userTurns = session?.debateMessages.filter((m) => m.sender === "user").length ?? 0;

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
          {error}
        </p>
      )}

      {!session ? (
        <form
          onSubmit={handleStart}
          className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
        >
          <div>
            <h2 className="text-xl font-semibold text-[#0B2545]">AI Debate (1v1 · 3 turns)</h2>
            <p className="mt-1 text-xs text-[#5A6470]">
              Speak or type. The opponent argues strictly the opposite side.
            </p>
          </div>

          <input
            aria-label="Debate topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter a statement to debate..."
            className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2.5 text-sm focus:border-[#2E6F9E] focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            {TOPIC_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTopic(s)}
                className="rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs text-[#45515E] hover:border-[#2E6F9E]/40"
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {(["for", "against"] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setPosition(side)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                  position === side
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "border border-[#0B2545]/15 text-[#45515E]"
                }`}
              >
                Argue {side}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Start debate</span>
          </button>
        </form>
      ) : (
        <div className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#0B2545]/10 pb-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                Turn {Math.min(3, userTurns)} of 3 · You argue {session.debatePosition?.toUpperCase()}
              </p>
              <h3 className="mt-0.5 text-lg font-semibold text-[#0B2545]">{session.topic}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {voicePlaying && (
                <button
                  type="button"
                  onClick={stopVoice}
                  className="inline-flex items-center gap-1 rounded-full bg-red-700 px-3 py-1 text-xs font-semibold text-white"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Stop voice
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHelp((p) => !p)}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1 text-xs font-semibold text-[#0B2545]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#2E6F9E]" /> Help
              </button>
              <button
                type="button"
                onClick={() => {
                  stopVoice();
                  setSession(null);
                  setTtsNotice(null);
                }}
                className="text-xs font-semibold text-[#2E6F9E] hover:underline"
              >
                New debate
              </button>
            </div>
          </div>

          {showHelp && (
            <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
              <strong>Help:</strong> State one clear claim, back it with concrete evidence or an
              example, and directly answer your opponent&apos;s strongest point.
            </div>
          )}

          <div className="space-y-3">
            {session.debateMessages.map((msg, idx) => (
              <div
                key={`${msg.sender}-${msg.turnNumber}-${idx}`}
                className={`max-w-[88%] rounded-2xl p-3 text-xs ${
                  msg.sender === "user"
                    ? "ml-auto bg-[#0B2545] text-[#FAF6F0]"
                    : "mr-auto border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 text-[#1E242B]"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-semibold opacity-75">
                    {msg.sender === "user" ? `You · Turn ${msg.turnNumber}` : `Opponent · Turn ${msg.turnNumber}`}
                  </span>
                  {msg.sender === "assistant" && (
                    <button
                      type="button"
                      onClick={() => void handleListen(msg.content)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2E6F9E]"
                    >
                      <Volume2 className="h-3 w-3" /> Listen
                    </button>
                  )}
                </div>
                <p className="leading-relaxed">{msg.content}</p>
              </div>
            ))}
          </div>

          {ttsNotice && <p className="text-xs text-[#5A6470]">{ttsNotice}</p>}

          {userTurns < 3 && !session.debateReport && (
            <div className="flex gap-2 border-t border-[#0B2545]/10 pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleRecord()}
                aria-label={recording ? "Stop recording" : "Speak argument"}
                className={`rounded-full p-2.5 ${
                  recording ? "bg-red-700 text-white" : "border border-[#0B2545]/15 text-[#0B2545]"
                }`}
              >
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                value={argumentDraft}
                onChange={(e) => setArgumentDraft(e.target.value)}
                placeholder={`Speak or type turn ${userTurns + 1}...`}
                className="flex-1 rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-xs"
              />
              <button
                type="button"
                disabled={busy || argumentDraft.trim().length < 2}
                onClick={() => void submitArgument(argumentDraft)}
                aria-label="Send argument"
                className="rounded-full bg-[#0B2545] p-2.5 text-[#FAF6F0] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          )}

          {userTurns >= 3 && !session.debateReport && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
              <span>All 3 turns are saved. Ready to generate your summary.</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRetrySummary()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Retry summary</span>
              </button>
            </div>
          )}

          {session.debateReport && (
            <div className="space-y-3 rounded-2xl border border-[#2E6F9E]/25 bg-[#FAF6F0] p-4 text-xs">
              <p className="font-semibold tracking-wider text-[#2E6F9E] uppercase">Debate Report</p>
              <p>
                <strong className="text-[#0B2545]">What you did well:</strong>{" "}
                {session.debateReport.didWell ?? session.debateReport.strength.explanation}
              </p>
              {session.debateReport.strength.evidenceQuote && (
                <blockquote className="border-l-2 border-emerald-500 pl-3 italic text-[#45515E]">
                  “{session.debateReport.strength.evidenceQuote}”
                </blockquote>
              )}
              {session.debateReport.weakestClaim && (
                <div className="space-y-1.5 rounded-xl border border-[#0B2545]/10 bg-white/80 p-3">
                  <p className="font-semibold text-[#0B2545]">
                    Weakest claim{" "}
                    <span className="ml-1 rounded-full bg-[#DCEBF5] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#2E6F9E]">
                      Missing: {session.debateReport.weakestClaim.missing}
                    </span>
                  </p>
                  {session.debateReport.weakestClaim.quote && (
                    <blockquote className="border-l-2 border-amber-400 pl-3 italic text-[#45515E]">
                      “{session.debateReport.weakestClaim.quote}”
                    </blockquote>
                  )}
                  <p className="text-[#45515E]">{session.debateReport.weakestClaim.explanation}</p>
                  <p>
                    <strong className="text-[#0B2545]">Stronger version:</strong>{" "}
                    {session.debateReport.weakestClaim.strongerVersion}
                  </p>
                  {session.debateReport.weakestClaim.evidenceToFind && (
                    <p className="text-[#5A6470]">
                      <strong className="text-[#0B2545]">Evidence to find:</strong>{" "}
                      {session.debateReport.weakestClaim.evidenceToFind}
                    </p>
                  )}
                </div>
              )}
              <p>
                <strong className="text-[#0B2545]">Practise next:</strong>{" "}
                {session.debateReport.nextPractice ?? session.debateReport.improvement}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
