import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  HelpCircle,
  Loader2,
  LogOut,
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
import { DebateCatAvatar, type DebateCatState } from "./DebateCatAvatar";

interface AiDebatePanelProps {
  language: SupportedLanguageCode;
}

const ACTIVE_SESSION_STORAGE_KEY = "careeros_active_ai_debate_id";

const TOPIC_SUGGESTIONS = [
  "Should AI-generated code require human review before production?",
  "Is remote work better than office work for early-career growth?",
  "Should universities prioritise practical projects over written exams?",
];

const ROUNDS = ["Opening", "Rebuttal", "Closing"] as const;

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

function moderatorAnnouncement(
  topic: string,
  turnIndex: number,
  complete: boolean,
  side: DebatePosition,
): string {
  if (complete) {
    return `Round complete on "${topic}". Review your AI practice scorecard and summary below.`;
  }
  const round = ROUNDS[Math.min(2, turnIndex)] ?? "Closing";
  return `${round} round: It is your turn (${side.toUpperCase()}). Present one clear point or respond to the latest argument.`;
}

function saveActiveId(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, id);
    else window.sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function AiDebatePanel({ language }: AiDebatePanelProps) {
  const [stage, setStage] = useState<"setup" | "id_card" | "arena">("setup");
  const [topic, setTopic] = useState("");
  const [format, setFormat] = useState<"1v1" | "2v2">("1v1");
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

  // Resume an active debate automatically after page refresh
  useEffect(() => {
    let savedId: string | null = null;
    try {
      savedId = window.sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      savedId = null;
    }
    if (!savedId) return;
    void (async () => {
      const res = await speakFlowCoreApi.getSession(savedId);
      if (res.ok && res.data.session.activityType === "debate") {
        setSession(res.data.session);
        setTopic(res.data.session.topic);
        setPosition(res.data.session.debatePosition ?? "for");
        setStage("arena");
      } else {
        saveActiveId(null);
      }
    })();
  }, []);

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

  const handleContinueToIdCard = (e: FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 3) {
      setError("Enter a debate topic to begin.");
      return;
    }
    setError(null);
    setStage("id_card");
  };

  const handleEnterArena = async () => {
    if (busy) return;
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
    saveActiveId(res.data.session.id);
    setArgumentDraft("");
    setStage("arena");
  };

  const handleLeaveArena = () => {
    stopVoice();
    saveActiveId(null);
    setSession(null);
    setTtsNotice(null);
    setError(null);
    setStage("setup");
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
        if (blob.size < 64) {
          setError("Recording was empty. Please speak clearly and try again.");
          return;
        }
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
                languageCode: "en-IN",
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
          if (!sttRes.ok || !json.success || !json.data?.transcript?.trim()) {
            setError(json.error?.message ?? "No speech detected. Please type or try again.");
            return;
          }
          // Populate input so user can check the transcript before sending
          setArgumentDraft(json.data.transcript.trim());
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
  const side: DebatePosition = session?.debatePosition ?? position;
  const oppSide: DebatePosition = side === "for" ? "against" : "for";
  const roundLabel = ROUNDS[Math.min(2, userTurns)] ?? "Closing";
  const debateDone = userTurns >= 3 && Boolean(session?.debateReport);

  const userCatState: DebateCatState = recording ? "listening" : "idle";
  const oppCatState: DebateCatState = busy ? "thinking" : voicePlaying ? "speaking" : "idle";

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
          {error}
        </p>
      )}

      {/* STAGE 1: SETUP */}
      {stage === "setup" && (
        <form
          onSubmit={handleContinueToIdCard}
          className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[#0B2545]">
                Debate the AI ({format})
              </h2>
              <p className="mt-1 text-xs text-[#5A6470]">
                {format === "2v2"
                  ? "User + AI teammate vs two AI opponents with a neutral moderator."
                  : "Three focused exchanges against an AI opponent on the opposite side."}
              </p>
            </div>
            <div className="flex items-center rounded-full border border-[#0B2545]/12 bg-[#FAF6F0] p-0.5 text-xs font-semibold">
              {(["1v1", "2v2"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    format === f
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "text-[#45515E] hover:text-[#0B2545]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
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
            {(["for", "against"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setPosition(s)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                  position === s
                    ? s === "for"
                      ? "bg-[#2E6F9E] text-white"
                      : "bg-[#B42318] text-white"
                    : "border border-[#0B2545]/15 text-[#45515E]"
                }`}
              >
                Argue {s}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
          >
            <span>Continue</span>
          </button>
        </form>
      )}

      {/* STAGE 2: DEBATE ID CARD */}
      {stage === "id_card" && (
        <div className="space-y-4 rounded-3xl border border-[#2E6F9E]/25 bg-white/90 p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0B2545]/10 pb-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[#2E6F9E] uppercase">
                Debate ID Card · {format.toUpperCase()}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold text-[#0B2545]">{topic.trim()}</h2>
            </div>
            <button
              type="button"
              onClick={() => setStage("setup")}
              className="text-xs font-semibold text-[#45515E] hover:text-[#0B2545]"
            >
              Edit
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-around gap-4 rounded-2xl bg-[#FAF6F0] p-4">
            <DebateCatAvatar side={position} name="You" isYou size={56} />
            {format === "2v2" && (
              <DebateCatAvatar side={position} name="AI Teammate" size={50} />
            )}
            <DebateCatAvatar side="neutral" name="Moderator" size={44} />
            <DebateCatAvatar
              side={position === "for" ? "against" : "for"}
              name={format === "2v2" ? "Opponent 1" : "AI Opponent"}
              size={56}
            />
            {format === "2v2" && (
              <DebateCatAvatar
                side={position === "for" ? "against" : "for"}
                name="Opponent 2"
                size={50}
              />
            )}
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-[#0B2545]/10 p-3">
              <p className="font-semibold text-[#0B2545]">Turn order</p>
              <p className="mt-1 text-[#45515E]">
                Opening → Rebuttal → Closing (3 exchanges, alternating sides).
              </p>
            </div>
            <div className="rounded-xl border border-[#0B2545]/10 p-3">
              <p className="font-semibold text-[#0B2545]">Scoring criteria (AI practice feedback)</p>
              <p className="mt-1 text-[#45515E]">
                Claim clarity, Evidence &amp; reasoning, and direct Rebuttal via Sarvam Prism.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnterArena()}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Enter arena</span>
          </button>
        </div>
      )}

      {/* STAGE 3: ARENA */}
      {stage === "arena" && session && (
        <div className="space-y-4 rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-4 shadow-sm sm:p-6">
          {/* Top bar: topic, round, turn */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#0B2545]/10 pb-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {format.toUpperCase()} · {debateDone ? "Complete" : `${roundLabel} round`} · Turn{" "}
                {Math.min(3, userTurns)} of 3
              </p>
              <h3 className="mt-0.5 text-base font-semibold text-[#0B2545] sm:text-lg">
                {session.topic}
              </h3>
            </div>
          </div>

          {/* Centre top: Moderator cat + fixed announcement (no AI call) */}
          <div className="flex items-center justify-center gap-3.5 rounded-2xl bg-[#FAF6F0] px-4 py-3 text-xs text-[#45515E]">
            <DebateCatAvatar side="neutral" name="Moderator" size={58} />
            <p className="max-w-lg text-left leading-relaxed">
              {moderatorAnnouncement(session.topic, userTurns, debateDone, side)}
            </p>
          </div>

          {/* Responsive arena stage: top row on mobile, left/right columns on desktop */}
          <div className="grid items-center gap-4 md:grid-cols-[126px_1fr_126px]">
            {/* Left side: FOR cats */}
            <div className="flex items-center justify-center gap-3 md:flex-col">
              <DebateCatAvatar
                side="for"
                name={side === "for" ? "You" : "AI Opponent"}
                isYou={side === "for"}
                state={side === "for" ? userCatState : oppCatState}
                size={84}
              />
              {format === "2v2" && (
                <DebateCatAvatar
                  side="for"
                  name={side === "for" ? "Teammate" : "Opponent 2"}
                  state="idle"
                  size={68}
                />
              )}
            </div>

            {/* Centre: scrollable transcript */}
            <div className="max-h-[300px] space-y-2.5 overflow-y-auto rounded-2xl border border-[#0B2545]/8 bg-[#FAF6F0]/50 p-3">
              {session.debateMessages.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#5A6470]">
                  Speak or type your opening argument below.
                </p>
              ) : (
                session.debateMessages.map((msg, idx) => (
                  <div
                    key={`${msg.sender}-${msg.turnNumber}-${idx}`}
                    className={`max-w-[92%] rounded-2xl p-3 text-xs ${
                      msg.sender === "user"
                        ? "ml-auto bg-[#0B2545] text-[#FAF6F0]"
                        : "mr-auto border border-[#2E6F9E]/20 bg-[#DCEBF5]/55 text-[#1E242B]"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold opacity-75">
                        {msg.sender === "user"
                          ? `You · Turn ${msg.turnNumber}`
                          : `Opponent · Turn ${msg.turnNumber}`}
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
                ))
              )}
            </div>

            {/* Right side: AGAINST cats */}
            <div className="flex items-center justify-center gap-3 md:flex-col">
              <DebateCatAvatar
                side="against"
                name={side === "against" ? "You" : "AI Opponent"}
                isYou={side === "against"}
                state={oppSide === "against" ? oppCatState : userCatState}
                size={84}
              />
              {format === "2v2" && (
                <DebateCatAvatar
                  side="against"
                  name={side === "against" ? "Teammate" : "Opponent 2"}
                  state="idle"
                  size={68}
                />
              )}
            </div>
          </div>

          {showHelp && (
            <div className="rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
              <strong>Help:</strong> State one clear claim, back it with concrete evidence or an
              example, and directly answer your opponent&apos;s strongest point.
            </div>
          )}

          {ttsNotice && <p className="text-xs text-[#5A6470]">{ttsNotice}</p>}

          {/* Input composer (check transcript before sending) */}
          {userTurns < 3 && !session.debateReport && (
            <div className="flex gap-2">
              <input
                value={argumentDraft}
                onChange={(e) => setArgumentDraft(e.target.value)}
                placeholder={`Speak or type turn ${userTurns + 1} (${roundLabel})...`}
                className="min-w-0 flex-1 rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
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

          {/* Retry summary when all 3 turns saved */}
          {userTurns >= 3 && !session.debateReport && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
              <span>All 3 turns are saved. Ready to generate your scorecard &amp; summary.</span>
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

          {/* Scorecard */}
          {session.debateReport?.prismScorecard && (
            <div className="space-y-3 rounded-2xl border border-[#0B2545]/12 bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold tracking-wider text-[#0B2545] uppercase">
                  Scorecard · AI practice feedback
                </p>
                <span className="rounded-full bg-[#0B2545] px-3 py-0.5 font-mono text-[11px] font-bold text-[#FAF6F0]">
                  {session.debateReport.prismScorecard.totalScore}/100
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["Claim", session.debateReport.prismScorecard.claim],
                    ["Evidence", session.debateReport.prismScorecard.evidence],
                    ["Rebuttal", session.debateReport.prismScorecard.rebuttal],
                  ] as const
                ).map(([label, item]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-3"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#0B2545]">
                      <span>{label}</span>
                      <span className="font-mono text-[#2E6F9E]">
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#45515E]">{item.tip}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Summary report */}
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

          {/* Bottom arena controls: Mic, Type, Help, Stop voice, Leave */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0B2545]/10 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || debateDone}
                onClick={() => void toggleRecord()}
                aria-label={recording ? "Stop recording" : "Speak argument"}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  recording
                    ? "bg-red-700 text-white"
                    : "border border-[#0B2545]/15 bg-white text-[#0B2545]"
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{recording ? "Stop mic" : "Mic"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHelp((p) => !p)}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#2E6F9E]" /> Help
              </button>
              {voicePlaying && (
                <button
                  type="button"
                  onClick={stopVoice}
                  className="inline-flex items-center gap-1 rounded-full bg-red-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <VolumeX className="h-3.5 w-3.5" /> Stop voice
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleLeaveArena}
              className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#45515E] hover:text-[#0B2545]"
            >
              <LogOut className="h-3.5 w-3.5" /> Leave
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
