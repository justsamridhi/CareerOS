import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Award,
  Loader2,
  Scale,
  Sparkles,
  Swords,
  Users,
  Vote,
} from "lucide-react";
import {
  debateArenaApi,
  type DebateDetailDto,
  type DebateMode,
  type DebateSessionSummaryDto,
  type DebateTeam,
  type DebateTopicDto,
} from "../../services/debateArenaApi";
import { LiveKitAudioRoom, type LiveKitConnectionInfo } from "./LiveKitAudioRoom";
import { SpeakFlowCorePanel } from "./SpeakFlowCorePanel";

type ArenaView = "setup" | "lobby" | "room" | "quick";

const PHASE_LABELS: Record<string, string> = {
  lobby: "Lobby",
  preparation: "Preparation",
  opening: "Opening",
  constructive: "Constructive",
  cross_examination: "Cross-Exam",
  rebuttal: "Rebuttal",
  closing: "Closing",
  voting: "Audience Vote",
  evaluation: "Evaluation",
  completed: "Completed",
};

export function DebateArenaPanel() {
  const [view, setView] = useState<ArenaView>("setup");
  const [topics, setTopics] = useState<DebateTopicDto[]>([]);
  const [sessions, setSessions] = useState<DebateSessionSummaryDto[]>([]);
  const [detail, setDetail] = useState<DebateDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [livekitPayload, setLivekitPayload] = useState<LiveKitConnectionInfo | null>(null);

  // Setup state
  const [mode, setMode] = useState<DebateMode>("ai_practice");
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [preferredTeam, setPreferredTeam] = useState<DebateTeam>("for");
  const [language, setLanguage] = useState("en-IN");
  const [consent, setConsent] = useState(true);

  // Preparation & room inputs
  const [centralClaim, setCentralClaim] = useState("");
  const [supportingReasoning, setSupportingReasoning] = useState("");
  const [evidenceNotes, setEvidenceNotes] = useState("");
  const [coachFeedback, setCoachFeedback] = useState<{
    strongestOpposingArguments: string[];
    assumptionsToTest: string[];
    evidenceSuggestions: string[];
  } | null>(null);
  const [turnDraft, setTurnDraft] = useState("");
  const [voteResults, setVoteResults] = useState<{
    totalVotes: number;
    counts: { for: number; against: number; undecided: number };
    note: string;
  } | null>(null);

  const loadLobbyData = useCallback(async () => {
    const [tRes, sRes] = await Promise.all([
      debateArenaApi.listTopics(),
      debateArenaApi.listSessions(),
    ]);
    if (tRes.ok) {
      setTopics(tRes.data.topics);
      if (!selectedTopicId && tRes.data.topics[0]) {
        setSelectedTopicId(tRes.data.topics[0].id);
      }
    }
    if (sRes.ok) setSessions(sRes.data.sessions);
  }, [selectedTopicId]);

  const refreshSession = useCallback(async (id: string) => {
    const res = await debateArenaApi.getSession(id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDetail(res.data);
    if (res.data.myPreparation) {
      setCentralClaim(res.data.myPreparation.centralClaim);
      setSupportingReasoning(res.data.myPreparation.supportingReasoning);
      setEvidenceNotes(res.data.myPreparation.evidenceNotes);
    }
    if (
      res.data.session.votingClosed ||
      res.data.session.currentPhase === "completed"
    ) {
      const vr = await debateArenaApi.getVoteResults(id);
      if (vr.ok) setVoteResults(vr.data);
    }
  }, []);

  useEffect(() => {
    void loadLobbyData();
  }, [loadLobbyData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await debateArenaApi.createSession({
      mode,
      topicId: selectedTopicId || undefined,
      language,
      preferredTeam,
      transcriptionConsent: consent,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setVoteResults(null);
    setCoachFeedback(null);
    setLivekitPayload(null);
    if (res.data.mode === "live_2v2") {
      const joinRes = await debateArenaApi.joinSession(res.data.sessionId, {
        role: "debater",
        transcriptionConsent: consent,
      });
      if (joinRes.ok) setLivekitPayload(joinRes.data.livekit);
    }
    await refreshSession(res.data.sessionId);
    setView("room");
  };

  const handleJoin = async (sessionId: string, role: "debater" | "audience") => {
    setError(null);
    const res = await debateArenaApi.joinSession(sessionId, {
      role,
      transcriptionConsent: role === "debater" ? consent : false,
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setLivekitPayload(res.data.livekit);
    await refreshSession(sessionId);
    setView("room");
  };

  const handleSavePrep = async () => {
    if (!detail) return;
    const res = await debateArenaApi.savePreparation(detail.session.id, {
      centralClaim,
      supportingReasoning,
      evidenceNotes,
      sourceLinks: [],
      predictedOpposingArguments: "",
      plannedCounterarguments: "",
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Private preparation notes saved.");
  };

  const handleCoach = async () => {
    if (!detail || centralClaim.trim().length < 5) {
      setError("Enter a short central claim first.");
      return;
    }
    setError(null);
    setBusy(true);
    const res = await debateArenaApi.coachPreparation(detail.session.id, centralClaim.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setCoachFeedback(res.data);
  };

  const handleAdvance = async () => {
    if (!detail) return;
    setError(null);
    const res = await debateArenaApi.advancePhase(detail.session.id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    await refreshSession(detail.session.id);
  };

  const handleSubmitTurn = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !turnDraft.trim()) return;
    setError(null);
    setBusy(true);
    const res = await debateArenaApi.submitTurn(detail.session.id, turnDraft.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTurnDraft("");
    await refreshSession(detail.session.id);
  };

  const handleAiTurn = async () => {
    if (!detail) return;
    setError(null);
    setBusy(true);
    const res = await debateArenaApi.triggerAiTurn(detail.session.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    await refreshSession(detail.session.id);
  };

  const handleVote = async (choice: "for" | "against" | "undecided") => {
    if (!detail) return;
    setError(null);
    const res = await debateArenaApi.submitVote(detail.session.id, {
      pollType: "final_winner",
      choice,
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Your anonymous vote has been recorded.");
  };

  const handleEvaluate = async () => {
    if (!detail) return;
    setError(null);
    setBusy(true);
    const res = await debateArenaApi.evaluateSession(detail.session.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    await refreshSession(detail.session.id);
  };

  const currentSpeaker = detail?.participants.find(
    (p) => p.seatSlot === detail.session.currentSeat,
  );
  const isMyTurn = Boolean(
    detail?.mySeat && detail.session.currentSeat === detail.mySeat,
  );

  return (
    <div className="space-y-6">
      {/* Mode switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "setup", label: "New 2v2 Debate", icon: Swords },
            { id: "lobby", label: "Live Lobby", icon: Users },
            { id: "quick", label: "Quick 3-Turn", icon: Sparkles },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setError(null);
                setNotice(null);
                if (item.id === "lobby") void loadLobbyData();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                view === item.id
                  ? "bg-[#2E6F9E] text-white"
                  : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        {detail && (
          <button
            type="button"
            onClick={() => setView("room")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
              view === "room"
                ? "bg-[#0B2545] text-[#FAF6F0]"
                : "border border-[#0B2545]/15 bg-white text-[#0B2545]"
            }`}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Active Room</span>
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/55 p-3 text-xs text-[#0B2545]">
          {notice}
        </p>
      )}

      {/* QUICK 3-TURN (preserves existing SpeakFlow Core debate) */}
      {view === "quick" && <SpeakFlowCorePanel initialMode="debate" />}

      {/* SETUP */}
      {view === "setup" && (
        <form
          onSubmit={handleCreate}
          className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 shadow-sm"
        >
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              Flagship 2v2 Structured Debate
            </p>
            <h3 className="mt-1 text-xl font-semibold text-[#0B2545]">
              Launch a live team debate or practise with AI teammates
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  id: "ai_practice",
                  title: "AI Practice Debate",
                  desc: "You + 1 AI teammate vs. 2 AI opponents + impartial AI Moderator.",
                },
                {
                  id: "live_2v2",
                  title: "Live Team Debate (2v2)",
                  desc: "4 human debater seats, neutral AI Moderator, anonymous audience voting.",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-2xl border p-4 text-left ${
                  mode === opt.id
                    ? "border-[#2E6F9E] bg-[#DCEBF5]/55"
                    : "border-[#0B2545]/10 bg-[#FAF6F0]/60"
                }`}
              >
                <p className="text-sm font-semibold text-[#0B2545]">{opt.title}</p>
                <p className="mt-1 text-xs text-[#5A6470]">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="arena-topic" className="block text-xs font-semibold text-[#0B2545] uppercase">
              Motion / Topic
            </label>
            <select
              id="arena-topic"
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-3 py-2.5 text-sm"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.categoryLabel}] {t.motion}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-6">
            <div>
              <p className="text-xs font-semibold text-[#0B2545] uppercase">Team preference</p>
              <div className="mt-1.5 flex gap-2">
                {(["for", "against"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPreferredTeam(t)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                      preferredTeam === t
                        ? "bg-[#0B2545] text-[#FAF6F0]"
                        : "border border-[#0B2545]/15 text-[#45515E]"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="arena-lang" className="block text-xs font-semibold text-[#0B2545] uppercase">
                Language
              </label>
              <select
                id="arena-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 rounded-xl border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs"
              >
                <option value="en-IN">English (en-IN)</option>
                <option value="hi-IN">Hindi (hi-IN)</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-[#45515E]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I consent to transcript evaluation for feedback. Rooms are not recorded by default.
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Enter Debate Arena</span>
          </button>
        </form>
      )}

      {/* LIVE LOBBY */}
      {view === "lobby" && (
        <div className="space-y-3">
          {sessions.length === 0 && (
            <p className="rounded-2xl border border-[#0B2545]/10 bg-white/80 p-6 text-sm text-[#5A6470]">
              No active debates right now. Create a Live 2v2 or AI Practice debate to begin.
            </p>
          )}
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4"
            >
              <div>
                <p className="text-[11px] font-semibold text-[#2E6F9E] uppercase">
                  {s.mode} · {PHASE_LABELS[s.currentPhase] ?? s.currentPhase} · {s.debaterCount}/4 seats
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#0B2545]">{s.motion}</p>
                <p className="text-[11px] text-[#5A6470]">{s.audienceCount} listeners</p>
              </div>
              <div className="flex gap-2">
                {s.debaterCount < 4 && (
                  <button
                    type="button"
                    onClick={() => void handleJoin(s.id, "debater")}
                    className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                  >
                    Join as debater
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleJoin(s.id, "audience")}
                  className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B2545]"
                >
                  Listen
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ACTIVE ROOM */}
      {view === "room" && detail && (
        <div className="space-y-5 rounded-3xl border border-[#2E6F9E]/25 bg-white/90 p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                {PHASE_LABELS[detail.session.currentPhase] ?? detail.session.currentPhase} ·{" "}
                {detail.session.currentSeat ? `Turn: ${detail.session.currentSeat}` : "Waiting"}
              </p>
              <h3 className="mt-1 text-xl font-semibold text-[#0B2545]">{detail.session.motion}</h3>
            </div>
            {detail.session.isHost && detail.session.currentPhase !== "completed" && (
              <button
                type="button"
                onClick={() => void handleAdvance()}
                className="rounded-full bg-[#2E6F9E] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Next phase
              </button>
            )}
          </div>

          {/* LiveKit real-time audio bridge for live 2v2 debates */}
          {livekitPayload && detail.session.mode === "live_2v2" && (
            <LiveKitAudioRoom
              connection={livekitPayload}
              canPublish={detail.myRole === "debater"}
              label="Debate Arena Audio"
            />
          )}

          {/* 4 Debater Seats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {detail.participants
              .filter((p) => p.seatSlot)
              .map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3 text-xs ${
                    detail.session.currentSeat === p.seatSlot
                      ? "border-[#2E6F9E] bg-[#DCEBF5]/60"
                      : "border-[#0B2545]/10 bg-[#FAF6F0]/60"
                  }`}
                >
                  <p className="font-semibold text-[#2E6F9E] uppercase">{p.seatSlot}</p>
                  <p className="mt-0.5 font-semibold text-[#0B2545]">{p.displayName}</p>
                </div>
              ))}
          </div>

          {/* Neutral Moderator Announcement */}
          {detail.session.moderatorAnnouncements.length > 0 && (
            <div className="rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0] p-4 text-xs text-[#1E242B]">
              <p className="font-semibold text-[#0B2545] uppercase">AI Moderator (Neutral)</p>
              <p className="mt-1">
                {detail.session.moderatorAnnouncements[detail.session.moderatorAnnouncements.length - 1]?.text}
              </p>
            </div>
          )}

          {/* Private Preparation Notes */}
          {detail.session.currentPhase === "preparation" && (
            <div className="space-y-3 rounded-2xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/30 p-4">
              <p className="text-xs font-semibold text-[#0B2545]">
                Private preparation (Claim → Reasoning → Evidence → Counterargument)
              </p>
              <input
                value={centralClaim}
                onChange={(e) => setCentralClaim(e.target.value)}
                placeholder="Your central claim..."
                className="w-full rounded-xl border border-[#0B2545]/15 bg-white px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={supportingReasoning}
                onChange={(e) => setSupportingReasoning(e.target.value)}
                placeholder="Supporting reasoning..."
                className="w-full rounded-xl border border-[#0B2545]/15 bg-white px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSavePrep()}
                  className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                >
                  Save private notes
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCoach()}
                  className="rounded-full border border-[#2E6F9E]/35 bg-white px-4 py-1.5 text-xs font-semibold text-[#2E6F9E]"
                >
                  Anticipate counterarguments (Sarvam-105B)
                </button>
              </div>
              {coachFeedback && (
                <ul className="space-y-1 text-xs text-[#1E242B]">
                  {coachFeedback.strongestOpposingArguments.map((a) => (
                    <li key={a}>• {a}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Turn submission or AI turn */}
          {detail.session.currentSeat && (
            <div className="space-y-3 border-t border-[#0B2545]/10 pt-4">
              {isMyTurn ? (
                <form onSubmit={handleSubmitTurn} className="space-y-2">
                  <textarea
                    rows={3}
                    value={turnDraft}
                    onChange={(e) => setTurnDraft(e.target.value)}
                    placeholder={`Deliver your ${detail.session.currentPhase} argument...`}
                    className="w-full rounded-2xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 p-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0]"
                  >
                    Submit turn
                  </button>
                </form>
              ) : currentSpeaker?.role === "ai_debater" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAiTurn()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F9E] px-5 py-2 text-xs font-semibold text-white"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Run {currentSpeaker.displayName} turn</span>
                </button>
              ) : (
                <p className="text-xs text-[#5A6470]">
                  Waiting for {currentSpeaker?.displayName ?? detail.session.currentSeat} to speak…
                </p>
              )}
            </div>
          )}

          {/* Transcript log */}
          {detail.turns.length > 0 && (
            <div className="space-y-2 border-t border-[#0B2545]/10 pt-4">
              <p className="text-xs font-semibold text-[#0B2545] uppercase">Debate transcript</p>
              {detail.turns.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-2xl p-3 text-xs ${
                    t.team === "for"
                      ? "border border-emerald-200 bg-emerald-50/50"
                      : "border border-[#2E6F9E]/20 bg-[#DCEBF5]/40"
                  }`}
                >
                  <p className="font-semibold text-[#0B2545]">
                    {t.speakerName} ({t.seatSlot}) · {t.phase}
                  </p>
                  <p className="mt-1 leading-relaxed text-[#1E242B]">{t.transcript}</p>
                </div>
              ))}
            </div>
          )}

          {/* Audience voting */}
          {detail.session.currentPhase === "voting" && (
            <div className="space-y-2 rounded-2xl border border-[#2E6F9E]/25 bg-[#FAF6F0] p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0B2545]">
                <Vote className="h-4 w-4 text-[#2E6F9E]" /> Anonymous Audience Vote
              </p>
              <div className="flex flex-wrap gap-2">
                {(["for", "against", "undecided"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => void handleVote(c)}
                    className="rounded-full border border-[#0B2545]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#0B2545] uppercase"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {voteResults && (
            <p className="text-xs text-[#45515E]">
              Audience perception ({voteResults.totalVotes} votes): FOR {voteResults.counts.for} ·
              AGAINST {voteResults.counts.against} · Undecided {voteResults.counts.undecided}.{" "}
              {voteResults.note}
            </p>
          )}

          {/* Evaluation trigger & report */}
          {detail.session.currentPhase === "evaluation" && !detail.report && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEvaluate()}
              className="rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0]"
            >
              Generate rubric evaluation
            </button>
          )}

          {detail.report && (
            <div className="space-y-4 rounded-2xl border border-[#2E6F9E]/25 bg-[#FAF6F0] p-5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#2E6F9E] uppercase">
                <Award className="h-4 w-4" /> Rubric Report ({detail.report.rubricVersion})
              </p>
              {detail.report.individualEvaluations.map((ev) => (
                <div key={ev.seatSlot} className="rounded-xl border border-[#0B2545]/10 bg-white p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[#0B2545]">
                      {ev.speakerName} ({ev.seatSlot})
                    </p>
                    <p className="font-semibold text-[#2E6F9E]">{ev.totalScore}/100</p>
                  </div>
                  <p className="mt-1 text-[#45515E]">Strongest: {ev.strongestArgument}</p>
                  <p className="mt-1 text-[#5A6470]">Drill: {ev.recommendedDrill}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

