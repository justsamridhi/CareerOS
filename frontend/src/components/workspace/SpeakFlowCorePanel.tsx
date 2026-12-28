import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  History,
  Info,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  speakFlowCoreApi,
  type AttemptComparisonDto,
  type DebatePosition,
  type SpeakLanguage,
  type SpeakPurpose,
  type SpeakSessionDto,
} from "../../services/speakFlowCoreApi";
import { chunkAudioBlobToWav } from "../../utils/audioChunker";

export type SpeakFlowCoreMode = "practice" | "debate" | "history";

interface SpeakFlowCorePanelProps {
  initialMode?: SpeakFlowCoreMode;
  hideSubNav?: boolean;
}

const MAX_RECORDING_SECONDS = 60;

const PURPOSE_OPTIONS: Array<{
  id: SpeakPurpose;
  label: string;
  description: string;
}> = [
  {
    id: "interview",
    label: "Interview",
    description: "Answer a behavioural or role-specific question clearly.",
  },
  {
    id: "presentation",
    label: "Presentation",
    description: "Pitch an idea or explain a project in under a minute.",
  },
  {
    id: "casual",
    label: "Casual conversation",
    description: "Share an experience or opinion naturally and concisely.",
  },
];

const TOPIC_EXAMPLES: Record<SpeakPurpose, string[]> = {
  interview: [
    "Tell me about a time you solved a difficult problem.",
    "Why are you interested in this role?",
  ],
  presentation: [
    "Explain a project you built to a non-technical stakeholder.",
    "Walk through the biggest trade-off in your last decision.",
  ],
  casual: [
    "Describe a skill you are currently working to improve.",
    "Talk about a book, course, or idea that changed your view.",
  ],
};

const DEBATE_EXAMPLES = [
  "Remote work is better than office work for early-career growth.",
  "AI coding assistants help students learn faster.",
  "Four-day work weeks should become standard across industries.",
];

function formatSessionStatus(status: SpeakSessionDto["status"]): string {
  switch (status) {
    case "in_progress":
      return "In progress";
    case "summary_pending":
      return "Summary pending";
    case "transcribed":
      return "Transcribed";
    case "completed":
      return "Completed";
    default:
      return "Created";
  }
}

