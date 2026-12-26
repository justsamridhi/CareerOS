import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  History,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  languageApi,
  type SupportedLanguageCode,
} from "../../services/languageApi";
import {
  softSkillsApi,
  type SimulationMessageDto,
  type SimulationSessionDto,
  type SoftSkillCategory,
  type SoftSkillDifficulty,
  type SoftSkillProgressDto,
  type SoftSkillReportDto,
  type SoftSkillScenarioDto,
} from "../../services/softSkillsApi";
import { useCareerStore } from "../../store/useCareerStore";

type SoftSkillsView = "library" | "briefing" | "room" | "report" | "history";

const CATEGORY_LABELS: Record<SoftSkillCategory, string> = {
  leadership: "Leadership",
  negotiation: "Negotiation",
  sales: "Sales",
  interview: "Interview",
  public_speaking: "Public Speaking",
  conflict_resolution: "Conflict Resolution",
};

export function SoftSkillsPanel() {
  const { user, authStatus } = useCareerStore();
  const isAuthenticated = authStatus === "authenticated" && Boolean(user);

  const [view, setView] = useState<SoftSkillsView>("library");
  const [scenarios, setScenarios] = useState<SoftSkillScenarioDto[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<SoftSkillCategory | "">("");
  const [difficultyFilter, setDifficultyFilter] = useState<SoftSkillDifficulty | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [progress, setProgress] = useState<SoftSkillProgressDto | null>(null);
  const [history, setHistory] = useState<SimulationSessionDto[]>([]);

  const [activeScenario, setActiveScenario] = useState<SoftSkillScenarioDto | null>(null);
  const [activeSession, setActiveSession] = useState<SimulationSessionDto | null>(null);
  const [messages, setMessages] = useState<SimulationMessageDto[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [sending, setSending] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [report, setReport] = useState<SoftSkillReportDto | null>(null);
  const [translationsByMsg, setTranslationsByMsg] = useState<Record<string, string>>({});
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const [transliterationsByMsg, setTransliterationsByMsg] = useState<Record<string, string>>({});
  const [transliteratingMsgId, setTransliteratingMsgId] = useState<string | null>(null);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  // Recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await softSkillsApi.listScenarios({
      category: categoryFilter || undefined,
      difficulty: difficultyFilter || undefined,
    });
    if (res.ok) setScenarios(res.data.scenarios);
    else setError(res.message);
    setLoading(false);
  }, [categoryFilter, difficultyFilter]);

  const loadProgress = useCallback(async () => {
    if (!isAuthenticated) return;
    const [progRes, sessRes] = await Promise.all([
      softSkillsApi.getProgress(),
      softSkillsApi.listSessions(),
    ]);
    if (progRes.ok) setProgress(progRes.data);
    if (sessRes.ok) setHistory(sessRes.data.sessions);
  }, [isAuthenticated]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  const stopActiveAudio = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setPlayingMsgId(null);
  };

  const handlePlayMessageAudio = async (msg: SimulationMessageDto) => {
    if (playingMsgId === msg.id) {
      stopActiveAudio();
      return;
    }
    stopActiveAudio();
    setPlayingMsgId(msg.id);
    setError(null);
    const langCode = (activeSession?.languageCode as SupportedLanguageCode) || "en-IN";
    const res = await languageApi.synthesizeSpeech({
      text: msg.content,
      languageCode: langCode,
    });
    if (!res.ok) {
      setPlayingMsgId(null);
      setError(res.message);
      return;
    }
    try {
      const audio = new Audio(`data:audio/wav;base64,${res.data.audioBase64}`);
      activeAudioRef.current = audio;
      audio.onended = () => setPlayingMsgId(null);
      await audio.play();
    } catch {
      setPlayingMsgId(null);
      setError("Audio playback failed in this browser.");
    }
  };

  const handleTranslateMessage = async (msg: SimulationMessageDto) => {
    if (translationsByMsg[msg.id]) {
      setTranslationsByMsg((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
      return;
    }
    if (translatingMsgId) return;
    setTranslatingMsgId(msg.id);
    setError(null);
    const sessionCode = activeSession?.languageCode || "en-IN";
    const targetCode: SupportedLanguageCode = sessionCode === "en-IN" ? "hi-IN" : "en-IN";
    const res = await languageApi.translate({
      text: msg.content,
      sourceLanguageCode: "auto",
      targetLanguageCode: targetCode,
      mode: "conversational",
    });
    setTranslatingMsgId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTranslationsByMsg((prev) => ({ ...prev, [msg.id]: res.data.translatedText }));
  };

  const handleTransliterateMessage = async (msg: SimulationMessageDto) => {
    if (transliterationsByMsg[msg.id]) {
      setTransliterationsByMsg((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
      return;
    }
    if (transliteratingMsgId) return;
    setTransliteratingMsgId(msg.id);
    setError(null);
    const sessionCode = (activeSession?.languageCode as SupportedLanguageCode) || "hi-IN";
    const sourceCode: SupportedLanguageCode = sessionCode === "en-IN" ? "hi-IN" : sessionCode;
    const targetCode: SupportedLanguageCode = sessionCode === "en-IN" ? "en-IN" : "en-IN";
    const res = await languageApi.transliterate({
      text: msg.content,
      sourceLanguageCode: sourceCode,
      targetLanguageCode: targetCode,
    });
    setTransliteratingMsgId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTransliterationsByMsg((prev) => ({ ...prev, [msg.id]: res.data.transliteratedText }));
  };

  const playBase64Audio = (audioBase64: string | null) => {
    if (!audioBase64 || !voiceEnabled) return;
    try {
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
      void audio.play();
    } catch {
      // Audio playback failure is non-blocking; text response is always visible.
    }
  };

  const handleStartSession = async (mode: "text" | "voice") => {
    if (!activeScenario) return;
    if (!isAuthenticated) {
      setError("Sign in to start a saved AI simulation session.");
      return;
    }
    setError(null);
    setSending(true);
    const res = await softSkillsApi.createSession(activeScenario.id, mode);
    setSending(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setActiveSession(res.data.session);
    setMessages([]);
    setReport(null);
    setVoiceEnabled(mode === "voice");
    setView("room");
  };

  const handleSendText = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeSession || !messageDraft.trim() || sending) return;
    const text = messageDraft.trim();
    setMessageDraft("");
    setError(null);
    setSending(true);

    const res = await softSkillsApi.sendMessage(activeSession.id, text, voiceEnabled);
    setSending(false);
    if (!res.ok) {
      setError(res.message);
      setMessageDraft(text);
      return;
    }
    setMessages((prev) => [...prev, res.data.userMessage, res.data.assistantMessage]);
    playBase64Audio(res.data.audioBase64);
  };

  const startRecording = async () => {
    if (!activeSession || recording) return;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording is not supported in this browser. Type your response instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const duration = recSeconds;
        setRecSeconds(0);
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] ?? "" : "";
          if (!base64) return;
          setSending(true);
          const res = await softSkillsApi.sendAudio(activeSession.id, {
            audioBase64: base64,
            fileName: "recording.webm",
            mimeType: "audio/webm",
            durationSec: duration,
            voiceEnabled,
          });
          setSending(false);
          if (!res.ok) {
            setError(res.message);
            return;
          }
          setMessages((prev) => [...prev, res.data.userMessage, res.data.assistantMessage]);
          playBase64Audio(res.data.audioBase64);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => setRecSeconds((p) => p + 1), 1000);
    } catch {
      setError("Microphone permission denied. You can continue typing your response.");
    }
  };

  const stopRecording = () => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleComplete = async () => {
    if (!activeSession || completing) return;
    if (messages.filter((m) => m.sender === "user").length === 0) {
      setError("Send at least one response before generating your report.");
      return;
    }
    setCompleting(true);
    setError(null);
    const res = await softSkillsApi.completeSession(activeSession.id);
    setCompleting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setReport(res.data.report);
    setView("report");
    void loadProgress();
  };

  const openExistingReport = async (sessionId: string) => {
    setError(null);
    const res = await softSkillsApi.getReport(sessionId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setReport(res.data.report);
    setView("report");
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {/* VIEW: LIBRARY & DASHBOARD */}
      {view === "library" && (
        <div className="space-y-6">
          <div className="careeros-glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                Soft Skills Simulator
              </p>
              <h2
                className="mt-1 text-2xl font-medium text-[#0B2545]"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Practise realistic workplace conversations.
              </h2>
              <p className="mt-1 text-xs text-[#3D4A57]">
                Role-play with AI managers, clients, and interviewers using text or recorded voice.
              </p>
            </div>

            {isAuthenticated && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div>
                  <p className="text-[#5A6470]">Completed</p>
                  <p className="text-lg font-semibold text-[#0B2545]">
                    {progress?.completedSessions ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[#5A6470]">Avg score</p>
                  <p className="text-lg font-semibold text-[#0B2545]">
                    {progress?.averageScore !== null && progress?.averageScore !== undefined
                      ? `${progress.averageScore}/100`
                      : "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView("history")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 font-semibold text-[#0B2545]"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>History</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as SoftSkillCategory | "")}
              className="rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
            >
              <option value="">All categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as SoftSkillDifficulty | "")}
              className="rounded-full border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
            >
              <option value="">All difficulties</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          {loading ? (
            <p role="status" className="text-sm text-[#45515E]">
              Loading scenarios…
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {scenarios.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setActiveScenario(s);
                    setError(null);
                    setView("briefing");
                  }}
                  className="careeros-glass-card group flex h-full flex-col justify-between rounded-2xl p-5 text-left"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="rounded-full bg-[#DCEBF5] px-2.5 py-0.5 font-semibold text-[#0B2545]">
                        {CATEGORY_LABELS[s.category]}
                      </span>
                      <span className="capitalize text-[#5A6470]">{s.difficulty}</span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                      {s.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#3D4A57]">
                      {s.description}
                    </p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] group-hover:text-[#2E6F9E]">
                    <span>View briefing</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW: BRIEFING */}
      {view === "briefing" && activeScenario && (
        <div className="careeros-glass-card mx-auto max-w-3xl space-y-5 rounded-3xl p-6 sm:p-8">
          <button
            type="button"
            onClick={() => setView("library")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E6F9E] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to scenarios
          </button>

          <div>
            <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              {CATEGORY_LABELS[activeScenario.category]} · {activeScenario.difficulty}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">{activeScenario.title}</h2>
            <p className="mt-2 text-sm text-[#3D4A57]">{activeScenario.context}</p>
          </div>

          <div className="grid gap-4 rounded-2xl border border-[#0B2545]/10 bg-white/80 p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold text-[#0B2545]">Your role</p>
              <p className="mt-1 text-[#45515E]">{activeScenario.userRole}</p>
            </div>
            <div>
              <p className="font-semibold text-[#0B2545]">AI counterpart</p>
              <p className="mt-1 text-[#45515E]">
                {activeScenario.aiCharacter.name} ({activeScenario.aiCharacter.role})
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="font-semibold text-[#0B2545]">Objective</p>
              <p className="mt-1 text-[#45515E]">{activeScenario.objective}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {activeScenario.skillsEvaluated.map((skill) => (
              <span
                key={skill}
                className="rounded-full bg-[#DCEBF5] px-3 py-1 text-xs font-medium text-[#0B2545]"
              >
                {skill}
              </span>
            ))}
          </div>

          {!isAuthenticated && (
            <p className="text-xs text-[#3D4A57]">
              Please{" "}
              <a href="/auth?mode=signin" className="font-semibold text-[#2E6F9E] hover:underline">
                sign in
              </a>{" "}
              to start and save this simulation.
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleStartSession("text")}
              className="rounded-full bg-[#0B2545] px-6 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
            >
              {sending ? "Starting…" : "Start Text Simulation"}
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleStartSession("voice")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#0B2545]"
            >
              <Mic className="h-3.5 w-3.5 text-[#2E6F9E]" />
              <span>Start Voice Simulation</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW: SIMULATION ROOM */}
      {view === "room" && activeScenario && activeSession && (
        <div className="careeros-glass-card mx-auto max-w-3xl space-y-4 rounded-3xl p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B2545]/10 pb-3">
            <div>
              <h2 className="text-lg font-semibold text-[#0B2545]">{activeScenario.title}</h2>
              <p className="text-xs text-[#45515E]">
                Speaking with {activeScenario.aiCharacter.name} ({activeScenario.aiCharacter.role})
                {activeSession.practiceLanguage ? ` · ${activeSession.practiceLanguage}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={voiceEnabled}
                onClick={() => setVoiceEnabled((p) => !p)}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#0B2545]"
              >
                {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{voiceEnabled ? "Voice on" : "Voice off"}</span>
              </button>
              <button
                type="button"
                disabled={completing}
                onClick={() => void handleComplete()}
                className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
              >
                {completing ? "Evaluating…" : "End & Get Report"}
              </button>
            </div>
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto rounded-2xl border border-[#0B2545]/8 bg-white/70 p-4">
            {messages.length === 0 && (
              <p className="text-xs text-[#5A6470]">
                Open the conversation as {activeScenario.userRole}. {activeScenario.aiCharacter.name}{" "}
                will respond in character.
              </p>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] space-y-1.5 rounded-2xl px-4 py-2.5 text-sm ${
                    m.sender === "user"
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "border border-[#2E6F9E]/20 bg-[#DCEBF5]/60 text-[#0B2545]"
                  }`}
                >
                  <p>{m.content}</p>
                  {translationsByMsg[m.id] && (
                    <p className="border-t border-current/15 pt-1.5 text-xs opacity-90">
                      <span className="font-semibold">Translation:</span> {translationsByMsg[m.id]}
                    </p>
                  )}
                  {transliterationsByMsg[m.id] && (
                    <p className="border-t border-current/15 pt-1.5 text-xs opacity-90">
                      <span className="font-semibold">Transliteration:</span>{" "}
                      {transliterationsByMsg[m.id]}
                    </p>
                  )}
                  {m.sender === "assistant" && (
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-medium text-[#2E6F9E]">
                      <button
                        type="button"
                        onClick={() => void handlePlayMessageAudio(m)}
                        className="hover:underline"
                      >
                        {playingMsgId === m.id ? "Stop audio" : "Listen"}
                      </button>
                      <button
                        type="button"
                        disabled={translatingMsgId === m.id}
                        onClick={() => void handleTranslateMessage(m)}
                        className="hover:underline disabled:opacity-50"
                      >
                        {translatingMsgId === m.id
                          ? "Translating…"
                          : translationsByMsg[m.id]
                            ? "Hide translation"
                            : "Translate"}
                      </button>
                      <button
                        type="button"
                        disabled={transliteratingMsgId === m.id}
                        onClick={() => void handleTransliterateMessage(m)}
                        className="hover:underline disabled:opacity-50"
                      >
                        {transliteratingMsgId === m.id
                          ? "Converting…"
                          : transliterationsByMsg[m.id]
                            ? "Hide script"
                            : "Transliterate"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleSendText(e)} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              placeholder="Type your response…"
              className="min-w-0 flex-1 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2.5 text-sm focus:border-[#2E6F9E] focus:outline-none"
            />
            <button
              type="button"
              onClick={recording ? stopRecording : () => void startRecording()}
              className={`inline-flex items-center gap-1 rounded-full px-4 py-2.5 text-xs font-semibold ${
                recording
                  ? "bg-red-600 text-white"
                  : "border border-[#0B2545]/15 bg-white text-[#0B2545]"
              }`}
            >
              {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{recording ? `${recSeconds}s` : "Speak"}</span>
            </button>
            <button
              type="submit"
              disabled={sending || !messageDraft.trim()}
              className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-5 py-2.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>Send</span>
            </button>
          </form>
        </div>
      )}

      {/* VIEW: SPEAKING REPORT */}
      {view === "report" && report && (
        <div className="careeros-glass-card mx-auto max-w-3xl space-y-5 rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                Speaking Report
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-[#0B2545]">{report.scenarioTitle}</h2>
            </div>
            <div className="rounded-2xl bg-[#0B2545] px-5 py-2.5 text-center text-[#FAF6F0]">
              <p className="text-[10px] uppercase opacity-80">Overall</p>
              <p className="text-2xl font-semibold">{report.overallScore}/100</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {report.criterionScores.map((c) => (
              <div key={c.name} className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0B2545]">
                  <span>
                    {c.name} ({c.weight}%)
                  </span>
                  <span>{c.score}/100</span>
                </div>
                <p className="mt-1 text-xs text-[#45515E]">{c.feedback}</p>
              </div>
            ))}
          </div>

          {report.speechMetrics && (
            <div className="grid gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/40 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#0B2545]">Words / min</p>
                <p className="mt-0.5 text-[#3D4A57]">
                  {report.speechMetrics.wordsPerMinute ?? "Not measured"}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#0B2545]">Filler words</p>
                <p className="mt-0.5 text-[#3D4A57]">{report.speechMetrics.fillerWordCount}</p>
              </div>
              <div>
                <p className="font-semibold text-[#0B2545]">Pitch / volume</p>
                <p className="mt-0.5 text-[#3D4A57]">Requires acoustic service</p>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#0B2545]/10 bg-white/80 p-4 text-xs">
              <p className="font-semibold text-[#0B2545]">Strengths</p>
              <ul className="mt-2 space-y-1 text-[#3D4A57]">
                {report.strengths.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-[#0B2545]/10 bg-white/80 p-4 text-xs">
              <p className="font-semibold text-[#0B2545]">To improve</p>
              <ul className="mt-2 space-y-1 text-[#3D4A57]">
                {report.improvements.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-4 text-xs">
            <p className="font-semibold text-[#0B2545]">Recommended exercise</p>
            <p className="mt-1 text-[#3D4A57]">{report.recommendedExercise}</p>
          </div>

          <button
            type="button"
            onClick={() => setView("library")}
            className="rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0]"
          >
            Back to scenario library
          </button>
        </div>
      )}

      {/* VIEW: PRACTICE HISTORY */}
      {view === "history" && (
        <div className="careeros-glass-card mx-auto max-w-3xl space-y-4 rounded-3xl p-6">
          <button
            type="button"
            onClick={() => setView("library")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E6F9E] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to scenarios
          </button>
          <h2 className="text-xl font-semibold text-[#0B2545]">Practice History</h2>
          {history.length === 0 ? (
            <p className="text-xs text-[#45515E]">No completed sessions yet.</p>
          ) : (
            <ul className="space-y-2">
              {history.map((h) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0B2545]/10 bg-white/85 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0B2545]">{h.scenarioTitle}</p>
                    <p className="text-[#5A6470]">
                      {new Date(h.startedAt).toLocaleDateString()} · {h.status}
                    </p>
                  </div>
                  {h.status === "completed" && (
                    <button
                      type="button"
                      onClick={() => void openExistingReport(h.id)}
                      className="rounded-full border border-[#2E6F9E]/30 bg-[#DCEBF5]/60 px-3 py-1 font-semibold text-[#0B2545]"
                    >
                      View report
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

