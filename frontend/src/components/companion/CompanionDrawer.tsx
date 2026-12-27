import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  History,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  companionApi,
  type CompanionLanguageCapability,
  type CompanionLimits,
  type CompanionSession,
  type CompanionTaskType,
  type CompanionUsageSummary,
} from "../../services/companionApi";
import { CompanionCat, type CompanionCatState } from "./CompanionCat";

const LANGUAGE_STORAGE_KEY = "careeros_companion_lang";
export const OPEN_COMPANION_EVENT = "careeros:open-companion";

const TASK_OPTIONS: ReadonlyArray<{
  id: CompanionTaskType;
  label: string;
  description: string;
}> = [
  {
    id: "self_intro",
    label: "Self-Introduction",
    description: "Practise a concise intro grounded in your profile.",
  },
  {
    id: "interview_qa",
    label: "Interview Q&A",
    description: "Answer role and project questions with follow-ups.",
  },
  {
    id: "answer_polish",
    label: "Answer Polisher",
    description: "Turn casual or regional-language answers into clear phrasing.",
  },
];

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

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
    // Ignore storage quota / privacy mode errors
  }
}

export function CompanionDrawer() {
  const [open, setOpen] = useState(false);
  const [loadingInit, setLoadingInit] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [languages, setLanguages] = useState<CompanionLanguageCapability[]>([]);
  const [limits, setLimits] = useState<CompanionLimits | null>(null);
  const [usage, setUsage] = useState<CompanionUsageSummary | null>(null);
  const [sessions, setSessions] = useState<CompanionSession[]>([]);
  const [activeSession, setActiveSession] = useState<CompanionSession | null>(null);
  const [view, setView] = useState<"chat" | "history" | "new">("new");

  const [selectedLang, setSelectedLang] = useState<string>(getSavedLanguage);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Voice recording state (raw audio stays strictly in memory)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Audio playback state
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [loadingSpeechIndex, setLoadingSpeechIndex] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const maxAudioSeconds = limits?.maxAudioDurationSeconds ?? 30;
  const maxMessageChars = limits?.maxMessageChars ?? 1500;

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingIndex(null);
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
    setUsage(usageRes.data.usage);
    setSessions(sessionsRes.data.sessions);

    const saved = getSavedLanguage();
    const validSaved = langRes.data.languages.some((l) => l.code === saved);
    if (!validSaved && langRes.data.languages[0]) {
      setSelectedLang(langRes.data.languages[0].code);
      saveLanguage(langRes.data.languages[0].code);
    }

    const latestActive = sessionsRes.data.sessions.find((s) => s.status === "active");
    if (latestActive) {
      setActiveSession(latestActive);
      setSelectedLang(latestActive.languageCode);
      setView("chat");
    } else if (sessionsRes.data.sessions.length > 0) {
      setView("new");
    } else {
      setView("new");
    }

    setLoadingInit(false);
  }, []);

  useEffect(() => {
    const onOpenEvent = () => setOpen(true);
    window.addEventListener(OPEN_COMPANION_EVENT, onOpenEvent);
    return () => window.removeEventListener(OPEN_COMPANION_EVENT, onOpenEvent);
  }, []);

  useEffect(() => {
    if (open && languages.length === 0 && !loadingInit) {
      void loadBootstrap();
    }
  }, [open, languages.length, loadingInit, loadBootstrap]);

  useEffect(() => {
    if (!open) {
      stopPlayback();
      cleanupRecorder();
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stopPlayback, cleanupRecorder]);

  useEffect(() => {
    return () => {
      stopPlayback();
      cleanupRecorder();
    };
  }, [stopPlayback, cleanupRecorder]);

  const currentLangCode = activeSession?.languageCode ?? selectedLang;
  const currentLangInfo = languages.find((l) => l.code === currentLangCode) ?? null;

  const catState: CompanionCatState = actionError
    ? "error"
    : recording
      ? "listening"
      : speakingIndex !== null
        ? "speaking"
        : submitting || loadingInit
          ? "thinking"
          : "idle";

  const handleLanguageChange = (code: string) => {
    setSelectedLang(code);
    saveLanguage(code);
  };

  const syncSessionInList = (updated: CompanionSession) => {
    setActiveSession(updated);
    setSessions((prev) => {
      const idx = prev.findIndex((s) => s.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  };

  const handleStartSession = async (task: CompanionTaskType) => {
    if (submitting) return;
    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const res = await companionApi.createSession({ task, languageCode: selectedLang });
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setUsage(res.data.usage);
    syncSessionInList(res.data.session);
    setView("chat");
  };

  const handleResumeSession = async (sessionId: string) => {
    if (submitting) return;
    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const res = await companionApi.getSession(sessionId);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    syncSessionInList(res.data.session);
    setSelectedLang(res.data.session.languageCode);
    setView("chat");
  };

  const handleSendText = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeSession || submitting || recording) return;
    const content = draft.trim();
    if (!content) return;

    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const res = await companionApi.sendMessage(activeSession.id, content);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    setDraft("");
    setUsage(res.data.usage);
    syncSessionInList(res.data.session);
  };

  const uploadVoiceBlob = async (blob: Blob, durationSecs: number) => {
    if (!activeSession) return;
    if (blob.size < 64) {
      setActionError("Recording was too short. Please try again.");
      return;
    }

    setSubmitting(true);
    setActionError(null);
    let audioBase64 = "";
    try {
      audioBase64 = await blobToBase64(blob);
    } catch (err) {
      setSubmitting(false);
      setActionError(err instanceof Error ? err.message : "Could not process audio.");
      return;
    }

    const res = await companionApi.sendVoice(activeSession.id, {
      audioBase64,
      mimeType: blob.type || "audio/webm",
      languageCode: activeSession.languageCode,
      durationSeconds: Math.min(maxAudioSeconds, Math.max(0.5, durationSecs)),
    });
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    setUsage(res.data.usage);
    syncSessionInList(res.data.session);
  };

  const handleToggleRecording = async () => {
    if (!activeSession || submitting) return;
    stopPlayback();

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    setActionError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setActionError("Microphone recording is not supported in this browser. You can type instead.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setActionError("Audio recording is unavailable in this browser. You can type instead.");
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
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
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
        "Microphone access was denied. Allow microphone permission in your browser settings, or type your answer.",
      );
    }
  };

  const handleSpeak = async (index: number, text: string) => {
    if (!activeSession || !currentLangInfo?.ttsVerified) return;
    if (speakingIndex === index) {
      stopPlayback();
      return;
    }

    stopPlayback();
    setActionError(null);
    setLoadingSpeechIndex(index);

    const res = await companionApi.speak(activeSession.id, {
      text,
      languageCode: activeSession.languageCode,
    });
    setLoadingSpeechIndex(null);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    try {
      const audio = new Audio(`data:${res.data.contentType};base64,${res.data.audioBase64}`);
      audioRef.current = audio;
      setSpeakingIndex(index);
      audio.onended = () => stopPlayback();
      audio.onerror = () => {
        stopPlayback();
        setActionError("Could not play the audio reply in your browser.");
      };
      await audio.play();
    } catch {
      stopPlayback();
      setActionError("Could not start audio playback. Please try again.");
    }
  };

  const handleEndSession = async () => {
    if (!activeSession || submitting) return;
    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const res = await companionApi.endSession(activeSession.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    syncSessionInList(res.data.session);
  };

  const handleGetFeedback = async () => {
    if (!activeSession || submitting) return;
    setSubmitting(true);
    setActionError(null);
    stopPlayback();

    const res = await companionApi.generateFeedback(activeSession.id);
    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    syncSessionInList(res.data.session);
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (submitting) return;
    setSubmitting(true);
    setActionError(null);
    const res = await companionApi.deleteSession(sessionId);
    setSubmitting(false);
    setPendingDeleteId(null);

    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeSession?.id === sessionId) {
      setActiveSession(null);
      setView("new");
    }
  };

  const canSendMore =
    activeSession !== null &&
    activeSession.status === "active" &&
    activeSession.turnCount < activeSession.maxTurns;

  const hasUserMessages =
    activeSession?.messages.some((m) => m.role === "user") ?? false;

  return (
    <>
      {/* Floating cat launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open CareerOS AI Companion"
          className="fixed right-5 bottom-5 z-40 flex items-center gap-2.5 rounded-full border border-[#2E6F9E]/30 bg-[#FAF6F0]/95 py-1.5 pr-4 pl-2 text-sm font-semibold text-[#0B2545] shadow-lg backdrop-blur-md transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#2E6F9E] focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
        >
          <CompanionCat state="idle" size={44} trackCursor />
          <span className="hidden sm:inline">AI Companion</span>
        </button>
      )}

      {/* Slide-over Companion drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B2545]/25 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="CareerOS AI Companion"
        >
          <button
            type="button"
            aria-label="Close Companion backdrop"
            className="flex-1 cursor-default"
            onClick={() => setOpen(false)}
          />

          <aside className="flex h-full w-full max-w-md flex-col border-l border-[#0B2545]/12 bg-[#FAF6F0] text-[#1E242B] shadow-2xl">
            {/* Header */}
            <header className="flex items-center justify-between gap-3 border-b border-[#0B2545]/10 bg-white/75 px-4 py-3 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2.5">
                <CompanionCat state={catState} size={46} trackCursor={false} />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[#0B2545]">
                    CareerOS AI Companion
                  </h2>
                  <p className="truncate text-xs text-[#45515E]">
                    {usage
                      ? `${usage.sessionsUsedToday} session${usage.sessionsUsedToday === 1 ? "" : "s"} today`
                      : "Multilingual career practice"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setView("new");
                  }}
                  aria-label="Start new session"
                  title="New session"
                  className="rounded-lg p-2 text-[#0B2545] hover:bg-[#DCEBF5]/60 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setView(view === "history" ? (activeSession ? "chat" : "new") : "history");
                  }}
                  aria-label="View session history"
                  title="History"
                  className="rounded-lg p-2 text-[#0B2545] hover:bg-[#DCEBF5]/60 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Companion"
                  className="rounded-lg p-2 text-[#45515E] hover:bg-[#0B2545]/8 hover:text-[#0B2545] focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
              {loadingInit ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-sm text-[#45515E]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#2E6F9E]" />
                  <span>Loading your Companion workspace...</span>
                </div>
              ) : initError ? (
                <div className="rounded-2xl border border-[#B42318]/20 bg-white p-4 text-sm text-[#1E242B]">
                  <div className="flex items-start gap-2 text-[#B42318]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>{initError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadBootstrap()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : (
                <>
                  {actionError && (
                    <div
                      role="alert"
                      className="mb-3 flex items-start gap-2 rounded-xl border border-[#B42318]/25 bg-white px-3 py-2.5 text-xs text-[#B42318]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span className="flex-1">{actionError}</span>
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

                  {/* New session view */}
                  {view === "new" && (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="companion-language"
                          className="block text-xs font-semibold tracking-wide text-[#0B2545] uppercase"
                        >
                          Practice Language
                        </label>
                        <select
                          id="companion-language"
                          value={selectedLang}
                          onChange={(e) => handleLanguageChange(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white px-3 py-2.5 text-sm text-[#0B2545] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/25 focus:outline-none"
                        >
                          {languages.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {lang.displayName} ({lang.nativeName})
                              {lang.ttsVerified ? " — Voice & Text" : " — Voice In / Text Out"}
                            </option>
                          ))}
                        </select>

                        {currentLangInfo && !currentLangInfo.ttsVerified && (
                          <p className="mt-2 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 px-3 py-2 text-xs leading-relaxed text-[#0B2545]">
                            {currentLangInfo.ttsFallbackNote}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                          Choose a practice focus
                        </p>
                        {TASK_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleStartSession(option.id)}
                            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/12 bg-white p-4 text-left transition-colors hover:border-[#2E6F9E] hover:bg-[#DCEBF5]/25 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#0B2545]">
                                {option.label}
                              </p>
                              <p className="mt-0.5 text-xs text-[#45515E]">
                                {option.description}
                              </p>
                            </div>
                            <ArrowRight className="h-4 w-4 shrink-0 text-[#2E6F9E]" />
                          </button>
                        ))}
                      </div>

                      <p className="text-[11px] leading-relaxed text-[#5A6470]">
                        Messages and voice clips (up to {maxAudioSeconds}s) are processed by
                        Sarvam AI. Raw audio is never stored.
                      </p>
                    </div>
                  )}

                  {/* History view */}
                  {view === "history" && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold tracking-wide text-[#0B2545] uppercase">
                        Your Sessions
                      </h3>
                      {sessions.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white/60 p-5 text-center text-sm text-[#45515E]">
                          No practice sessions yet. Start one above to begin.
                        </p>
                      ) : (
                        sessions.map((session) => {
                          const taskLabel =
                            TASK_OPTIONS.find((t) => t.id === session.task)?.label ??
                            session.task;
                          const langLabel =
                            languages.find((l) => l.code === session.languageCode)
                              ?.displayName ?? session.languageCode;
                          return (
                            <div
                              key={session.id}
                              className="rounded-2xl border border-[#0B2545]/10 bg-white p-3.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleResumeSession(session.id)}
                                  className="flex-1 text-left"
                                >
                                  <p className="text-sm font-semibold text-[#0B2545]">
                                    {taskLabel}
                                  </p>
                                  <p className="mt-0.5 text-xs text-[#45515E]">
                                    {langLabel} • {session.turnCount}/{session.maxTurns} turns •{" "}
                                    {session.status}
                                  </p>
                                </button>

                                {pendingDeleteId === session.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteSession(session.id)}
                                      className="rounded-lg bg-[#B42318] px-2 py-1 text-[11px] font-semibold text-white"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteId(null)}
                                      className="rounded-lg px-2 py-1 text-[11px] text-[#45515E]"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${taskLabel} session`}
                                    onClick={() => setPendingDeleteId(session.id)}
                                    className="rounded-lg p-1.5 text-[#5A6470] hover:bg-[#FAF6F0] hover:text-[#B42318]"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Active / completed chat view */}
                  {view === "chat" && activeSession && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B2545]/10 bg-white/80 px-3 py-2 text-xs text-[#45515E]">
                        <span className="font-semibold text-[#0B2545]">
                          {TASK_OPTIONS.find((t) => t.id === activeSession.task)?.label ??
                            activeSession.task}{" "}
                          • {currentLangInfo?.displayName ?? activeSession.languageCode}
                        </span>
                        <span>
                          {activeSession.turnCount}/{activeSession.maxTurns} turns
                        </span>
                      </div>

                      {!activeSession.ttsVerified && activeSession.ttsFallbackNote && (
                        <div className="flex items-center gap-2 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/40 px-3 py-2 text-xs text-[#0B2545]">
                          <VolumeX className="h-4 w-4 shrink-0 text-[#2E6F9E]" />
                          <span>Text-only replies ({currentLangInfo?.displayName})</span>
                        </div>
                      )}

                      {activeSession.messages.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white/60 p-5 text-center text-sm text-[#45515E]">
                          Send a message or tap the microphone to begin your practice session.
                        </p>
                      ) : (
                        activeSession.messages.map((msg, idx) => {
                          const isUser = msg.role === "user";
                          return (
                            <div
                              key={`${idx}-${msg.createdAt}`}
                              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                            >
                              <div
                                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                                  isUser
                                    ? "bg-[#0B2545] text-[#FAF6F0]"
                                    : "border border-[#0B2545]/10 bg-white text-[#1E242B]"
                                }`}
                              >
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                              </div>
                              <div className="mt-1 flex items-center gap-2 px-1 text-[11px] text-[#5A6470]">
                                <span>{formatTime(msg.createdAt)}</span>
                                {msg.inputMode === "voice" && (
                                  <span>
                                    • Voice
                                    {msg.detectedLanguage ? ` (${msg.detectedLanguage})` : ""}
                                  </span>
                                )}
                                {!isUser && activeSession.ttsVerified && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSpeak(idx, msg.content)}
                                    disabled={loadingSpeechIndex === idx}
                                    aria-label={
                                      speakingIndex === idx
                                        ? "Stop audio playback"
                                        : "Listen to reply"
                                    }
                                    className="inline-flex items-center gap-1 font-medium text-[#2E6F9E] hover:underline disabled:opacity-50"
                                  >
                                    {loadingSpeechIndex === idx ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : speakingIndex === idx ? (
                                      <Square className="h-3 w-3 fill-current" />
                                    ) : (
                                      <Volume2 className="h-3 w-3" />
                                    )}
                                    <span>
                                      {speakingIndex === idx ? "Stop" : "Listen"}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}

                      {submitting && !recording && (
                        <div className="flex items-center gap-2 text-xs text-[#45515E]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2E6F9E]" />
                          <span>Companion is responding...</span>
                        </div>
                      )}

                      {/* Feedback panel */}
                      {activeSession.feedback && (
                        <section
                          aria-label="Session feedback"
                          className="mt-3 space-y-3 rounded-2xl border border-[#2E6F9E]/25 bg-white p-4"
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
                            <CheckCircle2 className="h-4 w-4 text-[#2E6F9E]" />
                            <span>Practice Feedback</span>
                          </div>
                          {activeSession.feedback.strengths.length > 0 && (
                            <ul className="space-y-1.5 text-xs text-[#1E242B]">
                              {activeSession.feedback.strengths.map((s, i) => (
                                <li key={i}>
                                  <span className="font-medium">{s.point}</span>
                                  {s.quote && (
                                    <span className="block text-[#45515E]">
                                      &ldquo;{s.quote}&rdquo;
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                          {activeSession.feedback.improvedAnswer && (
                            <div className="rounded-xl bg-[#FAF6F0] p-3 text-xs">
                              <p className="font-semibold text-[#0B2545]">
                                Clearer phrasing suggestion
                              </p>
                              <p className="mt-1 leading-relaxed text-[#1E242B]">
                                {activeSession.feedback.improvedAnswer}
                              </p>
                            </div>
                          )}
                          {activeSession.feedback.nextSteps.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {activeSession.feedback.nextSteps.map((step, i) => (
                                <Link
                                  key={i}
                                  to={step.route}
                                  onClick={() => setOpen(false)}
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

                      {/* End / Feedback actions */}
                      {hasUserMessages && !activeSession.feedback && (
                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleGetFeedback()}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Finish & get feedback</span>
                          </button>
                          {activeSession.status === "active" && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleEndSession()}
                              className="rounded-full border border-[#0B2545]/15 px-3 py-1.5 text-xs font-medium text-[#45515E] hover:bg-white"
                            >
                              End session
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Composer */}
            {view === "chat" && activeSession && (
              <footer className="border-t border-[#0B2545]/10 bg-white/85 px-4 py-3">
                {canSendMore ? (
                  <form onSubmit={(e) => void handleSendText(e)} className="space-y-2">
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleRecording()}
                        disabled={submitting && !recording}
                        aria-label={recording ? "Stop recording" : "Start voice recording"}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none disabled:opacity-50 ${
                          recording
                            ? "bg-[#B42318] text-white"
                            : "bg-[#DCEBF5] text-[#0B2545] hover:bg-[#2E6F9E] hover:text-white"
                        }`}
                      >
                        {recording ? (
                          <Square className="h-4 w-4 fill-current" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>

                      <textarea
                        rows={1}
                        value={draft}
                        maxLength={maxMessageChars}
                        disabled={submitting || recording}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendText(e);
                          }
                        }}
                        placeholder={
                          recording
                            ? `Recording... ${formatDuration(recordSeconds)} / ${formatDuration(maxAudioSeconds)}`
                            : "Type your answer or tap the mic..."
                        }
                        className="max-h-24 flex-1 resize-none rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none disabled:opacity-60"
                      />

                      <button
                        type="submit"
                        disabled={submitting || recording || !draft.trim()}
                        aria-label="Send message"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B2545] text-[#FAF6F0] transition-colors hover:bg-[#2E6F9E] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#45515E]">
                    <span>Session ended. Start a new session to keep practising.</span>
                    <button
                      type="button"
                      onClick={() => setView("new")}
                      className="rounded-full bg-[#0B2545] px-3 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                    >
                      New session
                    </button>
                  </div>
                )}
              </footer>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