function formatSeconds(total: number): string {
  const mins = Math.floor(total / 60);
  const secs = Math.max(0, Math.floor(total % 60));
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SpeakFlowCorePanel({
  initialMode = "practice",
  hideSubNav = false,
}: SpeakFlowCorePanelProps) {
  const [mode, setMode] = useState<SpeakFlowCoreMode>(initialMode);

  // Practice setup
  const [language, setLanguage] = useState<SpeakLanguage>("en-IN");
  const [purpose, setPurpose] = useState<SpeakPurpose>("interview");
  const [topic, setTopic] = useState("");
  const [retrySourceSession, setRetrySourceSession] = useState<SpeakSessionDto | null>(null);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [remainingSec, setRemainingSec] = useState(MAX_RECORDING_SECONDS);
  const [audioLevel, setAudioLevel] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState<number>(0);
  const [consentChecked, setConsentChecked] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  // Processing & report
  const [processingStep, setProcessingStep] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<SpeakSessionDto | null>(null);
  const [reportComparison, setReportComparison] = useState<AttemptComparisonDto | null>(null);

  // Debate state
  const [debateLanguage, setDebateLanguage] = useState<SpeakLanguage>("en-IN");
  const [debateTopic, setDebateTopic] = useState("");
  const [debatePosition, setDebatePosition] = useState<DebatePosition>("for");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [debateSession, setDebateSession] = useState<SpeakSessionDto | null>(null);
  const [debateArgument, setDebateArgument] = useState("");
  const [debateLoading, setDebateLoading] = useState(false);
  const [debateError, setDebateError] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [playingMsgIndex, setPlayingMsgIndex] = useState<number | null>(null);
  const [ttsLoadingIndex, setTtsLoadingIndex] = useState<number | null>(null);

  // History state
  const [sessions, setSessions] = useState<SpeakSessionDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Refs for cleanup
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordedStartRef = useRef<number>(0);
  const recordedUrlRef = useRef<string | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const stopTracksAndMeter = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopTtsPlayback = useCallback(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    setPlayingMsgIndex(null);
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      stopTracksAndMeter();
      stopTtsPlayback();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
    };
  }, [stopTracksAndMeter, stopTtsPlayback]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    const res = await speakFlowCoreApi.listSessions();
    if (!res.ok) {
      setHistoryError(res.message);
      setHistoryLoading(false);
      return;
    }
    setSessions(res.data.sessions);
    setHistoryLoading(false);
  }, []);

  useEffect(() => {
    if (mode === "history") {
      void loadHistory();
    }
  }, [mode, loadHistory]);

  const clearRecording = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordedDurationSec(0);
    setRemainingSec(MAX_RECORDING_SECONDS);
    setConsentChecked(false);
    setRecordError(null);
    setPracticeError(null);
  }, []);

  const handleStartRecording = async () => {
    setRecordError(null);
    setPracticeError(null);

    if (!topic.trim()) {
      setRecordError("Enter a topic before you start recording.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordError("Audio recording is not supported in this browser.");
      return;
    }

    clearRecording();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setRecordError(
        "Microphone access was denied. Allow microphone permission in your browser settings to record.",
      );
      return;
    }

    mediaStreamRef.current = stream;
    audioChunksRef.current = [];

    // Live audio level meter
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] ?? 0;
          const avg = data.length > 0 ? sum / data.length : 0;
          setAudioLevel(Math.min(100, Math.round((avg / 140) * 100)));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }
    } catch {
      // Meter is optional; recording still proceeds.
    }

    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    recordedStartRef.current = Date.now();

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stopTracksAndMeter();
      const elapsed = Math.min(
        MAX_RECORDING_SECONDS,
        Math.max(1, Math.round((Date.now() - recordedStartRef.current) / 1000)),
      );
      const blob = new Blob(audioChunksRef.current, {
        type: recorder.mimeType || "audio/webm",
      });
      const url = URL.createObjectURL(blob);
      recordedUrlRef.current = url;
      setRecordedBlob(blob);
      setRecordedUrl(url);
      setRecordedDurationSec(elapsed);
      setIsRecording(false);
    };

    recorder.start(250);
    setIsRecording(true);
    setRemainingSec(MAX_RECORDING_SECONDS);

    timerRef.current = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
            mediaRecorderRef.current.stop();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSubmitPractice = async () => {
    if (!recordedBlob || !consentChecked || processingStep) return;
    setPracticeError(null);

    try {
      setProcessingStep("Preparing audio chunks…");
      const chunked = await chunkAudioBlobToWav(recordedBlob);

      setProcessingStep("Creating session…");
      let sessionId: string;
      if (retrySourceSession) {
        const retryRes = await speakFlowCoreApi.retrySession(retrySourceSession.id);
        if (!retryRes.ok) {
          setPracticeError(retryRes.message);
          setProcessingStep(null);
          return;
        }
        sessionId = retryRes.data.session.id;
      } else {
        const createRes = await speakFlowCoreApi.createSession({
          activityType: "practice",
          purpose,
          topic: topic.trim(),
          language,
        });
        if (!createRes.ok) {
          setPracticeError(createRes.message);
          setProcessingStep(null);
          return;
        }
        sessionId = createRes.data.session.id;
      }

      setProcessingStep("Transcribing your speech…");
      const transRes = await speakFlowCoreApi.transcribeChunks(sessionId, {
        durationSeconds: chunked.durationSeconds || recordedDurationSec || 1,
        consentGiven: true,
        chunks: chunked.chunks,
      });
      if (!transRes.ok) {
        setPracticeError(transRes.message);
        setProcessingStep(null);
        return;
      }

      setProcessingStep("Generating grounded feedback…");
      const analyzeRes = await speakFlowCoreApi.analyzeSession(sessionId);
      if (!analyzeRes.ok) {
        setPracticeError(analyzeRes.message);
        setProcessingStep(null);
        return;
      }

      setActiveReport(analyzeRes.data.session);
      setReportComparison(analyzeRes.data.comparison);
      setRetrySourceSession(null);
      clearRecording();
      setProcessingStep(null);
    } catch (err) {
      setPracticeError(
        err instanceof Error
          ? err.message
          : "Could not process your recording. Please retake and try again.",
      );
      setProcessingStep(null);
    }
  };

  const handleTryAgainFromReport = (report: SpeakSessionDto) => {
    setLanguage(report.language);
    setPurpose(report.purpose ?? "interview");
    setTopic(report.topic);
    setRetrySourceSession(report);
    setActiveReport(null);
    setReportComparison(null);
    clearRecording();
    setMode("practice");
  };

  const playBase64Audio = useCallback(
    async (audioBase64: string, msgIndex: number) => {
      stopTtsPlayback();
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
      ttsAudioRef.current = audio;
      setPlayingMsgIndex(msgIndex);
      audio.onended = () => setPlayingMsgIndex(null);
      audio.onerror = () => {
        setPlayingMsgIndex(null);
        setTtsNotice("Audio playback failed, but the written reply is available above.");
      };
      try {
        await audio.play();
      } catch {
        setPlayingMsgIndex(null);
        setTtsNotice("Click Play to listen to this reply.");
      }
    },
    [stopTtsPlayback],
  );

  const handleStartDebate = async (event: FormEvent) => {
    event.preventDefault();
    setDebateError(null);
    setTtsNotice(null);
    if (debateTopic.trim().length < 2) {
      setDebateError("Enter a debate topic first.");
      return;
    }

    setDebateLoading(true);
    const res = await speakFlowCoreApi.createSession({
      activityType: "debate",
      topic: debateTopic.trim(),
      language: debateLanguage,
      debatePosition,
    });
    setDebateLoading(false);
    if (!res.ok) {
      setDebateError(res.message);
      return;
    }
    setDebateSession(res.data.session);
    setDebateArgument("");
  };

  const handleSubmitDebateTurn = async (event: FormEvent) => {
    event.preventDefault();
    if (!debateSession || debateLoading) return;
    setDebateError(null);
    setTtsNotice(null);

    if (debateArgument.trim().length < 2) {
      setDebateError("Write your argument before sending.");
      return;
    }

    setDebateLoading(true);
    const res = await speakFlowCoreApi.submitDebateTurn(debateSession.id, {
      argument: debateArgument.trim(),
      voiceEnabled,
    });
    if (!res.ok) {
      setDebateError(res.message);
      setDebateLoading(false);
      return;
    }

    setDebateSession(res.data.session);
    setDebateArgument("");

    if (res.data.audioBase64 && voiceEnabled) {
      const assistantIdx = res.data.session.debateMessages.length - 1;
      void playBase64Audio(res.data.audioBase64, assistantIdx);
    } else if (voiceEnabled && !res.data.audioBase64) {
      setTtsNotice("Voice reply was unavailable this turn; the written counterargument is shown.");
    }

    if (res.data.completedExchanges >= 3) {
      const completeRes = await speakFlowCoreApi.completeDebate(debateSession.id);
      if (completeRes.ok) {
        setDebateSession(completeRes.data.session);
      } else {
        setDebateError(completeRes.message);
      }
    }

    setDebateLoading(false);
  };

  const handleRetryDebateSummary = async () => {
    if (!debateSession || debateLoading) return;
    setDebateError(null);
    setDebateLoading(true);
    const completeRes = await speakFlowCoreApi.completeDebate(debateSession.id);
    if (completeRes.ok) {
      setDebateSession(completeRes.data.session);
    } else {
      setDebateError(completeRes.message);
    }
    setDebateLoading(false);
  };

  const handleManualTts = async (text: string, msgIndex: number, lang: SpeakLanguage) => {
    if (playingMsgIndex === msgIndex) {
      stopTtsPlayback();
      return;
    }
    setTtsNotice(null);
    setTtsLoadingIndex(msgIndex);
    const res = await speakFlowCoreApi.synthesizeTts({ text, language: lang });
    setTtsLoadingIndex(null);
    if (!res.ok) {
      setTtsNotice("Could not generate voice audio right now. The written text is unaffected.");
      return;
    }
    void playBase64Audio(res.data.audioBase64, msgIndex);
  };

  const handleOpenHistorySession = async (id: string) => {
    setHistoryError(null);
    const res = await speakFlowCoreApi.getSession(id);
    if (!res.ok) {
      setHistoryError(res.message);
      return;
    }
    if (res.data.session.activityType === "debate") {
      setDebateSession(res.data.session);
      setMode("debate");
    } else {
      setActiveReport(res.data.session);
      setReportComparison(res.data.comparison);
      setMode("practice");
    }
  };

  const handleDeleteSession = async (id: string) => {
    setDeletingId(id);
    const res = await speakFlowCoreApi.deleteSession(id);
    setDeletingId(null);
    if (!res.ok) {
      setHistoryError(res.message);
      return;
    }
    setSessions((prev) => prev.filter((item) => item.id !== id));
    if (activeReport?.id === id) {
      setActiveReport(null);
      setReportComparison(null);
    }
    if (debateSession?.id === id) {
      setDebateSession(null);
    }
  };

  const userDebateTurns =
    debateSession?.debateMessages.filter((m) => m.sender === "user").length ?? 0;

  return (
    <div className="space-y-6">
      {/* Sub-navigation within SpeakFlow Core (hidden when hosted in restructured SpeakFlowShell) */}
      {!hideSubNav && (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode("practice")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            mode === "practice"
              ? "bg-[#2E6F9E] text-white"
              : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
          }`}
        >
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Voice Practice</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("debate")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            mode === "debate"
              ? "bg-[#2E6F9E] text-white"
              : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
          }`}
        >
          <Swords className="h-3.5 w-3.5" aria-hidden="true" />
          <span>3-Turn Debate</span>
        </button>
        <button
          type="button"
          onClick={() => setMode("history")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            mode === "history"
              ? "bg-[#2E6F9E] text-white"
              : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
          }`}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          <span>History</span>
        </button>
      </div>
      )}

      {hideSubNav && (mode === "practice" && activeReport || mode === "debate" && debateSession) && (
        <button
          type="button"
          onClick={() => {
            setActiveReport(null);
            setReportComparison(null);
            setDebateSession(null);
            setMode("history");
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
        >
          <span>← Back to History</span>
        </button>
      )}

      {/* PRACTICE MODE */}
      {mode === "practice" && !activeReport && (
        <div className="rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 shadow-sm backdrop-blur sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {retrySourceSession
                  ? `Retry Attempt ${retrySourceSession.attemptNumber + 1}`
                  : "SpeakFlow Core · Practise"}
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">
                Record up to 60 seconds and get grounded feedback
              </h2>
            </div>
            {retrySourceSession && (
              <button
                type="button"
                onClick={() => {
                  setRetrySourceSession(null);
                  setTopic("");
                }}
                className="text-xs font-semibold text-[#2E6F9E] hover:underline"
              >
                Start fresh topic
              </button>
            )}
          </div>

          {/* Language cards (hidden in English-only SpeakFlowShell) */}
          {!hideSubNav && (
          <div className="mt-6">
            <p className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
              Language
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {(
                [
                  { code: "en-IN", label: "English (India)", sub: "en-IN" },
                  { code: "hi-IN", label: "Hindi", sub: "hi-IN · हिन्दी" },
                ] as const
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  disabled={Boolean(retrySourceSession) || isRecording}
                  onClick={() => setLanguage(item.code)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    language === item.code
                      ? "border-[#2E6F9E] bg-[#DCEBF5]/60 shadow-sm"
                      : "border-[#0B2545]/10 bg-[#FAF6F0]/50 hover:border-[#2E6F9E]/40"
                  } disabled:opacity-65`}
                >
                  <p className="text-sm font-semibold text-[#0B2545]">{item.label}</p>
                  <p className="mt-0.5 text-xs text-[#5A6470]">{item.sub}</p>
                </button>
              ))}
            </div>
          </div>
          )}

          {/* Purpose cards */}
          <div className="mt-6">
            <p className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
              Purpose
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {PURPOSE_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={Boolean(retrySourceSession) || isRecording}
                  onClick={() => setPurpose(item.id)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    purpose === item.id
                      ? "border-[#2E6F9E] bg-[#DCEBF5]/60 shadow-sm"
                      : "border-[#0B2545]/10 bg-[#FAF6F0]/50 hover:border-[#2E6F9E]/40"
                  } disabled:opacity-65`}
                >
                  <p className="text-sm font-semibold text-[#0B2545]">{item.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A6470]">{item.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Topic input */}
          <div className="mt-6">
            <label htmlFor="speakflow-topic" className="block text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
              Topic
            </label>
            <input
              id="speakflow-topic"
              type="text"
              value={topic}
              disabled={Boolean(retrySourceSession) || isRecording}
              onChange={(e) => {
                setTopic(e.target.value);
                if (recordError) setRecordError(null);
              }}
              placeholder="What would you like to speak about?"
              className="mt-2 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-3 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none disabled:opacity-65"
            />
            {!retrySourceSession && (
              <div className="mt-2 flex flex-wrap gap-2">
                {TOPIC_EXAMPLES[purpose].map((example) => (
                  <button
                    key={example}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setTopic(example)}
                    className="rounded-full border border-[#0B2545]/10 bg-white px-3 py-1 text-xs text-[#45515E] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
                  >
                    {example}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recording area */}
          <div className="mt-7 rounded-2xl border border-[#2E6F9E]/15 bg-gradient-to-br from-[#FAF6F0] to-[#DCEBF5]/45 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-3xl font-semibold text-[#0B2545]">
                  {formatSeconds(remainingSec)}
                </p>
                <p className="mt-0.5 text-xs text-[#5A6470]">
                  {isRecording
                    ? "Recording… stops automatically at 60 seconds."
                    : recordedBlob
                      ? `Recorded ${recordedDurationSec}s. Listen back before submitting.`
                      : "Press record when you are ready."}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isRecording && !recordedBlob && (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>Start Recording</span>
                  </button>
                )}

                {isRecording && (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex items-center gap-2 rounded-full bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Stop Recording</span>
                  </button>
                )}

                {recordedBlob && !processingStep && (
                  <button
                    type="button"
                    onClick={clearRecording}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#F3EDE2]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retake</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live level bar */}
            {isRecording && (
              <div className="mt-4" aria-label="Live microphone level">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0B2545]/10">
                  <div
                    className="h-full rounded-full bg-[#2E6F9E] transition-all duration-100"
                    style={{ width: `${Math.max(4, audioLevel)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Playback + consent + explicit submit */}
            {recordedUrl && recordedBlob && (
              <div className="mt-5 space-y-4 border-t border-[#0B2545]/10 pt-4">
                <audio controls src={recordedUrl} className="w-full" aria-label="Recording playback" />

                <label className="flex items-start gap-2.5 text-xs text-[#1E242B]">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#0B2545]/25 text-[#2E6F9E]"
                  />
                  <span>
                    I consent to uploading this recording in memory for transcription and feedback.
                    Raw audio is not saved to the database.
                  </span>
                </label>

                <button
                  type="button"
                  disabled={!consentChecked || Boolean(processingStep)}
                  onClick={() => void handleSubmitPractice()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#2E6F9E] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {processingStep ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{processingStep}</span>
                    </>
                  ) : (
                    <span>Submit for analysis</span>
                  )}
                </button>
              </div>
            )}

            {recordError && (
              <p role="alert" className="mt-4 text-xs font-medium text-red-700">
                {recordError}
              </p>
            )}
            {practiceError && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
                {practiceError}
              </p>
            )}
          </div>
        </div>
      )}

      {/* REPORT VIEW */}
      {mode === "practice" && activeReport && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#2E6F9E]/20 bg-white/90 p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  Attempt {activeReport.attemptNumber} · {activeReport.language}
                  {activeReport.purpose ? ` · ${activeReport.purpose}` : ""}
                </p>
                <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">
                  {activeReport.topic}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleTryAgainFromReport(activeReport)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Try again</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveReport(null);
                    setReportComparison(null);
                    setRetrySourceSession(null);
                  }}
                  className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#F3EDE2]"
                >
                  New topic
                </button>
              </div>
            </div>

            {/* Deterministic measures */}
            {activeReport.measures && (
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-4">
                  <p className="text-xs font-medium text-[#5A6470]">Speaking pace</p>
                  <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                    {activeReport.measures.paceWpm !== null
                      ? `${activeReport.measures.paceWpm} WPM`
                      : "Unavailable"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5A6470]">
                    {activeReport.measures.wordCount} words measured
                  </p>
                </div>

                <div className="rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-4">
                  <p className="text-xs font-medium text-[#5A6470]">Pauses (≥ 0.8s)</p>
                  {activeReport.measures.pauseAvailable &&
                  activeReport.measures.pauseCount !== null ? (
                    <>
                      <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                        {activeReport.measures.pauseCount} pauses
                      </p>
                      <p className="mt-1 text-[11px] text-[#5A6470]">
                        Total {activeReport.measures.totalPauseDuration ?? 0}s · Longest{" "}
                        {activeReport.measures.longestPause ?? 0}s
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-[#5A6470]">
                      Word timestamps were not returned for this recording, so pauses are hidden.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-4">
                  <p className="text-xs font-medium text-[#5A6470]">Filler words</p>
                  {activeReport.measures.fillerAvailable &&
                  activeReport.measures.fillerWordCount !== null ? (
                    <>
                      <p className="mt-1 text-2xl font-semibold text-[#0B2545]">
                        {activeReport.measures.fillerWordCount}
                      </p>
                      <p className="mt-1 text-[11px] text-[#5A6470]">
                        {activeReport.measures.detectedFillers.length > 0
                          ? activeReport.measures.detectedFillers
                              .map((f) => `${f.phrase} (${f.count})`)
                              .join(", ")
                          : "None detected in this transcript"}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-[#5A6470]">Unavailable for this transcript.</p>
                  )}
                </div>
              </div>
            )}

            {/* Comparison against previous attempt */}
            {reportComparison && reportComparison.summaryNotes.length > 0 && (
              <div className="mt-5 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-4">
                <p className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                  Compared with previous attempt
                </p>
                <ul className="mt-2 space-y-1 text-sm text-[#1E242B]">
                  {reportComparison.summaryNotes.map((note) => (
                    <li key={note}>• {note}</li>
                  ))}
                </ul>
                <p className="mt-2 flex items-start gap-1.5 text-[11px] text-[#45515E]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2E6F9E]" aria-hidden="true" />
                  <span>
                    Faster pace is not always better. Only measures available in both attempts are
                    compared.
                  </span>
                </p>
              </div>
            )}

            {/* Strength & Improvement */}
            {activeReport.feedback && (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {activeReport.feedback.strength && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 uppercase">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Strength</span>
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-[#0B2545]">
                      {activeReport.feedback.strength.title}
                    </p>
                    <blockquote className="mt-2 border-l-2 border-emerald-400 pl-3 text-xs italic text-[#45515E]">
                      “{activeReport.feedback.strength.evidenceQuote}”
                    </blockquote>
                    <p className="mt-2 text-xs leading-relaxed text-[#1E242B]">
                      {activeReport.feedback.strength.explanation}
                    </p>
                  </div>
                )}

                {activeReport.feedback.improvement && (
                  <div className="rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/35 p-4">
                    <p className="text-xs font-semibold text-[#2E6F9E] uppercase">
                      Next improvement
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-[#0B2545]">
                      {activeReport.feedback.improvement.title}
                    </p>
                    <blockquote className="mt-2 border-l-2 border-[#2E6F9E] pl-3 text-xs italic text-[#45515E]">
                      “{activeReport.feedback.improvement.evidenceQuote}”
                    </blockquote>
                    <p className="mt-2 text-xs leading-relaxed text-[#1E242B]">
                      {activeReport.feedback.improvement.actionableStep}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Structure feedback */}
            {activeReport.feedback?.structureFeedback && (
              <div className="mt-5 rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-4">
                <p className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                  Structure
                </p>
                <p className="mt-1.5 text-sm text-[#1E242B]">
                  {activeReport.feedback.structureFeedback.observation}
                </p>
                <p className="mt-1 text-xs text-[#45515E]">
                  Suggestion: {activeReport.feedback.structureFeedback.suggestion}
                </p>
              </div>
            )}

            {/* Grammar & phrasing */}
            {activeReport.feedback &&
              (activeReport.feedback.grammarCorrections.length > 0 ||
                activeReport.feedback.betterPhrases.length > 0) && (
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {activeReport.feedback.grammarCorrections.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        Grammar notes
                      </h3>
                      {activeReport.feedback.grammarCorrections.map((item, idx) => (
                        <div
                          key={`${item.originalQuote}-${idx}`}
                          className="rounded-xl border border-[#0B2545]/10 bg-white p-3 text-xs"
                        >
                          <p className="text-[#5A6470] line-through">{item.originalQuote}</p>
                          <p className="mt-1 font-semibold text-[#0B2545]">
                            {item.suggestedCorrection}
                          </p>
                          <p className="mt-1 text-[#45515E]">{item.explanation}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeReport.feedback.betterPhrases.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        Clearer phrasing
                      </h3>
                      {activeReport.feedback.betterPhrases.map((item, idx) => (
                        <div
                          key={`${item.originalQuote}-${idx}`}
                          className="rounded-xl border border-[#0B2545]/10 bg-white p-3 text-xs"
                        >
                          <p className="text-[#5A6470]">“{item.originalQuote}”</p>
                          <p className="mt-1 font-semibold text-[#2E6F9E]">
                            → “{item.alternative}”
                          </p>
                          <p className="mt-1 text-[#45515E]">{item.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {/* Transcript */}
            <div className="mt-6 border-t border-[#0B2545]/10 pt-5">
              <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                Transcript
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1E242B]">
                {activeReport.transcript}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* DEBATE MODE */}
      {mode === "debate" && (
        <div className="rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 shadow-sm sm:p-8">
          {!debateSession ? (
            <form onSubmit={handleStartDebate} className="space-y-5">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                  SpeakFlow Core · Debate
                </p>
                <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">
                  Three focused exchanges against the opposite side
                </h2>
              </div>

              <div>
                <label htmlFor="debate-topic-input" className="block text-xs font-semibold text-[#0B2545] uppercase">
                  Debate topic
                </label>
                <input
                  id="debate-topic-input"
                  type="text"
                  value={debateTopic}
                  onChange={(e) => setDebateTopic(e.target.value)}
                  placeholder="Enter a statement to debate..."
                  className="mt-2 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-3 text-sm focus:border-[#2E6F9E] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {DEBATE_EXAMPLES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDebateTopic(item)}
                      className="rounded-full border border-[#0B2545]/10 bg-white px-3 py-1 text-xs text-[#45515E] hover:border-[#2E6F9E]/40"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-xs font-semibold text-[#0B2545] uppercase">Your position</p>
                  <div className="mt-2 flex gap-2">
                    {(["for", "against"] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setDebatePosition(pos)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                          debatePosition === pos
                            ? "bg-[#0B2545] text-[#FAF6F0]"
                            : "border border-[#0B2545]/15 text-[#45515E]"
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#0B2545] uppercase">Language</p>
                  <div className="mt-2 flex gap-2">
                    {(["en-IN", "hi-IN"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setDebateLanguage(lang)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                          debateLanguage === lang
                            ? "bg-[#2E6F9E] text-white"
                            : "border border-[#0B2545]/15 text-[#45515E]"
                        }`}
                      >
                        {lang === "en-IN" ? "English" : "Hindi"}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[#1E242B]">
                  <input
                    type="checkbox"
                    checked={voiceEnabled}
                    onChange={(e) => setVoiceEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-[#0B2545]/25 text-[#2E6F9E]"
                  />
                  <span>Play AI voice replies</span>
                </label>
              </div>

              {debateError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {debateError}
                </p>
              )}

              <button
                type="submit"
                disabled={debateLoading}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
              >
                {debateLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>Start 3-turn debate</span>
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                    Exchange {Math.min(3, userDebateTurns)} of 3 · You argue{" "}
                    {debateSession.debatePosition?.toUpperCase()}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-[#0B2545]">
                    {debateSession.topic}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopTtsPlayback();
                    setDebateSession(null);
                    setDebateError(null);
                    setTtsNotice(null);
                  }}
                  className="text-xs font-semibold text-[#2E6F9E] hover:underline"
                >
                  New debate
                </button>
              </div>

              {/* Conversation */}
              <div className="space-y-3">
                {debateSession.debateMessages.length === 0 && (
                  <p className="text-sm text-[#5A6470]">
                    Present your opening argument below. The AI will argue strictly the opposite
                    side.
                  </p>
                )}

                {debateSession.debateMessages.map((msg, idx) => (
                  <div
                    key={`${msg.sender}-${msg.turnNumber}-${idx}`}
                    className={`rounded-2xl p-4 text-sm ${
                      msg.sender === "user"
                        ? "ml-auto max-w-[85%] bg-[#0B2545] text-[#FAF6F0]"
                        : "mr-auto max-w-[88%] border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 text-[#1E242B]"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold opacity-75">
                        {msg.sender === "user" ? `You · Turn ${msg.turnNumber}` : `Opponent · Turn ${msg.turnNumber}`}
                      </span>
                      {msg.sender === "assistant" && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleManualTts(msg.content, idx, debateSession.language)
                          }
                          disabled={ttsLoadingIndex === idx}
                          className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B2545] hover:bg-white"
                        >
                          {ttsLoadingIndex === idx ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : playingMsgIndex === idx ? (
                            <VolumeX className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{playingMsgIndex === idx ? "Stop" : "Play"}</span>
                        </button>
                      )}
                    </div>
                    <p className="leading-relaxed">{msg.content}</p>
                  </div>
                ))}
              </div>

              {ttsNotice && (
                <p role="status" className="text-xs text-[#45515E]">
                  {ttsNotice}
                </p>
              )}

              {debateError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
                  {debateError}
                </p>
              )}

              {/* Input form while < 3 turns */}
              {userDebateTurns < 3 && !debateSession.debateReport && (
                <form onSubmit={handleSubmitDebateTurn} className="space-y-3 border-t border-[#0B2545]/10 pt-4">
                  <textarea
                    rows={3}
                    value={debateArgument}
                    onChange={(e) => setDebateArgument(e.target.value)}
                    placeholder={`Write your argument for turn ${userDebateTurns + 1}...`}
                    className="w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-4 text-sm focus:border-[#2E6F9E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={debateLoading}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
                  >
                    {debateLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>Send argument</span>
                  </button>
                </form>
              )}

              {/* Retry summary when all 3 turns are saved but report is missing */}
              {userDebateTurns >= 3 && !debateSession.debateReport && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 p-3 text-xs text-[#0B2545]">
                  <span>All 3 turns are saved. Retry to generate your debate summary.</span>
                  <button
                    type="button"
                    disabled={debateLoading}
                    onClick={() => void handleRetryDebateSummary()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-50"
                  >
                    {debateLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>Retry summary</span>
                  </button>
                </div>
              )}

              {/* Final debate report */}
              {debateSession.debateReport && (
                <div className="rounded-2xl border border-[#2E6F9E]/25 bg-[#FAF6F0] p-5">
                  <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                    Debate summary
                  </p>
                  <div className="mt-3 space-y-3 text-sm text-[#1E242B]">
                    <div>
                      <p className="text-xs font-semibold text-emerald-800">What you did well</p>
                      <p className="mt-0.5 text-xs">
                        {debateSession.debateReport.didWell ??
                          debateSession.debateReport.strength.explanation}
                      </p>
                      {debateSession.debateReport.strength.evidenceQuote && (
                        <blockquote className="mt-1 border-l-2 border-emerald-400 pl-3 text-xs italic text-[#45515E]">
                          “{debateSession.debateReport.strength.evidenceQuote}”
                        </blockquote>
                      )}
                    </div>
                    {debateSession.debateReport.weakestClaim && (
                      <div className="space-y-1.5 rounded-xl border border-[#0B2545]/10 bg-white/80 p-3 text-xs">
                        <p className="font-semibold text-[#0B2545]">
                          Weakest claim{" "}
                          <span className="ml-1 rounded-full bg-[#DCEBF5] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#2E6F9E]">
                            Missing: {debateSession.debateReport.weakestClaim.missing}
                          </span>
                        </p>
                        {debateSession.debateReport.weakestClaim.quote && (
                          <blockquote className="border-l-2 border-amber-400 pl-3 italic text-[#45515E]">
                            “{debateSession.debateReport.weakestClaim.quote}”
                          </blockquote>
                        )}
                        <p className="text-[#45515E]">
                          {debateSession.debateReport.weakestClaim.explanation}
                        </p>
                        <p>
                          <strong className="text-[#0B2545]">Stronger version:</strong>{" "}
                          {debateSession.debateReport.weakestClaim.strongerVersion}
                        </p>
                        {debateSession.debateReport.weakestClaim.evidenceToFind && (
                          <p className="text-[#5A6470]">
                            <strong className="text-[#0B2545]">Evidence to find:</strong>{" "}
                            {debateSession.debateReport.weakestClaim.evidenceToFind}
                          </p>
                        )}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[#2E6F9E]">Practise next</p>
                      <p className="mt-0.5 text-xs">
                        {debateSession.debateReport.nextPractice ??
                          debateSession.debateReport.improvement}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* HISTORY MODE */}
      {mode === "history" && (
        <div className="rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                SpeakFlow History
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[#0B2545]">
                Your saved practice &amp; debate sessions
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#F3EDE2]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>

          {historyLoading && (
            <p className="mt-6 text-sm text-[#5A6470]">Loading sessions…</p>
          )}

          {historyError && (
            <p role="alert" className="mt-4 text-xs text-red-700">
              {historyError}
            </p>
          )}

          {!historyLoading && !historyError && sessions.length === 0 && (
            <p className="mt-6 text-sm text-[#5A6470]">
              No saved SpeakFlow sessions yet. Record a practice prompt or start a debate to see it
              here.
            </p>
          )}

          {!historyLoading && sessions.length > 0 && (
            <ul className="mt-5 space-y-3">
              {sessions.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/60 p-4"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#2E6F9E] uppercase">
                      {item.activityType === "debate" ? "Debate" : `Practice · Attempt ${item.attemptNumber}`}{" "}
                      · {item.language}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0B2545]">{item.topic}</p>
                    <p className="mt-0.5 text-[11px] text-[#5A6470]">
                      {new Date(item.createdAt).toLocaleString()} · Status:{" "}
                      {formatSessionStatus(item.status)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenHistorySession(item.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeleteSession(item.id)}
                      aria-label={`Delete session ${item.topic}`}
                      className="inline-flex items-center justify-center rounded-full border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

