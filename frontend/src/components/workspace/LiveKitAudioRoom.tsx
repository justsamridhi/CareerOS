import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
} from "livekit-client";
import { Mic, MicOff, Radio, RefreshCw, Volume2, Wifi, WifiOff } from "lucide-react";

export interface LiveKitConnectionInfo {
  configured: boolean;
  livekitUrl: string | null;
  roomName: string;
  participantIdentity: string;
  token: string | null;
  expiresAt: string;
  audioOnly: true;
  recordingEnabled: false;
}

interface LiveKitAudioRoomProps {
  connection: LiveKitConnectionInfo;
  canPublish: boolean;
  label?: string;
  onActiveSpeakersChange?: (identities: string[]) => void;
}

interface RemoteParticipantSummary {
  identity: string;
  name: string;
  isSpeaking: boolean;
  isMuted: boolean;
}

/**
 * Real-time WebRTC audio-only room powered by LiveKit (`livekit-client`).
 * - Subscribes to and plays remote audio tracks cleanly with unmount cleanup.
 * - Publishes microphone audio ONLY when `canPublish` is true (never for listeners).
 * - Recording is disabled by default; no local audio files are persisted.
 */
export function LiveKitAudioRoom({
  connection,
  canPublish,
  label = "Live Audio",
  onActiveSpeakersChange,
}: LiveKitAudioRoomProps) {
  const [connState, setConnState] = useState<
    "idle" | "connecting" | "connected" | "reconnecting" | "disconnected" | "error"
  >("idle");
  const [micEnabled, setMicEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<RemoteParticipantSummary[]>([]);
  const [activeSpeakers, setActiveSpeakers] = useState<string[]>([]);

  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const onSpeakersRef = useRef(onActiveSpeakersChange);
  onSpeakersRef.current = onActiveSpeakersChange;

  const syncParticipants = useCallback((room: Room) => {
    const list: RemoteParticipantSummary[] = [];
    for (const p of room.remoteParticipants.values()) {
      const audioPub = Array.from(p.audioTrackPublications.values())[0];
      list.push({
        identity: p.identity,
        name: p.name || "Participant",
        isSpeaking: p.isSpeaking,
        isMuted: audioPub ? audioPub.isMuted : true,
      });
    }
    setParticipants(list);
  }, []);

  const disconnectRoom = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      try {
        await room.disconnect();
      } catch {
        // Ignore teardown errors on already-closed connections.
      }
    }
    if (audioContainerRef.current) {
      audioContainerRef.current.innerHTML = "";
    }
    setMicEnabled(false);
    setParticipants([]);
    setActiveSpeakers([]);
    setConnState("disconnected");
  }, []);

  const connectRoom = useCallback(async () => {
    if (!connection.configured || !connection.livekitUrl || !connection.token) {
      return;
    }

    await disconnectRoom();
    setError(null);
    setConnState("connecting");

    const room = new Room({
      adaptiveStream: false,
      dynacast: false,
    });
    roomRef.current = room;

    const handleTrackSubscribed = (track: RemoteTrack) => {
      if (track.kind !== Track.Kind.Audio || !audioContainerRef.current) return;
      const el = track.attach();
      el.autoplay = true;
      el.setAttribute("data-lk-track", track.sid ?? "audio");
      audioContainerRef.current.appendChild(el);
      syncParticipants(room);
    };

    const handleTrackUnsubscribed = (track: RemoteTrack) => {
      track.detach().forEach((el) => el.remove());
      syncParticipants(room);
    };

    room
      .on(RoomEvent.ConnectionStateChanged, (state) => {
        if (state === ConnectionState.Connected) setConnState("connected");
        else if (state === ConnectionState.Reconnecting) setConnState("reconnecting");
        else if (state === ConnectionState.Connecting) setConnState("connecting");
        else if (state === ConnectionState.Disconnected) setConnState("disconnected");
      })
      .on(RoomEvent.TrackSubscribed, handleTrackSubscribed)
      .on(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed)
      .on(RoomEvent.ParticipantConnected, () => syncParticipants(room))
      .on(RoomEvent.ParticipantDisconnected, () => syncParticipants(room))
      .on(RoomEvent.TrackMuted, () => syncParticipants(room))
      .on(RoomEvent.TrackUnmuted, () => syncParticipants(room))
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        const ids = speakers.map((s) => s.identity);
        setActiveSpeakers(ids);
        onSpeakersRef.current?.(ids);
        syncParticipants(room);
      });

    try {
      await room.connect(connection.livekitUrl, connection.token, {
        autoSubscribe: true,
      });
      setConnState("connected");
      syncParticipants(room);

      if (canPublish) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          setMicEnabled(true);
        } catch {
          setMicEnabled(false);
          setError(
            "Connected in listen mode. Allow microphone permission in your browser to speak.",
          );
        }
      }
    } catch (err) {
      setConnState("error");
      setError(
        err instanceof Error
          ? `Live audio connection failed: ${err.message}`
          : "Could not connect to LiveKit audio room.",
      );
    }
  }, [canPublish, connection.configured, connection.livekitUrl, connection.token, disconnectRoom, syncParticipants]);

  useEffect(() => {
    void connectRoom();
    return () => {
      void disconnectRoom();
    };
  }, [connectRoom, disconnectRoom]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room || !canPublish) return;
    setError(null);
    const next = !micEnabled;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicEnabled(next);
    } catch {
      setError("Could not toggle microphone. Check browser microphone permissions.");
    }
  };

  if (!connection.configured || !connection.livekitUrl || !connection.token) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900"
      >
        <p className="font-semibold">LiveKit credentials not configured</p>
        <p className="mt-1">
          Add <code>LIVEKIT_URL</code>, <code>LIVEKIT_API_KEY</code>, and{" "}
          <code>LIVEKIT_API_SECRET</code> to <code>backend/.env</code> and restart the backend to
          activate real-time WebRTC audio.
        </p>
      </div>
    );
  }

  const isLocalSpeaking = activeSpeakers.includes(connection.participantIdentity);

  return (
    <div className="space-y-3 rounded-2xl border border-[#2E6F9E]/25 bg-gradient-to-br from-[#FAF6F0] to-[#DCEBF5]/45 p-4">
      {/* Hidden container for attached remote <audio> tracks */}
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Radio
            className={`h-4 w-4 ${
              connState === "connected" ? "text-emerald-600" : "text-[#5A6470]"
            }`}
            aria-hidden="true"
          />
          <span className="font-semibold text-[#0B2545]">{label}</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
              connState === "connected"
                ? "bg-emerald-100 text-emerald-800"
                : connState === "reconnecting" || connState === "connecting"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-slate-200 text-slate-700"
            }`}
          >
            {connState === "connected" ? (
              <Wifi className="h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{connState}</span>
          </span>
          <span className="text-[10px] text-[#5A6470]">Audio only · Not recorded</span>
        </div>

        <div className="flex items-center gap-2">
          {canPublish ? (
            <button
              type="button"
              disabled={connState !== "connected"}
              onClick={() => void toggleMic()}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                micEnabled
                  ? isLocalSpeaking
                    ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                    : "bg-[#2E6F9E] text-white"
                  : "bg-amber-600 text-white"
              }`}
            >
              {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>{micEnabled ? "Mute mic" : "Unmute mic"}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#45515E]">
              <Volume2 className="h-3.5 w-3.5 text-[#2E6F9E]" aria-hidden="true" />
              <span>Listener mode</span>
            </span>
          )}

          {(connState === "error" || connState === "disconnected") && (
            <button
              type="button"
              onClick={() => void connectRoom()}
              className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Reconnect</span>
            </button>
          )}
        </div>
      </div>

      {participants.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {participants.map((p) => (
            <span
              key={p.identity}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                p.isSpeaking
                  ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                  : "border-[#0B2545]/10 bg-white text-[#45515E]"
              }`}
            >
              {p.isMuted ? (
                <MicOff className="h-3 w-3 text-[#5A6470]" aria-hidden="true" />
              ) : (
                <Mic className="h-3 w-3 text-[#2E6F9E]" aria-hidden="true" />
              )}
              <span>{p.name}</span>
            </span>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

