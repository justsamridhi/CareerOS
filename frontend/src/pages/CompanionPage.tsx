import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { LiquidGlassBackground } from "../components/LiquidGlassBackground";
import { CompanionCat, type CompanionCatState } from "../components/companion/CompanionCat";
import {
  CompanionFloatingDock,
  PersonalBrandSubNav,
  primarySectionForTab,
  type CompanionTab,
} from "../components/companion/CompanionFloatingDock";
import { CompanionHistoryView } from "../components/companion/CompanionHistoryView";
import { ContentStudioView } from "../components/companion/ContentStudioView";
import { CurriculumLabView } from "../components/companion/CurriculumLabView";
import { BrandBuilderPage } from "./BrandBuilderPage";
import {
  companionApi,
  type CompanionLanguageCapability,
  type CompanionLimits,
  type CompanionSession,
  type CompanionTaskType,
} from "../services/companionApi";

const VALID_TABS: ReadonlyArray<CompanionTab> = [
  "voice",
  "brand",
  "communication",
  "eq",
  "practice",
  "studio",
  "history",
];

const LANGUAGE_STORAGE_KEY = "careeros_companion_lang";

const TASK_OPTIONS: ReadonlyArray<{
  id: CompanionTaskType;
  label: string;
}> = [
    { id: "self_intro", label: "Self-Introduction" },
    { id: "interview_qa", label: "Interview Q&A" },
    { id: "answer_polish", label: "Answer Polisher" },
  ];

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? (result.split(",")[1] ?? "") : result;
      if (!base64) {
        reject(new Error("Empty audio recording."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

function getSavedLanguage(): string {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? "en-IN";
  } catch {
    return "en-IN";
  }
}

function saveLanguage(code: string): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export function CompanionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get("tab") as CompanionTab | null;
  const activeTab: CompanionTab =
    paramTab && VALID_TABS.includes(paramTab) ? paramTab : "voice";
  const isPersonalBrandGroup = primarySectionForTab(activeTab) === "brand";

  const switchTab = (next: CompanionTab) => {
    stopPlayback();
    cleanupRecorder();
    setSearchParams(next === "voice" ? {} : { tab: next }, { replace: true });
  };

  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [languages, setLanguages] = useState<CompanionLanguageCapability[]>([]);
  const [limits, setLimits] = useState<CompanionLimits | null>(null);
  const [activeSession, setActiveSession] = useState<CompanionSession | null>(null);

  const [selectedLang, setSelectedLang] = useState<string>(getSavedLanguage);
  const [selectedTask, setSelectedTask] = useState<CompanionTaskType>("self_intro");
  const [showTextInput, setShowTextInput] = useState(false);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Voice capture (kept strictly in memory — never persisted to localStorage)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Speech playback
  const [speaking, setSpeaking] = useState(false);
  const [loadingSpeech, setLoadingSpeech] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const maxAudioSeconds = limits?.maxAudioDurationSeconds ?? 30;
  const maxMessageChars = limits?.maxMessageChars ?? 1500;

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeaking(false);
  }, []);

  const cleanupRecorder = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoadingInit(true);
    setInitError(null);
    const [langRes, usageRes, sessionsRes] = await Promise.all([
      companionApi.getLanguages(),
      companionApi.getUsage(),
      companionApi.listSessions(),
    ]);

    if (!langRes.ok) {
      setInitError(langRes.message);
      setLoadingInit(false);
      return;
    }
    if (!usageRes.ok) {
      setInitError(usageRes.message);
      setLoadingInit(false);
      return;
    }
    if (!sessionsRes.ok) {
      setInitError(sessionsRes.message);
      setLoadingInit(false);
      return;
    }

    setLanguages(langRes.data.languages);
    setLimits(langRes.data.limits);

    const saved = getSavedLanguage();
    const isValid = langRes.data.languages.some((l) => l.code === saved);
    if (!isValid && langRes.data.languages[0]) {
      setSelectedLang(langRes.data.languages[0].code);
      saveLanguage(langRes.data.languages[0].code);
    }

    const latestActive = sessionsRes.data.sessions.find((s) => s.status === "active");
    if (latestActive) {
      setActiveSession(latestActive);
      setSelectedLang(latestActive.languageCode);
      setSelectedTask(latestActive.task);
    }

    setLoadingInit(false);
  }, []);

  useEffect(() => {
    void loadBootstrap();
    return () => {
      stopPlayback();
      cleanupRecorder();
    };
  }, [loadBootstrap, stopPlayback, cleanupRecorder]);

  const currentLangCode = activeSession?.languageCode ?? selectedLang;
  const currentLangInfo = languages.find((l) => l.code === currentLangCode) ?? null;

  const lastUserMessage = activeSession
    ? [...activeSession.messages].reverse().find((m) => m.role === "user") ?? null
    : null;
  const lastAssistantMessage = activeSession
    ? [...activeSession.messages].reverse().find((m) => m.role === "assistant") ?? null
    : null;

  const catState: CompanionCatState = actionError || initError
    ? "error"
    : recording
      ? "listening"
      : speaking
        ? "speaking"
        : submitting || loadingInit
          ? "thinking"
          : "idle";

  const syncSession = (updated: CompanionSession) => {
    setActiveSession(updated);
  };

  const playTts = useCallback(
    async (sessionId: string, text: string, languageCode: string) => {
      stopPlayback();
      setLoadingSpeech(true);
      const res = await companionApi.speak(sessionId, { text, languageCode });
      setLoadingSpeech(false);
      if (!res.ok) {
        setActionError(res.message);
        return;
      }

      try {
        const audio = new Audio(`data:${res.data.contentType};base64,${res.data.audioBase64}`);
        audioRef.current = audio;
        setSpeaking(true);
        audio.onended = () => stopPlayback();
        audio.onerror = () => {
          stopPlayback();
          setActionError("Could not play spoken audio in your browser.");
        };
        await audio.play();
      } catch {
        stopPlayback();
        setActionError("Could not start audio playback. Tap Listen to retry.");
      }
    },
    [stopPlayback],
  );

  const ensureActiveSession = async (): Promise<CompanionSession | null> => {
    if (
      activeSession &&
      activeSession.status === "active" &&
      activeSession.turnCount < activeSession.maxTurns
    ) {
      return activeSession;
    }

    const res = await companionApi.createSession({
      task: selectedTask,
      languageCode: selectedLang,
    });
    if (!res.ok) {
      setActionError(res.message);
      return null;
    }
    syncSession(res.data.session);
    return res.data.session;
  };

  const handleLanguageChange = (code: string) => {
    setSelectedLang(code);
    saveLanguage(code);
    // Start a fresh session when switching language so turns & TTS never mix languages unexpectedly.
    if (activeSession && activeSession.languageCode !== code) {
      stopPlayback();
      cleanupRecorder();
      setActiveSession(null);
      setActionError(null);
    }
  };

  const handleStartNewSession = () => {
    stopPlayback();
    cleanupRecorder();
    setActionError(null);
    setActiveSession(null);
  };

  const handleSendText = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || recording) return;
    const content = draft.trim();
    if (!content) return;

    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const session = await ensureActiveSession();
    if (!session) {
      setSubmitting(false);
      return;
    }

    const res = await companionApi.sendMessage(session.id, content);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    setDraft("");
    syncSession(res.data.session);
  };

  const uploadVoiceBlob = async (blob: Blob, durationSecs: number) => {
    if (blob.size < 64) {
      setActionError("Recording was too short. Please speak clearly and try again.");
      return;
    }

    setSubmitting(true);
    setActionError(null);

    const session = await ensureActiveSession();
    if (!session) {
      setSubmitting(false);
      return;
    }

    let audioBase64 = "";
    try {
      audioBase64 = await blobToBase64(blob);
    } catch (err) {
      setSubmitting(false);
      setActionError(err instanceof Error ? err.message : "Could not process audio.");
      return;
    }

    const res = await companionApi.sendVoice(session.id, {
      audioBase64,
      mimeType: blob.type || "audio/webm",
      languageCode: session.languageCode,
      durationSeconds: Math.min(maxAudioSeconds, Math.max(0.5, durationSecs)),
    });
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    syncSession(res.data.session);

    // Speak the reply automatically after voice turns when TTS is supported for the language
    if (res.data.session.ttsSupported && res.data.reply) {
      void playTts(res.data.session.id, res.data.reply, res.data.session.languageCode);
    }
  };

  const handleToggleMic = async () => {
    if (submitting && !recording) return;
    stopPlayback();

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    setActionError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setActionError("Microphone recording is not supported in this browser. Switch to Type instead.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setActionError("Audio recording is unavailable in this browser. Switch to Type instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/ogg")
          ? "audio/ogg"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecording(true);
      setRecordSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        const blobType = recorder.mimeType || "audio/webm";
        const recordedBlob = new Blob(chunksRef.current, { type: blobType });
        cleanupRecorder();
        void uploadVoiceBlob(recordedBlob, elapsed);
      };

      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(secs);
        if (secs >= maxAudioSeconds && mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      cleanupRecorder();
      setActionError(
        "Microphone permission was denied. Allow mic access in your browser, or use Type instead.",
      );
    }
  };

  const handleGetFeedback = async () => {
    if (!activeSession || submitting) return;
    stopPlayback();
    setActionError(null);
    setSubmitting(true);
    const res = await companionApi.generateFeedback(activeSession.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    syncSession(res.data.session);
  };

  const handleEndSession = async () => {
    if (!activeSession || submitting) return;
    stopPlayback();
    setActionError(null);
    setSubmitting(true);
    const res = await companionApi.endSession(activeSession.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    syncSession(res.data.session);
  };

  const sessionTurnDone =
    activeSession !== null &&
    (activeSession.status === "completed" ||
      activeSession.turnCount >= activeSession.maxTurns);

  const statusLabel = recording
    ? `Listening... ${formatDuration(recordSeconds)} / ${formatDuration(maxAudioSeconds)}`
    : submitting
      ? "Thinking..."
      : speaking
        ? "Speaking..."
        : actionError || initError
          ? "Something went wrong"
          : activeSession && activeSession.messages.length > 0
            ? `${activeSession.turnCount}/${activeSession.maxTurns} turns`
            : "Ready when you are";

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#FAF6F0] text-[#1E242B]">
      {/* Restored CareerOS interactive dotted background across all Companion tabs */}
      <LiquidGlassBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* ONE clean, lightweight global header (no section tabs inside header) */}
        <header className="sticky top-0 z-20 border-b border-[#0B2545]/10 bg-[#FAF6F0]/80 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex shrink-0 items-center gap-3">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-[#45515E] transition-colors hover:bg-[#0B2545]/6 hover:text-[#0B2545]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <span className="h-4 w-px bg-[#0B2545]/12" aria-hidden="true" />
              <BrandLogo size="sm" />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {languages.length > 0 && (
                <select
                  aria-label="Practice language"
                  value={currentLangCode}
                  disabled={recording || submitting}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="max-w-[165px] rounded-full border border-[#0B2545]/12 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#0B2545] shadow-2xs focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/25 focus:outline-none sm:max-w-none"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.displayName} ({lang.nativeName})
                    </option>
                  ))}
                </select>
              )}

              {activeTab === "voice" && (
                <button
                  type="button"
                  onClick={handleStartNewSession}
                  title="Reset conversation"
                  aria-label="Start new session"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#0B2545] shadow-2xs hover:border-[#2E6F9E]/40 hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Clock-inspired semi-circular floating circular navigation dock */}
        <CompanionFloatingDock activeTab={activeTab} onSelectTab={switchTab} />

        {/* Contextual secondary nav ONLY when Personal Brand is active */}
        {isPersonalBrandGroup && (
          <PersonalBrandSubNav activeTab={activeTab} onSelectTab={switchTab} />
        )}

        {/* Content container aligned cleanly to clear the left dock on desktop and bottom dock on mobile */}
        <div className="flex flex-1 flex-col pb-24 lg:pb-8 lg:pl-20">
        {/* Content Studio (Sarvam Dubbing API) */}
      {activeTab === "studio" && (
        <ContentStudioView languages={languages} defaultLanguageCode={currentLangCode} />
      )}

      {/* History, Drafts & Privacy tab */}
      {activeTab === "history" && (
        <CompanionHistoryView onOpenTab={(tab) => switchTab(tab)} />
      )}

      {/* Non-voice learning tabs */}
      {activeTab === "brand" && (
        <BrandBuilderPage embedded languageCodeOverride={currentLangCode} />
      )}
      {activeTab === "communication" && (
        <CurriculumLabView
          areaId="communication"
          title="Communication Lab"
          subtitle="Practise constructive feedback, active listening, the Burger Model, Bloom's Taxonomy, and clear storytelling."
          languageCode={currentLangCode}
          onPracticeByVoice={() => switchTab("voice")}
        />
      )}
      {activeTab === "eq" && (
        <CurriculumLabView
          areaId="emotional_intelligence"
          title="Emotional Intelligence"
          subtitle="Build emotional awareness, empathy, calm pause habits, and Thomas-Kilmann conflict skills."
          languageCode={currentLangCode}
          onPracticeByVoice={() => switchTab("voice")}
        />
      )}
      {activeTab === "practice" && (
        <CurriculumLabView
          areaId="real_world_practice"
          title="Real-World Practice"
          subtitle="Rehearse realistic interviews, manager check-ins, and workplace conversations."
          languageCode={currentLangCode}
          onPracticeByVoice={() => switchTab("voice")}
        />
      )}

      {/* Immersive centered voice stage */}
      {activeTab === "voice" && (
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-6 text-center sm:px-8">
          {loadingInit ? (
            <div className="flex flex-col items-center gap-4">
              <CompanionCat state="thinking" size={210} trackCursor={false} />
              <p className="text-sm text-[#45515E]">Preparing your Companion...</p>
            </div>
          ) : initError ? (
            <div className="flex flex-col items-center gap-4">
              <CompanionCat state="error" size={210} trackCursor={false} />
              <p role="alert" className="max-w-md text-sm text-[#B42318]">
                {initError}
              </p>
              <button
                type="button"
                onClick={() => void loadBootstrap()}
                className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>
              {/* Centerpiece animated cat */}
              <div className="relative flex flex-col items-center">
                <CompanionCat
                  state={catState}
                  size={232}
                  trackCursor
                  className="h-[192px] w-[192px] sm:h-[236px] sm:w-[236px]"
                />
                <p
                  aria-live="polite"
                  className={`mt-1 text-xs font-semibold tracking-wide uppercase ${recording
                      ? "text-[#2E6F9E]"
                      : actionError
                        ? "text-[#B42318]"
                        : "text-[#45515E]"
                    }`}
                >
                  {statusLabel}
                </p>
              </div>

              {/* Welcome or latest real conversation */}
              <div className="mt-5 w-full space-y-4">
                {!activeSession || activeSession.messages.length === 0 ? (
                  <div className="space-y-4">
                    <h1 className="text-2xl font-semibold tracking-tight text-[#0B2545] sm:text-3xl">
                      Hi! Let&apos;s practise together.
                    </h1>
                    <p className="mx-auto max-w-md text-sm leading-relaxed text-[#45515E]">
                      Pick a focus below and tap the microphone to speak naturally in{" "}
                      {currentLangInfo?.displayName ?? "your language"}.
                    </p>

                    {/* Lightweight task pills */}
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      {TASK_OPTIONS.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setSelectedTask(option.id)}
                          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${selectedTask === option.id
                              ? "bg-[#0B2545] text-[#FAF6F0]"
                              : "border border-[#0B2545]/12 bg-white/75 text-[#0B2545] hover:border-[#2E6F9E]"
                            }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-xl space-y-3">
                    {lastUserMessage && (
                      <p className="text-xs text-[#45515E]">
                        You said{lastUserMessage.detectedLanguage ? ` (${lastUserMessage.detectedLanguage})` : ""}:{" "}
                        <span className="font-medium text-[#0B2545]">
                          &ldquo;{lastUserMessage.content}&rdquo;
                        </span>
                      </p>
                    )}

                    {lastAssistantMessage && (
                      <div className="space-y-2">
                        <p className="text-base leading-relaxed text-[#0B2545] sm:text-lg">
                          {lastAssistantMessage.content}
                        </p>

                        {currentLangInfo?.ttsSupported ? (
                          <button
                            type="button"
                            disabled={loadingSpeech}
                            onClick={() =>
                              speaking
                                ? stopPlayback()
                                : void playTts(
                                  activeSession.id,
                                  lastAssistantMessage.content,
                                  activeSession.languageCode,
                                )
                            }
                            aria-label={speaking ? "Stop audio playback" : "Listen to reply"}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6F9E]/25 bg-white/80 px-3.5 py-1 text-xs font-semibold text-[#2E6F9E] hover:bg-white disabled:opacity-50"
                          >
                            {loadingSpeech ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : speaking ? (
                              <Square className="h-3 w-3 fill-current" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                            <span>{speaking ? "Stop speaking" : "Listen"}</span>
                          </button>
                        ) : (
                          <p className="inline-flex items-center gap-1.5 text-xs text-[#45515E]">
                            <VolumeX className="h-3.5 w-3.5 text-[#2E6F9E]" />
                            <span>
                              Text-only reply ({currentLangInfo?.displayName ?? currentLangCode})
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Honest notice only when TTS is completely unavailable */}
                {currentLangInfo && !currentLangInfo.ttsSupported && !lastAssistantMessage && (
                  <p className="mx-auto max-w-md text-xs text-[#45515E]">
                    {currentLangInfo.ttsFallbackNote}
                  </p>
                )}

                {/* Action error banner */}
                {actionError && (
                  <div
                    role="alert"
                    className="mx-auto flex max-w-md items-center gap-2 rounded-full border border-[#B42318]/25 bg-white/90 px-4 py-2 text-xs text-[#B42318]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">{actionError}</span>
                    <button
                      type="button"
                      onClick={() => setActionError(null)}
                      aria-label="Dismiss error"
                      className="text-[#45515E] hover:text-[#0B2545]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Post-session feedback */}
                {activeSession?.feedback && (
                  <section
                    aria-label="Session feedback"
                    className="mx-auto mt-4 max-w-lg space-y-3 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-5 text-left backdrop-blur-sm"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
                      <CheckCircle2 className="h-4 w-4 text-[#2E6F9E]" />
                      <span>Session Feedback</span>
                    </div>
                    {activeSession.feedback.strengths.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-[#1E242B]">
                        {activeSession.feedback.strengths.map((s, i) => (
                          <li key={i}>
                            <span className="font-medium">{s.point}</span>
                            {s.quote && (
                              <span className="block text-[#45515E]">&ldquo;{s.quote}&rdquo;</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {activeSession.feedback.improvedAnswer && (
                      <div className="rounded-2xl bg-[#FAF6F0] p-3 text-xs">
                        <p className="font-semibold text-[#0B2545]">Clearer phrasing suggestion</p>
                        <p className="mt-1 leading-relaxed text-[#1E242B]">
                          {activeSession.feedback.improvedAnswer}
                        </p>
                      </div>
                    )}
                    {activeSession.feedback.nextSteps.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {activeSession.feedback.nextSteps.map((step, i) => (
                          <Link
                            key={i}
                            to={step.route}
                            className="inline-flex items-center gap-1 rounded-full border border-[#2E6F9E]/30 px-3 py-1 text-xs font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/45"
                          >
                            <span>{step.label}</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* End / Feedback triggers */}
                {activeSession && lastUserMessage && !activeSession.feedback && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={submitting || recording}
                      onClick={() => void handleGetFeedback()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Finish &amp; get feedback</span>
                    </button>
                    {activeSession.status === "active" && (
                      <button
                        type="button"
                        disabled={submitting || recording}
                        onClick={() => void handleEndSession()}
                        className="rounded-full border border-[#0B2545]/15 bg-white/75 px-3.5 py-1.5 text-xs font-medium text-[#45515E] hover:bg-white"
                      >
                        End session
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      )}

      {/* Bottom voice-first dock */}
      {activeTab === "voice" && !loadingInit && !initError && (
        <footer className="sticky bottom-0 z-10 flex flex-col items-center gap-3 px-4 pt-2 pb-6">
          {showTextInput && !sessionTurnDone && (
            <form
              onSubmit={(e) => void handleSendText(e)}
              className="flex w-full max-w-lg items-center gap-2 rounded-full border border-[#0B2545]/15 bg-white/95 p-1.5 shadow-sm backdrop-blur-md"
            >
              <input
                type="text"
                value={draft}
                maxLength={maxMessageChars}
                disabled={submitting || recording}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type your answer..."
                className="flex-1 bg-transparent px-3.5 py-1.5 text-sm text-[#1E242B] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={submitting || recording || !draft.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}

          {sessionTurnDone ? (
            <button
              type="button"
              onClick={handleStartNewSession}
              className="rounded-full bg-[#0B2545] px-6 py-3 text-sm font-semibold text-[#FAF6F0] shadow-md hover:bg-[#2E6F9E]"
            >
              Start a new session
            </button>
          ) : (
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setShowTextInput((prev) => !prev)}
                aria-label={showTextInput ? "Hide text input" : "Type instead"}
                title="Type instead"
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${showTextInput
                    ? "border-[#2E6F9E] bg-[#DCEBF5] text-[#0B2545]"
                    : "border-[#0B2545]/12 bg-white/85 text-[#45515E] hover:text-[#0B2545]"
                  }`}
              >
                <Keyboard className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMic()}
                disabled={submitting && !recording}
                aria-label={recording ? "Stop recording" : "Start voice recording"}
                className={`flex h-16 w-16 items-center justify-center rounded-full shadow-lg transition-all duration-200 focus-visible:ring-4 focus-visible:ring-[#2E6F9E]/35 focus-visible:outline-none disabled:opacity-55 ${recording
                    ? "scale-105 bg-[#B42318] text-white"
                    : "bg-[#0B2545] text-[#FAF6F0] hover:scale-105 hover:bg-[#2E6F9E]"
                  }`}
              >
                {submitting && !recording ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : recording ? (
                  <Square className="h-6 w-6 fill-current" />
                ) : (
                  <Mic className="h-7 w-7" />
                )}
              </button>

              <button
                type="button"
                disabled={!lastAssistantMessage || !currentLangInfo?.ttsSupported || loadingSpeech}
                onClick={() =>
                  lastAssistantMessage &&
                  activeSession &&
                  (speaking
                    ? stopPlayback()
                    : void playTts(
                      activeSession.id,
                      lastAssistantMessage.content,
                      activeSession.languageCode,
                    ))
                }
                aria-label={speaking ? "Stop playback" : "Replay last response"}
                title={
                  currentLangInfo?.ttsSupported
                    ? "Replay last response"
                    : "Text-only for this language"
                }
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#0B2545]/12 bg-white/85 text-[#45515E] hover:text-[#0B2545] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {speaking ? (
                  <Square className="h-4 w-4 fill-current text-[#2E6F9E]" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>
          )}

          <p className="text-[11px] text-[#5A6470]">
            Voice clips up to {maxAudioSeconds}s are processed by Sarvam AI. Raw audio is never stored.
          </p>
        </footer>
      )}
        </div>
      </div>
    </div>
  );
}

