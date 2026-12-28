export type DebateMode = "live_2v2" | "ai_practice";
export type DebateTeam = "for" | "against";
export type DebateSeatSlot = "for-1" | "for-2" | "against-1" | "against-2";
export type DebatePhase =
  | "lobby"
  | "preparation"
  | "opening"
  | "constructive"
  | "cross_examination"
  | "rebuttal"
  | "closing"
  | "voting"
  | "evaluation"
  | "completed";

export interface DebateTopicDto {
  id: string;
  category: string;
  categoryLabel: string;
  motion: string;
  neutralBriefing: string;
  suggestedAnglesFor: string[];
  suggestedAnglesAgainst: string[];
}

export interface DebateSessionSummaryDto {
  id: string;
  mode: string;
  category: string;
  motion: string;
  language: string;
  status: string;
  currentPhase: DebatePhase;
  debaterCount: number;
  audienceCount: number;
  isHost: boolean;
  createdAt: string;
}

export interface DebateParticipantDto {
  id: string;
  displayName: string;
  role: "debater" | "audience" | "ai_debater" | "moderator";
  team: DebateTeam | null;
  seatSlot: DebateSeatSlot | null;
  isReady: boolean;
  isMe: boolean;
}

export interface DebateTurnDto {
  id: string;
  seatSlot: DebateSeatSlot;
  team: DebateTeam;
  speakerName: string;
  isAi: boolean;
  phase: DebatePhase;
  turnOrder: number;
  transcript: string;
  sourceLinks: string[];
  endedAt: string;
}

export interface DebatePreparationDto {
  centralClaim: string;
  supportingReasoning: string;
  evidenceNotes: string;
  sourceLinks: string[];
  predictedOpposingArguments: string;
  plannedCounterarguments: string;
}

export interface DebateReportDto {
  rubricVersion: string;
  coverageStatus: "complete" | "partial";
  coverageNote: string;
  individualEvaluations: Array<{
    userId: string | null;
    seatSlot: DebateSeatSlot;
    team: DebateTeam;
    speakerName: string;
    totalScore: number;
    criteria: Array<{
      key: string;
      label: string;
      weight: number;
      rawScore: number;
      weightedPoints: number;
      explanation: string;
      evidenceQuote: string | null;
      strength: string;
      weakness: string;
      improvementSuggestion: string;
      strengthenedExample: string;
    }>;
    strongestArgument: string;
    weakestArgument: string;
    recommendedDrill: string;
    deliveryMetrics: {
      wordCount: number;
      paceWpm: number | null;
      fillerWordCount: number | null;
    };
  }>;
  missedOpportunity: string;
  suggestedNextTopic: string;
}

export interface DebateDetailDto {
  session: {
    id: string;
    mode: string;
    category: string;
    motion: string;
    neutralBriefing: string;
    language: string;
    status: string;
    currentPhase: DebatePhase;
    currentTurnIndex: number;
    currentSeat: DebateSeatSlot | null;
    phaseEndsAt: string | null;
    isHost: boolean;
    votingClosed: boolean;
    moderatorAnnouncements: Array<{
      phase: DebatePhase;
      text: string;
      timestamp: string;
    }>;
  };
  myRole: "debater" | "audience" | "ai_debater" | "moderator" | null;
  mySeat: DebateSeatSlot | null;
  participants: DebateParticipantDto[];
  turns: DebateTurnDto[];
  myPreparation: DebatePreparationDto | null;
  report: DebateReportDto | null;
}

type ApiEnvelope<T> =
  | { success: true; data: T }
  | { success: false; error?: { code?: string; message?: string } };

type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PUT"; body?: unknown } = {},
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: "Unable to reach the server. Check your connection.",
      status: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Unexpected response from server.",
      status: response.status,
    };
  }

  const body = parsed as ApiEnvelope<T> | null;
  if (!response.ok || !body || !body.success) {
    const err = body && body.success === false ? body.error : undefined;
    return {
      ok: false,
      code: err?.code ?? "REQUEST_FAILED",
      message: err?.message ?? "Request failed.",
      status: response.status,
    };
  }

  return { ok: true, data: body.data };
}

