import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Check,
  KeyRound,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  PhoneOff,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Square,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { LiveKitAudioRoom } from "./LiveKitAudioRoom";
import {
  communityApi,
  type CommunityProfileDto,
  type ConnectionDto,
  type ConversationDto,
  type FeedbackPreference,
  type LiveKitJoinPayload,
  type MessageDto,
  type PartnerMatchDto,
  type PracticeFormat,
  type RoomDto,
  type RoomParticipantDto,
} from "../../services/communityApi";

type CommunityTab = "discover" | "connections" | "messages" | "rooms" | "profile";

interface RegistryLanguage {
  code: string;
  displayName: string;
  nativeName: string;
}

const FALLBACK_LANGUAGES: RegistryLanguage[] = [
  { code: "en-IN", displayName: "English", nativeName: "English" },
  { code: "hi-IN", displayName: "Hindi", nativeName: "हिन्दी" },
];

const FEEDBACK_OPTIONS: Array<{ id: FeedbackPreference; label: string }> = [
  { id: "suggest_expressions", label: "Suggest better expressions" },
  { id: "correct_grammar", label: "Correct grammar" },
  { id: "explain_words", label: "Explain unfamiliar words" },
  { id: "no_interruption", label: "Let conversation flow uninterrupted" },
];

const FORMAT_OPTIONS: Array<{ id: PracticeFormat; label: string }> = [
  { id: "text", label: "Text chat" },
  { id: "voice_note", label: "Voice notes" },
  { id: "live_audio", label: "Live audio rooms" },
];

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export function LanguageExchangePanel() {
  const [tab, setTab] = useState<CommunityTab>("discover");
  const [languages, setLanguages] = useState<RegistryLanguage[]>(FALLBACK_LANGUAGES);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Profile
  const [profile, setProfile] = useState<CommunityProfileDto | null>(null);
  const [profileForm, setProfileForm] = useState({
    displayName: "",
    languagesSpoken: ["en-IN"] as string[],
    languagesLearning: ["hi-IN"] as string[],
    interestsInput: "",
    bio: "",
    preferredFormats: ["text", "voice_note", "live_audio"] as PracticeFormat[],
    feedbackPreferences: ["suggest_expressions"] as FeedbackPreference[],
    isDiscoverable: true,
    notificationsOptIn: false,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Discover
  const [profileRequired, setProfileRequired] = useState(false);
  const [reciprocalMatches, setReciprocalMatches] = useState<PartnerMatchDto[]>([]);
  const [oneWayMatches, setOneWayMatches] = useState<PartnerMatchDto[]>([]);
  const [matchSearch, setMatchSearch] = useState("");
  const [matchLanguage, setMatchLanguage] = useState("");
  const [loadingMatches, setLoadingMatches] = useState(false);

  // Connections
  const [connections, setConnections] = useState<ConnectionDto[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);

  // Messages
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationDto | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [draftText, setDraftText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [translatedByMsg, setTranslatedByMsg] = useState<Record<string, string>>({});
  const [translitByMsg, setTranslitByMsg] = useState<Record<string, string>>({});

  // Voice-note recorder
  const [recordingNote, setRecordingNote] = useState(false);
  const [noteBlob, setNoteBlob] = useState<Blob | null>(null);
  const [noteUrl, setNoteUrl] = useState<string | null>(null);
  const [noteDuration, setNoteDuration] = useState(0);
  const noteRecorderRef = useRef<MediaRecorder | null>(null);
  const noteStreamRef = useRef<MediaStream | null>(null);
  const noteChunksRef = useRef<BlobPart[]>([]);
  const noteStartRef = useRef<number>(0);

  // Rooms
  const [rooms, setRooms] = useState<RoomDto[]>([]);
  const [roomLangFilter, setRoomLangFilter] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [roomForm, setRoomForm] = useState({
    title: "",
    topic: "",
    language: "en-IN",
    roomType: "public" as "public" | "private" | "scheduled",
    participantLimit: 8,
  });
  const [activeRoom, setActiveRoom] = useState<RoomDto | null>(null);
  const [roomParticipants, setRoomParticipants] = useState<RoomParticipantDto[]>([]);
  const [livekitPayload, setLivekitPayload] = useState<LiveKitJoinPayload | null>(null);
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);

  const langLabel = useCallback(
    (code: string) => languages.find((l) => l.code === code)?.displayName ?? code,
    [languages],
  );

  // Load Language Registry from Feature 2
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/v1/speakflow/languages`, {
          credentials: "include",
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          success?: boolean;
          data?: { languages?: RegistryLanguage[] };
        };
        if (json.success && Array.isArray(json.data?.languages) && json.data.languages.length > 0) {
          setLanguages(json.data.languages);
        }
      } catch {
        // Fallback list stays active.
      }
    })();
  }, []);

  const loadProfile = useCallback(async () => {
    const res = await communityApi.getProfile();
    if (!res.ok) return;
    if (res.data.profile) {
      const p = res.data.profile;
      setProfile(p);
      setProfileForm({
        displayName: p.displayName,
        languagesSpoken: p.languagesSpoken,
        languagesLearning: p.languagesLearning,
        interestsInput: p.interests.join(", "),
        bio: p.bio,
        preferredFormats: p.preferredFormats,
        feedbackPreferences: p.feedbackPreferences,
        isDiscoverable: p.isDiscoverable,
        notificationsOptIn: p.notificationsOptIn,
      });
    }
  }, []);

  const loadMatches = useCallback(async () => {
    setLoadingMatches(true);
    setError(null);
    const res = await communityApi.listMatches({
      language: matchLanguage || undefined,
      search: matchSearch.trim() || undefined,
    });
    setLoadingMatches(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setProfileRequired(res.data.profileRequired);
    setReciprocalMatches(res.data.reciprocalMatches);
    setOneWayMatches(res.data.oneWayMatches);
  }, [matchLanguage, matchSearch]);

  const loadConnections = useCallback(async () => {
    setLoadingConnections(true);
    const res = await communityApi.listConnections();
    setLoadingConnections(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setConnections(res.data.connections);
  }, []);

  const loadConversations = useCallback(async () => {
    const res = await communityApi.listConversations();
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setConversations(res.data.conversations);
  }, []);

  const loadMessages = useCallback(async (convId: string) => {
    const res = await communityApi.listMessages(convId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setMessages(res.data.messages);
  }, []);

  const loadRooms = useCallback(async () => {
    const res = await communityApi.listRooms(roomLangFilter || undefined);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setRooms(res.data.rooms);
  }, [roomLangFilter]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (tab === "discover") void loadMatches();
    if (tab === "connections") void loadConnections();
    if (tab === "messages") void loadConversations();
    if (tab === "rooms") void loadRooms();
  }, [tab, loadMatches, loadConnections, loadConversations, loadRooms]);

  useEffect(() => {
    return () => {
      noteStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (noteUrl) URL.revokeObjectURL(noteUrl);
    };
  }, [noteUrl]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (profileForm.displayName.trim().length < 2) {
      setError("Display name must be at least 2 characters.");
      return;
    }
    if (profileForm.languagesSpoken.length === 0 || profileForm.languagesLearning.length === 0) {
      setError("Select at least one language you speak and one you want to learn.");
      return;
    }
    setSavingProfile(true);
    const interests = profileForm.interestsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    const res = await communityApi.saveProfile({
      displayName: profileForm.displayName.trim(),
      languagesSpoken: profileForm.languagesSpoken,
      languagesLearning: profileForm.languagesLearning,
      proficiencyByLanguage: profile?.proficiencyByLanguage ?? {},
      interests,
      learningGoals: profile?.learningGoals ?? [],
      availability: profile?.availability ?? [],
      timezone: profile?.timezone ?? "Asia/Kolkata",
      preferredFormats: profileForm.preferredFormats,
      feedbackPreferences: profileForm.feedbackPreferences,
      bio: profileForm.bio.trim(),
      isDiscoverable: profileForm.isDiscoverable,
      notificationsOptIn: profileForm.notificationsOptIn,
    });
    setSavingProfile(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setProfile(res.data.profile);
    setNotice("Language exchange profile saved.");
  };

  const handleConnect = async (profileId: string) => {
    setError(null);
    const res = await communityApi.sendConnectionRequest(profileId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Connection request sent.");
    void loadMatches();
  };

  const handleConnectionAction = async (id: string, action: "accept" | "reject" | "cancel") => {
    setError(null);
    const res = await communityApi.updateConnection(id, action);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice(
      action === "accept"
        ? "Connection accepted! You can now chat."
        : action === "reject"
          ? "Request declined."
          : "Request cancelled.",
    );
    void loadConnections();
  };

  const handleBlock = async (profileId: string) => {
    setError(null);
    const res = await communityApi.blockUser(profileId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("User blocked and removed from your matches.");
    void loadMatches();
    void loadConnections();
  };

  const handleReport = async (targetType: "user" | "message" | "room", targetId: string) => {
    const res = await communityApi.reportTarget({
      targetType,
      targetId,
      reason: "inappropriate_behavior",
      details: "Reported from SpeakFlow Language Exchange Community.",
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNotice("Report submitted for moderation review.");
  };

  const handleOpenConversation = async (conv: ConversationDto) => {
    setActiveConv(conv);
    setTranslatedByMsg({});
    setTranslitByMsg({});
    await loadMessages(conv.id);
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draftText.trim() || sendingMsg) return;
    setSendingMsg(true);
    const res = await communityApi.sendMessage(activeConv.id, draftText.trim());
    setSendingMsg(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setDraftText("");
    setMessages((prev) => [...prev, res.data.message]);
  };

  const toggleRecordNote = async () => {
    if (recordingNote) {
      noteRecorderRef.current?.stop();
      setRecordingNote(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Audio recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      noteStreamRef.current = stream;
      noteChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      noteRecorderRef.current = rec;
      noteStartRef.current = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) noteChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(1, Math.min(60, Math.round((Date.now() - noteStartRef.current) / 1000)));
        const blob = new Blob(noteChunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (noteUrl) URL.revokeObjectURL(noteUrl);
        setNoteBlob(blob);
        setNoteUrl(URL.createObjectURL(blob));
        setNoteDuration(duration);
      };
      rec.start(250);
      setRecordingNote(true);
    } catch {
      setError("Microphone access denied.");
    }
  };

  const handleSendVoiceNote = async () => {
    if (!activeConv || !noteBlob) return;
    setSendingMsg(true);
    try {
      const base64 = await blobToBase64(noteBlob);
      const mime = noteBlob.type.split(";")[0] || "audio/webm";
      const res = await communityApi.uploadVoiceNote(activeConv.id, {
        audioBase64: base64,
        mimeType: mime,
        durationSeconds: noteDuration || 1,
      });
      if (!res.ok) {
        setError(res.message);
      } else {
        setMessages((prev) => [...prev, res.data.message]);
        if (noteUrl) URL.revokeObjectURL(noteUrl);
        setNoteBlob(null);
        setNoteUrl(null);
      }
    } catch {
      setError("Could not encode voice note.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleTranscribeNote = async (msg: MessageDto) => {
    if (!msg.voiceNoteReference) return;
    const res = await communityApi.transcribeVoiceNote(msg.voiceNoteReference);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, transcript: res.data.transcript } : m)),
    );
  };

  const handleTranslateMsg = async (msg: MessageDto) => {
    const sourceText = msg.text || msg.transcript;
    if (!sourceText) return;
    const target = profile?.languagesSpoken[0] ?? "en-IN";
    const res = await communityApi.translateText(sourceText, target);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTranslatedByMsg((prev) => ({ ...prev, [msg.id]: res.data.translatedText }));
  };

  const handleTransliterateMsg = async (msg: MessageDto) => {
    const sourceText = msg.text || msg.transcript;
    if (!sourceText) return;
    const src = activeConv?.partner.languagesSpoken[0] ?? "hi-IN";
    const res = await communityApi.transliterateText(sourceText, src, "en-IN");
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTranslitByMsg((prev) => ({ ...prev, [msg.id]: res.data.transliteratedText }));
  };

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await communityApi.createRoom({
      title: roomForm.title.trim(),
      topic: roomForm.topic.trim(),
      language: roomForm.language,
      roomType: roomForm.roomType,
      participantLimit: roomForm.participantLimit,
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setShowCreateRoom(false);
    setRoomForm({ title: "", topic: "", language: "en-IN", roomType: "public", participantLimit: 8 });
    setNotice("Audio room created.");
    void loadRooms();
  };

  const handleJoinRoom = async (roomId: string) => {
    setError(null);
    setCreatedInviteCode(null);
    const res = await communityApi.joinRoom(roomId);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setActiveRoom(res.data.room);
    setLivekitPayload(res.data.livekit);
    const detail = await communityApi.getRoom(roomId);
    if (detail.ok) setRoomParticipants(detail.data.participants);
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError(null);
    setCreatedInviteCode(null);
    const res = await communityApi.joinRoomByCode(joinCode.trim());
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setJoinCode("");
    setActiveRoom(res.data.room);
    setLivekitPayload(res.data.livekit);
    const detail = await communityApi.getRoom(res.data.room.id);
    if (detail.ok) setRoomParticipants(detail.data.participants);
  };

  const handleLeaveRoom = async () => {
    if (!activeRoom) return;
    await communityApi.leaveRoom(activeRoom.id);
    setActiveRoom(null);
    setLivekitPayload(null);
    setRoomParticipants([]);
    setCreatedInviteCode(null);
    void loadRooms();
  };

  const handleCloseRoom = async () => {
    if (!activeRoom) return;
    const res = await communityApi.closeRoom(activeRoom.id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setActiveRoom(null);
    setLivekitPayload(null);
    setRoomParticipants([]);
    setNotice("Room closed.");
    void loadRooms();
  };

  const handleGenerateInvite = async () => {
    if (!activeRoom) return;
    const res = await communityApi.createInvitation(activeRoom.id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setCreatedInviteCode(res.data.code);
  };

  const toggleLanguageSelection = (field: "languagesSpoken" | "languagesLearning", code: string) => {
    setProfileForm((prev) => {
      const exists = prev[field].includes(code);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((c) => c !== code) : [...prev[field], code],
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "discover", label: "Discover", icon: Search },
            { id: "connections", label: "Connections", icon: Users },
            { id: "messages", label: "Messages", icon: MessageSquare },
            { id: "rooms", label: "Voice Rooms", icon: Radio },
            { id: "profile", label: "My Profile", icon: UserCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? "bg-[#2E6F9E] text-white"
                  : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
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

      {/* 1. DISCOVER */}
      {tab === "discover" && (
        <div className="space-y-5">
          {profileRequired ? (
            <div className="rounded-3xl border border-dashed border-[#2E6F9E]/35 bg-white/80 p-8 text-center">
              <h3 className="text-lg font-semibold text-[#0B2545]">
                Set up your language exchange profile
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#5A6470]">
                Tell us the languages you speak and want to practise so we can match you with
                reciprocal partners.
              </p>
              <button
                type="button"
                onClick={() => setTab("profile")}
                className="mt-4 rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
              >
                Create my profile
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-3">
                <input
                  type="search"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Search name, interest, or bio..."
                  className="min-w-[200px] flex-1 rounded-xl border border-[#0B2545]/15 bg-white/85 px-4 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
                />
                <select
                  aria-label="Filter by language"
                  value={matchLanguage}
                  onChange={(e) => setMatchLanguage(e.target.value)}
                  className="rounded-xl border border-[#0B2545]/15 bg-white/85 px-3 py-2 text-sm focus:border-[#2E6F9E] focus:outline-none"
                >
                  <option value="">All languages</option>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.displayName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void loadMatches()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Find</span>
                </button>
              </div>

              {loadingMatches && <p className="text-sm text-[#5A6470]">Finding compatible partners…</p>}

              {!loadingMatches && reciprocalMatches.length === 0 && oneWayMatches.length === 0 && (
                <p className="rounded-2xl border border-[#0B2545]/10 bg-white/75 p-6 text-sm text-[#5A6470]">
                  No compatible partners found right now. Try clearing your filters or check back
                  shortly.
                </p>
              )}

              {reciprocalMatches.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                    Reciprocal Matches
                  </h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {reciprocalMatches.map((m) => (
                      <article
                        key={m.profile.id}
                        className="rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-5 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DCEBF5] text-xs font-bold text-[#0B2545]">
                              {m.profile.avatarInitials}
                            </span>
                            <div>
                              <h4 className="text-sm font-semibold text-[#0B2545]">
                                {m.profile.displayName}
                              </h4>
                              <p className="text-[11px] text-[#5A6470]">
                                Speaks: {m.profile.languagesSpoken.map(langLabel).join(", ")}
                              </p>
                              <p className="text-[11px] text-[#2E6F9E]">
                                Learning: {m.profile.languagesLearning.map(langLabel).join(", ")}
                              </p>
                            </div>
                          </div>
                        </div>

                        {m.profile.bio && (
                          <p className="mt-3 text-xs leading-relaxed text-[#45515E]">{m.profile.bio}</p>
                        )}

                        <ul className="mt-3 space-y-1 text-[11px] text-[#0B2545]">
                          {m.reasons.map((r) => (
                            <li key={r}>• {r}</li>
                          ))}
                        </ul>

                        <div className="mt-4 flex items-center justify-between gap-2">
                          {m.connectionStatus === "none" ? (
                            <button
                              type="button"
                              onClick={() => void handleConnect(m.profile.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                            >
                              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Connect</span>
                            </button>
                          ) : (
                            <span className="rounded-full bg-[#DCEBF5] px-3 py-1 text-[11px] font-semibold text-[#0B2545] capitalize">
                              {m.connectionStatus.replace("_", " ")}
                            </span>
                          )}
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => void handleReport("user", m.profile.id)}
                              aria-label={`Report ${m.profile.displayName}`}
                              className="rounded-full p-1.5 text-[#5A6470] hover:bg-[#F3EDE2]"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleBlock(m.profile.id)}
                              className="rounded-full px-2 py-1 text-[11px] text-red-700 hover:bg-red-50"
                            >
                              Block
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {oneWayMatches.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold tracking-wider text-[#5A6470] uppercase">
                    One-Way Practice Partners
                  </h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {oneWayMatches.map((m) => (
                      <article
                        key={m.profile.id}
                        className="rounded-2xl border border-[#0B2545]/10 bg-white/75 p-4"
                      >
                        <p className="text-sm font-semibold text-[#0B2545]">{m.profile.displayName}</p>
                        <p className="mt-1 text-xs text-[#5A6470]">
                          Speaks {m.profile.languagesSpoken.map(langLabel).join(", ")}
                        </p>
                        {m.connectionStatus === "none" && (
                          <button
                            type="button"
                            onClick={() => void handleConnect(m.profile.id)}
                            className="mt-3 rounded-full border border-[#0B2545]/15 px-3.5 py-1 text-xs font-semibold text-[#0B2545] hover:bg-[#DCEBF5]"
                          >
                            Request practice
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 2. CONNECTIONS */}
      {tab === "connections" && (
        <div className="space-y-4">
          {loadingConnections && <p className="text-sm text-[#5A6470]">Loading connections…</p>}
          {!loadingConnections && connections.length === 0 && (
            <p className="rounded-2xl border border-[#0B2545]/10 bg-white/75 p-6 text-sm text-[#5A6470]">
              No connections yet. Visit Discover to connect with language partners.
            </p>
          )}
          {connections.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4"
            >
              <div>
                <p className="text-sm font-semibold text-[#0B2545]">{c.partner.displayName}</p>
                <p className="text-xs text-[#5A6470]">
                  {c.status === "accepted"
                    ? "Connected"
                    : c.direction === "incoming"
                      ? "Incoming request"
                      : "Pending outgoing request"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {c.status === "pending" && c.direction === "incoming" && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleConnectionAction(c.id, "accept")}
                      className="inline-flex items-center gap-1 rounded-full bg-[#2E6F9E] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConnectionAction(c.id, "reject")}
                      className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 px-3.5 py-1.5 text-xs font-semibold text-[#45515E]"
                    >
                      <X className="h-3.5 w-3.5" /> Decline
                    </button>
                  </>
                )}
                {c.status === "pending" && c.direction === "outgoing" && (
                  <button
                    type="button"
                    onClick={() => void handleConnectionAction(c.id, "cancel")}
                    className="rounded-full border border-[#0B2545]/15 px-3.5 py-1.5 text-xs font-semibold text-[#45515E]"
                  >
                    Cancel
                  </button>
                )}
                {c.status === "accepted" && (
                  <button
                    type="button"
                    onClick={() => setTab("messages")}
                    className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0]"
                  >
                    Open chat
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. MESSAGES */}
      {tab === "messages" && (
        <div className="grid gap-4 md:grid-cols-[240px_1fr]">
          <div className="space-y-2 rounded-2xl border border-[#0B2545]/10 bg-white/80 p-3">
            <p className="px-2 text-[11px] font-semibold text-[#5A6470] uppercase">Chats</p>
            {conversations.length === 0 && (
              <p className="px-2 text-xs text-[#5A6470]">Accept a connection to start chatting.</p>
            )}
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => void handleOpenConversation(conv)}
                className={`w-full rounded-xl p-2.5 text-left text-xs ${
                  activeConv?.id === conv.id ? "bg-[#DCEBF5] text-[#0B2545]" : "hover:bg-[#FAF6F0]"
                }`}
              >
                <p className="font-semibold">{conv.partner.displayName}</p>
                <p className="truncate text-[11px] text-[#5A6470]">
                  {conv.lastMessagePreview ?? "No messages yet"}
                </p>
              </button>
            ))}
          </div>

          <div className="flex min-h-[360px] flex-col rounded-2xl border border-[#0B2545]/10 bg-white/85 p-4">
            {!activeConv ? (
              <p className="m-auto text-sm text-[#5A6470]">Select a conversation to begin.</p>
            ) : (
              <>
                <div className="border-b border-[#0B2545]/10 pb-3">
                  <p className="text-sm font-semibold text-[#0B2545]">
                    {activeConv.partner.displayName}
                  </p>
                </div>

                <div className="my-4 flex-1 space-y-3 overflow-y-auto">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`max-w-[85%] rounded-2xl p-3 text-xs ${
                        msg.isMine
                          ? "ml-auto bg-[#0B2545] text-[#FAF6F0]"
                          : "mr-auto border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 text-[#1E242B]"
                      }`}
                    >
                      {msg.deleted ? (
                        <em className="opacity-70">Message deleted</em>
                      ) : msg.messageType === "voice_note" && msg.voiceNoteReference ? (
                        <div className="space-y-2">
                          <audio
                            controls
                            src={communityApi.voiceNoteUrl(msg.voiceNoteReference)}
                            className="h-8 max-w-full"
                          />
                          {msg.transcript ? (
                            <p className="text-[11px] opacity-90">{msg.transcript}</p>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleTranscribeNote(msg)}
                              className="underline"
                            >
                              Transcribe (Saaras v4)
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="leading-relaxed">{msg.text}</p>
                      )}

                      {translatedByMsg[msg.id] && (
                        <p className="mt-1.5 border-t border-current/15 pt-1 text-[11px] opacity-90">
                          Translation: {translatedByMsg[msg.id]}
                        </p>
                      )}
                      {translitByMsg[msg.id] && (
                        <p className="mt-1 text-[11px] opacity-85">
                          Transliteration: {translitByMsg[msg.id]}
                        </p>
                      )}

                      {!msg.deleted && (msg.text || msg.transcript) && (
                        <div className="mt-2 flex gap-3 text-[10px] opacity-80">
                          <button type="button" onClick={() => void handleTranslateMsg(msg)} className="inline-flex items-center gap-1 hover:underline">
                            <Languages className="h-3 w-3" /> Translate
                          </button>
                          <button type="button" onClick={() => void handleTransliterateMsg(msg)} className="hover:underline">
                            Transliterate
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {noteUrl && (
                  <div className="mb-2 flex items-center gap-2 rounded-xl bg-[#FAF6F0] p-2">
                    <audio controls src={noteUrl} className="h-8 flex-1" />
                    <button
                      type="button"
                      onClick={() => void handleSendVoiceNote()}
                      disabled={sendingMsg}
                      className="rounded-full bg-[#2E6F9E] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Send note
                    </button>
                  </div>
                )}

                <form onSubmit={handleSendText} className="flex gap-2 border-t border-[#0B2545]/10 pt-3">
                  <button
                    type="button"
                    onClick={() => void toggleRecordNote()}
                    aria-label={recordingNote ? "Stop recording voice note" : "Record voice note"}
                    className={`rounded-full p-2.5 ${
                      recordingNote ? "bg-red-700 text-white" : "border border-[#0B2545]/15 text-[#0B2545]"
                    }`}
                  >
                    {recordingNote ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 rounded-full border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !draftText.trim()}
                    aria-label="Send message"
                    className="rounded-full bg-[#0B2545] p-2.5 text-[#FAF6F0] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. VOICE ROOMS (LiveKit) */}
      {tab === "rooms" && (
        <div className="space-y-5">
          {activeRoom ? (
            <div className="rounded-3xl border border-[#2E6F9E]/25 bg-white/90 p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
                    Live Audio Room · {langLabel(activeRoom.language)} · {activeRoom.roomType}
                  </p>
                  <h3 className="mt-1 text-xl font-semibold text-[#0B2545]">{activeRoom.title}</h3>
                  <p className="text-xs text-[#5A6470]">{activeRoom.topic}</p>
                </div>
                <span className="rounded-full bg-[#DCEBF5] px-3 py-1 text-xs font-semibold text-[#0B2545]">
                  {roomParticipants.length}/{activeRoom.participantLimit} participants
                </span>
              </div>

              {livekitPayload && (
                <div className="mt-4">
                  <LiveKitAudioRoom
                    connection={livekitPayload}
                    canPublish={true}
                    label="Live Voice Room"
                  />
                </div>
              )}

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {roomParticipants.map((p) => (
                  <div
                    key={p.profileId}
                    className="flex flex-col items-center rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/70 p-4 text-center"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0B2545] text-xs font-bold text-[#FAF6F0]">
                      {p.avatarInitials}
                    </span>
                    <p className="mt-2 text-xs font-semibold text-[#0B2545]">{p.displayName}</p>
                    {p.isHost && (
                      <span className="text-[10px] font-semibold text-[#2E6F9E]">Host</span>
                    )}
                    {p.isMutedByHost && (
                      <span className="text-[10px] text-red-700">Muted by host</span>
                    )}
                  </div>
                ))}
              </div>

              {createdInviteCode && (
                <div className="mt-4 rounded-xl border border-[#2E6F9E]/25 bg-[#DCEBF5]/50 p-3 text-xs text-[#0B2545]">
                  Invitation code (shown once):{" "}
                  <strong className="font-mono tracking-wider">{createdInviteCode}</strong>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-2">
                {activeRoom.isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleGenerateInvite()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/15 bg-white px-4 py-2 text-xs font-semibold text-[#0B2545]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Create invite code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCloseRoom()}
                      className="rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700"
                    >
                      Close room
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void handleLeaveRoom()}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-red-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  <span>Leave</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Filter rooms by language"
                  value={roomLangFilter}
                  onChange={(e) => setRoomLangFilter(e.target.value)}
                  className="rounded-xl border border-[#0B2545]/15 bg-white/85 px-3 py-2 text-xs"
                >
                  <option value="">All languages</option>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.displayName}
                    </option>
                  ))}
                </select>

                <form onSubmit={handleJoinByCode} className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Private invite code"
                    className="w-40 rounded-xl border border-[#0B2545]/15 bg-white/85 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl border border-[#0B2545]/15 bg-white px-3 py-2 text-xs font-semibold text-[#0B2545]"
                  >
                    Join
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowCreateRoom((prev) => !prev)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-4 py-2 text-xs font-semibold text-[#FAF6F0]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create room</span>
                </button>
              </div>

              {showCreateRoom && (
                <form
                  onSubmit={handleCreateRoom}
                  className="grid gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-white/85 p-5 sm:grid-cols-2"
                >
                  <input
                    required
                    placeholder="Room title"
                    value={roomForm.title}
                    onChange={(e) => setRoomForm((p) => ({ ...p, title: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder="Conversation topic"
                    value={roomForm.topic}
                    onChange={(e) => setRoomForm((p) => ({ ...p, topic: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  />
                  <select
                    value={roomForm.language}
                    onChange={(e) => setRoomForm((p) => ({ ...p, language: e.target.value }))}
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  >
                    {languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.displayName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={roomForm.roomType}
                    onChange={(e) =>
                      setRoomForm((p) => ({
                        ...p,
                        roomType: e.target.value as "public" | "private" | "scheduled",
                      }))
                    }
                    className="rounded-xl border border-[#0B2545]/15 px-3 py-2 text-xs"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private (invite code)</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-full bg-[#2E6F9E] px-5 py-2 text-xs font-semibold text-white sm:col-span-2 sm:justify-self-start"
                  >
                    Launch room
                  </button>
                </form>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                {rooms.map((room) => (
                  <div
                    key={room.id}
                    className="rounded-2xl border border-[#0B2545]/10 bg-white/85 p-5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#2E6F9E] uppercase">
                        {langLabel(room.language)} · {room.roomType}
                      </span>
                      <span className="text-[#5A6470]">
                        {room.participantCount}/{room.participantLimit}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-sm font-semibold text-[#0B2545]">{room.title}</h4>
                    <p className="mt-1 text-xs text-[#5A6470]">{room.topic}</p>
                    <button
                      type="button"
                      onClick={() => void handleJoinRoom(room.id)}
                      className="mt-4 rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                    >
                      Join room
                    </button>
                  </div>
                ))}
                {rooms.length === 0 && (
                  <p className="text-sm text-[#5A6470]">
                    No open audio rooms right now. Create one to start a conversation!
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* 5. MY LANGUAGE PROFILE */}
      {tab === "profile" && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-5 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 shadow-sm"
        >
          <div>
            <label htmlFor="comm-display-name" className="block text-xs font-semibold text-[#0B2545] uppercase">
              Display name
            </label>
            <input
              id="comm-display-name"
              type="text"
              required
              value={profileForm.displayName}
              onChange={(e) => setProfileForm((p) => ({ ...p, displayName: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2.5 text-sm"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-[#0B2545] uppercase">Languages I speak</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLanguageSelection("languagesSpoken", l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    profileForm.languagesSpoken.includes(l.code)
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "border border-[#0B2545]/15 bg-white text-[#45515E]"
                  }`}
                >
                  {l.displayName}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#0B2545] uppercase">Languages I want to learn</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleLanguageSelection("languagesLearning", l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    profileForm.languagesLearning.includes(l.code)
                      ? "bg-[#2E6F9E] text-white"
                      : "border border-[#0B2545]/15 bg-white text-[#45515E]"
                  }`}
                >
                  {l.displayName}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="comm-interests" className="block text-xs font-semibold text-[#0B2545] uppercase">
              Interests (comma-separated)
            </label>
            <input
              id="comm-interests"
              type="text"
              value={profileForm.interestsInput}
              onChange={(e) => setProfileForm((p) => ({ ...p, interestsInput: e.target.value }))}
              placeholder="Technology, travel, interviews, literature"
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2.5 text-sm"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-[#0B2545] uppercase">Preferred feedback style</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEEDBACK_OPTIONS.map((opt) => (
                <label key={opt.id} className="inline-flex items-center gap-1.5 text-xs text-[#1E242B]">
                  <input
                    type="checkbox"
                    checked={profileForm.feedbackPreferences.includes(opt.id)}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        feedbackPreferences: e.target.checked
                          ? [...p.feedbackPreferences, opt.id]
                          : p.feedbackPreferences.filter((x) => x !== opt.id),
                      }))
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#0B2545] uppercase">Preferred formats</p>
            <div className="mt-2 flex flex-wrap gap-3">
              {FORMAT_OPTIONS.map((opt) => (
                <label key={opt.id} className="inline-flex items-center gap-1.5 text-xs text-[#1E242B]">
                  <input
                    type="checkbox"
                    checked={profileForm.preferredFormats.includes(opt.id)}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        preferredFormats: e.target.checked
                          ? [...p.preferredFormats, opt.id]
                          : p.preferredFormats.filter((x) => x !== opt.id),
                      }))
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="comm-bio" className="block text-xs font-semibold text-[#0B2545] uppercase">
              Short introduction
            </label>
            <textarea
              id="comm-bio"
              rows={2}
              value={profileForm.bio}
              onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-[#FAF6F0]/60 px-4 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-[#1E242B]">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={profileForm.isDiscoverable}
                onChange={(e) => setProfileForm((p) => ({ ...p, isDiscoverable: e.target.checked }))}
              />
              <span>Show my profile in partner discovery</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={profileForm.notificationsOptIn}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, notificationsOptIn: e.target.checked }))
                }
              />
              <span>Opt in to practice reminders</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E] disabled:opacity-60"
          >
            {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Save profile</span>
          </button>
        </form>
      )}
    </div>
  );
}

