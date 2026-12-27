import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { DashboardShell } from "../components/DashboardShell";
import { CompanionCat } from "../components/companion/CompanionCat";
import {
  brandApi,
  type BrandActivityDefinition,
  type BrandProfileDto,
  type BrandProgressDto,
} from "../services/brandApi";
import type { CompanionLanguageCapability } from "../services/companionApi";

const LANGUAGE_KEY = "careeros_companion_lang";

function readSavedLang(): string {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) ?? "en-IN";
  } catch {
    return "en-IN";
  }
}

function saveLang(code: string): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    // ignore storage errors
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? (result.split(",")[1] ?? "") : result;
      if (!base64) reject(new Error("Empty audio recording."));
      else resolve(base64);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

function listToLines(items: string[]): string {
  return items.join("\n");
}

function linesToList(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function BrandBuilderPage({
  embedded = false,
  languageCodeOverride,
}: {
  embedded?: boolean;
  languageCodeOverride?: string;
} = {}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activities, setActivities] = useState<BrandActivityDefinition[]>([]);
  const [languages, setLanguages] = useState<CompanionLanguageCapability[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, BrandProgressDto>>({});
  const [profile, setProfile] = useState<BrandProfileDto | null>(null);

  const [view, setView] = useState<"hub" | "activity" | "profile">("hub");
  const [selectedLang, setSelectedLang] = useState<string>(
    () => languageCodeOverride ?? readSavedLang(),
  );

  useEffect(() => {
    if (languageCodeOverride && languageCodeOverride !== selectedLang) {
      setSelectedLang(languageCodeOverride);
      saveLang(languageCodeOverride);
    }
  }, [languageCodeOverride, selectedLang]);
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Voice capture
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // TTS playback
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Editable profile draft
  const [profileDraft, setProfileDraft] = useState<Omit<BrandProfileDto, "generatedAt" | "updatedAt">>({
    languageCode: readSavedLang(),
    coreStrengths: [],
    personalValues: [],
    motivationsAndPurpose: "",
    xFactor: "",
    professionalIdentity: "",
    brandStatement: "",
    elevatorPitch: "",
    professionalBio: "",
    developmentAreas: [],
    actionPlan: [],
    userSourceSummary: "",
    aiSuggestionsNote: "",
  });

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeaking(false);
  }, []);

  const stopRecorder = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [actRes, progRes] = await Promise.all([
      brandApi.getActivities(),
      brandApi.getProgress(),
    ]);
    if (!actRes.ok) {
      setError(actRes.message);
      setLoading(false);
      return;
    }
    if (!progRes.ok) {
      setError(progRes.message);
      setLoading(false);
      return;
    }

    setActivities(actRes.data.activities);
    setLanguages(actRes.data.languages);

    const map: Record<string, BrandProgressDto> = {};
    for (const p of progRes.data.progress) {
      map[p.activityId] = p;
    }
    setProgressMap(map);

    if (progRes.data.brandProfile) {
      setProfile(progRes.data.brandProfile);
      setProfileDraft({
        languageCode: progRes.data.brandProfile.languageCode,
        coreStrengths: progRes.data.brandProfile.coreStrengths,
        personalValues: progRes.data.brandProfile.personalValues,
        motivationsAndPurpose: progRes.data.brandProfile.motivationsAndPurpose,
        xFactor: progRes.data.brandProfile.xFactor,
        professionalIdentity: progRes.data.brandProfile.professionalIdentity,
        brandStatement: progRes.data.brandProfile.brandStatement,
        elevatorPitch: progRes.data.brandProfile.elevatorPitch,
        professionalBio: progRes.data.brandProfile.professionalBio,
        developmentAreas: progRes.data.brandProfile.developmentAreas,
        actionPlan: progRes.data.brandProfile.actionPlan,
        userSourceSummary: progRes.data.brandProfile.userSourceSummary,
        aiSuggestionsNote: progRes.data.brandProfile.aiSuggestionsNote,
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      stopAudio();
      stopRecorder();
    };
  }, [loadData, stopAudio, stopRecorder]);

  const activeActivity = activities.find((a) => a.id === activeActivityId) ?? null;
  const activeStep = activeActivity?.steps[stepIndex] ?? null;
  const activeProgress = activeActivity ? progressMap[activeActivity.id] : undefined;
  const completedCount = activities.filter(
    (a) => progressMap[a.id]?.status === "completed",
  ).length;
  const currentLangInfo = languages.find((l) => l.code === selectedLang) ?? null;

  const openActivity = (activity: BrandActivityDefinition) => {
    const saved = progressMap[activity.id];
    setActiveActivityId(activity.id);
    setDraftAnswers(saved?.answers ? { ...saved.answers } : {});
    setStepIndex(saved ? Math.min(saved.lastStepIndex, activity.steps.length - 1) : 0);
    setActionError(null);
    setNotice(null);
    setView("activity");
  };

  const handleSave = async (status: "in_progress" | "completed", nextStep?: number) => {
    if (!activeActivity || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);

    const targetStep = nextStep ?? stepIndex;
    const res = await brandApi.saveProgress(activeActivity.id, {
      answers: draftAnswers,
      languageCode: selectedLang,
      lastStepIndex: targetStep,
      status,
    });
    setBusy(false);

    if (!res.ok) {
      setActionError(res.message);
      return;
    }

    setProgressMap((prev) => ({ ...prev, [activeActivity.id]: res.data.progress }));
    if (nextStep !== undefined) setStepIndex(nextStep);
    setNotice(status === "completed" ? "Activity saved as completed." : "Progress saved.");
  };

  const handleDeleteActivity = async () => {
    if (!activeActivity || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await brandApi.deleteProgress(activeActivity.id);
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProgressMap((prev) => {
      const next = { ...prev };
      delete next[activeActivity.id];
      return next;
    });
    setDraftAnswers({});
    setStepIndex(0);
    setNotice("Private reflections deleted.");
  };

  const handleFeedback = async () => {
    if (!activeActivity || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const res = await brandApi.generateFeedback(activeActivity.id, {
      languageCode: selectedLang,
      answers: draftAnswers,
    });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProgressMap((prev) => ({ ...prev, [activeActivity.id]: res.data.progress }));
  };

  const handleVoiceToggle = async () => {
    if (!activeActivity || !activeStep || busy) return;
    stopAudio();

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setActionError("Voice recording is unavailable in this browser. You can type instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;
      setRecording(true);
      setActionError(null);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stopRecorder();
        setBusy(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await brandApi.transcribeVoice(activeActivity.id, {
            audioBase64,
            mimeType: blob.type || "audio/webm",
            languageCode: selectedLang,
          });
          setBusy(false);
          if (!res.ok) {
            setActionError(res.message);
            return;
          }
          setDraftAnswers((prev) => ({
            ...prev,
            [activeStep.key]: prev[activeStep.key]
              ? `${prev[activeStep.key]} ${res.data.transcript}`.trim()
              : res.data.transcript,
          }));
          if (res.data.detectedLanguage) {
            setNotice(`Transcribed (${res.data.detectedLanguage}). Review or edit below.`);
          }
        } catch (err) {
          setBusy(false);
          setActionError(err instanceof Error ? err.message : "Could not process audio.");
        }
      };
      recorder.start();
    } catch {
      stopRecorder();
      setActionError("Microphone permission denied. Allow mic access or type your answer.");
    }
  };

  const handleSpeak = async (text: string) => {
    if (speaking) {
      stopAudio();
      return;
    }
    setActionError(null);
    const res = await brandApi.speak({ text, languageCode: selectedLang });
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    try {
      const audio = new Audio(`data:${res.data.contentType};base64,${res.data.audioBase64}`);
      audioRef.current = audio;
      setSpeaking(true);
      audio.onended = () => stopAudio();
      audio.onerror = () => {
        stopAudio();
        setActionError("Could not play audio.");
      };
      await audio.play();
    } catch {
      stopAudio();
      setActionError("Could not start audio playback.");
    }
  };

  const handleGenerateProfile = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const res = await brandApi.generateProfile(selectedLang);
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProfile(res.data.brandProfile);
    setProfileDraft({
      languageCode: res.data.brandProfile.languageCode,
      coreStrengths: res.data.brandProfile.coreStrengths,
      personalValues: res.data.brandProfile.personalValues,
      motivationsAndPurpose: res.data.brandProfile.motivationsAndPurpose,
      xFactor: res.data.brandProfile.xFactor,
      professionalIdentity: res.data.brandProfile.professionalIdentity,
      brandStatement: res.data.brandProfile.brandStatement,
      elevatorPitch: res.data.brandProfile.elevatorPitch,
      professionalBio: res.data.brandProfile.professionalBio,
      developmentAreas: res.data.brandProfile.developmentAreas,
      actionPlan: res.data.brandProfile.actionPlan,
      userSourceSummary: res.data.brandProfile.userSourceSummary,
      aiSuggestionsNote: res.data.brandProfile.aiSuggestionsNote,
    });
    setNotice("Personal Brand Profile generated from your saved answers. Edit anything below.");
  };

  const handleSaveProfile = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const res = await brandApi.saveProfile({ ...profileDraft, languageCode: selectedLang });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProfile(res.data.brandProfile);
    setNotice("Personal Brand Profile saved.");
  };

  const content = (
      <div className="space-y-8">
        {/* Single clean top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#0B2545]/10 pb-4">
          <div>
            {!embedded && (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E6F9E] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Dashboard</span>
              </Link>
            )}
            <h1 className={`${embedded ? "text-xl" : "mt-2 text-2xl sm:text-3xl"} font-semibold tracking-tight text-[#0B2545]`}>
              {embedded ? "Your Brand Journey" : "Personal Brand & Identity Builder"}
            </h1>
            <p className="mt-0.5 text-xs text-[#45515E]">
              {completedCount}/{activities.length || 9} activities completed • Private to your account
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!embedded && languages.length > 0 && (
              <select
                aria-label="Language"
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value);
                  saveLang(e.target.value);
                }}
                className="rounded-full border border-[#0B2545]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#0B2545] focus:border-[#2E6F9E] focus:outline-none"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.displayName} ({lang.nativeName})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setView(view === "profile" ? "hub" : "profile")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                view === "profile"
                  ? "bg-[#0B2545] text-[#FAF6F0]"
                  : "border border-[#2E6F9E]/30 bg-white text-[#2E6F9E] hover:bg-[#DCEBF5]/45"
              }`}
            >
              {view === "profile" ? "Back to Activities" : "Personal Brand Profile"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#45515E]">
            <Loader2 className="h-5 w-5 animate-spin text-[#2E6F9E]" />
            <span>Loading your Personal Brand workspace...</span>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#B42318]/20 bg-white p-6">
            <p className="text-sm text-[#B42318]">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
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
                className="flex items-center gap-2 rounded-xl border border-[#B42318]/25 bg-white px-4 py-3 text-xs text-[#B42318]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {notice && (
              <div className="flex items-center gap-2 rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 px-4 py-3 text-xs text-[#0B2545]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E6F9E]" />
                <span>{notice}</span>
              </div>
            )}

            {/* HUB: 9 Guided Activities grouped into 2 clear phases */}
            {view === "hub" && (
              <div className="space-y-8">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#45515E]">
                    <span>
                      Complete the activities below to build your editable Personal Brand Profile.
                    </span>
                    <button
                      type="button"
                      onClick={() => setView("profile")}
                      className="font-semibold text-[#2E6F9E] hover:underline"
                    >
                      Open Personal Brand Profile →
                    </button>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B2545]/10">
                    <div
                      className="h-full rounded-full bg-[#2E6F9E] transition-all duration-300"
                      style={{
                        width: `${activities.length ? (completedCount / activities.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {(
                  [
                    {
                      area: "identity" as const,
                      heading: "Part 1 — Identity & Core Foundation",
                      caption: "Clarify your strengths, values, X Factor, and private identity reflections.",
                    },
                    {
                      area: "brand" as const,
                      heading: "Part 2 — Presence, Story & Brand",
                      caption: "Shape your presence, interview stories, pitch, bio, and online reputation.",
                    },
                  ] as const
                ).map((group) => {
                  const groupItems = activities.filter((a) => a.area === group.area);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group.area} className="space-y-3">
                      <div>
                        <h2 className="text-sm font-semibold text-[#0B2545]">{group.heading}</h2>
                        <p className="text-xs text-[#45515E]">{group.caption}</p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {groupItems.map((activity) => {
                          const saved = progressMap[activity.id];
                          const status = saved?.status ?? "not_started";
                          return (
                            <button
                              key={activity.id}
                              type="button"
                              onClick={() => openActivity(activity)}
                              className="careeros-glass-card flex flex-col justify-between rounded-2xl p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#2E6F9E]/50 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-[#2E6F9E]">
                                    Step {activity.order}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                      status === "completed"
                                        ? "bg-[#DCEBF5] text-[#0B2545]"
                                        : status === "in_progress"
                                          ? "bg-[#FAF6F0] text-[#2E6F9E]"
                                          : "bg-[#0B2545]/6 text-[#45515E]"
                                    }`}
                                  >
                                    {status === "completed"
                                      ? "Completed"
                                      : status === "in_progress"
                                        ? "In progress"
                                        : "Not started"}
                                  </span>
                                </div>
                                <h3 className="mt-3 text-base font-semibold text-[#0B2545]">
                                  {activity.title}
                                </h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-[#45515E]">
                                  {activity.subtitle}
                                </p>
                              </div>

                              <div className="mt-4 flex items-center justify-between text-xs text-[#45515E]">
                                <span className="inline-flex items-center gap-1">
                                  {activity.sensitive && <Lock className="h-3 w-3 text-[#2E6F9E]" />}
                                  {activity.estimatedMinutes} min
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-[#0B2545]">
                                  {status === "in_progress" ? "Resume" : "Start"}
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* GUIDED ACTIVITY: One question at a time */}
            {view === "activity" && activeActivity && activeStep && (
              <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
                <section className="rounded-3xl border border-[#0B2545]/10 bg-white/90 p-6 shadow-sm sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        stopRecorder();
                        setView("hub");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E6F9E] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>All 9 activities</span>
                    </button>
                    <span className="text-xs font-medium text-[#45515E]">
                      Question {stepIndex + 1} of {activeActivity.steps.length}
                    </span>
                  </div>

                  <h2 className="mt-3 text-xl font-semibold text-[#0B2545]">
                    {activeActivity.title}
                  </h2>

                  {activeActivity.sensitive && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#DCEBF5]/45 px-3 py-1 text-[11px] font-medium text-[#0B2545]">
                      <Lock className="h-3 w-3 text-[#2E6F9E]" />
                      <span>Optional &amp; private — only you can see or delete this.</span>
                    </p>
                  )}

                  <div className="mt-6 space-y-3">
                    <p className="text-base font-medium text-[#0B2545]">{activeStep.prompt}</p>
                    <p className="text-xs text-[#45515E]">{activeStep.tip}</p>
                    <p className="rounded-xl bg-[#FAF6F0] px-3.5 py-2 text-xs text-[#45515E]">
                      {activeStep.example}
                    </p>

                    <textarea
                      rows={5}
                      value={draftAnswers[activeStep.key] ?? ""}
                      onChange={(e) =>
                        setDraftAnswers((prev) => ({ ...prev, [activeStep.key]: e.target.value }))
                      }
                      placeholder={
                        activeStep.optional
                          ? "Optional — share what feels comfortable, or skip..."
                          : "Write your answer or tap Record to speak..."
                      }
                      className="w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-3 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleVoiceToggle()}
                        disabled={busy && !recording}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                          recording
                            ? "bg-[#B42318] text-white"
                            : "bg-[#DCEBF5] text-[#0B2545] hover:bg-[#2E6F9E] hover:text-white"
                        }`}
                      >
                        {recording ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Mic className="h-3.5 w-3.5" />
                        )}
                        <span>{recording ? "Stop recording" : "Speak answer"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSave("in_progress")}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 px-4 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#FAF6F0]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleFeedback()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Get AI Feedback</span>
                      </button>
                    </div>
                  </div>

                  {/* Step navigation */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#0B2545]/10 pt-4">
                    <button
                      type="button"
                      disabled={stepIndex === 0}
                      onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                      className="rounded-full px-4 py-1.5 text-xs font-medium text-[#45515E] hover:bg-[#FAF6F0] disabled:opacity-40"
                    >
                      Previous
                    </button>

                    <div className="flex items-center gap-2">
                      {stepIndex < activeActivity.steps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => void handleSave("in_progress", stepIndex + 1)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                        >
                          <span>Skip / Next</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSave("completed")}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete Activity</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* AI Feedback panel */}
                  {activeProgress?.feedback && (
                    <div className="mt-6 space-y-3 rounded-2xl border border-[#2E6F9E]/25 bg-[#F4F8FB] p-5 text-xs text-[#1E242B]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B2545]">AI Coach Feedback</span>
                        {currentLangInfo?.ttsSupported && (
                          <button
                            type="button"
                            onClick={() => void handleSpeak(activeProgress.feedback!.summary)}
                            className="inline-flex items-center gap-1 font-semibold text-[#2E6F9E] hover:underline"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>{speaking ? "Stop" : "Listen"}</span>
                          </button>
                        )}
                      </div>
                      <p className="leading-relaxed">{activeProgress.feedback.summary}</p>
                      {activeProgress.feedback.strengths.length > 0 && (
                        <ul className="list-disc space-y-1 pl-4">
                          {activeProgress.feedback.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      )}
                      {activeProgress.feedback.improvedPhasing && (
                        <div className="rounded-xl bg-white p-3">
                          <p className="font-semibold text-[#0B2545]">
                            Optional clearer phrasing (AI suggestion)
                          </p>
                          <p className="mt-1">{activeProgress.feedback.improvedPhasing}</p>
                        </div>
                      )}
                      {activeProgress.feedback.followUpQuestion && (
                        <p className="text-[#2E6F9E]">
                          Follow-up: {activeProgress.feedback.followUpQuestion}
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {/* Companion side helper */}
                <aside className="flex flex-col items-center gap-4 rounded-3xl border border-[#0B2545]/10 bg-[#FAF6F0] p-6 text-center">
                  <CompanionCat
                    state={recording ? "listening" : busy ? "thinking" : speaking ? "speaking" : "idle"}
                    size={130}
                  />
                  <p className="text-xs leading-relaxed text-[#45515E]">
                    Prefer talking it out live? Open the full-screen voice Companion anytime.
                  </p>
                  <Link
                    to="/companion"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                  >
                    <span>Open Voice Companion</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>

                  {activeProgress && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteActivity()}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#5A6470] hover:text-[#B42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete saved answers</span>
                    </button>
                  )}
                </aside>
              </div>
            )}

            {/* EDITABLE PERSONAL BRAND PROFILE */}
            {view === "profile" && (
              <section className="space-y-6 rounded-3xl border border-[#0B2545]/10 bg-white/90 p-6 shadow-sm sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-[#0B2545]">
                      Your Personal Brand Profile
                    </h2>
                    <p className="mt-1 text-xs text-[#45515E]">
                      Synthesized strictly from your saved answers. Everything is editable.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGenerateProfile()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{profile ? "Regenerate from Answers" : "Generate Profile"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveProfile()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Profile</span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
                    <span>Core Strengths (one per line)</span>
                    <textarea
                      rows={3}
                      value={listToLines(profileDraft.coreStrengths)}
                      onChange={(e) =>
                        setProfileDraft((p) => ({
                          ...p,
                          coreStrengths: linesToList(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-sm font-normal text-[#1E242B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
                    <span>Personal Values (one per line)</span>
                    <textarea
                      rows={3}
                      value={listToLines(profileDraft.personalValues)}
                      onChange={(e) =>
                        setProfileDraft((p) => ({
                          ...p,
                          personalValues: linesToList(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-sm font-normal text-[#1E242B]"
                    />
                  </label>
                </div>

                {(
                  [
                    ["brandStatement", "Personal Brand Statement", 2],
                    ["xFactor", "Unique Value Proposition / X Factor", 2],
                    ["motivationsAndPurpose", "Motivations & Purpose", 2],
                    ["professionalIdentity", "Professional Identity", 2],
                    ["elevatorPitch", "Elevator Pitch", 3],
                    ["professionalBio", "Professional Biography", 4],
                  ] as const
                ).map(([field, label, rows]) => (
                  <label key={field} className="block space-y-1 text-xs font-semibold text-[#0B2545]">
                    <span>{label}</span>
                    <textarea
                      rows={rows}
                      value={profileDraft[field]}
                      onChange={(e) =>
                        setProfileDraft((p) => ({ ...p, [field]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-sm font-normal text-[#1E242B]"
                    />
                  </label>
                ))}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
                    <span>Development Areas (one per line)</span>
                    <textarea
                      rows={3}
                      value={listToLines(profileDraft.developmentAreas)}
                      onChange={(e) =>
                        setProfileDraft((p) => ({
                          ...p,
                          developmentAreas: linesToList(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-sm font-normal text-[#1E242B]"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-[#0B2545]">
                    <span>Personal Action Plan (one per line)</span>
                    <textarea
                      rows={3}
                      value={listToLines(profileDraft.actionPlan)}
                      onChange={(e) =>
                        setProfileDraft((p) => ({
                          ...p,
                          actionPlan: linesToList(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-sm font-normal text-[#1E242B]"
                    />
                  </label>
                </div>

                {(profileDraft.userSourceSummary || profileDraft.aiSuggestionsNote) && (
                  <div className="grid gap-3 rounded-2xl bg-[#DCEBF5]/35 p-4 text-xs text-[#0B2545] sm:grid-cols-2">
                    <div>
                      <p className="font-semibold">From your answers</p>
                      <p className="mt-1 text-[#45515E]">{profileDraft.userSourceSummary}</p>
                    </div>
                    <div>
                      <p className="font-semibold">AI phrasing suggestions</p>
                      <p className="mt-1 text-[#45515E]">{profileDraft.aiSuggestionsNote}</p>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
  );

  if (embedded) {
    return <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">{content}</div>;
  }

  return <DashboardShell>{content}</DashboardShell>;
}