export const debateArenaApi = {
  listTopics() {
    return request<{ topics: DebateTopicDto[] }>("/api/v1/speakflow/debate/topics");
  },

  listSessions() {
    return request<{ sessions: DebateSessionSummaryDto[] }>("/api/v1/speakflow/debate/sessions");
  },

  createSession(input: {
    mode: DebateMode;
    visibility?: "public" | "private";
    alias?: string;
    topicId?: string;
    customMotion?: string;
    language: string;
    preferredTeam?: DebateTeam;
    transcriptionConsent: boolean;
  }) {
    return request<{
      sessionId: string;
      mode: string;
      visibility?: "public" | "private";
      inviteCode?: string | null;
      currentPhase: DebatePhase;
    }>("/api/v1/speakflow/debate/sessions", { method: "POST", body: input });
  },

  findByInviteCode(code: string) {
    return request<{ sessionId: string; motion: string; visibility: "public" | "private" }>(
      `/api/v1/speakflow/debate/sessions/by-code/${encodeURIComponent(code.trim().toUpperCase())}`,
    );
  },

  getSession(id: string) {
    return request<DebateDetailDto>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}`,
    );
  },

  joinSession(
    id: string,
    input: {
      role: "debater" | "audience";
      alias?: string;
      seatSlot?: DebateSeatSlot;
      transcriptionConsent?: boolean;
    },
  ) {
    return request<{
      role: string;
      seatSlot: DebateSeatSlot | null;
      livekit: {
        configured: boolean;
        livekitUrl: string | null;
        roomName: string;
        participantIdentity: string;
        token: string | null;
        expiresAt: string;
        audioOnly: true;
        recordingEnabled: false;
      };
    }>(`/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/join`, {
      method: "POST",
      body: input,
    });
  },

  savePreparation(id: string, input: DebatePreparationDto) {
    return request<{ preparation: DebatePreparationDto }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/preparation`,
      { method: "PUT", body: input },
    );
  },

  coachPreparation(id: string, centralClaim: string) {
    return request<{
      strongestOpposingArguments: string[];
      assumptionsToTest: string[];
      evidenceSuggestions: string[];
    }>(`/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/preparation/coach`, {
      method: "POST",
      body: { centralClaim },
    });
  },

  advancePhase(id: string) {
    return request<{ currentPhase: DebatePhase; currentSeat: DebateSeatSlot | null }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/advance`,
      { method: "POST" },
    );
  },

  submitTurn(id: string, transcript: string) {
    return request<{ currentPhase: DebatePhase; currentSeat: DebateSeatSlot | null }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/turns`,
      { method: "POST", body: { transcript, sourceLinks: [] } },
    );
  },

  triggerAiTurn(id: string) {
    return request<{ currentPhase: DebatePhase; currentSeat: DebateSeatSlot | null }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/ai-turn`,
      { method: "POST" },
    );
  },

  submitVote(
    id: string,
    input: { pollType: "pre_poll" | "final_winner"; choice: "for" | "against" | "undecided" },
  ) {
    return request<{ recorded: boolean }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/votes`,
      { method: "POST", body: input },
    );
  },

  getVoteResults(id: string) {
    return request<{
      totalVotes: number;
      counts: { for: number; against: number; undecided: number };
      prePoll?: { for: number; against: number; undecided: number };
      finalWinner?: { for: number; against: number; undecided: number };
      swing?: { for: number; against: number; undecided: number; preTotal: number; finalTotal: number };
      note: string;
    }>(`/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/votes/results`);
  },

  safetyAction(id: string, input: { targetParticipantId: string; action: "mute" | "report" | "block"; reason?: string }) {
    return request<{ recorded: boolean; action: string }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/safety`,
      { method: "POST", body: input },
    );
  },

  sendFriendRequest(id: string, targetParticipantId: string) {
    return request<{ id: string; status: string; toAlias: string }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/friend-requests`,
      { method: "POST", body: { targetParticipantId } },
    );
  },

  listFriendRequests() {
    return request<{
      requests: Array<{
        id: string;
        direction: "sent" | "received";
        status: "pending" | "accepted" | "declined";
        otherAlias: string;
        otherRealName: string | null;
        createdAt: string;
      }>;
    }>("/api/v1/speakflow/debate/friend-requests");
  },

  respondFriendRequest(requestId: string, decision: "accepted" | "declined") {
    return request<{ id: string; status: string; otherAlias: string; otherRealName: string | null }>(
      `/api/v1/speakflow/debate/friend-requests/${encodeURIComponent(requestId)}/respond`,
      { method: "POST", body: { decision } },
    );
  },

  evaluateSession(id: string) {
    return request<{ report: DebateReportDto }>(
      `/api/v1/speakflow/debate/sessions/${encodeURIComponent(id)}/evaluate`,
      { method: "POST" },
    );
  },
};

