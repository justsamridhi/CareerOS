export type ProficiencyLevel =
  | "beginner"
  | "elementary"
  | "intermediate"
  | "upper_intermediate"
  | "advanced"
  | "native";

export type PracticeFormat = "text" | "voice_note" | "live_audio";
export type FeedbackPreference =
  | "suggest_expressions"
  | "correct_grammar"
  | "explain_words"
  | "no_interruption";

export type DayOfWeek = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface AvailabilitySlot {
  day: DayOfWeek;
  startHour: number;
  endHour: number;
}

export interface CommunityProfileDto {
  id: string;
  displayName: string;
  avatarInitials: string;
  languagesSpoken: string[];
  languagesLearning: string[];
  proficiencyByLanguage: Record<string, ProficiencyLevel>;
  interests: string[];
  learningGoals: string[];
  availability: AvailabilitySlot[];
  timezone: string;
  preferredFormats: PracticeFormat[];
  feedbackPreferences: FeedbackPreference[];
  bio: string;
  isDiscoverable: boolean;
  notificationsOptIn: boolean;
  updatedAt: string;
}

export interface PartnerMatchDto {
  profile: Omit<CommunityProfileDto, "notificationsOptIn" | "isDiscoverable">;
  matchType: "reciprocal" | "one_way";
  compatibilityScore: number;
  reasons: string[];
  sharedInterests: string[];
  connectionStatus: "none" | "pending_outgoing" | "pending_incoming" | "accepted";
  connectionId: string | null;
}

export interface ConnectionDto {
  id: string;
  direction: "incoming" | "outgoing";
  status: "pending" | "accepted" | "rejected" | "cancelled" | "removed";
  compatibilityReasons: string[];
  partner: {
    profileId: string;
    displayName: string;
    avatarInitials: string;
    languagesSpoken: string[];
    languagesLearning: string[];
    interests: string[];
    preferredFormats: PracticeFormat[];
    feedbackPreferences: FeedbackPreference[];
    bio: string;
  };
  conversationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDto {
  id: string;
  connectionId: string;
  partner: {
    profileId: string;
    displayName: string;
    avatarInitials: string;
    languagesSpoken: string[];
    languagesLearning: string[];
    feedbackPreferences: FeedbackPreference[];
  };
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  createdAt: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  isMine: boolean;
  senderDisplayName: string;
  messageType: "text" | "voice_note";
  text: string;
  voiceNoteReference: string | null;
  durationSeconds: number | null;
  transcript: string | null;
  status: "sent" | "delivered" | "read";
  deleted: boolean;
  createdAt: string;
}

export interface RoomDto {
  id: string;
  title: string;
  topic: string;
  description: string;
  language: string;
  roomType: "public" | "private" | "scheduled";
  participantLimit: number;
  participantCount: number;
  status: "open" | "scheduled" | "closed";
  isHost: boolean;
  hostDisplayName: string;
  scheduledAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface RoomParticipantDto {
  profileId: string;
  displayName: string;
  avatarInitials: string;
  isHost: boolean;
  isMutedByHost: boolean;
}

export interface LiveKitJoinPayload {
  configured: boolean;
  livekitUrl: string | null;
  roomName: string;
  participantIdentity: string;
  token: string | null;
  expiresAt: string;
  audioOnly: true;
  recordingEnabled: false;
}

type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; status: number };

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {},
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

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Unexpected response from server.",
      status: response.status,
    };
  }

  if (
    typeof payload === "object" &&
    payload !== null &&
    "success" in payload &&
    (payload as { success: unknown }).success === true &&
    "data" in payload
  ) {
    return { ok: true, data: (payload as { data: T }).data };
  }

  const errObj =
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as { error: unknown }).error === "object" &&
    (payload as { error: unknown }).error !== null
      ? (payload as { error: { code?: string; message?: string } }).error
      : null;

  return {
    ok: false,
    code: errObj?.code ?? "REQUEST_FAILED",
    message: errObj?.message ?? "Request failed.",
    status: response.status,
  };
}

