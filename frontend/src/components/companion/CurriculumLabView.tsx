import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  companionApi,
  type CompanionExerciseProgress,
  type CurriculumAreaId,
  type CurriculumExercise,
} from "../../services/companionApi";
import { CompanionCat } from "./CompanionCat";
import {
  VoiceRecordButton,
  VoiceSpeakButton,
  type VoicePhase,
} from "./SharedVoiceControls";

interface CurriculumLabViewProps {
  areaId: CurriculumAreaId;
  title: string;
  subtitle: string;
  languageCode: string;
  onPracticeByVoice: () => void;
}

export function CurriculumLabView({
  areaId,
  title,
  subtitle,
  languageCode,
  onPracticeByVoice,
}: CurriculumLabViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exercises, setExercises] = useState<CurriculumExercise[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, CompanionExerciseProgress>>({});
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null);

  const [draftResponse, setDraftResponse] = useState("");
  const [previousAttempt, setPreviousAttempt] = useState<string | null>(null);
  const [draftReflection, setDraftReflection] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [translatedFeedback, setTranslatedFeedback] = useState<{
    original: string;
    translated: string;
    targetCode: string;
    model: string;
  } | null>(null);
  const [translating, setTranslating] = useState(false);

  const loadLab = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [curRes, progRes] = await Promise.all([
      companionApi.getCurriculum(),
      companionApi.getProgress(),
    ]);
    if (!curRes.ok) {
      setError(curRes.message);
      setLoading(false);
      return;
    }
    if (!progRes.ok) {
      setError(progRes.message);
      setLoading(false);
      return;
    }

    const filtered = curRes.data.exercises.filter((e) => e.areaId === areaId);
    setExercises(filtered);

    const map: Record<string, CompanionExerciseProgress> = {};
    for (const p of progRes.data.progress) {
      map[p.exerciseId] = p;
    }
    setProgressMap(map);
    setLoading(false);
  }, [areaId]);

  useEffect(() => {
    setActiveExerciseId(null);
    setNotice(null);
    setActionError(null);
    void loadLab();
  }, [loadLab]);

  const activeExercise = exercises.find((e) => e.id === activeExerciseId) ?? null;
  const activeProgress = activeExercise ? progressMap[activeExercise.id] : undefined;
  const completedCount = exercises.filter(
    (e) => progressMap[e.id]?.status === "completed",
  ).length;

  const openExercise = (exercise: CurriculumExercise) => {
    const saved = progressMap[exercise.id];
    setActiveExerciseId(exercise.id);
    setDraftResponse(saved?.responses?.practice ?? "");
    setPreviousAttempt(null);
    setDetectedLanguage(null);
    setTranslatedFeedback(null);
    setDraftReflection(saved?.privateReflection ?? "");
    setNotice(null);
    setActionError(null);
    setConfirmDelete(false);
  };

  const handleSave = async (status: "in_progress" | "completed", incrementAttempt = false) => {
    if (!activeExercise || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const res = await companionApi.saveExerciseProgress(activeExercise.id, {
      status,
      languageCode,
      responses: { practice: draftResponse.trim() },
      privateReflection: draftReflection.trim(),
      incrementAttempt,
    });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProgressMap((prev) => ({ ...prev, [activeExercise.id]: res.data.progress }));
    setNotice(status === "completed" ? "Marked complete & saved." : "Progress saved.");
  };

  const handleFeedback = async () => {
    if (!activeExercise || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const res = await companionApi.generateExerciseFeedback(activeExercise.id, {
      languageCode,
      responses: { practice: draftResponse.trim() },
      privateReflection: draftReflection.trim(),
    });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProgressMap((prev) => ({ ...prev, [activeExercise.id]: res.data.progress }));
    setNotice("AI feedback saved to your progress.");
  };

  const handleDelete = async () => {
    if (!activeExercise || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await companionApi.deleteExerciseProgress(activeExercise.id);
    setBusy(false);
    setConfirmDelete(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setProgressMap((prev) => {
      const next = { ...prev };
      delete next[activeExercise.id];
      return next;
    });
    setDraftResponse("");
    setDraftReflection("");
    setNotice("Saved progress deleted.");
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0B2545] sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[#45515E]">{subtitle}</p>
        </div>
        {!loading && !error && (
          <span className="rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545]">
            {completedCount}/{exercises.length} completed
          </span>
        )}
      </div>

      {/* Honest notice for missing Six-Step Resolution Playbook source material */}
      {areaId === "emotional_intelligence" && !activeExercise && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 px-4 py-3 text-xs leading-relaxed text-[#0B2545]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
          <p>
            <strong>Six-Step Resolution Playbook:</strong> Source document was not found in the
            project files, so its exact six steps are not invented or displayed here. Share the
            original document to enable it authentically.
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#45515E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#2E6F9E]" />
          <span>Loading exercises...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[#B42318]/20 bg-white p-6">
          <p className="text-sm text-[#B42318]">{error}</p>
          <button
            type="button"
            onClick={() => void loadLab()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : !activeExercise ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {exercises.map((exercise) => {
            const saved = progressMap[exercise.id];
            const status = saved?.status ?? "not_started";
            return (
              <button
                key={exercise.id}
                type="button"
                onClick={() => openExercise(exercise)}
                className="careeros-glass-card flex flex-col justify-between rounded-2xl p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#2E6F9E]/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#2E6F9E] capitalize">
                      {exercise.difficulty} • {exercise.estimatedMinutes} min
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
                  <h2 className="mt-3 text-base font-semibold text-[#0B2545]">
                    {exercise.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#45515E]">
                    {exercise.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-[#45515E]">
                  <span className="inline-flex items-center gap-1">
                    {exercise.sensitive && <Lock className="h-3 w-3 text-[#2E6F9E]" />}
                    {saved ? `${saved.attemptCount} attempt${saved.attemptCount === 1 ? "" : "s"}` : "Ready"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0B2545]">
                    {status === "in_progress" ? "Resume" : "Open"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
          <section className="space-y-5 rounded-3xl border border-[#0B2545]/10 bg-white/90 p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveExerciseId(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E6F9E] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All exercises</span>
              </button>
              <span className="text-xs text-[#45515E]">
                {activeProgress ? `Attempt ${activeProgress.attemptCount}` : "New attempt"}
              </span>
            </div>

            <div>
              <h2 className="text-xl font-semibold text-[#0B2545]">{activeExercise.title}</h2>
              <p className="mt-1 text-xs text-[#2E6F9E]">{activeExercise.learningObjective}</p>

              {/* Clear 6-step guided sequence indicator */}
              <ol
                aria-label="Exercise steps"
                className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px] font-medium"
              >
                {[
                  { label: "1. Understand", done: true },
                  { label: "2. Example", done: true },
                  { label: "3. Practise", done: draftResponse.trim().length > 0 },
                  { label: "4. Feedback", done: Boolean(activeProgress?.lastFeedback) },
                  { label: "5. Improve", done: Boolean(previousAttempt) },
                  { label: "6. Save", done: activeProgress?.status === "completed" },
                ].map((step) => (
                  <li
                    key={step.label}
                    className={`rounded-full px-2.5 py-1 ${
                      step.done
                        ? "bg-[#DCEBF5] text-[#0B2545]"
                        : "bg-[#0B2545]/5 text-[#5A6470]"
                    }`}
                  >
                    {step.label}
                  </li>
                ))}
              </ol>
            </div>

            {actionError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[#B42318]/25 bg-white px-3.5 py-2.5 text-xs text-[#B42318]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {notice && (
              <div className="flex items-center gap-2 rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/45 px-3.5 py-2.5 text-xs text-[#0B2545]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E6F9E]" />
                <span>{notice}</span>
              </div>
            )}

            {/* Understand & Example */}
            <div className="space-y-2 rounded-2xl bg-[#FAF6F0] p-4 text-xs leading-relaxed text-[#1E242B]">
              <p className="font-semibold text-[#0B2545]">Understand</p>
              <p>{activeExercise.explanation}</p>
              <p className="pt-1 font-semibold text-[#0B2545]">Example</p>
              <p className="text-[#45515E]">{activeExercise.example}</p>
            </div>

            {/* Practise */}
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[#0B2545]">Practise</p>
              <p className="text-xs text-[#45515E]">{activeExercise.practiceInstructions}</p>
              {activeExercise.reflectionPrompts.length > 0 && (
                <ul className="list-disc space-y-1 rounded-xl border border-[#0B2545]/8 bg-white p-3 pl-7 text-xs text-[#45515E]">
                  {activeExercise.reflectionPrompts.map((prompt, i) => (
                    <li key={i}>{prompt}</li>
                  ))}
                </ul>
              )}
              {previousAttempt && (
                <div className="rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/30 p-3 text-xs text-[#45515E]">
                  <p className="font-semibold text-[#0B2545]">Previous attempt (for comparison)</p>
                  <p className="mt-1 whitespace-pre-wrap">{previousAttempt}</p>
                </div>
              )}
              <textarea
                rows={4}
                value={draftResponse}
                onChange={(e) => setDraftResponse(e.target.value)}
                placeholder="Write your response in your selected language or code-mix..."
                className="w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3.5 text-sm text-[#1E242B] focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
              />
              {detectedLanguage && detectedLanguage !== languageCode && (
                <p className="text-[11px] text-[#2E6F9E]">
                  Detected spoken language: <strong>{detectedLanguage}</strong> (selected:{" "}
                  <strong>{languageCode}</strong>). Your response stays saved as spoken.
                </p>
              )}

              <label className="block space-y-1.5 text-xs font-medium text-[#45515E]">
                <span className="inline-flex items-center gap-1">
                  {activeExercise.sensitive && <Lock className="h-3 w-3 text-[#2E6F9E]" />}
                  Optional private reflection (saved only to your account)
                </span>
                <textarea
                  rows={2}
                  value={draftReflection}
                  onChange={(e) => setDraftReflection(e.target.value)}
                  placeholder="Optional personal note..."
                  className="w-full rounded-xl border border-[#0B2545]/12 bg-white p-3 text-xs text-[#1E242B] focus:border-[#2E6F9E] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <VoiceRecordButton
                  disabled={busy}
                  onTranscribe={async (payload) => {
                    const res = await companionApi.transcribeExerciseVoice(activeExercise.id, {
                      ...payload,
                      languageCode,
                    });
                    if (!res.ok) return { ok: false, message: res.message };
                    return {
                      ok: true,
                      transcript: res.data.transcript,
                      detectedLanguage: res.data.detectedLanguage,
                    };
                  }}
                  onResult={(transcript, detected) => {
                    setDraftResponse((prev) =>
                      prev.trim() ? `${prev.trim()} ${transcript}` : transcript,
                    );
                    setDetectedLanguage(detected ?? null);
                    setNotice(
                      detected
                        ? `Transcribed (${detected}). Review or edit above before submitting.`
                        : "Transcribed. Review or edit above before submitting.",
                    );
                    setActionError(null);
                  }}
                  onError={(msg) => setActionError(msg)}
                  onPhaseChange={setVoicePhase}
                />
                <button
                  type="button"
                  disabled={busy || !draftResponse.trim()}
                  onClick={() => void handleFeedback()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  <span>Get AI Feedback</span>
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
                  onClick={() => void handleSave("completed")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Mark Complete</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (draftResponse.trim()) {
                      setPreviousAttempt(draftResponse.trim());
                    }
                    setDraftResponse("");
                    setNotice("Previous attempt kept above for comparison — write an improved version.");
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-medium text-[#45515E] hover:bg-[#FAF6F0]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            </div>

            {/* AI Feedback */}
            {activeProgress?.lastFeedback && (
              <div className="space-y-2.5 rounded-2xl border border-[#2E6F9E]/25 bg-[#F4F8FB] p-4 text-xs text-[#1E242B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#0B2545]">AI Coach Feedback</p>
                  <div className="flex items-center gap-2">
                    {languageCode !== "en-IN" && (
                      <button
                        type="button"
                        disabled={translating}
                        onClick={async () => {
                          if (translatedFeedback) {
                            setTranslatedFeedback(null);
                            return;
                          }
                          setTranslating(true);
                          setActionError(null);
                          const res = await companionApi.translateText({
                            text: activeProgress.lastFeedback!.summary,
                            sourceLanguageCode: languageCode,
                            targetLanguageCode: "en-IN",
                            mode: "conversational",
                          });
                          setTranslating(false);
                          if (!res.ok) {
                            setActionError(res.message);
                            return;
                          }
                          setTranslatedFeedback({
                            original: res.data.originalText,
                            translated: res.data.translatedText,
                            targetCode: res.data.targetLanguageCode,
                            model: res.data.model,
                          });
                        }}
                        className="rounded-full border border-[#0B2545]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B2545] hover:bg-[#DCEBF5]/45 disabled:opacity-50"
                      >
                        {translating
                          ? "Translating..."
                          : translatedFeedback
                            ? "Hide English"
                            : "Compare in English"}
                      </button>
                    )}
                    <VoiceSpeakButton
                      label="Listen"
                      onSpeak={async () => {
                        const res = await companionApi.speakExerciseText(activeExercise.id, {
                          text: [
                            activeProgress.lastFeedback!.summary,
                            activeProgress.lastFeedback!.improvedPhrasing,
                          ]
                            .filter(Boolean)
                            .join(" "),
                          languageCode,
                        });
                        if (!res.ok) return { ok: false, message: res.message };
                        return {
                          ok: true,
                          audioBase64: res.data.audioBase64,
                          contentType: res.data.contentType,
                        };
                      }}
                      onError={(msg) => setActionError(msg)}
                      onPhaseChange={setVoicePhase}
                    />
                  </div>
                </div>
                <p className="leading-relaxed">{activeProgress.lastFeedback.summary}</p>
                {translatedFeedback && (
                  <div className="rounded-xl border border-[#2E6F9E]/20 bg-white p-3 text-xs text-[#45515E]">
                    <p className="font-semibold text-[#0B2545]">
                      English comparison ({translatedFeedback.model}) — original preserved
                    </p>
                    <p className="mt-1">{translatedFeedback.translated}</p>
                  </div>
                )}
                {activeProgress.lastFeedback.strengths.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4">
                    {activeProgress.lastFeedback.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                )}
                {activeProgress.lastFeedback.improvedPhrasing && (
                  <div className="rounded-xl bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#0B2545]">Clearer phrasing suggestion</p>
                      <button
                        type="button"
                        onClick={async () => {
                          setActionError(null);
                          const res = await companionApi.createDraft({
                            type: "polished_response",
                            title: activeExercise.title,
                            content: activeProgress.lastFeedback!.improvedPhrasing,
                            languageCode,
                            sourceLabel: activeExercise.title,
                          });
                          if (!res.ok) {
                            setActionError(res.message);
                            return;
                          }
                          setNotice("Saved to Content Drafts in History.");
                        }}
                        className="rounded-full border border-[#2E6F9E]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/45"
                      >
                        Save as Draft
                      </button>
                    </div>
                    <p className="mt-1">{activeProgress.lastFeedback.improvedPhrasing}</p>
                  </div>
                )}
                {activeProgress.lastFeedback.followUpQuestion && (
                  <p className="text-[#2E6F9E]">
                    Follow-up: {activeProgress.lastFeedback.followUpQuestion}
                  </p>
                )}
                <p className="pt-1 text-[#45515E]">
                  <strong>Try next:</strong> {activeExercise.retryActivity}
                </p>
              </div>
            )}
          </section>

          <aside className="flex flex-col items-center gap-4 rounded-3xl border border-[#0B2545]/10 bg-[#FAF6F0] p-5 text-center">
            <CompanionCat
              state={
                actionError
                  ? "error"
                  : voicePhase === "recording"
                    ? "listening"
                    : voicePhase === "playing"
                      ? "speaking"
                      : busy || voicePhase === "transcribing" || voicePhase === "generating_audio"
                        ? "thinking"
                        : "idle"
              }
              size={104}
            />
            <p className="text-xs leading-relaxed text-[#45515E]">
              Want to practise this scenario by speaking aloud? Switch to the live Voice tab.
            </p>
            <button
              type="button"
              onClick={onPracticeByVoice}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>Practise by Voice</span>
            </button>

            {activeProgress && (
              confirmDelete ? (
                <div className="flex items-center gap-2 pt-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="rounded-lg bg-[#B42318] px-2.5 py-1 font-semibold text-white"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-[#45515E]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#5A6470] hover:text-[#B42318]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete saved progress</span>
                </button>
              )
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