export const communityApi = {
  getProfile() {
    return request<{ profile: CommunityProfileDto | null }>(
      "/api/v1/speakflow/community/profile",
    );
  },

  saveProfile(input: Omit<CommunityProfileDto, "id" | "avatarInitials" | "updatedAt">) {
    return request<{ profile: CommunityProfileDto }>(
      "/api/v1/speakflow/community/profile",
      { method: "PUT", body: input },
    );
  },

  listMatches(params: { language?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.language) qs.set("language", params.language);
    if (params.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      profileRequired: boolean;
      reciprocalMatches: PartnerMatchDto[];
      oneWayMatches: PartnerMatchDto[];
    }>(`/api/v1/speakflow/community/matches${suffix}`);
  },

  sendConnectionRequest(recipientProfileId: string) {
    return request<{ connectionId: string; status: string }>(
      "/api/v1/speakflow/community/connections",
      { method: "POST", body: { recipientProfileId } },
    );
  },

  listConnections() {
    return request<{ connections: ConnectionDto[] }>(
      "/api/v1/speakflow/community/connections",
    );
  },

  updateConnection(id: string, action: "accept" | "reject" | "cancel") {
    return request<{ id: string; status: string; conversationId: string | null }>(
      `/api/v1/speakflow/community/connections/${encodeURIComponent(id)}`,
      { method: "PATCH", body: { action } },
    );
  },

  removeConnection(id: string) {
    return request<{ removedId: string }>(
      `/api/v1/speakflow/community/connections/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  listConversations() {
    return request<{ conversations: ConversationDto[] }>(
      "/api/v1/speakflow/community/conversations",
    );
  },

  listMessages(conversationId: string) {
    return request<{ messages: MessageDto[] }>(
      `/api/v1/speakflow/community/conversations/${encodeURIComponent(conversationId)}/messages`,
    );
  },

  sendMessage(conversationId: string, text: string) {
    return request<{ message: MessageDto }>(
      `/api/v1/speakflow/community/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: "POST", body: { text } },
    );
  },

  uploadVoiceNote(
    conversationId: string,
    input: { audioBase64: string; mimeType: string; durationSeconds: number },
  ) {
    return request<{ message: MessageDto }>(
      `/api/v1/speakflow/community/conversations/${encodeURIComponent(conversationId)}/voice-notes`,
      { method: "POST", body: input },
    );
  },

  voiceNoteUrl(noteRef: string) {
    return `${BASE_URL}/api/v1/speakflow/community/voice-notes/${encodeURIComponent(noteRef)}`;
  },

  transcribeVoiceNote(noteRef: string, languageCode = "unknown") {
    return request<{ noteRef: string; transcript: string }>(
      `/api/v1/speakflow/community/voice-notes/${encodeURIComponent(noteRef)}/transcribe`,
      { method: "POST", body: { languageCode, mode: "transcribe" } },
    );
  },

  translateText(text: string, targetLanguageCode: string) {
    return request<{ translatedText: string }>(
      "/api/v1/speakflow/language/translate",
      {
        method: "POST",
        body: {
          text,
          sourceLanguageCode: "auto",
          targetLanguageCode,
          mode: "conversational",
        },
      },
    );
  },

  transliterateText(text: string, sourceLanguageCode: string, targetLanguageCode: string) {
    return request<{ transliteratedText: string }>(
      "/api/v1/speakflow/language/transliterate",
      {
        method: "POST",
        body: { text, sourceLanguageCode, targetLanguageCode },
      },
    );
  },

  listRooms(language?: string) {
    const suffix = language ? `?language=${encodeURIComponent(language)}` : "";
    return request<{ rooms: RoomDto[] }>(`/api/v1/speakflow/community/rooms${suffix}`);
  },

  createRoom(input: {
    title: string;
    topic: string;
    description?: string;
    language: string;
    roomType: "public" | "private" | "scheduled";
    participantLimit: number;
    scheduledAt?: string | null;
    durationMinutes?: number;
  }) {
    return request<{ room: RoomDto }>("/api/v1/speakflow/community/rooms", {
      method: "POST",
      body: input,
    });
  },

  getRoom(id: string) {
    return request<{ room: RoomDto; participants: RoomParticipantDto[] }>(
      `/api/v1/speakflow/community/rooms/${encodeURIComponent(id)}`,
    );
  },

  joinRoom(id: string) {
    return request<{ room: RoomDto; livekit: LiveKitJoinPayload }>(
      `/api/v1/speakflow/community/rooms/${encodeURIComponent(id)}/join`,
      { method: "POST" },
    );
  },

  joinRoomByCode(code: string) {
    return request<{ room: RoomDto; livekit: LiveKitJoinPayload }>(
      "/api/v1/speakflow/community/rooms/join-by-code",
      { method: "POST", body: { code } },
    );
  },

  leaveRoom(id: string) {
    return request<{ leftRoomId: string }>(
      `/api/v1/speakflow/community/rooms/${encodeURIComponent(id)}/leave`,
      { method: "POST" },
    );
  },

  closeRoom(id: string) {
    return request<{ closedRoomId: string }>(
      `/api/v1/speakflow/community/rooms/${encodeURIComponent(id)}/close`,
      { method: "POST" },
    );
  },

  createInvitation(id: string, maxUses = 10, expiresInHours = 24) {
    return request<{
      invitationId: string;
      code: string;
      expiresAt: string;
      maxUses: number;
    }>(`/api/v1/speakflow/community/rooms/${encodeURIComponent(id)}/invitations`, {
      method: "POST",
      body: { maxUses, expiresInHours },
    });
  },

  blockUser(targetProfileId: string) {
    return request<{ blockedProfileId: string }>("/api/v1/speakflow/community/block", {
      method: "POST",
      body: { targetProfileId },
    });
  },

  reportTarget(input: {
    targetType: "user" | "message" | "room";
    targetId: string;
    reason: string;
    details?: string;
  }) {
    return request<{ reportId: string; status: string }>(
      "/api/v1/speakflow/community/report",
      { method: "POST", body: input },
    );
  },
};

